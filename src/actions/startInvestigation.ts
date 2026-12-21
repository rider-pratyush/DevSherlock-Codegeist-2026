// Rovo action: start_investigation. Writes only to the app's own storage.
import { startInvestigation } from '../engine/investigate';
import { issueKeyFrom, type ActionPayload } from './context';

export async function handler(payload: ActionPayload) {
  const result = await startInvestigation(issueKeyFrom(payload));
  if (!result.ok) return { status: 'not_started', message: result.message };
  return {
    caseId: result.state.caseId,
    issueKey: result.state.issueKey,
    status: result.state.status,
    message: result.alreadyRunning
      ? 'An investigation of this issue is already running. Use get_case to read its progress.'
      : 'Investigation started. It usually takes a minute or two. Use get_case with this case ID to read the results.',
  };
}
