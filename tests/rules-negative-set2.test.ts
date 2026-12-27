import { describe, expect, it } from 'vitest';
import kb from '../data/kb-articles.json';
import reviewed from '../eval/golden-set2.json';
import { parseTicket } from '../src/lib/parse.js';
import { evaluateRules } from '../src/lib/rule-engine.js';
import { RULES } from '../src/lib/rules.js';
import { ticket } from './fixtures/tickets.js';

const cases = [
  { id: 'INC-44663', distinction: 'audit duplicate is not a mart or staging duplicate' },
  { id: 'INC-12102', distinction: 'dm procedure permission is not a missing proc or adm grant' },
  { id: 'INC-37544', distinction: 'approval-file wait is not a source query or landing timeout' },
  { id: 'INC-44758', distinction: 'one-block overcount is not broad yard undercount' },
  { id: 'INC-91361', distinction: 'Oracle TEMP exhaustion is not client out-of-memory' },
  { id: 'INC-16135', distinction: 'expired-token 401 is not transient Bad Gateway 502' },
  { id: 'INC-11482', distinction: 'malformed delimited row is not a missing ODS column' },
  { id: 'INC-41923', distinction: 'SFTP host-key verification has no KB article' },
] as const;

describe('Set 2 reviewed no-match negative regressions', () => {
  it('covers every reviewed no-match ticket exactly once', () => {
    const expected = reviewed
      .filter((label) => label.expected_status === 'no_match')
      .map((label) => label.ticket_id);
    expect(cases.map(({ id }) => id).sort()).toEqual(expected.sort());
    expect(cases).toHaveLength(8);
  });

  it.each(cases)('$id: $distinction', ({ id }) => {
    const parsed = parseTicket(ticket(id), 1);
    // A hint, veto or conflict is also a regression: there must be zero rule hits.
    expect(evaluateRules(parsed, RULES, kb, 'decide')).toEqual({ kind: 'none' });
    expect(evaluateRules(parsed, RULES, kb, 'hint')).toEqual({ kind: 'none' });
  });
});
