/** Deterministic field provenance and terminal status selection (spec 06). */
import { requiresChildError } from './child-diagnostic.js';
import {
  checkTicketResult,
  TicketResultSchema,
  type Article,
  type ParsedTicket,
  type Trail,
  type TicketResult,
} from './schemas.js';

const recovery = {
  input: ['The input row failed validation.', 'Supply a nonblank ticket_info string and retry.'],
  rules: ['Rule evaluation failed.', 'Review the ticket and rule configuration before retrying.'],
  classifier: ['Classification failed.', 'Check decision model access and retry.'],
  matcher: [
    'Matching failed.',
    'Check the OpenAI or Anthropic API key, or sign in locally with Codex or Claude Code and use --local-subscription. Retry matching.',
  ],
  verify: ['Verification failed.', 'Check the original error text and retry verification.'],
  judge: ['A required judge check was unavailable.', 'Retry the unavailable judge check.'],
  render: ['Result assembly failed.', 'Check the selected article and retry.'],
  processing: ['Ticket processing failed.', 'Review the input and retry this ticket.'],
} as const;
export type FailureStage = keyof typeof recovery;
export interface RenderInput {
  ticket: ParsedTicket;
  articles: readonly Article[];
  trail: Trail;
  tiers: readonly number[];
  kbFromSnapshot: boolean;
  judgePolicy?: 'off' | 'auto' | 'always';
  lowConfidence?: boolean;
  failure?: { stage: FailureStage; error: unknown };
}

/** Only fixed operational messages may cross the error boundary. */
export function sanitize(error: unknown): string {
  const message = error instanceof Error ? error.message : error;
  switch (message) {
    case 'Missing ticket_info':
    case 'Invalid ticket':
    case 'Missing credentials':
    case 'Timeout':
    case 'Invalid response':
    case 'No verified candidates':
    case 'Unavailable':
      return message;
    default:
      return 'Processing error';
  }
}

export function renderFailure(
  ticketId: string,
  error: unknown,
  kbFromSnapshot: boolean,
  options: { stage?: FailureStage; trail?: Trail } = {},
): TicketResult {
  const cause = sanitize(error);
  const stage = options.stage ?? (cause === 'Missing ticket_info' ? 'input' : 'processing');
  const [summary, action] = recovery[stage];
  const trail = options.trail ?? {};
  const lowConfidence = Boolean(trail.judge?.unavailable && !trail.judge.accepted);
  return TicketResultSchema.parse({
    ticketId,
    status: 'failed',
    error: cause,
    summary,
    action,
    flags: { kbFromSnapshot, lowConfidence },
    trail,
  });
}

// KB-016 has no note: it is child-diagnostic, so it always carries the child-run action.
const notes = new Map([
  ['KB-010', 0],
  ['KB-017', 2],
]);
function operationalNote(article: Article, ticket: ParsedTicket) {
  const index = notes.get(article.id);
  if (index === undefined) return;
  if (
    index === 2 &&
    !(
      ticket.targetChain.at(-1) === 'Wait for non-empty file' &&
      /\bactivity tim(?:ed|es) out\b/i.test(ticket.innermostError)
    )
  )
    return;
  return article.resolution_steps[index];
}

function earlySummary(article: Article, ticket: ParsedTicket) {
  for (const value of [ticket.innermostError, ticket.description]) {
    const line = value
      ?.split(/[\r\n]/)
      .map((s) => s.trim())
      .find(Boolean);
    if (line) return article.title + ' - ' + Array.from(line).slice(0, 200).join('');
  }
  return article.title;
}

function sourceArticle(articles: readonly Article[], id: string) {
  const article = articles.find((a) => a.id === id);
  if (!article) throw new Error('Article missing from loaded KB');
  return article;
}

function selection({ rules, classifier, judge, matcher }: Trail) {
  if (rules?.kind === 'decided') return rules.articleId;
  if (classifier?.kind === 'decided') return classifier.articleId;
  if (judge) return judge.accepted;
  return matcher?.answer === 'none' ? null : matcher?.answer;
}

function provenance({ trail, ticket }: RenderInput, article: Article) {
  const { rules, classifier, matcher, judge, verify } = trail;
  if (rules?.kind === 'decided')
    return {
      decidedBy: 'rule',
      ruleId: rules.ruleId,
      evidence: rules.evidence,
      ...rules.explanation,
      summary: earlySummary(article, ticket),
    };
  if (classifier?.kind === 'decided')
    return {
      decidedBy: 'classifier',
      summary: earlySummary(article, ticket),
      reasoning:
        'The classifier ranked ' +
        article.id +
        ' first with probability ' +
        classifier.top[0]!.probability +
        '. The decision passed the configured selection checks.',
    };
  const verified = verify?.candidates.find((c) => c.articleId === article.id);
  if (!verified || !matcher) throw new Error('Missing verified candidate');
  return {
    decidedBy: judge ? 'matcher+judge' : 'matcher',
    evidence: verified.evidence,
    reasoning: verified.reasoning,
    summary: matcher.answer === article.id ? matcher.summary : article.title,
  };
}

function selected(input: RenderInput, id: string) {
  const article = sourceArticle(input.articles, id);
  const child = requiresChildError(input.ticket, id);
  const action = child
    ? 'Open the failed child run and run the resolver on its underlying error.'
    : operationalNote(article, input.ticket);
  return {
    status: child ? 'needs_child_error' : 'matched',
    articleId: id,
    articleTitle: article.title,
    resolutionSteps: article.resolution_steps,
    ...provenance(input, article),
    ...(action ? { action } : {}),
  };
}

function abstention({ trail, ticket, articles }: RenderInput) {
  const { judge, matcher } = trail;
  const rejected = judge?.verdicts.find((v) => v.outcome === 'rejected');
  const nearest = rejected
    ? {
        articleId: rejected.articleId,
        articleTitle: sourceArticle(articles, rejected.articleId).title,
        rejectedBecause: rejected.reason,
      }
    : null;
  const changed = judge && matcher?.answer !== 'none';
  return {
    status: 'no_match',
    decidedBy: judge ? 'matcher+judge' : 'matcher',
    summary: changed ? 'No candidate explained this ticket.' : matcher?.summary,
    // No article is selected here, so only the parsed wrapper flag applies.
    action: ticket.flags.wrapperOnly
      ? 'Obtain the failed child error and resubmit.'
      : 'Escalate for engineering review and possible KB coverage.',
    ...(nearest ? { nearest } : {}),
  };
}

function outcome(input: RenderInput) {
  const id = selection(input.trail);
  if (id) return selected(input, id);
  if (input.tiers.includes(3)) return abstention(input);
  return {
    status: 'deferred',
    summary: input.trail.classifier
      ? 'Classification did not yield a decision.'
      : 'No enabled rule decided this ticket.',
    action: 'Run with tier 3 enabled or request manual review.',
  };
}

function failure({ trail, tiers, failure }: RenderInput): RenderInput['failure'] {
  if (failure) return failure;
  if (trail.judge?.unavailable && !trail.judge.accepted) return { stage: 'judge', error: 'Unavailable' };
  if (trail.verify?.route === 'failed') return { stage: 'verify', error: 'No verified candidates' };
  if (!tiers.includes(3) && trail.classifier?.kind === 'error')
    return { stage: 'classifier', error: trail.classifier.reason };
  if (tiers.includes(3) && selection(trail) === undefined) return { stage: 'matcher', error: 'Unavailable' };
}

function warning({ trail, lowConfidence, judgePolicy }: RenderInput) {
  const { judge, matcher, verify } = trail;
  if (!matcher) return false;
  if (judge) return judge.unavailable || (judge.accepted ?? 'none') !== matcher.answer;
  if (judgePolicy && judgePolicy !== 'off') return false;
  return lowConfidence ?? Boolean(verify?.reasons.some((r) => r !== 'none'));
}

export function renderResult(input: RenderInput): TicketResult {
  const { ticket, articles, kbFromSnapshot, trail } = input;
  const failed = failure(input);
  if (failed) return renderFailure(ticket.id, failed.error, kbFromSnapshot, { stage: failed.stage, trail });
  const row = TicketResultSchema.parse({
    ticketId: ticket.id,
    trail,
    flags: { kbFromSnapshot, lowConfidence: warning(input) },
    ...outcome(input),
  });
  checkTicketResult(row, ticket, articles);
  return row;
}
