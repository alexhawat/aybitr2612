import articles from '../../data/kb-articles.json';
import { TicketResultSchema, type ExpectedLabel, type TicketResult } from '../../src/lib/schemas.js';

const base = { summary: 'Test', action: 'Review', flags: { lowConfidence: false, kbFromSnapshot: true } };
export function abstain(ticketId: string, nearest = false): TicketResult {
  const candidate = { articleId: 'KB-001', evidence: 'failed', reasoning: 'Mismatch' };
  const candidates = nearest ? [candidate] : [];
  return TicketResultSchema.parse({
    ...base,
    ticketId,
    status: 'no_match',
    decidedBy: nearest ? 'matcher+judge' : 'matcher',
    ...(nearest
      ? { nearest: { articleId: 'KB-001', articleTitle: articles[0]!.title, rejectedBecause: 'Mismatch' } }
      : {}),
    trail: {
      matcher: { answer: 'none', confidence: 0.9, candidates, summary: 'Insufficient' },
      verify: { route: nearest ? 'judge' : 'render', reasons: ['none'], candidates },
      ...(nearest
        ? {
            judge: {
              accepted: null,
              unavailable: false,
              verdicts: [{ articleId: 'KB-001', outcome: 'rejected', reason: 'Mismatch' }],
            },
          }
        : {}),
    },
  });
}
export function select(
  ticketId: string,
  articleId: string,
  status: 'matched' | 'needs_child_error' = 'matched',
): TicketResult {
  const article = articles.find((a) => a.id === articleId);
  return TicketResultSchema.parse({
    ...base,
    ticketId,
    status,
    articleId,
    decidedBy: 'classifier',
    articleTitle: article?.title ?? 'Unknown',
    resolutionSteps: article?.resolution_steps ?? ['Test'],
    trail: {
      classifier: {
        kind: 'decided',
        provider: 'openai',
        modelId: 'gpt-6-luna',
        articleId,
        top: [{ articleId, probability: 1 }],
      },
    },
  });
}
export function replay(label: ExpectedLabel) {
  return label.expected_status === 'no_match'
    ? abstain(label.ticket_id)
    : select(label.ticket_id, label.expected_article_ids[0]!, label.expected_status);
}
