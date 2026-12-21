import { describe, expect, it } from 'vitest';
import { classifyFile, lineSignal, pathMatch, riskSignal, scoreCandidate, scoreCandidates, timeSignal } from '../src/engine/score';
import { ScoredSuspectSchema, type ChangeCandidate, type ChangedFile, type Fingerprint, type StackFrame } from '../src/engine/schemas';

const FIRST_SEEN = '2026-12-21T12:00:00.000Z';
const hoursBefore = (hours: number) => new Date(Date.parse(FIRST_SEEN) - hours * 3_600_000).toISOString();

const frame = (file: string, line: number, inApp = true): StackFrame => ({
  raw: `at ${file}:${line}`,
  file: file.split('/').pop()!,
  line,
  pathHint: file,
  inApp,
});

const file = (path: string, newStart: number, lines: string[]): ChangedFile => ({
  path,
  hunks: [{ oldStart: newStart, oldLines: lines.filter((l) => !l.startsWith('+')).length, newStart, newLines: lines.filter((l) => !l.startsWith('-')).length, lines }],
});

const candidate = (id: string, landedAt: string, files: ChangedFile[], service = 'payments-service'): ChangeCandidate => ({
  id, kind: 'pr', title: id, url: `https://example.test/${id}`, landedAt, service, files,
});

const fp: Fingerprint = {
  exceptionClasses: ['java.sql.SQLTransientConnectionException'],
  frames: [
    frame('com/zaxxer/hikari/pool/HikariPool.java', 696, false),
    frame('com/tesserapay/payments/db/RetryingConnectionProvider.java', 29),
    frame('com/tesserapay/payments/checkout/CheckoutRepository.java', 31),
  ],
  endpoints: [],
  service: 'payments-service',
  firstSeen: FIRST_SEEN,
};

const root = 'src/main/java/com/tesserapay/payments';
const poolPr = candidate('pr:pool', hoursBefore(5), [
  file('src/main/resources/application.yml', 8, [' hikari:', '-  connection-timeout: 30000', '+  connection-timeout: 2000']),
  file(`${root}/db/RetryingConnectionProvider.java`, 1, Array.from({ length: 45 }, (_, i) => `+line ${i + 1}`)),
]);
const cssPr = candidate('pr:css', hoursBefore(1), [file('src/main/resources/static/css/checkout.css', 10, ['-  color: red;', '+  color: green;'])]);
const logPr = candidate('pr:log', hoursBefore(0.5), [file(`${root}/logging/RequestLogFilter.java`, 20, ['+    log.info("done");'])]);

describe('timeSignal', () => {
  it('decays over the 72 h window', () => {
    expect(timeSignal(hoursBefore(0), FIRST_SEEN).value).toBe(1);
    expect(timeSignal(hoursBefore(36), FIRST_SEEN).value).toBeCloseTo(0.5);
    expect(timeSignal(hoursBefore(73), FIRST_SEEN).value).toBe(0);
  });

  it('gives 0 to changes after the incident and 0.5 when the start is unknown', () => {
    expect(timeSignal(hoursBefore(-1), FIRST_SEEN).value).toBe(0);
    expect(timeSignal(hoursBefore(1), undefined).value).toBe(0.5);
  });
});

describe('pathMatch', () => {
  const f = frame('com/tesserapay/payments/db/RetryingConnectionProvider.java', 1);
  it('matches a Java package path inside a repo path', () => {
    expect(pathMatch(`${root}/db/RetryingConnectionProvider.java`, f)).toBe(1);
  });
  it('scores bare file names and conflicting folders lower', () => {
    expect(pathMatch('src/Foo.java', frame('Foo.java', 1))).toBe(0.7);
    expect(pathMatch('other/RetryingConnectionProvider.java', f)).toBe(0.3);
    expect(pathMatch('src/Other.java', f)).toBe(0);
  });
  it('matches container paths that have an extra root folder', () => {
    expect(pathMatch('src/cart/render.ts', frame('app/src/cart/render.ts', 42))).toBe(1);
  });
});

describe('lineSignal', () => {
  it('distinguishes inside, near and far lines', () => {
    const at = (line: number): Fingerprint => ({ ...fp, frames: [frame('a/b/C.java', line)] });
    const files = [file('src/a/b/C.java', 20, ['+one', '+two', '+three'])];
    expect(lineSignal(at(21), files).value).toBe(1);
    expect(lineSignal(at(26), files).value).toBe(0.5);
    expect(lineSignal(at(60), files).value).toBe(0);
  });
});

describe('risk', () => {
  it('classifies files by change type', () => {
    expect(classifyFile('src/main/resources/application.yml')).toBe('config');
    expect(classifyFile('db/migrations/V12__add_index.sql')).toBe('migration');
    expect(classifyFile('package.json')).toBe('dependency');
    expect(classifyFile('src/test/java/FooTest.java')).toBe('test');
    expect(classifyFile('web/checkout.css')).toBe('style');
  });
  it('rates pool and timeout settings above plain config and CSS', () => {
    const plainConfig = riskSignal([file('app.yml', 1, ['-  name: a', '+  name: b'])]).value;
    expect(riskSignal(poolPr.files).value).toBeGreaterThan(plainConfig);
    expect(riskSignal(cssPr.files).value).toBeLessThan(0.1);
  });
});

describe('scoreCandidates', () => {
  it('ranks the change in the stack trace above decoys that landed later', () => {
    const ranked = scoreCandidates(fp, [cssPr, logPr, poolPr]);
    expect(ranked[0]!.candidateId).toBe('pr:pool');
    expect(ranked[0]!.score).toBeGreaterThan(0.7);
    expect(ranked[1]!.score).toBeLessThan(0.5);
    ranked.forEach((suspect) => expect(() => ScoredSuspectSchema.parse(suspect)).not.toThrow());
  });

  it('explains the top score', () => {
    const reasons = scoreCandidate(fp, poolPr).reasons.join('\n');
    expect(reasons).toContain('RetryingConnectionProvider.java:29');
    expect(reasons).toContain('Landed 5.0 h before the incident');
    expect(reasons).toContain('timeout');
  });

  it('scores a change that landed after the incident as 0', () => {
    expect(scoreCandidate(fp, { ...poolPr, landedAt: hoursBefore(-2) }).score).toBe(0);
  });

  it('keeps at most 20 suspects', () => {
    const many = Array.from({ length: 30 }, (_, i) => candidate(`pr:${i}`, hoursBefore(i), []));
    expect(scoreCandidates(fp, many)).toHaveLength(20);
  });
});
