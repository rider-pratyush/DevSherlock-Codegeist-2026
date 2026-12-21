// Steps 4-6: one call ranks suspects and writes hypotheses, then code and a second call verify them.
import { askJson, type ChatFn } from '../integrations/llm';
import { hypothesisPrompt, verifierPrompt, type HypothesisPromptInput } from './prompts';
import { RankingOutputSchema, VerifierOutputSchema, type DraftHypothesis } from './schemas';
import { applyVerdicts, checkEvidenceIds, type VerifyResult } from './verify';

export interface HypothesisResult extends VerifyResult {
  /** The LLM ranking failed, so these come from the heuristic score alone. */
  heuristicOnly: boolean;
  /** False when the verifier call failed and only the evidence-ID check ran. */
  verifierRan: boolean;
}

/** Fallback hypotheses built from the scorer's own reasons. */
export function heuristicHypotheses(input: HypothesisPromptInput): DraftHypothesis[] {
  const titles = new Map(input.changes.map((change) => [change.id, change.title]));
  return input.suspects.slice(0, 3).flatMap((suspect) => {
    const evidenceId = input.changeEvidence[suspect.candidateId];
    if (!evidenceId || suspect.score === 0 || suspect.reasons.length === 0) return [];
    return [{
      title: `Possible cause: ${titles.get(suspect.candidateId) ?? suspect.candidateId}`,
      suspectId: suspect.candidateId,
      // Heuristics can't show a mechanism, so confidence stays low.
      confidence: Math.round(Math.min(0.5, suspect.score / 2) * 100) / 100,
      claims: suspect.reasons.map((text) => ({ text, evidence: [evidenceId] })),
    }];
  });
}

export async function hypothesize(
  input: HypothesisPromptInput,
  send?: ChatFn,
  /** Called just before the verifier call, to report progress. */
  onVerify?: () => Promise<void>,
): Promise<HypothesisResult> {
  const suspectIds = input.suspects.map((suspect) => suspect.candidateId);
  let drafts: DraftHypothesis[];
  try {
    drafts = (await askJson(RankingOutputSchema, hypothesisPrompt(input), send)).hypotheses;
  } catch (error) {
    console.error('Hypothesis call failed, using the heuristic ranking:', error instanceof Error ? error.name : 'unknown');
    const checked = checkEvidenceIds(heuristicHypotheses(input), input.evidence, suspectIds);
    return { ...checked, heuristicOnly: true, verifierRan: false };
  }

  const checked = checkEvidenceIds(drafts, input.evidence, suspectIds);
  if (checked.hypotheses.length === 0) return { ...checked, heuristicOnly: false, verifierRan: false };
  await onVerify?.();
  try {
    const prompt = verifierPrompt({ ...input, hypotheses: checked.hypotheses });
    const verified = applyVerdicts(checked.hypotheses, await askJson(VerifierOutputSchema, prompt, send));
    return {
      hypotheses: verified.hypotheses,
      rejected: [...checked.rejected, ...verified.rejected],
      heuristicOnly: false,
      verifierRan: true,
    };
  } catch (error) {
    console.error('Verifier call failed, only evidence IDs were checked:', error instanceof Error ? error.name : 'unknown');
    return { ...checked, heuristicOnly: false, verifierRan: false };
  }
}
