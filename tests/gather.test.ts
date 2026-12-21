import { createTwoFilesPatch } from 'diff';
import { describe, expect, it } from 'vitest';
import { pages } from '../scripts/seed/data/confluence';
import { issues } from '../scripts/seed/data/jira';
import { baseFiles, changes } from '../scripts/seed/data/repo';
import { parseDiff } from '../src/engine/diff';
import { fingerprint } from '../src/engine/fingerprint';
import { changeEvidence, inWindow, mostSimilar, siteEvidence, type IssueDoc, type SourceDoc } from '../src/engine/gather';
import { EvidenceItemSchema } from '../src/engine/schemas';

const live = issues.find((issue) => issue.key === 'live-checkout-500s')!;
const issue: IssueDoc = { key: 'OPS-5', summary: live.summary, description: live.description, url: 'u', labels: live.labels, components: [] };
const fp = fingerprint(issue);

describe('mostSimilar', () => {
  it('finds the pool incident and leaves out unrelated ones', () => {
    const docs = issues.filter((i) => i.key.startsWith('past-')).map((i): SourceDoc => ({ kind: 'incident', title: i.summary, url: i.key, text: `${i.description}\n${i.comment}` }));
    expect(mostSimilar(issue, fp, docs).map((doc) => doc.url)).toEqual(['past-pool-exhaustion']);
  });
  it('finds both Confluence pages', () => {
    const docs = pages.map((page): SourceDoc => ({ kind: 'runbook', title: page.title, url: page.key, text: page.body.replace(/<[^>]+>/g, ' ') }));
    expect(mostSimilar(issue, fp, docs)).toHaveLength(2);
  });
});

describe('evidence', () => {
  it('numbers site evidence first, then changes, without stack frames in E1', () => {
    const site = siteEvidence(issue, [{ kind: 'incident', title: 't', url: 'u', text: 'x' }]);
    const { items, byChange } = changeEvidence(site, [{ id: 'pr:1', kind: 'pr', title: 'PR', url: 'u', landedAt: '2026-12-21T00:00:00Z', files: [] }]);
    const all = [...site, ...items];
    expect(all.map((item) => item.id)).toEqual(['E1', 'E2', 'E3']);
    expect(byChange).toEqual({ 'pr:1': 'E3' });
    expect(site[0]!.snippet).toContain('waiting=37');
    expect(site[0]!.snippet).not.toContain('HikariPool.java');
    all.forEach((item) => expect(() => EvidenceItemSchema.parse(item)).not.toThrow());
  });
  it('keeps only changes from the window before the incident', () => {
    expect(inWindow('2026-12-21T10:00:00Z', '2026-12-21T12:00:00Z', 72)).toBe(true);
    expect(inWindow('2026-12-21T13:00:00Z', '2026-12-21T12:00:00Z', 72)).toBe(false);
    expect(inWindow('2026-12-10T10:00:00Z', '2026-12-21T12:00:00Z', 72)).toBe(false);
  });
});

describe('parseDiff', () => {
  it('parses the seeded pull request', () => {
    const pool = changes.find((change) => change.key === 'db-pool')!;
    const text = Object.entries(pool.files)
      .map(([path, after]) => `diff --git a/${path} b/${path}\n${createTwoFilesPatch(baseFiles[path] ? `a/${path}` : '/dev/null', `b/${path}`, baseFiles[path] ?? '', after).replace(/^=+\n/, '')}`)
      .join('');
    const files = parseDiff(text);
    expect(files.map((file) => file.path)).toEqual(Object.keys(pool.files));
    for (const file of files) for (const hunk of file.hunks) {
      expect(hunk.lines.filter((line) => !line.startsWith('+'))).toHaveLength(hunk.oldLines);
      expect(hunk.lines.filter((line) => !line.startsWith('-'))).toHaveLength(hunk.newLines);
    }
  });
  it('handles deleted files and removed lines that look like headers', () => {
    const files = parseDiff('diff --git a/x.sql b/x.sql\ndeleted file mode 100644\n--- a/x.sql\n+++ /dev/null\n@@ -1,2 +0,0 @@\n--- drop table\n-select 1;\n\\ No newline at end of file\ndiff --git a/y b/y\n--- a/y\n+++ b/y\n@@ -1 +1 @@\n-a\n+b\n');
    expect(files.map((file) => [file.path, file.hunks[0]!.lines])).toEqual([['x.sql', ['--- drop table', '-select 1;']], ['y', ['-a', '+b']]]);
  });
});
