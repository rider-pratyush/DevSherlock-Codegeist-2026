// Resolver for the Jira issue panel. The issue key always comes from Jira's context, never from the UI.
import Resolver from '@forge/resolver';
import { summarizeCase } from '../actions/getCase';
import { startInvestigation } from '../engine/investigate';
import { rcaComment } from '../engine/rca';
import { addComment } from '../integrations/jira';
import type { PanelResult, PanelState } from '../panelTypes';
import { audit, claimRcaPost, confirmRcaPost, latestCase, loadCase, rcaPost, releaseRcaPost } from '../store/cases';

interface PanelRequest {
  payload?: { caseId?: string };
  context: { accountId?: string; extension?: { issue?: { key?: string } } };
}

function issueKeyOf(request: PanelRequest): string {
  const key = request.context.extension?.issue?.key;
  if (!key) throw new Error('The panel has no issue');
  return key;
}

async function panelState(issueKey: string): Promise<PanelState> {
  const state = await latestCase(issueKey);
  if (!state) return { issueKey };
  return { issueKey, investigation: { ...summarizeCase(state), evidence: state.evidence, rca: await rcaPost(state.caseId) } };
}

/** The user clicked "Post RCA comment". This is the app's only write to an Atlassian product. */
export async function postRca(request: PanelRequest): Promise<PanelResult> {
  const issueKey = issueKeyOf(request);
  const by = request.context.accountId;
  const state = await loadCase(request.payload?.caseId ?? '');
  if (!by || !state || state.issueKey !== issueKey) return { ok: false, message: 'This investigation is not available. Reload the page.' };
  const body = rcaComment(state);
  if (!body) return { ok: false, message: 'There is no finished root cause to post.' };

  const post = { by, at: new Date().toISOString() };
  if (await rcaPost(state.caseId)) return { ok: false, message: 'The comment for this investigation was already posted.' };
  try {
    await claimRcaPost(state.caseId, post);
  } catch {
    return { ok: false, message: 'The comment is already being posted.' };
  }

  const entry = { action: 'post-rca-comment', by, issueKey, caseId: state.caseId } as const;
  let commentId: string;
  try {
    await audit({ ...entry, outcome: 'approved' });
    commentId = await addComment(issueKey, body);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'unknown error';
    console.error(`Posting the RCA comment failed: ${detail}`);
    await releaseRcaPost(state.caseId);
    await audit({ ...entry, outcome: 'failed', detail });
    return { ok: false, message: 'The comment could not be posted. Check that you can comment on this issue, then try again.' };
  }
  await confirmRcaPost(state.caseId, { ...post, commentId });
  await audit({ ...entry, outcome: 'done', detail: `comment ${commentId}` });
  return { ok: true, state: await panelState(issueKey) };
}

const resolver = new Resolver();

resolver.define('load', async (request) => panelState(issueKeyOf(request as PanelRequest)));

resolver.define('start', async (request): Promise<PanelResult> => {
  const issueKey = issueKeyOf(request as PanelRequest);
  const result = await startInvestigation(issueKey);
  return result.ok ? { ok: true, state: await panelState(issueKey) } : { ok: false, message: result.message };
});

resolver.define('postRca', (request) => postRca(request as PanelRequest));

export const handler = resolver.getDefinitions();
