import { expect, it, vi } from 'vitest';
import kb from '../data/kb-articles.json';
import { parseTicket } from '../src/lib/parse.js';
import { evaluateRules as evaluate, ruleVotes as votes } from '../src/lib/rule-engine.js';
import type { Rule } from '../src/lib/rules.js';
import { RuleOutcomeSchema } from '../src/lib/schemas.js';

const first: Rule = {
  id: 'R2',
  articleId: 'KB-001',
  articleLastUpdated: '2026-11-14',
  all: [/beta/, /alpha/],
};
const second = { ...first, id: 'R10', all: [/alpha/] };
const other = { ...second, articleId: 'KB-002', articleLastUpdated: '2026-11-23' };
const ticket = parseTicket(
  {
    ticket_info:
      'Ticket x\r\nCategory: Other system\r\nMessage:\r\nOperation on target x failed: prefix alpha \r\n   beta alpha beta!\r\nDescription:\r\nprefix alpha \n   beta alpha beta!',
  },
  1,
);
it('records no hits or a clean decision with earliest literal evidence', () => {
  expect(evaluate(ticket, [{ ...first, all: [/alpha/, /other/] }], kb, 'decide')).toEqual({ kind: 'none' });
  const result = evaluate(ticket, [first], kb, 'decide');
  expect(RuleOutcomeSchema.parse(result)).toEqual({
    kind: 'decided',
    ruleId: 'R2',
    articleId: 'KB-001',
    evidence: 'alpha \r\n   beta',
    hits: [{ ruleId: 'R2', articleId: 'KB-001', reasons: [] }],
  });
});
it('orders agreeing hits numerically without duplicate votes', () => {
  const result = evaluate(ticket, [second, first], kb, 'decide');
  expect(result).toMatchObject({
    kind: 'decided',
    ruleId: 'R2',
    hits: [{ ruleId: 'R2' }, { ruleId: 'R10' }],
  });
  expect(votes(result)).toEqual(['KB-001']);
});
it('preserves multiple reasons and excludes only missing votes', () => {
  const stale = { ...first, articleLastUpdated: '2020-01-01', categoryAreas: ['Source system'] };
  const result = evaluate(ticket, [other, stale], kb.slice(0, 1), 'hint');
  expect(RuleOutcomeSchema.parse(result)).toEqual({
    kind: 'hint',
    hits: [
      {
        ruleId: 'R2',
        articleId: 'KB-001',
        reasons: ['article_changed', 'category_mismatch', 'conflict', 'rules_disabled'],
      },
      { ruleId: 'R10', articleId: 'KB-002', reasons: ['article_missing', 'conflict', 'rules_disabled'] },
    ],
  });
  expect(votes(result)).toEqual(['KB-001']);
  expect(evaluate(ticket, [stale], kb, 'decide')).toMatchObject({
    kind: 'hint',
    hits: [{ reasons: ['article_changed', 'category_mismatch'] }],
  });
  expect(evaluate(ticket, [other], [], 'decide')).toMatchObject({
    kind: 'hint',
    hits: [{ reasons: ['article_missing'] }],
  });
});
it('suppresses decisions on conflict and disables all rule work in off mode', () => {
  const guard = vi.fn(() => true);
  const rules = [{ ...first, guard }, other];
  const result = evaluate(ticket, rules, kb, 'off');
  expect(result).toBeUndefined();
  expect(guard).not.toHaveBeenCalled();
  expect(votes(result)).toEqual([]);
  expect(evaluate(ticket, rules, kb, 'decide')).toMatchObject({
    kind: 'hint',
    hits: [{ reasons: ['conflict'] }, { reasons: ['conflict'] }],
  });
  expect(evaluate(ticket, [first], kb, 'hint')).toMatchObject({
    kind: 'hint',
    hits: [{ reasons: ['rules_disabled'] }],
  });
  expect(votes({ kind: 'none' })).toEqual([]);
});

it('restores CRLF inside a matched condition and records the primary explanation', () => {
  const multiline = {
    ...first,
    all: [/alpha \n {3}beta/],
    conditionNames: ['Diagnostic'],
    reasoning: 'The two markers agree.',
  };
  const result = evaluate(ticket, [multiline], kb, 'decide');
  expect(result).toMatchObject({
    explanation: {
      reasoning: multiline.reasoning,
      matchedConditions: [{ condition: 'Diagnostic', evidence: 'alpha \r\n   beta' }],
    },
  });
});
