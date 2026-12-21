// Runs an investigation. `startInvestigation` runs while the user is present, so Jira and Confluence
// reads use their permissions. `runInvestigation` runs in the queue and needs no user.
import { Queue } from '@forge/events';
import { REPOS } from '../config';
import { recentChanges } from '../integrations/bitbucket';
import { runbookPages } from '../integrations/confluence';
import { getIssue, ISSUE_KEY, pastIncidents } from '../integrations/jira';
import { createCase, latestCase, loadCase, saveCase } from '../store/cases';
import { fingerprint } from './fingerprint';
import { changeEvidence, mostSimilar, siteEvidence, type SourceDoc } from './gather';
import { hypothesize } from './hypothesize';
import type { CaseState } from './schemas';
import { scoreCandidates, WINDOW_HOURS } from './score';

export const QUEUE = 'investigations';
export interface InvestigationEvent extends Record<string, unknown> {
  caseId: string;
}
const queue = new Queue<InvestigationEvent>({ key: QUEUE });

/** Longer than the consumer's timeout: past this, a run that never finished must have died. */
const STALE_MS = 11 * 60_000;

export function isActive(state: Pick<CaseState, 'status' | 'updatedAt'>, now = Date.now()): boolean {
  return (state.status === 'queued' || state.status === 'running') && now - Date.parse(state.updatedAt) < STALE_MS;
}

const reason = (error: unknown) => (error instanceof Error ? error.message : 'unknown error');

export type StartResult = { ok: true; state: CaseState; alreadyRunning: boolean } | { ok: false; message: string };

export async function startInvestigation(issueKeyInput: string): Promise<StartResult> {
  const issueKey = issueKeyInput.trim().toUpperCase();
  if (!ISSUE_KEY.test(issueKey)) return { ok: false, message: 'Give a Jira issue key such as OPS-5.' };
  const issue = await getIssue(issueKey);
  if (!issue) return { ok: false, message: `${issueKey} doesn't exist, or you don't have access to it.` };

  const existing = await latestCase(issue.key);
  if (existing && isActive(existing)) return { ok: true, state: existing, alreadyRunning: true };

  const warnings: string[] = [];
  const orWarn = (source: string) => (error: unknown): SourceDoc[] => {
    console.error(`${source} could not be read: ${reason(error)}`);
    warnings.push(`${source} could not be read, so that evidence is missing.`);
    return [];
  };
  const [incidents, pages] = await Promise.all([
    pastIncidents(issue.key).catch(orWarn('Past Jira incidents')),
    runbookPages().catch(orWarn('Confluence pages')),
  ]);

  const fp = fingerprint(issue);
  const now = new Date().toISOString();
  const state: CaseState = {
    caseId: `${issue.key}-${Date.now().toString(36)}`,
    issueKey: issue.key,
    status: 'queued',
    step: 'gather',
    createdAt: now,
    updatedAt: now,
    heuristicOnly: false,
    verifierRan: false,
    fingerprint: fp,
    evidence: siteEvidence(issue, [...mostSimilar(issue, fp, incidents), ...mostSimilar(issue, fp, pages)]),
    changeEvidence: {},
    suspects: [],
    hypotheses: [],
    rejected: [],
    warnings,
  };
  await createCase(state);
  await queue.push({ body: { caseId: state.caseId } });
  return { ok: true, state, alreadyRunning: false };
}

export async function runInvestigation(caseId: string): Promise<void> {
  const state = await loadCase(caseId);
  // Queue events can be delivered twice; only a queued case starts.
  if (!state || state.status !== 'queued') return;
  const started = Date.now();
  try {
    const fp = state.fingerprint!;
    const firstSeen = fp.firstSeen ?? state.createdAt;
    state.status = 'running';
    await saveCase(state);

    const repos = REPOS.filter((repo) => !fp.service || repo.service === fp.service);
    const results = await Promise.all(
      (repos.length > 0 ? repos : REPOS).map((repo) =>
        recentChanges(repo, firstSeen, WINDOW_HOURS).catch((error: unknown) => {
          console.error(`Bitbucket could not be read: ${reason(error)}`);
          return { changes: [], warnings: [`Bitbucket changes in ${repo.repo} could not be read (${reason(error)}).`] };
        }),
      ),
    );
    state.warnings.push(...results.flatMap((result) => result.warnings));

    state.step = 'score';
    const found = results.flatMap((result) => result.changes);
    state.suspects = scoreCandidates(fp, found);
    const byId = new Map(found.map((change) => [change.id, change]));
    const changes = state.suspects.map((suspect) => byId.get(suspect.candidateId)!);
    const numbered = changeEvidence(state.evidence, changes);
    state.evidence.push(...numbered.items);
    state.changeEvidence = numbered.byChange;

    if (changes.length === 0) {
      state.warnings.push(`No merged changes were found in the ${WINDOW_HOURS} hours before the incident, so there is no suspect to blame.`);
    } else {
      state.step = 'hypothesize';
      await saveCase(state);
      const input = { fingerprint: fp, evidence: state.evidence, suspects: state.suspects, changes, changeEvidence: state.changeEvidence };
      const result = await hypothesize(input, undefined, async () => {
        state.step = 'verify';
        await saveCase(state);
      });
      Object.assign(state, result);
    }
    state.status = 'done';
    await saveCase(state);
    console.log(
      `Investigation ${caseId} done in ${Math.round((Date.now() - started) / 1000)} s: ${state.evidence.length} evidence, ` +
        `${state.suspects.length} suspects, ${state.hypotheses.length} hypotheses, ${state.rejected.length} rejected, ` +
        `heuristicOnly ${state.heuristicOnly}, verifierRan ${state.verifierRan}`,
    );
  } catch (error) {
    console.error(`Investigation ${caseId} failed: ${reason(error)}`);
    state.status = 'failed';
    state.error = 'The investigation stopped because of an unexpected error. Start it again.';
    await saveCase(state);
  }
}
