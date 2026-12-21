import { describe, expect, it } from 'vitest';
import { fingerprint } from '../src/engine/fingerprint';
import { FingerprintSchema } from '../src/engine/schemas';

const JAVA_TRACE = `
POST /api/checkout returns HTTP 500.
First seen: 2026-12-21 10:42 UTC

java.sql.SQLTransientConnectionException: payments-pool - Connection is not available, request timed out after 2000ms.
	at com.zaxxer.hikari.pool.HikariPool.createTimeoutException(HikariPool.java:696)
	at com.zaxxer.hikari.HikariDataSource.getConnection(HikariDataSource.java:100)
	at com.tesserapay.payments.db.RetryingConnectionProvider.acquire(RetryingConnectionProvider.java:29)
	at com.tesserapay.payments.checkout.CheckoutRepository$Tx.saveOrder(CheckoutRepository.java:31)
	at java.base/java.lang.Thread.run(Thread.java:1583)
Caused by: java.net.SocketTimeoutException: Read timed out
2026-12-21T10:45:10.120Z second occurrence
`;

describe('fingerprint', () => {
  const fp = fingerprint({ summary: 'Checkout 500s: HikariPool connection timeout', description: JAVA_TRACE, labels: ['payments-service'] });

  it('matches the shared schema', () => {
    expect(() => FingerprintSchema.parse(fp)).not.toThrow();
  });

  it('collects exception classes in order and the first message', () => {
    expect(fp.exceptionClasses).toEqual(['java.sql.SQLTransientConnectionException', 'java.net.SocketTimeoutException']);
    expect(fp.message).toBe('payments-pool - Connection is not available, request timed out after 2000ms.');
  });

  it('parses Java frames with a repo path hint', () => {
    expect(fp.frames).toHaveLength(5);
    expect(fp.frames[2]).toMatchObject({
      className: 'com.tesserapay.payments.db.RetryingConnectionProvider',
      method: 'acquire',
      line: 29,
      pathHint: 'com/tesserapay/payments/db/RetryingConnectionProvider.java',
      inApp: true,
    });
  });

  it('handles inner classes and module-qualified frames', () => {
    expect(fp.frames[3]).toMatchObject({ pathHint: 'com/tesserapay/payments/checkout/CheckoutRepository.java', line: 31 });
    expect(fp.frames[4]).toMatchObject({ file: 'Thread.java', inApp: false });
  });

  it('marks library frames as not in-app', () => {
    expect(fp.frames.filter((f) => f.inApp).map((f) => f.file)).toEqual(['RetryingConnectionProvider.java', 'CheckoutRepository.java']);
  });

  it('finds the endpoint, service and labelled first-seen time', () => {
    expect(fp.endpoints).toEqual([{ method: 'POST', path: '/api/checkout' }]);
    expect(fp.service).toBe('payments-service');
    expect(fp.firstSeen).toBe('2026-12-21T10:42:00.000Z');
  });

  it('uses the earliest timestamp when none is labelled, honouring offsets', () => {
    const result = fingerprint({ summary: 'x', description: 'seen 2026-12-21T12:00:00+05:30 and 2026-12-21T07:00:00Z' });
    expect(result.firstSeen).toBe('2026-12-21T06:30:00.000Z');
  });

  it('falls back to the issue creation time', () => {
    const result = fingerprint({ summary: 'Payments are slow', description: 'no details', createdAt: '2026-12-21T09:00:00.000+0000' });
    expect(result.firstSeen).toBe('2026-12-21T09:00:00.000Z');
    expect(result.frames).toEqual([]);
    expect(result.exceptionClasses).toEqual([]);
  });

  it('parses JavaScript and Python frames', () => {
    const result = fingerprint({
      summary: 'TypeError: cannot read id',
      description: [
        '    at renderCart (/app/src/cart/render.ts:42:13)',
        '    at /app/node_modules/express/lib/router.js:10:5',
        '  File "/srv/app/billing/invoice.py", line 77, in build',
      ].join('\n'),
    });
    expect(result.exceptionClasses).toEqual(['TypeError']);
    expect(result.frames).toMatchObject([
      { method: 'renderCart', pathHint: 'app/src/cart/render.ts', line: 42, inApp: true },
      { pathHint: 'app/node_modules/express/lib/router.js', line: 10, inApp: false },
      { method: 'build', pathHint: 'srv/app/billing/invoice.py', line: 77, inApp: true },
    ]);
  });
});
