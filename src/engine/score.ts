// Step 3: rank candidate changes with explainable heuristics. No LLM.
import type { ChangeCandidate, ChangedFile, Fingerprint, ScoreBreakdown, ScoredSuspect, StackFrame } from './schemas';

export const WINDOW_HOURS = 72;
export const MAX_SUSPECTS = 20;

const WEIGHTS: Record<keyof ScoreBreakdown, number> = { time: 0.2, file: 0.35, line: 0.2, risk: 0.15, service: 0.1 };

/** Lines this close to a changed hunk still count as a near miss. */
const NEAR_LINES = 5;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const hoursBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 3_600_000;

interface Signal {
  value: number;
  reason?: string;
}

/** Closer to the incident scores higher; changes that landed after it, or before the window, score 0. */
export function timeSignal(landedAt: string, firstSeen: string | undefined): Signal {
  if (!firstSeen) return { value: 0.5, reason: 'Incident start time unknown' };
  const hours = hoursBetween(landedAt, firstSeen);
  if (Number.isNaN(hours)) return { value: 0 };
  if (hours < 0) return { value: 0, reason: 'Landed after the incident started' };
  if (hours > WINDOW_HOURS) return { value: 0, reason: `Landed more than ${WINDOW_HOURS} h before the incident` };
  const label = hours < 1 ? `${Math.round(hours * 60)} min` : `${hours.toFixed(1)} h`;
  return { value: 1 - hours / WINDOW_HOURS, reason: `Landed ${label} before the incident` };
}

/** How well a stack frame's file matches a repo path, from 0 to 1. */
export function pathMatch(repoPath: string, frame: StackFrame): number {
  const repo = repoPath.split('/').reverse();
  const hint = frame.pathHint.split('/').reverse();
  if (repo[0] !== hint[0]) return 0;
  let shared = 0;
  while (shared < Math.min(repo.length, hint.length) && repo[shared] === hint[shared]) shared++;
  if (shared === hint.length || shared === repo.length || shared >= 3) return hint.length === 1 ? 0.7 : 1;
  return shared === 2 ? 0.6 : 0.3;
}

/** Frames nearer the failure weigh more: 1, 0.85, 0.7, ... */
function frameWeight(position: number): number {
  return Math.max(0.4, 1 - position * 0.15);
}

function inAppFrames(fp: Fingerprint): StackFrame[] {
  return fp.frames.filter((frame) => frame.inApp);
}

/** Best stack-frame-to-file match, weighted by how close the frame is to the failure. */
export function fileSignal(fp: Fingerprint, files: ChangedFile[]): Signal {
  let best: Signal = { value: 0 };
  inAppFrames(fp).forEach((frame, position) => {
    for (const file of files) {
      const value = pathMatch(file.path, frame) * frameWeight(position);
      if (value > best.value) best = { value, reason: `Changes ${file.path}, which is in the stack trace` };
    }
  });
  return best;
}

/** 1 when a stack line falls inside a changed hunk, 0.5 when it is within a few lines of one. */
export function lineSignal(fp: Fingerprint, files: ChangedFile[]): Signal {
  let best: Signal = { value: 0 };
  for (const frame of inAppFrames(fp)) {
    for (const file of files) {
      const match = pathMatch(file.path, frame);
      if (match < 0.6) continue;
      for (const hunk of file.hunks) {
        const start = hunk.newStart;
        const end = hunk.newStart + Math.max(hunk.newLines, 1) - 1;
        const inside = frame.line >= start && frame.line <= end;
        const near = !inside && frame.line >= start - NEAR_LINES && frame.line <= end + NEAR_LINES;
        const value = (inside ? 1 : near ? 0.5 : 0) * match;
        if (value > best.value) {
          best = { value, reason: `${inside ? 'Changes' : 'Changes code next to'} ${file.path}:${frame.line}, a line in the stack trace` };
        }
      }
    }
  }
  return best;
}

type FileKind = 'migration' | 'dependency' | 'config' | 'style' | 'docs' | 'test' | 'code';

export function classifyFile(path: string): FileKind {
  const name = path.split('/').pop() ?? path;
  if (/(?:^|\/)(?:migrations?|db\/migrate|flyway|liquibase)\//i.test(path) || /\.sql$/i.test(name)) return 'migration';
  if (/^(?:package(?:-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|pom\.xml|build\.gradle(?:\.kts)?|gradle\.lockfile|go\.(?:mod|sum)|requirements.*\.txt|poetry\.lock|Gemfile(?:\.lock)?|Cargo\.(?:toml|lock))$/i.test(name)) return 'dependency';
  if (/(?:^|\/)(?:tests?|__tests__|spec)\//i.test(path) || /(?:Test|Tests|IT|Spec)\.\w+$/.test(name) || /\.(?:test|spec)\.\w+$/.test(name)) return 'test';
  if (/\.(?:md|adoc|rst|txt)$/i.test(name)) return 'docs';
  if (/\.(?:css|scss|sass|less|svg|png)$/i.test(name)) return 'style';
  if (/\.(?:ya?ml|properties|toml|ini|conf|cfg|env|xml)$/i.test(name) || /^\.env/.test(name) || /^Dockerfile/.test(name)) return 'config';
  return 'code';
}

const KIND_RISK: Record<FileKind, number> = { migration: 0.8, dependency: 0.7, config: 0.6, code: 0.3, style: 0.05, docs: 0, test: 0 };
const KIND_LABEL: Record<FileKind, string> = {
  migration: 'a database migration', dependency: 'dependency versions', config: 'configuration',
  code: 'application code', style: 'styles only', docs: 'docs only', test: 'tests only',
};
/** Settings that often cause saturation or cascading failures when changed. */
const RISKY_SETTING = /\b(?:timeout|pool|retry|retries|attempts|max|min|limit|threshold|concurrency|backoff|ttl|connections?)\b/i;

/** Change-type risk: riskiest file kind, plus size and limit/timeout settings. */
export function riskSignal(files: ChangedFile[]): Signal {
  if (files.length === 0) return { value: 0 };
  const kinds = files.map((file) => classifyFile(file.path));
  const riskiest = kinds.reduce((a, b) => (KIND_RISK[b] > KIND_RISK[a] ? b : a));
  const changedLines = files.flatMap((file) => file.hunks.flatMap((hunk) => hunk.lines.filter((line) => /^[+-]/.test(line))));
  const touchesLimits = files.some(
    (file) =>
      ['config', 'code'].includes(classifyFile(file.path)) &&
      file.hunks.some((hunk) => hunk.lines.some((line) => /^[+-]/.test(line) && RISKY_SETTING.test(line))),
  );
  const size = changedLines.length > 300 ? 0.2 : changedLines.length > 100 ? 0.1 : 0;
  const value = clamp(KIND_RISK[riskiest] + size + (touchesLimits ? 0.25 : 0));
  const reasons = [`Touches ${KIND_LABEL[riskiest]}`];
  if (touchesLimits) reasons.push('changes a limit, pool, timeout or retry setting');
  if (size) reasons.push(`${changedLines.length} changed lines`);
  return { value, reason: reasons.join('; ') };
}

export function serviceSignal(fpService: string | undefined, changeService: string | undefined): Signal {
  if (!fpService || !changeService) return { value: 0.5 };
  return fpService.toLowerCase() === changeService.toLowerCase()
    ? { value: 1, reason: `Same service: ${changeService}` }
    : { value: 0, reason: `Different service: ${changeService}` };
}

export function scoreCandidate(fp: Fingerprint, candidate: ChangeCandidate): ScoredSuspect {
  const signals: Record<keyof ScoreBreakdown, Signal> = {
    time: timeSignal(candidate.landedAt, fp.firstSeen),
    file: fileSignal(fp, candidate.files),
    line: lineSignal(fp, candidate.files),
    risk: riskSignal(candidate.files),
    service: serviceSignal(fp.service, candidate.service),
  };
  const keys = Object.keys(WEIGHTS) as (keyof ScoreBreakdown)[];
  const breakdown = Object.fromEntries(keys.map((key) => [key, clamp(signals[key].value)])) as ScoreBreakdown;
  // A change that landed after the incident cannot have caused it.
  const impossible = fp.firstSeen !== undefined && hoursBetween(candidate.landedAt, fp.firstSeen) < 0;
  const score = impossible ? 0 : keys.reduce((sum, key) => sum + WEIGHTS[key] * breakdown[key], 0);
  return {
    candidateId: candidate.id,
    score: Math.round(clamp(score) * 1000) / 1000,
    breakdown,
    reasons: keys.map((key) => signals[key].reason).filter((reason): reason is string => reason !== undefined),
  };
}

/** Highest score first; ties go to the change that landed last. */
export function scoreCandidates(fp: Fingerprint, candidates: ChangeCandidate[], limit = MAX_SUSPECTS): ScoredSuspect[] {
  const landed = new Map(candidates.map((candidate) => [candidate.id, Date.parse(candidate.landedAt)]));
  return candidates
    .map((candidate) => scoreCandidate(fp, candidate))
    .sort((a, b) => b.score - a.score || (landed.get(b.candidateId) ?? 0) - (landed.get(a.candidateId) ?? 0))
    .slice(0, limit);
}
