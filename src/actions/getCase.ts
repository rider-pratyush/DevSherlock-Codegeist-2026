// Rovo action and MCP tool: get_case (read-only).
import { isActive } from '../engine/investigate';
import type { CaseState } from '../engine/schemas';
import { canViewIssue, ISSUE_KEY } from '../integrations/jira';
import { latestCase, loadCase } from '../store/cases';
import { issueKeyFrom, type ActionPayload } from './context';

const NOT_FOUND = { status: 'not_found', message: 'No investigation found, or you do not have access to its issue. Use start_investigation to start one.' };

export function summarizeCase(state: CaseState) {
  const evidence = new Map(state.evidence.map((item) => [item.id, item]));
  const cite = (id: string) => ({ id, title: evidence.get(id)?.title, url: evidence.get(id)?.url });
  const stalled = (state.status === 'queued' || state.status === 'running') && !isActive(state);
  const notes = [...state.warnings];
  if (state.heuristicOnly) notes.push('The AI ranking was unavailable. These results come from heuristics alone.');
  else if (state.hypotheses.length > 0 && !state.verifierRan) notes.push('The AI verifier did not run. Only the evidence IDs were checked.');
  return {
    caseId: state.caseId,
    issueKey: state.issueKey,
    status: stalled ? 'failed' : state.status,
    step: state.status === 'running' ? state.step : undefined,
    error: stalled ? 'The investigation stopped responding. Start it again.' : state.error,
    notes,
    hypotheses: state.hypotheses.map((hypothesis) => ({
      title: hypothesis.title,
      confidence: hypothesis.confidence,
      suspectChange: cite(state.changeEvidence[hypothesis.suspectId] ?? ''),
      claims: hypothesis.claims.map((claim) => ({ text: claim.text, evidence: claim.evidence.map(cite) })),
      suggestedFix: hypothesis.fix,
    })),
    rejectedClaims: state.rejected.map(({ text, reason }) => ({ text, reason })),
    rankedChanges: state.suspects.slice(0, 5).map((suspect) => ({ ...cite(state.changeEvidence[suspect.candidateId] ?? ''), score: suspect.score, reasons: suspect.reasons })),
  };
}

export async function handler(payload: ActionPayload) {
  const caseId = (payload?.caseId ?? '').trim().replace(/^.*(?=-)/, (prefix) => prefix.toUpperCase());
  const issueKey = issueKeyFrom(payload);
  // People often give the issue key where the case ID goes.
  const lookup = ISSUE_KEY.test(caseId.toUpperCase()) ? caseId.toUpperCase() : caseId ? undefined : issueKey;
  if (!caseId && !issueKey) return { status: 'not_found', message: 'Give a case ID or a Jira issue key.' };
  const state = lookup ? (ISSUE_KEY.test(lookup) ? await latestCase(lookup) : undefined) : await loadCase(caseId);
  if (!state || !(await canViewIssue(state.issueKey))) return NOT_FOUND;
  return summarizeCase(state);
}
