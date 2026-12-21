// Resolver for the Jira issue panel (UI Kit).
import Resolver from '@forge/resolver';

const resolver = new Resolver();

resolver.define('ping', async (req) => {
  // Spike 1: prove the panel -> resolver round trip works.
  const issueKey = (req.context as { extension?: { issue?: { key?: string } } })?.extension?.issue?.key;
  return { ok: true, issueKey: issueKey ?? null };
});

export const handler = resolver.getDefinitions();
