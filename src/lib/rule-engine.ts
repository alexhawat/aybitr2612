/**
 * Evaluates the rules against one ticket.
 * Specification: docs/specs/03-rules.md
 */
import type { Article, ParsedTicket, RuleOutcome } from './schemas.js';
import type { Rule } from './rules.js';
import { NotImplementedError } from './not-implemented.js';

export interface RuleEngineOptions {
  /** False with --no-rules: every decision becomes a hint. */
  rulesDecide: boolean;
}

export function evaluateRules(
  _ticket: ParsedTicket,
  _rules: readonly Rule[],
  _articles: readonly Article[],
  _options: RuleEngineOptions,
): RuleOutcome {
  throw new NotImplementedError('evaluateRules', 'stage 7');
}
