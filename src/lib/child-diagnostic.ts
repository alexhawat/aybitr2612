/** One definition of "this result needs the child error", shared by rendering and validation (spec 06). */
import type { ParsedTicket } from './schemas.js';

/**
 * An article is child-diagnostic when its resolution steps send the engineer to
 * the child run for the real error and then back to the knowledge base, and it
 * offers no fix of its own. KB-010 is not: it lists its own fixes per cause.
 *
 * Membership is reviewed, like a tier 1 rule. A new article renders as `matched`
 * until someone checks it against this criterion and adds its ID here.
 */
export const CHILD_DIAGNOSTIC_ARTICLES: ReadonlySet<string> = new Set(['KB-009', 'KB-016']);

/** True for a pure wrapper ticket, or when the selected article only points at the child run. */
export function requiresChildError(ticket: Pick<ParsedTicket, 'flags'>, articleId: string): boolean {
  return ticket.flags.wrapperOnly || CHILD_DIAGNOSTIC_ARTICLES.has(articleId);
}
