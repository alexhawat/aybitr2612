/**
 * Tier 1 rule data. Adding a failure type is one entry plus one test case.
 * Specification: docs/specs/03-rules.md
 */
import type { ParsedTicket } from './schemas.js';

export interface Rule {
  id: string;
  articleId: string;
  /** The article's last_updated when the rule was written. */
  articleLastUpdated: string;
  /** Every expression must match in innermostError. May be empty for guard-only rules. */
  all: readonly RegExp[];
  /**
   * Category areas the article is compatible with. When the ticket carries an
   * informative category in another area, the rule gives a hint instead.
   */
  categoryAreas?: readonly string[];
  /** Conditions on the parsed ticket: step names, flags, duration. */
  guard?: (ticket: ParsedTicket) => boolean;
}

/** The rule table from the specification is added in stage 7. */
export const RULES: readonly Rule[] = [];
