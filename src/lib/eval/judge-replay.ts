/** Paired diagnostics use the same verified proposals and make no provider calls. */
import { parseTicket } from '../parse.js';
import { renderFailure, renderResult } from '../render.js';
import { isExact, rate } from '../scoring.js';
import type { TicketResult, RunOutput } from '../schemas.js';
import type { Dataset } from './datasets.js';

function withoutJudge(row: TicketResult, index: number, dataset: Dataset) {
  const { judge, matcher, verify, rules, classifier } = row.trail;
  // Earlier failures and bypasses remain exactly as observed.
  if (!judge || !matcher || !verify) return row;
  const input = dataset.rows[index]!;
  if (!('raw' in input)) throw new Error('Invalid ticket reached judging');
  const ticket = parseTicket(input.raw, input.position);
  const kbFromSnapshot = row.flags.kbFromSnapshot;
  if (matcher.answer !== 'none' && !verify.candidates.some((c) => c.articleId === matcher.answer))
    return renderFailure(row.ticketId, 'Invalid response', kbFromSnapshot, { stage: 'verify' });
  return renderResult({
    ticket,
    kbFromSnapshot,
    articles: dataset.kb.articles,
    tiers: [3],
    judgePolicy: 'off',
    trail: { rules, classifier, matcher, verify: { ...verify, route: 'render' } },
  });
}

function outcome(row: TicketResult) {
  return { status: row.status, articleId: 'articleId' in row ? row.articleId : null };
}

export function pairedReplay(output: RunOutput, dataset: Dataset) {
  const corrections: string[] = [];
  const regressions: string[] = [];
  const changedWrong: string[] = [];
  let off = 0,
    enabled = 0;
  output.results.forEach((row, i) => {
    const previous = withoutJudge(row, i, dataset);
    const before = isExact(previous, dataset.labels[i]!);
    const after = isExact(row, dataset.labels[i]!);
    if (before) off++;
    if (after) enabled++;
    if (before && !after) regressions.push(row.ticketId);
    else if (!before && after) corrections.push(row.ticketId);
    else if (!before && JSON.stringify(outcome(previous)) !== JSON.stringify(outcome(row)))
      changedWrong.push(row.ticketId);
  });
  const n = output.results.length;
  return {
    offExact: rate(off, n),
    enabledExact: rate(enabled, n),
    corrections,
    regressions,
    changedWrong,
  };
}

type ComparedArm = { order: number; output: RunOutput };

function signature(row: TicketResult) {
  return {
    ids: JSON.stringify(row.trail.verify?.candidates.map((c) => c.articleId)),
    route: row.trail.verify?.route,
    answer: row.trail.matcher?.answer,
  };
}

function matchingInputs(a: ComparedArm, b: ComparedArm, dataset: Dataset) {
  const changedAnswers: string[] = [],
    changedCandidates: string[] = [],
    changedRoutes: string[] = [];
  const identical = [];
  let leftCorrect = 0,
    rightCorrect = 0;
  for (const [i, left] of a.output.results.entries()) {
    const right = b.output.results[i]!;
    const ticketId = left.ticketId;
    const l = signature(left),
      r = signature(right);
    if (l.answer !== r.answer) changedAnswers.push(ticketId);
    const sameIds = l.ids === r.ids;
    if (!sameIds) changedCandidates.push(ticketId);

    if (l.route !== r.route) changedRoutes.push(ticketId);
    // The judge receives the same parsed ticket and the same ordered KB articles. No scores or hints.
    if (!sameIds || l.route !== 'judge' || r.route !== 'judge') continue;
    const label = dataset.labels[i]!;
    if (isExact(left, label)) leftCorrect++;
    if (isExact(right, label)) rightCorrect++;
    identical.push({ ticketId, left: outcome(left), right: outcome(right) });
  }
  return {
    left: a.order,
    right: b.order,
    changedAnswers,
    changedCandidates,
    changedRoutes,
    identicalCount: identical.length,
    leftExact: rate(leftCorrect, identical.length),
    rightExact: rate(rightCorrect, identical.length),
    identical,
  };
}

export function pairArms(arms: ComparedArm[], dataset: Dataset) {
  return arms.flatMap((a, i) => arms.slice(i + 1).map((b) => matchingInputs(a, b, dataset)));
}
