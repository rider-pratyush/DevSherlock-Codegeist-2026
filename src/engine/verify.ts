// Step 6: keep only claims that evidence supports. Everything removed goes to the rejected list.
import type { DraftHypothesis, EvidenceItem, Hypothesis, RejectedClaim, VerifierOutput } from './schemas';

export interface VerifyResult {
  hypotheses: Hypothesis[];
  rejected: RejectedClaim[];
}

/** Code check: every claim cites at least one evidence ID, and every cited ID exists. */
export function checkEvidenceIds(
  drafts: DraftHypothesis[],
  evidence: Pick<EvidenceItem, 'id'>[],
  suspectIds: string[],
): VerifyResult {
  const known = new Set(evidence.map((item) => item.id));
  const suspects = new Set(suspectIds);
  const hypotheses: Hypothesis[] = [];
  const rejected: RejectedClaim[] = [];

  for (const draft of drafts) {
    const claims: Hypothesis['claims'] = [];
    for (const claim of draft.claims) {
      const cited = [...new Set(claim.evidence)];
      const unknown = cited.filter((id) => !known.has(id));
      let reason: string | undefined;
      if (!suspects.has(draft.suspectId)) reason = `Blames ${draft.suspectId}, which is not one of the suspect changes`;
      else if (cited.length === 0) reason = 'Cites no evidence';
      else if (unknown.length > 0) reason = `Cites evidence that does not exist: ${unknown.join(', ')}`;

      if (reason) rejected.push({ hypothesisTitle: draft.title, text: claim.text, evidence: cited, stage: 'evidence-id', reason });
      else claims.push({ text: claim.text, evidence: cited });
    }
    if (claims.length > 0) hypotheses.push({ ...draft, claims });
  }
  return { hypotheses, rejected };
}

export interface NumberedClaim {
  claim: number;
  hypothesisTitle: string;
  suspectId: string;
  text: string;
  evidence: string[];
}

/** Flat numbering shared by the verifier prompt and `applyVerdicts`. */
export function numberClaims(hypotheses: Hypothesis[]): NumberedClaim[] {
  return hypotheses
    .flatMap((h) => h.claims.map((c) => ({ hypothesisTitle: h.title, suspectId: h.suspectId, text: c.text, evidence: c.evidence })))
    .map((c, claim) => ({ claim, ...c }));
}

/** Apply the verifier's verdicts. A claim with no verdict is rejected, not assumed true. */
export function applyVerdicts(hypotheses: Hypothesis[], output: VerifierOutput): VerifyResult {
  const verdicts = new Map(output.verdicts.map((verdict) => [verdict.claim, verdict]));
  const rejected: RejectedClaim[] = [];
  const kept: Hypothesis[] = [];
  let index = 0;

  for (const hypothesis of hypotheses) {
    const claims = hypothesis.claims.filter((claim) => {
      const verdict = verdicts.get(index++);
      if (verdict?.supported && !verdict.symptomNotSource) return true;
      const reason = !verdict
        ? 'The verifier gave no verdict'
        : verdict.symptomNotSource
          ? `Symptom, not source: ${verdict.reason}`
          : verdict.reason;
      rejected.push({ hypothesisTitle: hypothesis.title, text: claim.text, evidence: claim.evidence, stage: 'verifier', reason });
      return false;
    });
    if (claims.length > 0) {
      // Confidence drops with the share of claims that did not hold up.
      const confidence = Math.round(hypothesis.confidence * (claims.length / hypothesis.claims.length) * 100) / 100;
      kept.push({ ...hypothesis, claims, confidence });
    }
  }
  return { hypotheses: kept.sort((a, b) => b.confidence - a.confidence), rejected };
}
