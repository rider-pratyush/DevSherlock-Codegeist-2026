// Jira calls, always as the signed-in user, so Jira's own permissions apply.
import api, { route } from '@forge/api';
import type { IssueDoc, SourceDoc } from '../engine/gather';
import { adfToText, type AdfDoc, type AdfNode } from './adf';

export const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

interface RawIssue {
  key: string;
  fields: {
    summary: string;
    description?: AdfNode | null;
    labels?: string[];
    components?: { name: string }[];
    created?: string;
    comment?: { comments: { body: AdfNode }[] };
  };
}

/** Not cached in a module variable: one running instance can serve several sites. */
async function siteUrl(): Promise<string> {
  const response = await api.asUser().requestJira(route`/rest/api/3/serverInfo`);
  if (!response.ok) throw new Error(`Jira returned ${response.status} for its site address`);
  return ((await response.json()) as { baseUrl: string }).baseUrl;
}

/** Undefined when the issue doesn't exist or the user can't see it. */
export async function getIssue(key: string): Promise<IssueDoc | undefined> {
  const response = await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=summary,description,labels,components,created`);
  if ([401, 403, 404].includes(response.status)) return undefined;
  if (!response.ok) throw new Error(`Jira returned ${response.status} for ${key}`);
  const issue = (await response.json()) as RawIssue;
  return {
    key: issue.key,
    summary: issue.fields.summary,
    description: adfToText(issue.fields.description),
    url: `${await siteUrl()}/browse/${issue.key}`,
    labels: issue.fields.labels ?? [],
    components: (issue.fields.components ?? []).map((component) => component.name),
    createdAt: issue.fields.created,
  };
}

export async function canViewIssue(key: string): Promise<boolean> {
  return (await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=summary`)).ok;
}

/** Resolved incidents in the same project, newest first, with their comments (often the resolution). */
export async function pastIncidents(issueKey: string): Promise<SourceDoc[]> {
  const project = issueKey.replace(/-\d+$/, '');
  const jql = `project = "${project}" AND labels = incident AND statusCategory = Done AND key != "${issueKey}" ORDER BY created DESC`;
  const response = await api.asUser().requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=summary,description,labels,created,comment&maxResults=30`);
  if (!response.ok) throw new Error(`Jira search returned ${response.status}`);
  const { issues } = (await response.json()) as { issues: RawIssue[] };
  if (issues.length === 0) return [];
  const site = await siteUrl();
  return issues.map((issue) => ({
    kind: 'incident' as const,
    title: `${issue.key}: ${issue.fields.summary}`,
    url: `${site}/browse/${issue.key}`,
    timestamp: issue.fields.created,
    text: [adfToText(issue.fields.description), ...(issue.fields.comment?.comments ?? []).slice(-2).map((comment) => adfToText(comment.body))].join('\n\n'),
  }));
}

export async function addComment(issueKey: string, body: AdfDoc): Promise<string> {
  const response = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  if (!response.ok) throw new Error(`Jira returned ${response.status} when adding the comment`);
  return ((await response.json()) as { id: string }).id;
}
