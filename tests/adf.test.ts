import { expect, it } from 'vitest';
import { issues } from '../scripts/seed/data/jira';
import { fingerprint } from '../src/engine/fingerprint';
import { adfToText, textToAdf } from '../src/integrations/adf';

it('keeps the fingerprint the same after a round trip through Jira rich text', () => {
  const live = issues.find((issue) => issue.key === 'live-checkout-500s')!;
  const description = live.description.replace('{{firstSeen}}', '2026-12-21T12:00:00.000Z');
  const base = { summary: live.summary, labels: live.labels };
  expect(fingerprint({ ...base, description: adfToText(textToAdf(description)) })).toEqual(fingerprint({ ...base, description }));
});

it('turns stack traces into code blocks and URLs into links', () => {
  const doc = textToAdf('See https://example.test/rca\nnow\n\nFoo\n\tat a.B.c(B.java:1)');
  expect(doc.content.map((node) => node.type)).toEqual(['paragraph', 'codeBlock']);
  expect(doc.content[0]!.content![1]!.marks).toEqual([{ type: 'link', attrs: { href: 'https://example.test/rca' } }]);
});

it('handles missing descriptions', () => expect(adfToText(null)).toBe(''));
