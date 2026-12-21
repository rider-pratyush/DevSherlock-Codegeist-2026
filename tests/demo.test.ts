import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
const site = vi.hoisted(() => ({ handle: (_method: string, _path: string, _body: any): { status: number; body?: unknown } => ({ status: 500 }) }));
vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (key: string) => structuredClone(store.get(key)),
    set: async (key: string, value: unknown, options?: { keyPolicy?: string }) => {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && store.has(key)) throw new Error('exists');
      store.set(key, structuredClone(value));
    },
    delete: async (key: string) => void store.delete(key),
  },
}));
vi.mock('@forge/api', () => {
  const request = async (path: string, init: { method?: string; body?: string } = {}) => {
    const { status, body } = site.handle(init.method ?? 'GET', path, init.body && JSON.parse(init.body));
    return { ok: status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) };
  };
  return {
    NeedsAuthenticationError: class extends Error {},
    route: (parts: TemplateStringsArray, ...values: string[]) => String.raw({ raw: parts }, ...values),
    default: { asUser: () => ({ requestJira: request, requestConfluence: request }) },
  };
});

import { DEMO_FIRST_SEEN } from '../src/demo/data/jira';
import { DemoError, loadNext, STEPS } from '../src/demo/load';
import { inWindow } from '../src/engine/gather';
import { WINDOW_HOURS } from '../src/engine/score';

interface Issue { key: string; summary: string; text: string; done: boolean; comments: string[] }
let projects: Map<string, string>;
let spaces: Map<string, string>;
let issues: Issue[];
let pages: { id: string; title: string; labels: string[] }[];
let writes: string[];
let confluence: boolean;
let failOnce: string | undefined;

beforeEach(() => {
  store.clear();
  projects = new Map([['WEB', 'Website']]);
  spaces = new Map();
  [issues, pages, writes, confluence, failOnce] = [[], [], [], true, undefined];
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  site.handle = (method, path, body) => {
    if (method === 'POST') writes.push(path);
    const issueKey = /\/issue\/([^/?]+)/.exec(path)?.[1];
    const issue = issues.find((candidate) => candidate.key === issueKey);
    const respond = () => {
      if (path.startsWith('/wiki') && !confluence) return { status: 403 };
      if (path === '/rest/api/3/project') return projects.has(body.key) ? { status: 400 } : (projects.set(body.key, body.name), { status: 201, body: {} });
      if (path.startsWith('/rest/api/3/project/')) {
        const name = projects.get(path.split('/').pop()!);
        return name ? { status: 200, body: { name, issueTypes: [{ name: 'Task' }, { name: 'Bug' }] } } : { status: 404 };
      }
      if (path.includes('/search/jql')) return { status: 200, body: { issues: issues.map(({ key, summary }) => ({ key, fields: { summary } })) } };
      if (path.endsWith('serverInfo')) return { status: 200, body: { baseUrl: 'https://judge.test' } };
      if (path === '/rest/api/3/issue') {
        const key = `${body.fields.project.key}-${issues.length + 1}`;
        issues.push({ key, summary: body.fields.summary, text: JSON.stringify(body.fields.description), done: false, comments: [] });
        return { status: 201, body: { key } };
      }
      if (path.endsWith('/comment')) return issue!.comments.push(JSON.stringify(body)), { status: 201, body: {} };
      if (path.endsWith('/transitions') && method === 'POST') return (issue!.done = true), { status: 204 };
      if (path.endsWith('/transitions')) return { status: 200, body: { transitions: [{ id: '1', to: { statusCategory: { key: 'new' } } }, { id: '3', to: { statusCategory: { key: 'done' } } }] } };
      if (issue) return { status: 200, body: { fields: { status: { statusCategory: { key: issue.done ? 'done' : 'new' } }, comment: { total: issue.comments.length } } } };
      if (path === '/wiki/rest/api/space') return spaces.has(body.key) ? { status: 409 } : (spaces.set(body.key, body.name), { status: 200, body: { id: 7 } });
      if (path === '/wiki/api/v2/pages') return pages.push({ id: `${pages.length + 1}`, title: body.title, labels: [] }), { status: 200, body: { id: `${pages.length}` } };
      if (path.endsWith('/label')) return pages.find((page) => path.includes(`/content/${page.id}/`))!.labels.push(...body.map((label: { name: string }) => label.name)), { status: 200, body: {} };
      return { status: 500 };
    };
    const result = respond();
    // The site did the work, but the answer got lost.
    if (method === 'POST' && failOnce && path === failOnce) return (failOnce = undefined), { status: 502 };
    return result;
  };
});

async function load() {
  let status = await loadNext('admin-1', true);
  while (status.next) status = await loadNext('admin-1', false);
  return status;
}

describe('Load demo data', () => {
  it('creates the whole demo and links to the live incident', async () => {
    const status = await load();
    expect(status).toMatchObject({ projectKey: 'OPS', liveIssueKey: 'OPS-5', liveIssueUrl: 'https://judge.test/browse/OPS-5', done: STEPS.length });
    expect(issues.map((issue) => issue.done)).toEqual([true, true, true, true, false]);
    expect(pages.map((page) => page.labels[0])).toEqual(['postmortem', 'runbook']);
    expect(issues[0]!.comments[0]).toContain('https://judge.test/wiki/spaces/OPS/pages/1');
    expect(issues.map((issue) => issue.text + issue.comments).join()).not.toContain('{{');
  });

  it('creates nothing when it runs again', async () => {
    await load();
    const before = writes.length;
    await load();
    expect(writes).toHaveLength(before);
  });

  it('leaves an existing OPS project and space alone', async () => {
    projects.set('OPS', 'Operations');
    spaces.set('OPS', 'Operations');
    expect((await load()).liveIssueKey).toBe('DSDEMO-5');
    expect(projects.get('OPS')).toBe('Operations');
    expect(issues.every((issue) => issue.key.startsWith('DSDEMO-'))).toBe(true);
    expect([...spaces.keys()]).toEqual(['OPS', 'DSDEMO']);
  });

  it.each(['/rest/api/3/project', '/rest/api/3/issue'])('continues without duplicates when the answer to %s is lost', async (path) => {
    failOnce = path;
    await expect(load()).rejects.toThrow('502');
    await load();
    expect([...projects.keys()]).toEqual(['WEB', 'OPS']);
    expect(issues).toHaveLength(5);
  });

  it('works without Confluence and adds it later', async () => {
    confluence = false;
    expect(await load()).toMatchObject({ noConfluence: true, liveIssueKey: 'OPS-5' });
    expect(issues[0]!.comments[0]).not.toContain('RCA');
    confluence = true;
    expect((await load()).noConfluence).toBe(false);
    expect(pages).toHaveLength(2);
    expect(issues).toHaveLength(5);
  });

  it('starts over when the demo project was deleted', async () => {
    await load();
    projects.delete('OPS');
    issues = [];
    expect((await load()).liveIssueKey).toBe('OPS-5');
  });

  it('refuses a second load at the same time', async () => {
    const results = await Promise.allSettled([loadNext('admin-1', true), loadNext('admin-1', true)]);
    expect(results.filter((result) => result.status === 'rejected').map((result) => (result as PromiseRejectedResult).reason)).toEqual([expect.any(DemoError)]);
    expect(writes).toEqual(['/rest/api/3/project']);
  });

  it('audits the click and every step', async () => {
    await load();
    const audits = [...store].filter(([key]) => key.startsWith('audit:')).map(([, value]) => value as { by: string; outcome: string });
    expect(audits.filter((entry) => entry.outcome === 'approved')).toHaveLength(1);
    expect(audits.every((entry) => entry.by === 'admin-1')).toBe(true);
  });

  it('dates the incident so that the real pull requests are always suspects', () => {
    // Merge time of the last demo pull request in pratyush-devsherlock/payments-service.
    expect(inWindow('2026-12-21T16:18:45.445Z', DEMO_FIRST_SEEN, WINDOW_HOURS)).toBe(true);
    expect(inWindow('2026-12-21T16:18:28.368Z', DEMO_FIRST_SEEN, WINDOW_HOURS)).toBe(true);
  });
});
