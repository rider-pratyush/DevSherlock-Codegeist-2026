/** Rovo adds the page the user is viewing to an action's payload. */
export interface ActionPayload {
  issueKey?: string;
  caseId?: string;
  context?: { jira?: { issueKey?: string | number } };
}

export function issueKeyFrom(payload: ActionPayload): string {
  return String(payload?.issueKey || payload?.context?.jira?.issueKey || '').trim().toUpperCase();
}
