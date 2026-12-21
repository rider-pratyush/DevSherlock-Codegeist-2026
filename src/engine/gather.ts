// Step 2: choose evidence and give each item an ID. No LLM, no network.
import type { ChangeCandidate, EvidenceItem, EvidenceKindSchema, Fingerprint } from './schemas';
import type { z } from 'zod';

export interface SourceDoc {
  kind: Extract<z.infer<typeof EvidenceKindSchema>, 'incident' | 'runbook'>;
  title: string;
  url: string;
  text: string;
  timestamp?: string;
}

export interface IssueDoc {
  key: string;
  summary: string;
  description: string;
  url: string;
  labels: string[];
  components: string[];
  createdAt?: string;
}

const STOP_WORDS = new Set(
  ('about after again against all also and any are because been before being but can could did does each every first for from had has have how ' +
    'http https into its java javax lang more most not now off once one only org com other our out over own per post request requests returned returning ' +
    'same seen see service services share should some still than that the their them then there these they this those through time to too until use used ' +
    'using very was were what when where which while who why will with would you your utc failed failing fails error errors exception incident impact').split(' '),
);

/** Distinct meaningful words. Splits camelCase, so HikariPool matches "pool". */
export function terms(text: string): Set<string> {
  const words = text.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z][a-z0-9]{2,}/g) ?? [];
  return new Set(words.map((word) => word.replace(/(?<=[a-z]{3})s$/, '')).filter((word) => !STOP_WORDS.has(word)));
}

const withoutStack = (text: string) => text.split('\n').filter((line) => !/^\s*at\s+\S+\(/.test(line)).join('\n');

const MIN_SIMILARITY = 0.25;

/** Share of the incident's words that a document also uses. */
export function similarity(incident: Set<string>, text: string): number {
  if (incident.size === 0) return 0;
  const doc = terms(text);
  return [...incident].filter((term) => doc.has(term)).length / incident.size;
}

export function mostSimilar(issue: IssueDoc, fp: Fingerprint, docs: SourceDoc[], limit = 3): SourceDoc[] {
  const incident = terms([issue.summary, fp.message, fp.service].filter(Boolean).join(' '));
  return docs
    .map((doc) => ({ doc, score: similarity(incident, `${doc.title} ${doc.text}`) }))
    .filter(({ score }) => score >= MIN_SIMILARITY)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ doc }) => doc);
}

const clip = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit).trimEnd()}…` : text);

/** E1 is always the incident itself. */
export function siteEvidence(issue: IssueDoc, docs: SourceDoc[]): EvidenceItem[] {
  return [
    {
      id: 'E1', kind: 'issue', title: `${issue.key}: ${issue.summary}`, url: issue.url,
      snippet: clip(withoutStack(issue.description).trim(), 1500), timestamp: issue.createdAt,
    },
    ...docs.map((doc, index): EvidenceItem => ({
      id: `E${index + 2}`, kind: doc.kind, title: doc.title, url: doc.url, snippet: clip(doc.text, 1800), timestamp: doc.timestamp,
    })),
  ];
}

export function changeEvidence(existing: EvidenceItem[], changes: ChangeCandidate[]): { items: EvidenceItem[]; byChange: Record<string, string> } {
  const next = Math.max(0, ...existing.map((item) => Number(item.id.slice(1)))) + 1;
  const items = changes.map((change, index): EvidenceItem => ({
    id: `E${next + index}`, kind: 'change', title: change.title, url: change.url, timestamp: change.landedAt,
    snippet: `Merged ${change.landedAt}${change.author ? ` by ${change.author}` : ''}. Files: ${change.files.map((file) => file.path).join(', ') || 'unknown'}`,
  }));
  return { items, byChange: Object.fromEntries(changes.map((change, index) => [change.id, items[index]!.id])) };
}

/** Changes from the window before the incident. Later ones can't have caused it. */
export function inWindow(landedAt: string, firstSeen: string, hours: number): boolean {
  const gap = Date.parse(firstSeen) - Date.parse(landedAt);
  return gap >= 0 && gap <= hours * 3_600_000;
}
