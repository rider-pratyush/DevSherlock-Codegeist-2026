import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CaseStateSchema } from '../src/engine/schemas';

const store = new Map<string, unknown>();
const addComment = vi.hoisted(() => vi.fn());
vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (key: string) => store.get(key),
    set: async (key: string, value: unknown, options?: { keyPolicy?: string }) => {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && store.has(key)) throw new Error('exists');
      store.set(key, value);
    },
    delete: async (key: string) => void store.delete(key),
  },
}));
vi.mock('@forge/events', () => ({ Queue: class {} }));
vi.mock('@forge/llm', () => ({ chat: vi.fn() }));
vi.mock('../src/integrations/jira', () => ({ addComment, ISSUE_KEY: /./ }));
vi.mock('../src/integrations/confluence', () => ({}));
vi.mock('../src/integrations/bitbucket', () => ({}));

import { rcaComment } from '../src/engine/rca';
import { postRca } from '../src/resolvers/panel';

const state = CaseStateSchema.parse({
  caseId: 'OPS-5-abc', issueKey: 'OPS-5', status: 'done', createdAt: 'x', updatedAt: 'x', verifierRan: true,
  evidence: [{ id: 'E2', kind: 'change', title: 'PR #1', url: 'https://b/1', snippet: '' }],
  changeEvidence: { p1: 'E2' },
  hypotheses: [{ title: 'Leak', suspectId: 'p1', confidence: 0.9, claims: [{ text: 'It leaks', evidence: ['E2'] }], fix: { summary: 'Close it', patch: '+close' } }],
});
const request = (issue = 'OPS-5', caseId = 'OPS-5-abc') => ({ payload: { caseId }, context: { accountId: 'user-1', extension: { issue: { key: issue } } } });
const audits = () => [...store].filter(([key]) => key.startsWith('audit:')).map(([, value]) => (value as { outcome: string; by: string }));

beforeEach(() => {
  store.clear();
  store.set('case:OPS-5-abc', state).set('case:OPS-6-abc', { ...state, caseId: 'OPS-6-abc', issueKey: 'OPS-6' }).set('latest:OPS-5', 'OPS-5-abc');
  addComment.mockReset().mockResolvedValue('100');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('rcaComment', () => {
  it('links every claim to its evidence and includes the patch', () => {
    const json = JSON.stringify(rcaComment(state));
    expect(json).toContain('"href":"https://b/1"');
    expect(json).toContain('+close');
  });
  it('says when the verifier did not run', () => expect(JSON.stringify(rcaComment({ ...state, verifierRan: false }))).toContain('did not run'));
  it('is empty until there is a result', () => expect(rcaComment({ ...state, hypotheses: [] })).toBeUndefined());
});

describe('postRca', () => {
  it('posts once and records who approved it', async () => {
    const results = await Promise.all([postRca(request()), postRca(request())]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect((await postRca(request())).ok).toBe(false);
    expect(addComment).toHaveBeenCalledTimes(1);
    expect(audits().map((entry) => [entry.outcome, entry.by])).toEqual([['approved', 'user-1'], ['done', 'user-1']]);
  });
  it('can be retried after a failure, which is audited', async () => {
    addComment.mockRejectedValueOnce(new Error('403'));
    expect((await postRca(request())).ok).toBe(false);
    expect(audits().at(-1)!.outcome).toBe('failed');
    expect((await postRca(request())).ok).toBe(true);
  });
  it('refuses a case from another issue', async () => {
    expect((await postRca(request('OPS-5', 'OPS-6-abc'))).ok).toBe(false);
    expect(addComment).not.toHaveBeenCalled();
  });
});
