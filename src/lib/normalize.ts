/**
 * Whitespace and quote normalisation for the evidence check.
 * Specification: docs/specs/05-matcher-verify-judge.md
 */
import { NotImplementedError } from './not-implemented.js';

/** Minimum evidence length after normalisation. */
export const MIN_EVIDENCE_LENGTH = 12;

export function normalizeText(_text: string): string {
  throw new NotImplementedError('normalizeText', 'stage 4');
}

export function evidenceIsInTicket(_evidence: string, _rawText: string): boolean {
  throw new NotImplementedError('evidenceIsInTicket', 'stage 4');
}
