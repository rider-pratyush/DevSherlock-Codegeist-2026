// Shapes shared by the panel and its resolver. Types only, so no backend code reaches the UI bundle.
import type { summarizeCase } from './actions/getCase';
import type { EvidenceItem } from './engine/schemas';
import type { RcaPost } from './store/cases';

export interface PanelState {
  issueKey: string;
  investigation?: ReturnType<typeof summarizeCase> & { evidence: EvidenceItem[]; rca?: RcaPost };
}
export type PanelResult = { ok: true; state: PanelState } | { ok: false; message: string };
