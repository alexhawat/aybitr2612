/**
 * Builds results and the terminal summary. No model is used.
 * Specification: docs/specs/06-render-and-output.md
 */
import type { Article, ParsedTicket, RunOutput, TicketResult, Trail } from './schemas.js';
import { NotImplementedError } from './not-implemented.js';

export interface RenderInput {
  ticket: ParsedTicket;
  /** Null means no match. */
  article: Article | null;
  trail: Trail;
  lowConfidence: boolean;
  kbFromSnapshot: boolean;
}

/** True for orchestration wrapper articles, which yield needs_child_error. */
export function isOrchestrationWrapper(_article: Article): boolean {
  throw new NotImplementedError('isOrchestrationWrapper', 'stage 4');
}

export function renderResult(_input: RenderInput): TicketResult {
  throw new NotImplementedError('renderResult', 'stage 4');
}

export function renderFailure(_ticketId: string, _error: string, _kbFromSnapshot: boolean): TicketResult {
  throw new NotImplementedError('renderFailure', 'stage 4');
}

export function summarize(_results: readonly TicketResult[]): RunOutput['summary'] {
  throw new NotImplementedError('summarize', 'stage 4');
}

export function formatSummaryTable(_output: RunOutput): string {
  throw new NotImplementedError('formatSummaryTable', 'stage 4');
}
