/**
 * Tier 2: one choice question over the article IDs plus "none".
 * Questions are built at run time and passed to classifier.decide() per call.
 * Specification: docs/specs/04-classifier.md
 */
import type { Article, DecisionProvider, ParsedTicket } from '../../lib/schemas.js';
import type { ClassifierAnswer } from '../../lib/policy.js';
import { NotImplementedError } from '../../lib/not-implemented.js';

export const ARTICLE_CLASSIFIER_ID = 'article-classifier';

/** The fields of the parsed ticket sent to the decision model. */
export function buildClassifierState(_ticket: ParsedTicket): Record<string, unknown> {
  throw new NotImplementedError('buildClassifierState', 'stage 8');
}

/** One option per article, plus the escape option. */
export function buildArticleQuestion(_articles: readonly Article[]): unknown {
  throw new NotImplementedError('buildArticleQuestion', 'stage 8');
}

export async function classifyTicket(
  _ticket: ParsedTicket,
  _articles: readonly Article[],
  _provider: DecisionProvider,
  _modelId: string,
): Promise<ClassifierAnswer> {
  throw new NotImplementedError('classifyTicket', 'stage 8');
}
