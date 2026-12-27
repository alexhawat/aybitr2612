import { expect, it } from 'vitest';
import kb from '../data/kb-articles.json';
import golden from '../eval/golden.json';
import extra from '../examples/kb-028.json';
import { parseTicket } from '../src/lib/parse.js';
import { evaluateRules } from '../src/lib/rule-engine.js';
import { RULES } from '../src/lib/rules.js';
import { RuleOutcomeSchema } from '../src/lib/schemas.js';
import { ticket } from './fixtures/tickets.js';

function run(text: string, articles = kb) {
  return evaluateRules(parseTicket({ ticket_info: text }, 1), RULES, articles, 'decide');
}

it('locks all 29 decisions to the correct ID, rule, article, evidence and status', () => {
  const articles = [3, 7, 8, 20, 1, 2, 22, 18, 11, 25, 12, 10, 16, 9, 5, 24, 14, 15, 4, 6, 17, 19, 21, 23];
  expect(RULES.map((r) => Number(r.articleId.slice(3)))).toEqual(articles);
  const expected = [
    52445, 29772, 61750, 95319, 16328, 19494, 80239, 22337, 57931, 86387, 17602, 76510, 38140, 14914, 21265,
    66838, 64810, 19156, 41544, 82226, 65642, 17747, 26226, 39260, 92657, 92238, 86414, 86748, 16499,
  ].map((id) => 'INC-' + id);
  const decided: string[] = [];
  const wrappers: string[] = [];
  expect(golden).toHaveLength(34);
  for (const label of golden) {
    const id = label.ticket_id;
    const text = ticket(id).ticket_info;
    const result = RuleOutcomeSchema.parse(run(text));
    if (result.kind !== 'decided') continue;
    decided.push(id);
    expect(label.expected_article_ids, id).toContain(result.articleId);
    expect(text, id).toContain(result.evidence);
    const index = articles.indexOf(Number(result.articleId.slice(3)));
    expect(result.ruleId, id).toBe('R' + String(index + 1).padStart(2, '0'));
    if (result.ruleId === 'R14') wrappers.push(id);
    // R14 selects KB-009 and R13 selects KB-016, the two child-diagnostic articles.
    const child = result.ruleId === 'R14' || result.ruleId === 'R13';
    expect(label.expected_status, id).toBe(child ? 'needs_child_error' : 'matched');
  }
  expect(wrappers.sort()).toEqual(['INC-39260', 'INC-76510', 'INC-92238']);
  expect(decided).toHaveLength(29);
  expect(new Set(decided)).toEqual(new Set(expected));
  const skipped = golden.map((label) => label.ticket_id).filter((id) => !decided.includes(id));
  expect(new Set(skipped)).toEqual(
    new Set(['INC-21889', 'INC-84115', 'INC-18108', 'INC-85642', 'INC-61993']),
  );
});
it('preserves named failures, source exclusions and category vetoes', () => {
  for (const [id, ruleId] of [
    ['16328', 'R17'],
    ['38140', 'R13'],
    ['26226', 'R12'],
    ['57931', 'R20'],
  ]) {
    expect(run(ticket('INC-' + id).ticket_info)).toMatchObject({ kind: 'decided', ruleId });
  }
  const source = ticket('INC-16328').ticket_info + " Failure happened on 'Source' side";
  expect(run(source)).toEqual({ kind: 'none' });
  for (const id of ['84115', '37544', '88871'])
    expect(run(ticket('INC-' + id).ticket_info), id).toEqual({ kind: 'none' });
  const announce = run(ticket('INC-37025').ticket_info);
  expect(announce).toMatchObject({ kind: 'decided', ruleId: 'R21', articleId: 'KB-017' });
  if (announce?.kind === 'decided') expect(announce.hits.map((hit) => hit.ruleId)).toEqual(['R21']);
  const ods = "Message:\nOperation on target Apply changes to ODS failed: Column 'x' not found in any table";
  expect(run('Category: Integration runtime\n' + ods)).toMatchObject({
    kind: 'hint',
    hits: [{ ruleId: 'R23', reasons: ['category_mismatch'] }],
  });
  const network = "Message:\nFailure happened on 'Source' side network-related error occurred";
  expect(run('Category: Integration runtime\n' + network)).toMatchObject({
    kind: 'hint',
    hits: [{ ruleId: 'R18', reasons: ['category_mismatch'] }],
  });
  expect(run('Category: Other\n' + network)).toMatchObject({ kind: 'decided', ruleId: 'R18' });
});
it('R18 recognizes the three source network failures in Set 2', () => {
  for (const id of ['INC-88374', 'INC-52132', 'INC-94959']) {
    expect(run(ticket(id).ticket_info), id).toMatchObject({
      kind: 'decided',
      ruleId: 'R18',
      articleId: 'KB-015',
    });
  }
});
it('R18 does not inherit source context from a Fetch ancestor during target logging', () => {
  const text = [
    'Operation on target Fetch source table failed:',
    'Operation on target Log Pipeline Start failed:',
    'Cannot connect to SQL Database.',
    'A network-related or instance-specific error occurred ...',
  ].join('\n');
  expect(run(text)).toEqual({ kind: 'none' });
});
it('does not infer rules from a new local article', () => {
  const articles = [...kb, extra];
  expect(run(extra.symptoms, articles)).toEqual({ kind: 'none' });
  expect(run(ticket('INC-95319').ticket_info, articles)).toMatchObject({
    kind: 'decided',
    ruleId: 'R01',
    articleId: 'KB-003',
  });
});

it('scopes category vetoes to the six reviewed rules', () => {
  const declared = RULES.filter((r) => r.categoryAreas);
  expect(declared.map((r) => r.id)).toEqual(['R04', 'R06', 'R07', 'R18', 'R22', 'R23']);
  for (const rule of declared) {
    expect(rule.categoryAreas).toEqual(
      rule.id === 'R04' ? ['Source system', 'Integration runtime'] : ['Source system'],
    );
  }
  expect(run('Category: Integration runtime\nMessage:\nDB2 SQL1109N')).toMatchObject({
    kind: 'decided',
    ruleId: 'R04',
  });
});
