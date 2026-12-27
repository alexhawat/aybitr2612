import { expect, it } from 'vitest';
import { normalizeText, evidenceIsInTicket } from '../src/lib/normalize.js';

it.fails('maps quotes and whitespace without changing case [green after W2]', () => {
  expect(normalizeText(' \t“Hi”\r\n  ‘World’\t')).toBe('"Hi" \'World\'');
  expect(normalizeText(' \r\n')).toBe('');
});
it.fails('requires 12 normalized characters and exact case [green after W2]', () => {
  const raw = '1234567890AB';
  expect(evidenceIsInTicket(raw, raw)).toBe(true);
  for (const q of ['', '      1234567890A  ', '1234567890ab', 'missing entirely'])
    expect(evidenceIsInTicket(q, raw)).toBe(false);
  expect(evidenceIsInTicket('😀'.repeat(6), '😀'.repeat(6))).toBe(false);
});
it.fails(
  'restores the first exact raw span including curly quotes, CRLF and tabs [green after W2]',
  async () => {
    const { findEvidenceSpan } = await import('../src/lib/' + 'normalize.js');
    const quote = '“Disk”\r\n\t  ‘device’ failed';
    const alternate = '"Disk" \'device\' failed';
    expect(findEvidenceSpan(' ' + alternate + ' ', ' 🔧 before ' + quote + ' after ' + alternate)).toBe(
      quote,
    );
    expect(findEvidenceSpan('missing evidence', quote)).toBeNull();
  },
);
