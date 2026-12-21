// Runs the no-LLM engine steps on the demo data, so a content edit can't quietly break the demo.
import { structuredPatch } from 'diff';
import { describe, expect, it } from 'vitest';
import { baseFiles, changes, mergedFiles, rootCauseChange } from '../scripts/seed/data/repo';
import { issues, service } from '../scripts/seed/data/jira';
import { pages } from '../scripts/seed/data/confluence';
import { render } from '../scripts/seed/data/render';
import { fingerprint } from '../src/engine/fingerprint';
import { scoreCandidates } from '../src/engine/score';
import type { ChangeCandidate } from '../src/engine/schemas';

const FIRST_SEEN = '2026-12-21T12:00:00.000Z';
const live = issues.find((issue) => issue.key === 'live-checkout-500s')!;
const fp = fingerprint({ summary: live.summary, description: render(live.description, { firstSeen: FIRST_SEEN }), labels: live.labels });

const candidates: ChangeCandidate[] = changes.map((change, index) => ({
  id: change.key,
  kind: 'pr',
  title: change.title,
  url: `https://example.test/${change.key}`,
  // The decoys land closer to the incident than the real cause.
  landedAt: new Date(Date.parse(FIRST_SEEN) - (changes.length - index) * 10 * 60_000).toISOString(),
  service,
  files: Object.entries(change.files).map(([path, after]) => ({
    path,
    hunks: structuredPatch(path, path, baseFiles[path] ?? '', after).hunks,
  })),
}));

describe('demo seed data', () => {
  it('gives a complete fingerprint for the live incident', () => {
    expect(fp.exceptionClasses).toEqual(['java.sql.SQLTransientConnectionException']);
    expect(fp.service).toBe('payments-service');
    expect(fp.firstSeen).toBe(FIRST_SEEN);
    expect(fp.endpoints).toEqual([{ method: 'POST', path: '/api/checkout' }]);
  });

  it('points every in-app stack frame at a real file and line', () => {
    const inApp = fp.frames.filter((frame) => frame.inApp);
    expect(inApp).toHaveLength(4);
    for (const frame of inApp) {
      const path = Object.keys(mergedFiles).find((candidate) => candidate.endsWith(frame.pathHint));
      expect(path, frame.raw).toBeDefined();
      expect(mergedFiles[path!]!.split('\n')[frame.line - 1]).toMatch(/getConnection|acquire|saveOrder|placeOrder/);
    }
  });

  it('ranks the root-cause change first, well ahead of the decoys', () => {
    const ranked = scoreCandidates(fp, candidates);
    expect(ranked[0]!.candidateId).toBe(rootCauseChange);
    expect(ranked[0]!.score - ranked[1]!.score).toBeGreaterThan(0.3);
  });

  it('renders every placeholder', () => {
    const values = { changeKey: 'OPS-42', firstSeen: FIRST_SEEN, occurredAt: FIRST_SEEN, postmortemUrl: 'https://example.test/rca', pastIncidentKey: 'OPS-1' };
    const texts = [
      ...changes.flatMap((change) => [change.title, change.description, change.commitMessage]),
      ...issues.flatMap((issue) => [issue.summary, issue.description, issue.comment ?? '']),
      ...pages.flatMap((page) => [page.title, page.body]),
    ];
    texts.forEach((text) => expect(render(text, values)).not.toContain('{{'));
    expect(() => render('{{missing}}', values)).toThrow('missing');
  });
});
