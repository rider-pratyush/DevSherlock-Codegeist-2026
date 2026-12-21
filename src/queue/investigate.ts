// Queue consumer: runs the slow part of an investigation in the background.
import type { AsyncEvent } from '@forge/events';
import { runInvestigation, type InvestigationEvent } from '../engine/investigate';

export async function handler(event: AsyncEvent<InvestigationEvent>): Promise<void> {
  await runInvestigation(event.body.caseId);
}
