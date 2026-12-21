// Seeds the demo site: OPS Jira project, OPS Confluence space and the payments-service repo.
//
//   npm run seed                          dry run: lists what would be created, changes nothing
//   npm run seed -- --apply --skip-live   history, pages, repo and pull requests
//   npm run seed -- --apply               also creates the live incident; run it some minutes later
//
// Jira and Confluence: SEED_SITE, SEED_EMAIL, SEED_API_TOKEN.
// Bitbucket, which can be another account: SEED_BITBUCKET_WORKSPACE, SEED_BITBUCKET_EMAIL,
// SEED_BITBUCKET_TOKEN, and SEED_BITBUCKET_REPO (default payments-service).
//
// Safe to run again: items that already exist are reused. It stops if an OPS project or space
// exists that this script didn't create, and never edits or deletes anything else.
import { textToAdf } from '../../src/integrations/adf';
import { createClient, type Client } from './http';
import { pages, space } from '../../src/demo/data/confluence';
import { issues, project, type SeedIssue } from '../../src/demo/data/jira';
import { render } from '../../src/demo/data/render';
import { baseFiles, changes, type SeedChange } from '../../src/demo/data/repo';

const apply = process.argv.includes('--apply');
const skipLive = process.argv.includes('--skip-live');

function env(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Set the ${name} environment variable first`);
  return value;
}

const log = (message: string) => console.log(message);

// ---------- Jira ----------

interface JiraIssue {
  key: string;
  fields: { summary: string; status: { statusCategory: { key: string } }; comment?: { total: number } };
}

async function ensureProject(jira: Client): Promise<void> {
  const existing = await jira.find<{ name: string }>(`/rest/api/3/project/${project.key}`);
  if (existing) {
    if (existing.name !== project.name) throw new Error(`Project ${project.key} already exists as "${existing.name}". Not touching it.`);
    log(`= Jira project ${project.key}`);
    return;
  }
  const me = await jira.get<{ accountId: string }>('/rest/api/3/myself');
  await jira.post('/rest/api/3/project', {
    key: project.key,
    name: project.name,
    projectTypeKey: 'software',
    projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic',
    leadAccountId: me.accountId,
    description: 'DevSherlock demo data. Tessera Pay is a fictional company.',
  });
  log(`+ Jira project ${project.key}`);
}

async function existingIssues(jira: Client): Promise<Map<string, JiraIssue>> {
  const jql = encodeURIComponent(`project = ${project.key} ORDER BY created ASC`);
  const result = await jira.get<{ issues: JiraIssue[] }>(`/rest/api/3/search/jql?jql=${jql}&fields=summary,status,comment&maxResults=100`);
  return new Map(result.issues.map((issue) => [issue.fields.summary, issue]));
}

async function ensureIssue(jira: Client, known: Map<string, JiraIssue>, issue: SeedIssue, values: Record<string, string>): Promise<string> {
  const found = known.get(issue.summary);
  if (found) {
    log(`= ${found.key} ${issue.summary}`);
    return found.key;
  }
  const { issueTypes } = await jira.get<{ issueTypes: { name: string }[] }>(`/rest/api/3/project/${project.key}`);
  const type = issueTypes.some((candidate) => candidate.name === issue.issueType) ? issue.issueType : 'Task';
  const created = await jira.post<{ key: string }>('/rest/api/3/issue', {
    fields: {
      project: { key: project.key },
      issuetype: { name: type },
      summary: issue.summary,
      labels: issue.labels,
      description: textToAdf(render(issue.description, values)),
    },
  });
  log(`+ ${created.key} ${issue.summary}`);
  return created.key;
}

async function resolveIssue(jira: Client, key: string, comment?: string): Promise<void> {
  const issue = await jira.get<JiraIssue>(`/rest/api/3/issue/${key}?fields=summary,status,comment`);
  if (comment && !issue.fields.comment?.total) await jira.post(`/rest/api/3/issue/${key}/comment`, { body: textToAdf(comment) });
  if (issue.fields.status.statusCategory.key === 'done') return;
  const { transitions } = await jira.get<{ transitions: { id: string; to: { statusCategory: { key: string } } }[] }>(`/rest/api/3/issue/${key}/transitions`);
  const done = transitions.find((transition) => transition.to.statusCategory.key === 'done');
  if (!done) throw new Error(`${key} has no transition to a done status`);
  await jira.post(`/rest/api/3/issue/${key}/transitions`, { transition: { id: done.id } });
  log(`  ${key} resolved`);
}

// ---------- Confluence ----------

async function ensureSpace(wiki: Client): Promise<string> {
  const lookup = async () => (await wiki.get<{ results: { id: string; name: string }[] }>(`/wiki/api/v2/spaces?keys=${space.key}`)).results[0];
  const existing = await lookup();
  if (existing) {
    if (existing.name !== space.name) throw new Error(`Space ${space.key} already exists as "${existing.name}". Not touching it.`);
    log(`= Confluence space ${space.key}`);
    return existing.id;
  }
  const created = await wiki.post<{ id: number | string }>('/wiki/rest/api/space', { key: space.key, name: space.name });
  log(`+ Confluence space ${space.key}`);
  return String(created.id);
}

async function ensurePage(wiki: Client, site: string, spaceId: string, page: (typeof pages)[number], values: Record<string, string>): Promise<string> {
  const query = new URLSearchParams({ 'space-id': spaceId, title: page.title });
  let id = (await wiki.get<{ results: { id: string }[] }>(`/wiki/api/v2/pages?${query}`)).results[0]?.id;
  if (id) log(`= Page ${page.title}`);
  else {
    id = (await wiki.post<{ id: string }>('/wiki/api/v2/pages', {
      spaceId, status: 'current', title: page.title, body: { representation: 'storage', value: render(page.body, values) },
    })).id;
    log(`+ Page ${page.title}`);
  }
  await wiki.post(`/wiki/rest/api/content/${id}/label`, page.labels.map((name) => ({ prefix: 'global', name })));
  return `${site}/wiki/spaces/${space.key}/pages/${id}`;
}

// ---------- Bitbucket ----------

interface PullRequest {
  id: number;
  title: string;
  state: string;
}

async function seedRepo(bitbucket: Client, repo: string, values: Record<string, string>): Promise<void> {
  const commit = (files: Record<string, string>, message: string, branch: string) => {
    const form = new URLSearchParams({ message, branch });
    for (const [path, content] of Object.entries(files)) form.set(`/${path}`, content);
    return bitbucket.postForm(`${repo}/src`, form);
  };

  const info = await bitbucket.get<{ mainbranch?: { name: string } | null }>(repo);
  const hasMain = info.mainbranch && (await bitbucket.find(`${repo}/refs/branches/${info.mainbranch.name}`));
  const main = info.mainbranch?.name ?? 'main';
  const root = hasMain ? (await bitbucket.get<{ values: { path: string }[] }>(`${repo}/src/${main}/?pagelen=100`)).values.map((entry) => entry.path) : [];
  if (root.includes('src')) log(`= Repo branch ${main}`);
  // Bitbucket can create a new repo with these two starter files.
  else if (root.every((path) => ['.gitignore', 'README.md'].includes(path))) {
    await commit(baseFiles, 'Add payments-service', main);
    log(`+ Repo branch ${main}`);
  } else throw new Error('The repo has files this script did not create. Use an empty repo.');

  const existing = await bitbucket.get<{ values: PullRequest[] }>(`${repo}/pullrequests?state=OPEN&state=MERGED&pagelen=50`);
  for (const change of changes) await ensureMergedPr(change);

  async function ensureMergedPr(change: SeedChange): Promise<void> {
    const title = render(change.title, values);
    let pr = existing.values.find((candidate) => candidate.title === title);
    if (pr?.state === 'MERGED') return log(`= PR #${pr.id} ${title}`);
    if (!pr) {
      if (!(await bitbucket.find(`${repo}/refs/branches/${change.branch}`))) await commit(change.files, render(change.commitMessage, values), change.branch);
      pr = await bitbucket.post<PullRequest>(`${repo}/pullrequests`, {
        title,
        description: change.description,
        source: { branch: { name: change.branch } },
        destination: { branch: { name: main } },
      });
    }
    await bitbucket.post(`${repo}/pullrequests/${pr.id}/merge`, { type: 'pullrequest', merge_strategy: 'merge_commit' });
    log(`+ PR #${pr.id} ${title} (merged)`);
  }
}

// ---------- Run ----------

async function main(): Promise<void> {
  if (!apply) {
    log('Dry run. Nothing will change. Add --apply to create:');
    log(`  Jira project ${project.key} with ${issues.length} issues, Confluence space ${space.key} with ${pages.length} pages,`);
    log(`  and ${changes.length} merged pull requests in the Bitbucket repo.`);
    return;
  }
  const site = env('SEED_SITE').replace(/\/+$/, '');
  if (!/^https:\/\/[\w-]+\.atlassian\.net$/.test(site)) throw new Error('SEED_SITE must look like https://name.atlassian.net');
  const atlassian = createClient(site, env('SEED_EMAIL'), env('SEED_API_TOKEN'));
  const bitbucket = createClient('https://api.bitbucket.org/2.0', env('SEED_BITBUCKET_EMAIL'), env('SEED_BITBUCKET_TOKEN'));
  const repo = `/repositories/${encodeURIComponent(env('SEED_BITBUCKET_WORKSPACE'))}/${encodeURIComponent(process.env.SEED_BITBUCKET_REPO?.trim() || 'payments-service')}`;
  // Check both logins before creating anything.
  await atlassian.get('/rest/api/3/myself');
  await bitbucket.get(repo);

  await ensureProject(atlassian);
  const spaceId = await ensureSpace(atlassian);
  const known = await existingIssues(atlassian);
  const values: Record<string, string> = {};
  const occurredAt = (issue?: SeedIssue) => ({ occurredAt: new Date(Date.now() - (issue?.daysAgo ?? 0) * 86_400_000).toISOString() });

  const past = issues.filter((issue) => issue.key.startsWith('past-'));
  const keys = new Map<string, string>();
  for (const issue of past) keys.set(issue.key, await ensureIssue(atlassian, known, issue, occurredAt(issue)));

  const exhausted = past.find((issue) => issue.key === 'past-pool-exhaustion');
  const pageValues = { ...occurredAt(exhausted), pastIncidentKey: keys.get('past-pool-exhaustion')! };
  for (const page of pages) {
    const url = await ensurePage(atlassian, site, spaceId, page, pageValues);
    if (page.key === 'postmortem-pool-exhaustion') values.postmortemUrl = url;
  }
  for (const issue of past) await resolveIssue(atlassian, keys.get(issue.key)!, issue.comment && render(issue.comment, values));

  const changeIssue = issues.find((issue) => issue.key === 'change-db-pool')!;
  values.changeKey = await ensureIssue(atlassian, known, changeIssue, values);
  await resolveIssue(atlassian, values.changeKey);
  await seedRepo(bitbucket, repo, values);

  if (skipLive) return log('Done, without the live incident. Run again without --skip-live in 10 minutes or more.');
  const live = issues.find((issue) => issue.key === 'live-checkout-500s')!;
  const key = await ensureIssue(atlassian, known, live, { firstSeen: new Date().toISOString() });
  log(`Done. Live incident: ${site}/browse/${key}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
