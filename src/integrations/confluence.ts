// Confluence search, as the signed-in user, for runbooks and postmortems.
import api, { route } from '@forge/api';
import type { SourceDoc } from '../engine/gather';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', rsquo: '’', ndash: '–', mdash: '—' };

export function storageToText(html: string): string {
  return html
    .replace(/<\/(?:p|h\d|li|tr|pre)>|<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(\w+);/g, (whole, name: string) => ENTITIES[name] ?? whole)
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

export async function runbookPages(): Promise<SourceDoc[]> {
  const cql = 'type = page AND label in ("runbook", "postmortem") ORDER BY lastmodified DESC';
  const response = await api.asUser().requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=10`);
  if (!response.ok) throw new Error(`Confluence search returned ${response.status}`);
  const found = (await response.json()) as { results: { content?: { id: string } }[] };
  const ids = found.results.flatMap((result) => (result.content ? [result.content.id] : []));
  const pages = await Promise.all(
    ids.map(async (id): Promise<SourceDoc[]> => {
      const page = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=storage`);
      if (!page.ok) return [];
      const data = (await page.json()) as { title: string; createdAt?: string; body: { storage: { value: string } }; _links: { base: string; webui: string } };
      return [{ kind: 'runbook', title: data.title, url: `${data._links.base}${data._links.webui}`, timestamp: data.createdAt, text: storageToText(data.body.storage.value) }];
    }),
  );
  return pages.flat();
}
