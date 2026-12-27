import { describe, expect, it } from 'vitest';
import kb from '../data/kb-articles.json';
import { parseTicket } from '../src/lib/parse.js';
import { evaluateRules } from '../src/lib/rule-engine.js';
import { RULES } from '../src/lib/rules.js';
import { HOLDOUT_NEGATIVES } from './fixtures/holdout-negatives.js';

describe('Holdout proposed no-match negative regressions', () => {
  it('covers all ten proposed no-match tickets exactly once', () => {
    expect(HOLDOUT_NEGATIVES.map(({ id }) => id)).toEqual([
      'HOLD-0003',
      'HOLD-0018',
      'HOLD-0019',
      'HOLD-0022',
      'HOLD-0025',
      'HOLD-0030',
      'HOLD-0033',
      'HOLD-0045',
      'HOLD-0047',
      'HOLD-0063',
    ]);
  });

  it.each(HOLDOUT_NEGATIVES)('$id: $distinction', ({ raw }) => {
    const parsed = parseTicket({ ticket_info: raw }, 1);
    // A hint, veto or conflict is also a regression: there must be zero rule hits.
    expect(evaluateRules(parsed, RULES, kb, 'decide')).toEqual({ kind: 'none' });
    expect(evaluateRules(parsed, RULES, kb, 'hint')).toEqual({ kind: 'none' });
  });
});
