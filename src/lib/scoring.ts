/** Deterministic ticket-level scoring and one-to-one label alignment (spec 08). */
import {
  DeciderSchema,
  ExpectedLabelsSchema,
  NO_ARTICLE,
  TicketResultSchema,
  type Article,
  type Decider,
  type ExpectedLabel,
  type TicketResult,
} from './schemas.js';
import { InputError } from './tickets.js';

export function rate(numerator: number, denominator: number) {
  return { numerator, denominator, value: denominator ? numerator / denominator : null };
}
export type Rate = ReturnType<typeof rate>;

export function acceptable(articleId: string | null, label: ExpectedLabel): boolean {
  return articleId === null
    ? label.expected_status === 'no_match'
    : label.expected_article_ids.includes(articleId);
}

export function isExact(result: TicketResult, label: ExpectedLabel): boolean {
  if (result.status !== label.expected_status) return false;
  if (result.status === 'no_match') return !('articleId' in result);
  return acceptable(result.articleId, label);
}

function checkLabel(label: ExpectedLabel, known?: ReadonlySet<string>) {
  if (!label.reviewed_by?.trim() || !label.reviewed_at?.trim()) throw new InputError('Unreviewed label');
  const ids = label.expected_article_ids;
  if (new Set(ids).size !== ids.length) throw new InputError('Duplicate acceptable article ID');
  if (ids.some((id) => !id.trim() || id === NO_ARTICLE || (known && !known.has(id))))
    throw new InputError('Unknown acceptable article ID');
}

/** Preserve ticket order even when reviewers submitted the labels out of order. */
export function joinLabels(
  ids: readonly string[],
  labels: unknown,
  known?: ReadonlySet<string>,
): ExpectedLabel[] {
  const parsed = ExpectedLabelsSchema.safeParse(labels);
  if (!parsed.success) throw new InputError('Invalid scoring labels');
  if (!ids.length || parsed.data.length !== ids.length)
    throw new InputError('Expected one label per ticket in a nonempty set');
  const byId = new Map(parsed.data.map((label) => [label.ticket_id, label]));
  if (byId.size !== ids.length || new Set(ids).size !== ids.length)
    throw new InputError('Duplicate ticket ID');
  return ids.map((id) => {
    const label = byId.get(id);
    if (!label) throw new InputError('Missing label or unexpected ticket ID');
    checkLabel(label, known);
    return label;
  });
}

function checkResult(result: TicketResult, known?: ReadonlySet<string>) {
  if (!TicketResultSchema.safeParse(result).success) throw new InputError('Invalid ticket result');
  if (!known) return;
  const { matcher, classifier, rules } = result.trail;
  const ids = matcher?.candidates.map((c) => c.articleId) ?? [];
  if ('articleId' in result) ids.push(result.articleId);
  // A rule hit explicitly marked as missing is diagnostic only.
  if (rules && 'hits' in rules)
    ids.push(
      ...rules.hits.filter((hit) => !hit.reasons.includes('article_missing')).map((hit) => hit.articleId),
    );
  if (classifier && 'top' in classifier)
    ids.push(...classifier.top.map((c) => c.articleId).filter((id) => id !== NO_ARTICLE));
  if (ids.some((id) => !known.has(id))) throw new InputError('Unknown article ID in result');
}

function evaluate(result: TicketResult, label: ExpectedLabel) {
  const expected = label.expected_status !== 'no_match';
  const selected = 'articleId' in result;
  const correct = selected && acceptable(result.articleId, label);
  return {
    expected,
    correct,
    exact: isExact(result, label),
    falseMatch: selected && !correct,
    missed: expected && result.status === 'no_match',
    deferred: result.status === 'deferred',
    failed: result.status === 'failed',
    decider: 'decidedBy' in result ? result.decidedBy : null,
  };
}

type Evaluation = ReturnType<typeof evaluate>;

function deciderRates(rows: Evaluation[]) {
  const byDecider = {} as Record<Decider, { share: Rate; accuracy: Rate }>;
  for (const name of DeciderSchema.options) {
    const credited = rows.filter((row) => row.decider === name);
    byDecider[name] = {
      share: rate(credited.length, rows.length),
      accuracy: rate(credited.filter((r) => r.exact).length, credited.length),
    };
  }
  return byDecider;
}

export function score(
  results: readonly TicketResult[],
  labels: readonly ExpectedLabel[],
  articles?: readonly Article[],
) {
  const known = articles && new Set(articles.map((a) => a.id));
  for (const result of results) checkResult(result, known);
  const aligned = joinLabels(
    results.map((r) => r.ticketId),
    labels,
    known,
  );
  const rows = results.map((result, i) => evaluate(result, aligned[i]!));
  const n = rows.length;
  const positives = rows.filter((r) => r.expected).length;
  const decisions = rows.filter((r) => r.decider !== null).length;
  const exact = rows.filter((r) => r.exact).length;
  return {
    exact: rate(exact, n),
    articleAccuracy: rate(rows.filter((r) => r.correct).length, positives),
    falseMatchRate: rate(rows.filter((r) => r.falseMatch).length, n),
    missedMatchRate: rate(rows.filter((r) => r.missed).length, positives),
    noMatchRecall: rate(rows.filter((r) => !r.expected && r.exact).length, n - positives),
    coverage: rate(decisions, n),
    decisionAccuracy: rate(exact, decisions),
    deferralRate: rate(rows.filter((r) => r.deferred).length, n),
    failureRate: rate(rows.filter((r) => r.failed).length, n),
    byDecider: deciderRates(rows),
  };
}
export type Scores = ReturnType<typeof score>;
