// Jira issues for the demo OPS project. Text is plain; converted to ADF when it is created.
import { lineOf, mergedFiles, paths } from './repo';

export const project = { key: 'OPS', name: 'Payments Operations' } as const;
/**
 * The demo pull requests were merged at 16:18 UTC on 2026-12-21, and only changes from the 72 hours before
 * an incident are suspects. So the incident keeps this time, whenever the demo data is loaded.
 */
export const DEMO_FIRST_SEEN = '2026-12-21T17:00:00.000Z';
export const service = 'payments-service';

export interface SeedIssue {
  key: 'live-checkout-500s' | 'past-pool-exhaustion' | 'past-tls-expiry' | 'past-invoice-oom' | 'change-db-pool';
  /** Preferred issue type; falls back to Task if the project lacks it. */
  issueType: 'Bug' | 'Task';
  summary: string;
  labels: string[];
  resolved: boolean;
  /** May contain {{firstSeen}}, {{occurredAt}} and {{postmortemUrl}}. */
  description: string;
  /** Used to fill {{occurredAt}}. */
  daysAgo?: number;
  /** Added as a comment, usually the resolution. */
  comment?: string;
}

const at = (path: keyof typeof paths, needle: string) => lineOf(mergedFiles[paths[path]]!, needle);

/** Line numbers come from the merged code, so each in-app frame points at the real call. */
export const stackTrace = `java.sql.SQLTransientConnectionException: payments-pool - Connection is not available, request timed out after 2000ms.
	at com.zaxxer.hikari.pool.HikariPool.createTimeoutException(HikariPool.java:696)
	at com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:197)
	at com.zaxxer.hikari.HikariDataSource.getConnection(HikariDataSource.java:100)
	at com.tesserapay.payments.db.RetryingConnectionProvider.acquire(RetryingConnectionProvider.java:${at('provider', 'dataSource.getConnection()')})
	at com.tesserapay.payments.checkout.CheckoutRepository.saveOrder(CheckoutRepository.java:${at('repository', 'connections.acquire()')})
	at com.tesserapay.payments.checkout.CheckoutService.placeOrder(CheckoutService.java:${at('service', 'repository.saveOrder(order)')})
	at com.tesserapay.payments.api.CheckoutController.create(CheckoutController.java:${at('controller', 'checkout.placeOrder(order)')})
	at java.base/java.lang.Thread.run(Thread.java:1583)`;

export const issues: SeedIssue[] = [
  {
    key: 'past-pool-exhaustion',
    issueType: 'Bug',
    summary: 'Checkout latency spike: DB connection pool exhausted during settlement export',
    labels: ['incident', 'payments-service', 'database'],
    resolved: true,
    daysAgo: 47,
    description: `Checkout p95 latency rose from 180 ms to 28 s. Some requests failed after waiting 30 seconds for a connection.

Service: payments-service
First seen: {{occurredAt}}
Impact: about 6% of checkouts failed over 38 minutes.

payments-pool stats at the peak: total=20, active=20, idle=0, waiting=61.`,
    comment: `Resolved. The nightly settlement export kept one connection open for each merchant until the whole export finished, so checkout had none left. The export now releases each connection as soon as it is done.

RCA: {{postmortemUrl}}`,
  },
  {
    key: 'past-tls-expiry',
    issueType: 'Bug',
    summary: 'Refund webhooks failing: expired TLS certificate on webhook gateway',
    labels: ['incident', 'webhook-gateway'],
    resolved: true,
    daysAgo: 31,
    description: `Refund webhooks to merchants fail with a TLS handshake error.

Service: webhook-gateway
First seen: {{occurredAt}}

javax.net.ssl.SSLHandshakeException: PKIX path validation failed: validity check failed`,
    comment: 'Resolved. The gateway certificate had expired because auto-renewal was off for this host. Renewed it and turned on auto-renewal with a 21-day expiry alert.',
  },
  {
    key: 'past-invoice-oom',
    issueType: 'Bug',
    summary: 'Invoice PDFs stuck in queue: invoice-worker out of memory',
    labels: ['incident', 'invoice-worker'],
    resolved: true,
    daysAgo: 12,
    description: `Invoice PDFs are delayed by up to 3 hours. The worker restarts in a loop.

Service: invoice-worker
First seen: {{occurredAt}}

java.lang.OutOfMemoryError: Java heap space`,
    comment: 'Resolved. One merchant had an invoice with 40,000 line items, and the renderer loaded all of them at once. It now streams line items in pages of 500.',
  },
  {
    key: 'change-db-pool',
    issueType: 'Task',
    summary: 'Reduce DB pool timeout and add retry',
    labels: ['payments-service'],
    resolved: true,
    description: `Checkout requests wait up to 30 seconds for a database connection when the database is slow. Fail fast instead, and retry when a connection is stale.

Service: payments-service`,
  },
  {
    key: 'live-checkout-500s',
    issueType: 'Bug',
    summary: 'Checkout 500s: HikariPool connection timeout',
    labels: ['incident', 'payments-service'],
    resolved: false,
    description: `POST /api/checkout is returning HTTP 500 for a growing share of requests.

Service: payments-service
First seen: {{firstSeen}}
Impact: 34% of checkouts are failing, and the rate is still rising.

Restarting the pods helps for a few minutes, then errors return. payments-pool stats: total=20, active=20, idle=0, waiting=37. Active connections stay at 20 even when traffic drops. Database CPU is normal at 22%.

${stackTrace}`,
  },
];
