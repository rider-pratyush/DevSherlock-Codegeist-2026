// Case state and the write audit log, kept per installation in Forge KVS.
import { kvs } from '@forge/kvs';
import { CaseStateSchema, type CaseState } from '../engine/schemas';

const caseKey = (caseId: string) => `case:${caseId}`;
const latestKey = (issueKey: string) => `latest:${issueKey}`;
const rcaKey = (caseId: string) => `rca:${caseId}`;

export const CASE_ID = /^[A-Z][A-Z0-9_]+-\d+-[a-z0-9]+$/;

export async function createCase(state: CaseState): Promise<void> {
  await saveCase(state);
  await kvs.set(latestKey(state.issueKey), state.caseId);
}

export async function saveCase(state: CaseState): Promise<void> {
  state.updatedAt = new Date().toISOString();
  // JSON round trip drops undefined fields.
  await kvs.set(caseKey(state.caseId), JSON.parse(JSON.stringify(state)));
}

export async function loadCase(caseId: string): Promise<CaseState | undefined> {
  if (!CASE_ID.test(caseId)) return undefined;
  const stored = await kvs.get(caseKey(caseId));
  return stored ? CaseStateSchema.parse(stored) : undefined;
}

export async function latestCase(issueKey: string): Promise<CaseState | undefined> {
  const caseId = await kvs.get<string>(latestKey(issueKey));
  return caseId ? loadCase(caseId) : undefined;
}

export interface RcaPost {
  by: string;
  at: string;
  commentId?: string;
}

export const rcaPost = (caseId: string) => kvs.get<RcaPost>(rcaKey(caseId));

/** Claims the one RCA comment allowed per case. Throws if it was already claimed. */
export const claimRcaPost = (caseId: string, post: RcaPost) => kvs.set(rcaKey(caseId), post, { keyPolicy: 'FAIL_IF_EXISTS' });
export const confirmRcaPost = (caseId: string, post: RcaPost) => kvs.set(rcaKey(caseId), post);
export const releaseRcaPost = (caseId: string) => kvs.delete(rcaKey(caseId));

export interface AuditEntry {
  action: 'post-rca-comment' | 'load-demo-data';
  outcome: 'approved' | 'done' | 'failed';
  by: string;
  issueKey?: string;
  caseId?: string;
  detail?: string;
}

/** Who, what and when for every write to Atlassian products. */
export async function audit(entry: AuditEntry): Promise<void> {
  const at = new Date().toISOString();
  await kvs.set(`audit:${at}:${entry.caseId ?? entry.action}:${entry.outcome}`, JSON.parse(JSON.stringify({ ...entry, at })));
}
