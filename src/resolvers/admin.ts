// Resolver for the Jira admin page. Demo data is created as the signed-in admin, so Jira and
// Confluence refuse anyone who may not create projects or spaces.
import Resolver from '@forge/resolver';
import { DemoError, demoStatus, loadNext, type DemoStatus } from '../demo/load';

export type AdminResult = { ok: true; status: DemoStatus } | { ok: false; message: string };

const resolver = new Resolver();

resolver.define('demoStatus', () => demoStatus());

resolver.define('loadDemo', async ({ payload, context }): Promise<AdminResult> => {
  if (!context.accountId) return { ok: false, message: 'Sign in to Jira first.' };
  try {
    return { ok: true, status: await loadNext(context.accountId, payload?.first === true) };
  } catch (error) {
    if (error instanceof DemoError) return { ok: false, message: error.message };
    throw error;
  }
});

export const handler = resolver.getDefinitions();
