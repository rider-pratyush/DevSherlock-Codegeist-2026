// End-to-end run on the seeded incident with Forge, Jira, Confluence, Bitbucket and the LLM faked.
import { structuredPatch } from 'diff';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { issues } from '../scripts/seed/data/jira';
import { baseFiles, changes as seedChanges } from '../scripts/seed/data/repo';

const store = new Map<string, unknown>();
const pushed: { body: { caseId: string } }[] = [];
const mocks = vi.hoisted(() => ({ chat: vi.fn(), getIssue: vi.fn(), canViewIssue: vi.fn(), pastIncidents: vi.fn(), runbookPages: vi.fn(), recentChanges: vi.fn() }));

vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (key: string) => structuredClone(store.get(key)),
    set: async (key: string, value: unknown) => void store.set(key, structuredClone(value)),
    delete: async (key: string) => void store.delete(key),
  },
}));
vi.mock('@forge/events', () => ({ Queue: class { push = async (event: (typeof pushed)[number]) => void pushed.push(event); } }));
vi.mock('@forge/llm', () => ({ chat: mocks.chat }));
vi.mock('../src/integrations/jira', () => ({ ...mocks, ISSUE_KEY: /^[A-Z][A-Z0-9_]+-\d+$/ }));
vi.mock('../src/integrations/confluence', () => ({ runbookPages: mocks.runbookPages }));
vi.mock('../src/integrations/bitbucket', () => ({ recentChanges: mocks.recentChanges }));

import { handler as getCase } from '../src/actions/getCase';
import { handler as start } from '../src/actions/startInvestigation';
import { isActive } from '../src/engine/investigate';
import { handler as consume } from '../src/queue/investigate';

const live = issues.find((issue) => issue.key === 'live-checkout-500s')!;
const reply = (value: unknown) => ({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(value) } }] });
const runQueue = () => consume(pushed.shift() as never);

beforeEach(() => {
  store.clear();
  pushed.length = 0;
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.getIssue.mockResolvedValue({ key: 'OPS-5', summary: live.summary, description: live.description.replace('{{firstSeen}}', '2026-12-21T17:00:00Z'), url: 'https://s/browse/OPS-5', labels: live.labels, components: [] });
  mocks.canViewIssue.mockResolvedValue(true);
  mocks.pastIncidents.mockResolvedValue([]);
  mocks.runbookPages.mockResolvedValue([]);
  mocks.recentChanges.mockResolvedValue({
    warnings: [],
    changes: seedChanges.map((change, i) => ({
      id: `pr:payments-service:${i + 1}`, kind: 'pr', title: `PR #${i + 1}`, url: `https://b/${i + 1}`, landedAt: `2026-12-21T16:18:2${i}Z`, service: 'payments-service',
      files: Object.entries(change.files).map(([path, after]) => ({ path, hunks: structuredPatch(path, path, baseFiles[path] ?? '', after).hunks })),
    })),
  });
});

describe('investigation', () => {
  it('goes from start to verified results', async () => {
    const started = await start({ issueKey: 'ops-5' });
    expect(started.status).toBe('queued');
    expect(await getCase({ issueKey: 'OPS-5' })).toMatchObject({ status: 'queued' });

    mocks.chat
      .mockResolvedValueOnce(reply({ hypotheses: [{ title: 'Leak', suspectId: 'pr:payments-service:1', confidence: 0.9, claims: [{ text: 'Leaks', evidence: ['E2'] }, { text: 'Invented', evidence: ['E42'] }] }] }))
      .mockResolvedValueOnce(reply({ verdicts: [{ claim: 0, supported: true, reason: 'ok' }] }));
    await runQueue();

    for (const payload of [{ caseId: started.caseId }, { caseId: 'OPS-5' }, { context: { jira: { issueKey: 'OPS-5' } } }]) {
      expect(await getCase(payload)).toMatchObject({
        status: 'done', notes: [],
        hypotheses: [{ title: 'Leak', suspectChange: { url: 'https://b/1' }, claims: [{ evidence: [{ id: 'E2', url: 'https://b/1' }] }] }],
        rejectedClaims: [{ text: 'Invented' }],
        rankedChanges: [{ title: 'PR #1' }, {}, {}],
      });
    }
  });

  it('does not run twice, for a second start or a repeated event', async () => {
    const first = await start({ issueKey: 'OPS-5' });
    expect((await start({ issueKey: 'OPS-5' })).caseId).toBe(first.caseId);
    const event = pushed[0]!;
    mocks.chat.mockRejectedValue(new Error('down'));
    await runQueue();
    const calls = mocks.chat.mock.calls.length;
    await consume(event as never);
    expect(mocks.chat.mock.calls.length).toBe(calls);
  });

  it('reports missing sources and falls back to heuristics', async () => {
    mocks.runbookPages.mockRejectedValue(new Error('403'));
    mocks.chat.mockRejectedValue(new Error('down'));
    await start({ issueKey: 'OPS-5' });
    await runQueue();
    const result = await getCase({ issueKey: 'OPS-5' });
    expect(result).toMatchObject({ status: 'done', hypotheses: [{ suspectChange: { title: 'PR #1' } }, {}, {}] });
    expect(JSON.stringify(result)).toContain('Confluence pages could not be read');
    expect(JSON.stringify(result)).toContain('heuristics alone');
  });

  it('blames nothing when there are no changes', async () => {
    mocks.recentChanges.mockResolvedValue({ changes: [], warnings: [] });
    await start({ issueKey: 'OPS-5' });
    await runQueue();
    expect(await getCase({ issueKey: 'OPS-5' })).toMatchObject({ status: 'done', hypotheses: [] });
    expect(mocks.chat).not.toHaveBeenCalled();
  });

  it('hides cases from people who cannot see the issue', async () => {
    const { caseId } = await start({ issueKey: 'OPS-5' });
    mocks.canViewIssue.mockResolvedValue(false);
    expect(await getCase({ caseId })).toMatchObject({ status: 'not_found' });
  });

  it('treats a run that went quiet as finished', () => {
    const updatedAt = '2026-12-21T12:00:00Z';
    expect(isActive({ status: 'running', updatedAt }, Date.parse(updatedAt) + 60_000)).toBe(true);
    expect(isActive({ status: 'running', updatedAt }, Date.parse(updatedAt) + 12 * 60_000)).toBe(false);
  });
});
