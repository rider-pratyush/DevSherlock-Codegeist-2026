// Rovo action + MCP tool: get_case (read-only).
// Spike 1 stub: returns a fixed "not found" shape so the agent/MCP wiring can be tested end to end.
// The real implementation reads case state from the store (phase 2).

interface GetCasePayload {
  caseId?: string;
}

export interface CaseSummary {
  caseId: string;
  status: 'not_found' | 'queued' | 'running' | 'done' | 'failed';
  message: string;
}

export async function handler(payload: GetCasePayload): Promise<CaseSummary> {
  const caseId = (payload?.caseId ?? '').trim();
  return {
    caseId,
    status: 'not_found',
    message: caseId
      ? `No case ${caseId} yet: investigations are not implemented in this build.`
      : 'caseId is required.',
  };
}
