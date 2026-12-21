// Read merged pull requests from a public Bitbucket repo, without credentials.
import { fetch } from '@forge/api';
import { kvs } from '@forge/kvs';
import type { RepoConfig } from '../config';
import { parseDiff } from '../engine/diff';
import { inWindow } from '../engine/gather';
import type { ChangeCandidate, ChangedFile } from '../engine/schemas';

const API = 'https://api.bitbucket.org/2.0';
const FIELDS = 'values.id,values.title,values.closed_on,values.author.display_name,values.links.html.href,values.links.diff.href';
const MAX_DIFFS = 20;

interface PullRequest {
  id: number;
  title: string;
  closed_on: string;
  author?: { display_name?: string };
  links: { html: { href: string }; diff: { href: string } };
}

async function get(url: string): Promise<string> {
  const response = await fetch(url);
  if (response.status === 429) throw new Error('Bitbucket rate limit reached');
  if (!response.ok) throw new Error(`Bitbucket returned ${response.status}`);
  return response.text();
}

/** A merged pull request's diff never changes, so it is fetched once and kept. */
async function cachedFiles(repo: RepoConfig, pr: PullRequest): Promise<ChangedFile[]> {
  const key = `diff:${repo.workspace}:${repo.repo}:${pr.id}`;
  const cached = await kvs.get<ChangedFile[]>(key);
  if (cached) return cached;
  if (!pr.links.diff.href.startsWith(`${API}/`)) throw new Error('Unexpected Bitbucket diff address');
  const files = parseDiff(await get(pr.links.diff.href));
  // A diff too large to store still works; it is fetched again next time.
  await kvs.set(key, files).catch(() => undefined);
  return files;
}

/** Newest first. Falls back to the last saved list if Bitbucket can't be reached. */
async function mergedPullRequests(repo: RepoConfig): Promise<{ prs: PullRequest[]; stale: boolean }> {
  const key = `prs:${repo.workspace}:${repo.repo}`;
  try {
    const text = await get(`${API}/repositories/${repo.workspace}/${repo.repo}/pullrequests?state=MERGED&sort=-updated_on&pagelen=50&fields=${FIELDS}`);
    const prs = (JSON.parse(text) as { values: PullRequest[] }).values;
    await kvs.set(key, prs);
    return { prs, stale: false };
  } catch (error) {
    const saved = await kvs.get<PullRequest[]>(key);
    if (!saved) throw error;
    return { prs: saved, stale: true };
  }
}

export async function recentChanges(repo: RepoConfig, firstSeen: string, hours: number): Promise<{ changes: ChangeCandidate[]; warnings: string[] }> {
  const { prs, stale } = await mergedPullRequests(repo);
  const warnings = stale ? [`Bitbucket could not be reached, so the last saved list of ${repo.repo} pull requests was used.`] : [];
  const candidates = prs.filter((pr) => inWindow(pr.closed_on, firstSeen, hours)).slice(0, MAX_DIFFS);
  const changes = await Promise.all(
    candidates.map(async (pr): Promise<ChangeCandidate> => {
      const files = await cachedFiles(repo, pr).catch((error: Error) => {
        warnings.push(`Could not read the diff of PR #${pr.id}: ${error.message}.`);
        return [];
      });
      return {
        id: `pr:${repo.repo}:${pr.id}`, kind: 'pr', title: `PR #${pr.id}: ${pr.title}`, url: pr.links.html.href,
        author: pr.author?.display_name, landedAt: new Date(pr.closed_on).toISOString(), service: repo.service, files,
      };
    }),
  );
  return { changes, warnings };
}
