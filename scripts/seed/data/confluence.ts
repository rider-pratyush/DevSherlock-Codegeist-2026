// Confluence pages for the demo, in storage format.

export const space = { key: 'OPS', name: 'Payments Operations' } as const;

export interface SeedPage {
  key: 'postmortem-pool-exhaustion' | 'runbook-pool-saturation';
  title: string;
  labels: string[];
  /** May contain {{pastIncidentKey}} and {{occurredAt}}. */
  body: string;
}

export const pages: SeedPage[] = [
  {
    key: 'postmortem-pool-exhaustion',
    title: 'Postmortem: Checkout latency from DB connection pool exhaustion',
    labels: ['postmortem', 'payments-service', 'database'],
    body: `<p><strong>Incident:</strong> {{pastIncidentKey}} &middot; <strong>Service:</strong> payments-service &middot; <strong>Started:</strong> {{occurredAt}}</p>
<h2>Summary</h2>
<p>Checkout slowed down and about 6% of checkouts failed for 38 minutes because every connection in <code>payments-pool</code> was in use.</p>
<h2>Root cause</h2>
<p>The nightly settlement export opened one database connection per merchant and closed them only when the whole export finished. The export held up to 17 of the 20 connections, so checkout requests waited for the 30-second <code>connection-timeout</code> and then failed.</p>
<h2>What misled us</h2>
<p>The error came from HikariCP, so we first suspected the database and the pool size. The pool was only where the problem showed up. The cause was code that held connections and did not return them.</p>
<h2>Fix</h2>
<ul>
<li>The export closes each connection as soon as it has read one merchant's data.</li>
<li>We added a dashboard for active, idle and waiting connections.</li>
</ul>
<h2>Lessons</h2>
<ul>
<li>If active connections stay at the maximum while traffic drops, look for a connection leak before changing pool settings.</li>
<li>Every code path that takes a connection must close it, including error and retry paths.</li>
</ul>`,
  },
  {
    key: 'runbook-pool-saturation',
    title: 'Runbook: DB connection pool saturation',
    labels: ['runbook', 'payments-service', 'database'],
    body: `<p>Use this when a service logs <code>Connection is not available, request timed out</code> or the <code>waiting</code> count for its pool stays above 0.</p>
<h2>1. Check the pool</h2>
<ul>
<li><strong>Active at maximum and falling with traffic:</strong> the service is overloaded or queries are slow. Check slow queries and database CPU.</li>
<li><strong>Active at maximum even when traffic drops:</strong> connections are leaking. Go to step 2.</li>
</ul>
<h2>2. Find the leak</h2>
<ol>
<li>List changes to connection handling, pool settings or retries from the last 72 hours.</li>
<li>Check that each code path closes its connection, including retries and failed validation.</li>
<li>Set <code>leak-detection-threshold: 10000</code> in staging to log where leaked connections were opened.</li>
</ol>
<h2>3. Restore service</h2>
<ol>
<li>Roll back the suspect change. This is the safest fix.</li>
<li>If you cannot roll back, restart the pods one at a time. This frees leaked connections, but only for a while.</li>
<li>Do not raise <code>maximum-pool-size</code> to hide a leak. It only delays the failure and adds load on the database.</li>
</ol>`,
  },
];
