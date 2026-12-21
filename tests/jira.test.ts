import { describe, expect, it, vi } from 'vitest';

const site = vi.hoisted(() => ({ url: '' }));
vi.mock('@forge/api', () => ({
  route: (parts: TemplateStringsArray, ...values: string[]) => String.raw({ raw: parts }, ...values),
  default: {
    asUser: () => ({
      requestJira: async (path: string) => {
        const issue = { key: 'OPS-1', fields: { summary: 'Pool exhausted' } };
        const body = path.includes('serverInfo') ? { baseUrl: site.url } : path.includes('search') ? { issues: [issue] } : issue;
        return { ok: true, status: 200, json: async () => body };
      },
    }),
  },
}));

import { getIssue, pastIncidents } from '../src/integrations/jira';

describe('Jira links', () => {
  it('always point at the site being served, even when one instance serves two sites', async () => {
    for (const url of ['https://a.test', 'https://b.test']) {
      site.url = url;
      expect((await getIssue('OPS-1'))!.url).toBe(`${url}/browse/OPS-1`);
      expect((await pastIncidents('OPS-5'))[0]!.url).toBe(`${url}/browse/OPS-1`);
    }
  });
});
