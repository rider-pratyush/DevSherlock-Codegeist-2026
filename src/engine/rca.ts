// Builds the root-cause comment a user can approve. Every claim links to its evidence.
import type { AdfDoc, AdfNode } from '../integrations/adf';
import type { CaseState } from './schemas';

const text = (value: string, marks?: AdfNode['marks']): AdfNode => ({ type: 'text', text: value, ...(marks ? { marks } : {}) });
const bold = (value: string) => text(value, [{ type: 'strong' }]);
const paragraph = (...content: AdfNode[]): AdfNode => ({ type: 'paragraph', content });

/** Undefined when there is nothing worth posting. */
export function rcaComment(state: CaseState): AdfDoc | undefined {
  const top = state.hypotheses[0];
  if (state.status !== 'done' || !top) return undefined;
  const evidence = new Map(state.evidence.map((item) => [item.id, item]));
  const link = (id: string): AdfNode => {
    const url = evidence.get(id)?.url;
    return url && /^https:\/\//.test(url) ? text(id, [{ type: 'link', attrs: { href: url } }]) : text(id);
  };
  const cite = (ids: string[]) => [text(' ['), ...ids.flatMap((id, i) => (i === 0 ? [link(id)] : [text(', '), link(id)])), text(']')];

  const suspectId = state.changeEvidence[top.suspectId];
  const suspect = suspectId ? evidence.get(suspectId) : undefined;
  const checked = state.verifierRan
    ? 'Each claim was checked against its evidence.'
    : 'The AI verifier did not run on this result, so check the claims before relying on them.';

  return {
    type: 'doc',
    version: 1,
    content: [
      { type: 'heading', attrs: { level: 3 }, content: [text('Probable root cause')] },
      paragraph(bold(top.title), text(` (confidence ${Math.round(top.confidence * 100)}%)`)),
      ...(suspect && suspectId ? [paragraph(text('Suspect change: '), text(suspect.title), ...cite([suspectId]))] : []),
      { type: 'bulletList', content: top.claims.map((claim) => ({ type: 'listItem', content: [paragraph(text(claim.text), ...cite(claim.evidence))] })) },
      ...(top.fix?.summary ? [paragraph(bold('Suggested fix: '), text(top.fix.summary))] : []),
      ...(top.fix?.patch ? [{ type: 'codeBlock', attrs: { language: 'diff' }, content: [text(top.fix.patch)] }] : []),
      paragraph(text(`Found by DevSherlock (case ${state.caseId}). ${checked}`, [{ type: 'em' }])),
    ],
  };
}
