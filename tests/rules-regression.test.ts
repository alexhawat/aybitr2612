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
  return evaluateRules(parseTicket({ ticket_info: text }, 1), RULES, articles, 'decide' as never);
}

it.fails(
  'locks all 29 decisions to the correct ID, rule, article, evidence and status [green after W4]',
  () => {
    const articles = [3, 7, 8, 20, 1, 2, 22, 18, 11, 25, 12, 10, 16, 9, 5, 24, 14, 15, 4, 6, 17, 19, 21, 23];
    expect(RULES.map((r) => Number(r.articleId.slice(3)))).toEqual(articles);
    const skipped = ['INC-21889', 'INC-84115', 'INC-18108', 'INC-85642', 'INC-61993'];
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
      expect(label.expected_status, id).toBe(result.ruleId === 'R14' ? 'needs_child_error' : 'matched');
    }
    expect(wrappers).toEqual(['INC-76510', 'INC-39260', 'INC-92238']);
    expect(decided).toHaveLength(29);
    expect(decided).toEqual(golden.map((l) => l.ticket_id).filter((id) => !skipped.includes(id)));
  },
);
it.fails('preserves named failures, source exclusions and category vetoes [green after W4]', () => {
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
  for (const id of ['84115', '37025', '88871'])
    expect(run(ticket('INC-' + id).ticket_info), id).toEqual({ kind: 'none' });
  const network = "Message:\nFailure happened on 'Source' side network-related error occurred";
  expect(run('Category: Integration runtime\n' + network)).toMatchObject({
    kind: 'hint',
    hits: [{ ruleId: 'R18', reasons: ['category_mismatch'] }],
  });
  expect(run('Category: Other\n' + network)).toMatchObject({ kind: 'decided', ruleId: 'R18' });
});
it.fails('does not infer rules from a new local article [green after W3]', () => {
  const articles = [...kb, extra];
  expect(run(extra.symptoms, articles)).toEqual({ kind: 'none' });
  expect(run(ticket('INC-95319').ticket_info, articles)).toMatchObject({
    kind: 'decided',
    ruleId: 'R01',
    articleId: 'KB-003',
  });
});
