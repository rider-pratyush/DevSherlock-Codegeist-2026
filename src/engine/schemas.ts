// Shared data shapes for the investigation engine. Zod schemas validate everything that crosses a
// trust boundary: LLM output, queue payloads and stored case state.
import { z } from 'zod';

// ---------- Fingerprint ----------

export const StackFrameSchema = z.object({
  raw: z.string(),
  /** Fully qualified class (Java/Kotlin) or empty when unknown. */
  className: z.string().optional(),
  method: z.string().optional(),
  /** File as written in the trace: a bare name for Java, usually a path for JS/Python. */
  file: z.string(),
  line: z.number().int().positive(),
  /** Best guess at the repo path suffix, e.g. com/tesserapay/payments/CheckoutService.java */
  pathHint: z.string(),
  /** False for JDK, framework and dependency frames. */
  inApp: z.boolean(),
});
export type StackFrame = z.infer<typeof StackFrameSchema>;

export const EndpointSchema = z.object({
  method: z.string().optional(),
  path: z.string(),
});
export type Endpoint = z.infer<typeof EndpointSchema>;

export const FingerprintSchema = z.object({
  exceptionClasses: z.array(z.string()),
  message: z.string().optional(),
  frames: z.array(StackFrameSchema),
  endpoints: z.array(EndpointSchema),
  service: z.string().optional(),
  /** ISO 8601, UTC. */
  firstSeen: z.string().optional(),
});
export type Fingerprint = z.infer<typeof FingerprintSchema>;

// ---------- Evidence ----------

export const EvidenceIdSchema = z.string().regex(/^E\d+$/, 'evidence IDs look like E1');

export const EvidenceKindSchema = z.enum(['issue', 'change', 'incident', 'runbook']);

export const EvidenceItemSchema = z.object({
  id: EvidenceIdSchema,
  kind: EvidenceKindSchema,
  title: z.string(),
  url: z.string(),
  /** Short text the LLM sees. Never a raw telemetry dump. */
  snippet: z.string(),
  timestamp: z.string().optional(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

// ---------- Changes and scoring ----------

export const HunkSchema = z.object({
  oldStart: z.number().int().nonnegative(),
  oldLines: z.number().int().nonnegative(),
  newStart: z.number().int().nonnegative(),
  newLines: z.number().int().nonnegative(),
  /** Diff body lines with their leading ' ', '+' or '-'. */
  lines: z.array(z.string()),
});
export type Hunk = z.infer<typeof HunkSchema>;

export const ChangedFileSchema = z.object({
  path: z.string(),
  hunks: z.array(HunkSchema),
});
export type ChangedFile = z.infer<typeof ChangedFileSchema>;

export const ChangeCandidateSchema = z.object({
  /** Stable key such as "pr:47" or "commit:abc123". */
  id: z.string(),
  kind: z.enum(['pr', 'commit']),
  title: z.string(),
  url: z.string(),
  author: z.string().optional(),
  /** When the change landed (merge or commit time), ISO 8601. */
  landedAt: z.string(),
  service: z.string().optional(),
  files: z.array(ChangedFileSchema),
});
export type ChangeCandidate = z.infer<typeof ChangeCandidateSchema>;

export const ScoreBreakdownSchema = z.object({
  time: z.number().min(0).max(1),
  file: z.number().min(0).max(1),
  line: z.number().min(0).max(1),
  risk: z.number().min(0).max(1),
  service: z.number().min(0).max(1),
});
export type ScoreBreakdown = z.infer<typeof ScoreBreakdownSchema>;

export const ScoredSuspectSchema = z.object({
  candidateId: z.string(),
  score: z.number().min(0).max(1),
  breakdown: ScoreBreakdownSchema,
  /** Human-readable reasons shown in the evidence ledger. */
  reasons: z.array(z.string()),
});
export type ScoredSuspect = z.infer<typeof ScoredSuspectSchema>;

// ---------- LLM output (ranking + hypotheses, one call) ----------

/**
 * What the model returns. `evidence` may be empty or cite unknown IDs here; `verify` moves such
 * claims to the rejected list instead of failing the whole response.
 */
export const DraftClaimSchema = z.object({
  text: z.string().min(1),
  evidence: z.array(z.string()).default([]),
});
export type DraftClaim = z.infer<typeof DraftClaimSchema>;

export const DraftHypothesisSchema = z.object({
  title: z.string().min(1),
  /** ChangeCandidate id of the suspected cause. */
  suspectId: z.string().min(1),
  confidence: z.number().min(0).max(1),
  claims: z.array(DraftClaimSchema).min(1),
  fix: z
    .object({
      summary: z.string(),
      /** Unified diff text, shown to the user and never applied automatically. */
      patch: z.string().optional(),
    })
    .optional(),
});
export type DraftHypothesis = z.infer<typeof DraftHypothesisSchema>;

export const RankingOutputSchema = z.object({
  hypotheses: z.array(DraftHypothesisSchema).min(1).max(5),
});
export type RankingOutput = z.infer<typeof RankingOutputSchema>;

// ---------- Verified results ----------

/** A claim that survived verification. A claim without evidence is invalid by definition. */
export const ClaimSchema = z.object({
  text: z.string().min(1),
  evidence: z.array(EvidenceIdSchema).min(1),
});
export type Claim = z.infer<typeof ClaimSchema>;

export const HypothesisSchema = DraftHypothesisSchema.extend({
  claims: z.array(ClaimSchema).min(1),
});
export type Hypothesis = z.infer<typeof HypothesisSchema>;

export const VerifierOutputSchema = z.object({
  verdicts: z.array(
    z.object({
      /** Index of the claim in the list sent to the verifier. */
      claim: z.number().int().nonnegative(),
      supported: z.boolean(),
      /** The claim blames the place the error surfaced, not the change that caused it. */
      symptomNotSource: z.boolean().default(false),
      reason: z.string(),
    }),
  ),
});
export type VerifierOutput = z.infer<typeof VerifierOutputSchema>;

export const RejectedClaimSchema = z.object({
  hypothesisTitle: z.string(),
  text: z.string(),
  evidence: z.array(z.string()),
  stage: z.enum(['evidence-id', 'verifier']),
  reason: z.string(),
});
export type RejectedClaim = z.infer<typeof RejectedClaimSchema>;

// ---------- Case state ----------

export const CaseStepSchema = z.enum(['fingerprint', 'gather', 'score', 'hypothesize', 'verify']);
export type CaseStep = z.infer<typeof CaseStepSchema>;

export const CaseStateSchema = z.object({
  caseId: z.string(),
  issueKey: z.string(),
  status: z.enum(['queued', 'running', 'done', 'failed']),
  step: CaseStepSchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** True when the LLM step failed and results come from the heuristic score alone. */
  heuristicOnly: z.boolean().default(false),
  /** False until the verifier call has checked the claims; the panel must say so. */
  verifierRan: z.boolean().default(false),
  fingerprint: FingerprintSchema.optional(),
  evidence: z.array(EvidenceItemSchema).default([]),
  /** Change id -> evidence ID. */
  changeEvidence: z.record(z.string(), EvidenceIdSchema).default({}),
  suspects: z.array(ScoredSuspectSchema).default([]),
  hypotheses: z.array(HypothesisSchema).default([]),
  rejected: z.array(RejectedClaimSchema).default([]),
  /** Sources that could not be read, so the user knows what the result is missing. */
  warnings: z.array(z.string()).default([]),
  error: z.string().optional(),
});
export type CaseState = z.infer<typeof CaseStateSchema>;
