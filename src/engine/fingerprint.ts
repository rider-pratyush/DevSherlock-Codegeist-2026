// Step 1: turn incident text into a structured fingerprint. Regex only, no LLM.
import type { Endpoint, Fingerprint, StackFrame } from './schemas';

export interface FingerprintInput {
  summary: string;
  /** Issue description as plain text. */
  description: string;
  /** Jira components, checked first for the service name. */
  components?: string[];
  labels?: string[];
  /** Issue creation time, used when the text has no timestamp. */
  createdAt?: string;
}

// Frames from these packages show where an error surfaced, not which of our code caused it.
const LIBRARY_PREFIXES = [
  'java.', 'javax.', 'jakarta.', 'jdk.', 'sun.', 'com.sun.', 'kotlin.', 'kotlinx.', 'scala.',
  'org.springframework.', 'org.apache.', 'org.hibernate.', 'org.postgresql.', 'org.slf4j.',
  'com.zaxxer.', 'com.mysql.', 'com.fasterxml.', 'com.google.', 'io.netty.', 'reactor.',
];

// at [module/]com.acme.Foo$Bar.method(Foo.java:12)
const JAVA_FRAME = /\bat\s+(?:[\w.-]+\/)*((?:[\w$]+\.)+)([\w$<>]+)\(([\w$]+\.(?:java|kt|scala|groovy)):(\d+)\)/;
// at fn (path/file.ts:12:5)  |  at path/file.ts:12:5
const JS_FRAME = /\bat\s+(?:(.+?)\s+\()?((?:[A-Za-z]:)?[^\s():]+\.(?:js|mjs|cjs|jsx|ts|tsx)):(\d+)(?::\d+)?\)?/;
// File "path/file.py", line 12, in fn
const PYTHON_FRAME = /File "([^"]+\.py)", line (\d+)(?:, in (\S+))?/;

const EXCEPTION = /(?:^|[\s:])((?:[a-z_][\w$]*\.)*[A-Z][\w$]*(?:Exception|Error|Throwable))(?=[:\s]|$)(?::\s*(.+))?/;

function parseFrame(line: string): StackFrame | undefined {
  const java = JAVA_FRAME.exec(line);
  if (java) {
    const [, classPrefix, method, file, lineNo] = java;
    const className = classPrefix!.slice(0, -1);
    const packagePath = className.split('.').slice(0, -1).join('/');
    return {
      raw: line.trim(),
      className,
      method: method!,
      file: file!,
      line: Number(lineNo),
      pathHint: packagePath ? `${packagePath}/${file}` : file!,
      inApp: !LIBRARY_PREFIXES.some((prefix) => className.startsWith(prefix)),
    };
  }

  const python = PYTHON_FRAME.exec(line);
  if (python) {
    const [, file, lineNo, method] = python;
    return pathFrame(line, file!, Number(lineNo), method);
  }

  const js = JS_FRAME.exec(line);
  if (js) {
    const [, method, file, lineNo] = js;
    return pathFrame(line, file!, Number(lineNo), method);
  }
  return undefined;
}

function pathFrame(raw: string, file: string, line: number, method?: string): StackFrame {
  const pathHint = file.replace(/\\/g, '/').replace(/^(?:[A-Za-z]:)?\/+/, '').replace(/^\.\//, '');
  return {
    raw: raw.trim(),
    method,
    file,
    line,
    pathHint,
    inApp: !/(?:^|\/)(?:node_modules|site-packages|dist-packages)\//.test(pathHint) && !file.startsWith('node:'),
  };
}

function parseExceptions(lines: string[]): { classes: string[]; message?: string } {
  const classes: string[] = [];
  let message: string | undefined;
  for (const line of lines) {
    if (/^\s*at\s/.test(line)) continue;
    const match = EXCEPTION.exec(line);
    if (!match) continue;
    const name = match[1]!;
    if (!classes.includes(name)) classes.push(name);
    message ??= match[2]?.trim() || undefined;
  }
  return { classes, message };
}

function parseEndpoints(text: string): Endpoint[] {
  const seen = new Map<string, Endpoint>();
  for (const [, method, path] of text.matchAll(/\b(GET|POST|PUT|PATCH|DELETE)\s+(\/[\w\-./{}:]*)/g)) {
    const clean = path!.replace(/[.:]+$/, '');
    seen.set(`${method} ${clean}`, { method: method!, path: clean });
  }
  return [...seen.values()];
}

function parseService(input: FingerprintInput, text: string): string | undefined {
  const isService = (value: string) => /-(?:service|api|worker|gateway|web)$/i.test(value);
  const named = [...(input.components ?? []), ...(input.labels ?? [])].find(isService);
  if (named) return named.toLowerCase();
  const explicit = /\bservice\s*[:=]\s*([A-Za-z][\w-]*)/i.exec(text)?.[1];
  return (explicit ?? /\b([a-z][a-z0-9]*(?:-[a-z0-9]+)*-(?:service|api|worker|gateway|web))\b/.exec(text)?.[1])?.toLowerCase();
}

const TIMESTAMP = /(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2})?/g;

function timestampsIn(text: string): string[] {
  const found: string[] = [];
  for (const [, date, time, seconds, zone] of text.matchAll(TIMESTAMP)) {
    // Times without a zone are read as UTC.
    const offset = !zone || /^(?:Z|UTC|GMT)$/.test(zone) ? 'Z' : zone.replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2');
    const parsed = new Date(`${date}T${time}:${seconds ?? '00'}${offset}`);
    if (!Number.isNaN(parsed.getTime())) found.push(parsed.toISOString());
  }
  return found;
}

function parseFirstSeen(lines: string[], text: string, createdAt?: string): string | undefined {
  const labelled = lines.find((line) => /first[ -]seen|started|began|since|onset/i.test(line) && timestampsIn(line).length > 0);
  if (labelled) return timestampsIn(labelled)[0];
  const all = timestampsIn(text).sort();
  if (all.length > 0) return all[0];
  const created = createdAt ? new Date(createdAt) : undefined;
  return created && !Number.isNaN(created.getTime()) ? created.toISOString() : undefined;
}

export function fingerprint(input: FingerprintInput): Fingerprint {
  const text = `${input.summary}\n${input.description}`;
  const lines = text.split(/\r?\n/);
  const { classes, message } = parseExceptions(lines);
  const frames = lines.map(parseFrame).filter((frame): frame is StackFrame => frame !== undefined);
  return {
    exceptionClasses: classes,
    message,
    frames,
    endpoints: parseEndpoints(text),
    service: parseService(input, text),
    firstSeen: parseFirstSeen(lines, text, input.createdAt),
  };
}
