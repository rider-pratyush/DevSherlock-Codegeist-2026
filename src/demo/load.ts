// Loads the demo data into the site DevSherlock is installed on, after an admin clicks "Load demo data".
// Each call does one step, because a resolver may run for only 25 seconds. Progress is saved, so a
// stopped load continues where it was, and running it again creates nothing twice.
// Everything goes into a project and a space created here. Existing ones are never changed.
import api, { NeedsAuthenticationError, route, type Route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { textToAdf } from '../integrations/adf';
import { audit } from '../store/cases';
import { pages } from './data/confluence';
import { DEMO_FIRST_SEEN, issues, type SeedIssue } from './data/jira';
import { render } from './data/render';

/** Tried in order. A key that is already taken is left alone. */
export const KEYS = ['OPS', 'DSDEMO', 'DSDEMO2', 'DSDEMO3'];
const demoName = (key: string) => `DevSherlock Demo (${key})`;

export interface DemoRecord {
  projectKey?: string;
  spaceId?: string;
  spaceKey?: string;
  /** Set when the space could not be created. Jira data still loads, and the next click tries again. */
  noConfluence?: boolean;
  /** Forge asked for consent to use Confluence. Asking twice means Confluence isn't available. */
  askedForConfluence?: boolean;
  /** Seed key -> issue key or page ID. */
  created: Record<string, string>;
  done: string[];
}

/** A problem the admin can act on. Its message is shown as it is. */
export class DemoError extends Error {}

class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function send<T>(product: 'jira' | 'confluence', path: Route, body?: unknown): Promise<T> {
  const user = api.asUser();
  const init = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const response = await (product === 'jira' ? user.requestJira(path, init) : user.requestConfluence(path, init));
  const text = await response.text();
  if (!response.ok) throw new RequestError(response.status, `${product} returned ${response.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

const RECORD = 'demo-data';
const LOCK = 'demo-lock';
/** Longer than a resolver can run, so an older lock belongs to a call that died. */
const LOCK_MS = 40_000;

const save = (record: DemoRecord) => kvs.set(RECORD, record);
export const loadRecord = async (): Promise<DemoRecord> => (await kvs.get<DemoRecord>(RECORD)) ?? { created: {}, done: [] };

interface Step {
  id: string;
  label: string;
  /** Returns what was created, for the audit log. */
  run(record: DemoRecord, accountId: string): Promise<string | undefined>;
}

const past = issues.filter((issue) => issue.key.startsWith('past-'));
const changeIssue = issues.find((issue) => issue.key === 'change-db-pool')!;
const liveIssue = issues.find((issue) => issue.key === 'live-checkout-500s')!;

/** Dates are relative to the demo incident, not to today. */
const occurredAt = (issue: SeedIssue) => new Date(Date.parse(DEMO_FIRST_SEEN) - (issue.daysAgo ?? 0) * 86_400_000).toISOString();

async function createProject(record: DemoRecord, accountId: string): Promise<string> {
  let problem = '';
  for (const key of KEYS) {
    try {
      await send('jira', route`/rest/api/3/project`, {
        key,
        name: demoName(key),
        projectTypeKey: 'software',
        projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic',
        leadAccountId: accountId,
        description: 'DevSherlock demo data. Tessera Pay is a fictional company.',
      });
      record.projectKey = key;
      return `project ${key}`;
    } catch (error) {
      if (!(error instanceof RequestError)) throw error;
      if ([401, 403].includes(error.status)) throw new DemoError('You need to be a Jira administrator to load the demo data.');
      if (error.status !== 400) throw error;
      problem = error.message;
      // Created by an earlier call that stopped before saving its progress.
      const existing = await send<{ name: string }>('jira', route`/rest/api/3/project/${key}`).catch(() => undefined);
      if (existing?.name === demoName(key)) {
        record.projectKey = key;
        return `project ${key}`;
      }
    }
  }
  console.error(`The demo project could not be created: ${problem}`);
  throw new DemoError(`Jira did not let DevSherlock create a project. It tried the keys ${KEYS.join(', ')}.`);
}

async function createSpace(record: DemoRecord): Promise<string | undefined> {
  let problem = '';
  for (const key of KEYS) {
    try {
      const space = await send<{ id: number | string }>('confluence', route`/wiki/rest/api/space`, { key, name: demoName(key) });
      record.spaceId = String(space.id);
      record.spaceKey = key;
      return `space ${key}`;
    } catch (error) {
      if (error instanceof NeedsAuthenticationError && !record.askedForConfluence) {
        record.askedForConfluence = true;
        await save(record);
        throw error;
      }
      problem = error instanceof Error ? error.message : 'unknown error';
      // Only a taken key is worth another try.
      if (!(error instanceof RequestError && [400, 409].includes(error.status))) break;
    }
  }
  console.error(`The demo space could not be created: ${problem}`);
  record.noConfluence = true;
  return undefined;
}

async function createIssue(record: DemoRecord, issue: SeedIssue): Promise<string> {
  const project = record.projectKey!;
  const jql = `project = "${project}" ORDER BY created ASC`;
  const found = await send<{ issues: { key: string; fields: { summary: string } }[] }>('jira', route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=50`);
  let key = found.issues.find((candidate) => candidate.fields.summary === issue.summary)?.key;
  if (!key) {
    const { issueTypes } = await send<{ issueTypes: { name: string }[] }>('jira', route`/rest/api/3/project/${project}`);
    const type = issueTypes.some((candidate) => candidate.name === issue.issueType) ? issue.issueType : 'Task';
    const values = { firstSeen: DEMO_FIRST_SEEN, occurredAt: occurredAt(issue) };
    key = (await send<{ key: string }>('jira', route`/rest/api/3/issue`, {
      fields: {
        project: { key: project }, issuetype: { name: type }, summary: issue.summary, labels: issue.labels,
        description: textToAdf(render(issue.description, values)),
      },
    })).key;
  }
  record.created[issue.key] = key;
  return `issue ${key}`;
}

async function createPage(record: DemoRecord, page: (typeof pages)[number]): Promise<string | undefined> {
  if (!record.spaceId) return undefined;
  if (!record.created[page.key]) {
    const values = { pastIncidentKey: record.created['past-pool-exhaustion']!, occurredAt: occurredAt(past.find((issue) => issue.key === 'past-pool-exhaustion')!) };
    const created = await send<{ id: string }>('confluence', route`/wiki/api/v2/pages`, {
      spaceId: record.spaceId, status: 'current', title: page.title, body: { representation: 'storage', value: render(page.body, values) },
    });
    record.created[page.key] = created.id;
    await save(record);
  }
  // DevSherlock finds these pages by label. Adding a label twice is harmless.
  await send('confluence', route`/wiki/rest/api/content/${record.created[page.key]!}/label`, page.labels.map((name) => ({ prefix: 'global', name })));
  return `page ${record.created[page.key]}`;
}

async function resolveIssue(record: DemoRecord, issue: SeedIssue): Promise<string> {
  const key = record.created[issue.key]!;
  const current = await send<{ fields: { status: { statusCategory: { key: string } }; comment?: { total: number } } }>('jira', route`/rest/api/3/issue/${key}?fields=status,comment`);
  if (issue.comment && !current.fields.comment?.total) {
    const site = (await send<{ baseUrl: string }>('jira', route`/rest/api/3/serverInfo`)).baseUrl;
    const pageId = record.created['postmortem-pool-exhaustion'];
    const comment = pageId
      ? render(issue.comment, { postmortemUrl: `${site}/wiki/spaces/${record.spaceKey}/pages/${pageId}` })
      : issue.comment.replace(/\s*RCA: \{\{postmortemUrl\}\}/, '');
    await send('jira', route`/rest/api/3/issue/${key}/comment`, { body: textToAdf(comment) });
  }
  if (current.fields.status.statusCategory.key !== 'done') {
    const { transitions } = await send<{ transitions: { id: string; to: { statusCategory: { key: string } } }[] }>('jira', route`/rest/api/3/issue/${key}/transitions`);
    const done = transitions.find((transition) => transition.to.statusCategory.key === 'done');
    if (!done) throw new DemoError(`${key} could not be resolved, because its workflow has no step to a done status.`);
    await send('jira', route`/rest/api/3/issue/${key}/transitions`, { transition: { id: done.id } });
  }
  return `issue ${key} resolved`;
}

const issueStep = (issue: SeedIssue, label: string): Step => ({ id: `issue:${issue.key}`, label, run: (record) => createIssue(record, issue) });
const resolveStep = (issue: SeedIssue, label: string): Step => ({ id: `resolve:${issue.key}`, label, run: (record) => resolveIssue(record, issue) });

export const STEPS: Step[] = [
  { id: 'project', label: 'Creating the Jira project', run: createProject },
  { id: 'space', label: 'Creating the Confluence space', run: createSpace },
  ...past.map((issue) => issueStep(issue, 'Adding past incidents')),
  ...pages.map((page): Step => ({ id: `page:${page.key}`, label: 'Adding the postmortem and runbook', run: (record) => createPage(record, page) })),
  ...past.map((issue) => resolveStep(issue, 'Resolving past incidents')),
  issueStep(changeIssue, 'Adding the work item behind the suspect change'),
  resolveStep(changeIssue, 'Adding the work item behind the suspect change'),
  issueStep(liveIssue, 'Adding the live incident'),
];

const nextStep = (record: DemoRecord) => STEPS.find((step) => !record.done.includes(step.id));

export interface DemoStatus {
  /** Steps finished, 0 to total. */
  done: number;
  total: number;
  /** What happens next; undefined when everything is loaded. */
  next?: string;
  projectKey?: string;
  noConfluence?: boolean;
  liveIssueKey?: string;
  liveIssueUrl?: string;
}

export async function demoStatus(): Promise<DemoStatus> {
  const record = await loadRecord();
  const next = nextStep(record);
  const liveIssueKey = record.created[liveIssue.key];
  const site = !next && liveIssueKey ? (await send<{ baseUrl: string }>('jira', route`/rest/api/3/serverInfo`)).baseUrl : undefined;
  return {
    done: STEPS.length - STEPS.filter((step) => !record.done.includes(step.id)).length,
    total: STEPS.length,
    next: next?.label,
    projectKey: record.projectKey,
    noConfluence: record.noConfluence,
    liveIssueKey,
    liveIssueUrl: site && `${site}/browse/${liveIssueKey}`,
  };
}

async function lock(): Promise<void> {
  const claim = () => kvs.set(LOCK, Date.now(), { keyPolicy: 'FAIL_IF_EXISTS' });
  try {
    await claim();
  } catch {
    const since = await kvs.get<number>(LOCK);
    if (since && Date.now() - since < LOCK_MS) throw new DemoError('The demo data is already being loaded, maybe in another tab. Wait a minute, then try again.');
    await kvs.delete(LOCK);
    await claim();
  }
}

/** True when the demo project was deleted, so a new load has to start from the beginning. */
async function projectIsGone(record: DemoRecord): Promise<boolean> {
  if (!record.projectKey) return false;
  try {
    await send('jira', route`/rest/api/3/project/${record.projectKey}`);
    return false;
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) return true;
    throw error;
  }
}

/** Does the next step. `first` is true for the call that the click itself makes. */
export async function loadNext(accountId: string, first: boolean): Promise<DemoStatus> {
  await lock();
  try {
    let record = await loadRecord();
    if (first) {
      if (await projectIsGone(record)) record = { created: {}, done: [] };
      if (record.noConfluence) {
        record.noConfluence = false;
        record.askedForConfluence = false;
        record.done = record.done.filter((id) => id !== 'space' && !id.startsWith('page:'));
      }
      await audit({ action: 'load-demo-data', outcome: 'approved', by: accountId });
    }
    const step = nextStep(record);
    if (step) {
      try {
        const detail = await step.run(record, accountId);
        record.done.push(step.id);
        await save(record);
        await audit({ action: 'load-demo-data', outcome: 'done', by: accountId, detail: detail ?? `${step.id} skipped` });
      } catch (error) {
        const detail = `${step.id}: ${error instanceof Error ? error.message : 'unknown error'}`;
        console.error(`Loading demo data failed at ${detail}`);
        await audit({ action: 'load-demo-data', outcome: 'failed', by: accountId, detail });
        throw error;
      }
      if (!nextStep(record)) console.log(`Demo data loaded into project ${record.projectKey}, Confluence ${record.noConfluence ? 'skipped' : 'included'}`);
    }
  } finally {
    await kvs.delete(LOCK);
  }
  return demoStatus();
}
