/**
 * Checks the matcher's output and routes to render or judge.
 * Specification: docs/specs/05-matcher-verify-judge.md
 */
import type {
  Article,
  ClassifierOutcome,
  MatcherOutput,
  ParsedTicket,
  RuleOutcome,
  ThresholdSet,
  VerifyOutcome,
} from './schemas.js';
import { NotImplementedError } from './not-implemented.js';

export interface VerifyInput {
  ticket: ParsedTicket;
  matcher: MatcherOutput;
  articles: readonly Article[];
  rules: RuleOutcome;
  classifier: ClassifierOutcome;
  thresholds: ThresholdSet;
}

export function verifyMatcherOutput(_input: VerifyInput): VerifyOutcome {
  throw new NotImplementedError('verifyMatcherOutput', 'stage 4');
}
