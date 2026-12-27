import { expect, it } from 'vitest';
import rawLabels from '../eval/golden.json';
import articles from '../data/kb-articles.json';
import { renderFailure } from '../src/lib/render.js';
import { ExpectedLabelsSchema, TicketResultSchema } from '../src/lib/schemas.js';
import { InputError } from '../src/lib/tickets.js';

import { score, isExact, acceptable } from '../src/lib/scoring.js';
import { replay, abstain, select } from './fixtures/predictions.js';
const labels = ExpectedLabelsSchema.parse(rawLabels);
const base = { summary: 'Test', action: 'Review', flags: { lowConfidence: false, kbFromSnapshot: true } };
const positive = labels.find((l) => l.expected_status === 'matched')!;
const unknown = labels.find((l) => l.expected_status === 'no_match')!;
const na = { numerator: 0, denominator: 0, value: null };

it('scores reviewed dev replay 34/34, all abstentions 4/34 and all failures 0/34', () => {
  const perfect = score(labels.map(replay), [...labels].reverse(), articles);
  expect(perfect.exact).toEqual({ numerator: 34, denominator: 34, value: 1 });
  expect(perfect.articleAccuracy).toEqual({ numerator: 30, denominator: 30, value: 1 });
  const abstentions = score(
    labels.map((l) => abstain(l.ticket_id)),
    labels,
  );
  expect(abstentions.exact).toEqual({ numerator: 4, denominator: 34, value: 4 / 34 });
  expect(abstentions.missedMatchRate).toEqual({ numerator: 30, denominator: 30, value: 1 });
  expect(abstentions.coverage.value).toBe(1);
  expect(abstentions.byDecider.matcher.accuracy).toEqual(abstentions.exact);
  const failures = score(
    labels.map((l) => renderFailure(l.ticket_id, 'Invalid ticket', true)),
    labels,
  );
  expect(failures.exact).toEqual({ numerator: 0, denominator: 34, value: 0 });
  expect(failures.failureRate.value).toBe(1);
  expect(failures.coverage.value).toBe(0);
  expect(failures.noMatchRecall.value).toBe(0);
  expect(failures.missedMatchRate.value).toBe(0);
});

it('ignores a rejected nearest article and accepts a second approved ID', () => {
  const choices = { ...positive, expected_article_ids: ['KB-001', 'KB-002'] };
  const nearest = abstain(unknown.ticket_id, true);
  expect(isExact(nearest, unknown)).toBe(true);
  expect(acceptable(null, unknown)).toBe(true);
  expect(acceptable(null, choices)).toBe(false);
  expect(acceptable('KB-002', choices)).toBe(true);
  const m = score([nearest, select(positive.ticket_id, 'KB-002')], [choices, unknown]);
  expect(m.exact.value).toBe(1);
  expect(m.falseMatchRate.value).toBe(0);
  expect(m.byDecider['matcher+judge'].share.value).toBe(0.5);
  expect(m.byDecider.classifier.accuracy.value).toBe(1);
  expect(m.byDecider.rule.accuracy).toEqual(na);
});

it('separates status errors from wrong selections including unknown causes', () => {
  const m = score(
    [
      select(positive.ticket_id, positive.expected_article_ids[0]!, 'needs_child_error'),
      select(unknown.ticket_id, 'KB-002'),
    ],
    [positive, unknown],
  );
  expect(m.exact.value).toBe(0);
  expect(m.articleAccuracy.value).toBe(1);
  expect(m.falseMatchRate).toEqual({ numerator: 1, denominator: 2, value: 0.5 });
  expect(m.noMatchRecall.value).toBe(0);
  expect(m.missedMatchRate.value).toBe(0);
});

it('does not credit deferrals as abstentions and reports empty slices as null', () => {
  const d = TicketResultSchema.parse({
    ...base,
    status: 'deferred',
    ticketId: unknown.ticket_id,
    trail: {},
  });
  const m = score([d], [unknown]);
  expect(m.articleAccuracy).toEqual(na);
  expect(m.missedMatchRate).toEqual(na);
  expect(m.noMatchRecall.value).toBe(0);
  expect(m.exact.value).toBe(0);
  expect(m.deferralRate.value).toBe(1);
  expect(m.coverage.value).toBe(0);
});

it('rejects missing, duplicate, extra and unknown result IDs and unreviewed labels', () => {
  const pair = [positive, unknown];
  const one = replay(positive),
    two = replay(unknown);
  for (const rows of [
    [],
    [one],
    [one, one],
    [one, two, abstain('extra')],
    [one, abstain('missing')],
    [one, select(unknown.ticket_id, 'KB-invalid')],
  ]) {
    expect(() => score(rows, pair, articles)).toThrow(InputError);
  }
  expect(() => score([one], [{ ...positive, reviewed_by: ' ' }])).toThrow(InputError);
});
