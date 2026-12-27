import { expect, it } from 'vitest';
import { normalizeText, evidenceIsInTicket, findEvidenceSpan } from '../src/lib/normalize.js';

it('maps quotes and whitespace without changing case', () => {
  expect(normalizeText(' \t“Hi”\r\n  ‘World’\t')).toBe('"Hi" \'World\'');
  expect(normalizeText(' \r\n')).toBe('');
});
it('requires 12 normalized characters and exact case', () => {
  const raw = '1234567890AB';
  expect(evidenceIsInTicket(raw, raw)).toBe(true);
  for (const q of ['', '      1234567890A  ', '1234567890ab', 'missing entirely'])
    expect(evidenceIsInTicket(q, raw)).toBe(false);
  expect(evidenceIsInTicket('😀'.repeat(6), '😀'.repeat(6))).toBe(false);
});
it('restores the first exact raw span including curly quotes, CRLF and tabs', () => {
  const quote = '“Disk”\r\n\t  ‘device’ failed';
  const alternate = '"Disk" \'device\' failed';
  expect(findEvidenceSpan(' ' + alternate + ' ', ' 🔧 before ' + quote + ' after ' + alternate)).toBe(quote);
  expect(findEvidenceSpan('missing evidence', quote)).toBeNull();
});
