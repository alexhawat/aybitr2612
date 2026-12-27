import { expect, it } from 'vitest';
import { pastedTicket } from '../src/lib/pasted-ticket.js';
import { InputError } from '../src/lib/tickets.js';
import { ticket } from './fixtures/tickets.js';

const raw = ticket('INC-57931').ticket_info;
const expected = { position: 1, raw: { ticket_info: raw } };

it('reads literal, quoted and Markdown-escaped copies of the same ticket', () => {
  expect(pastedTicket(raw + '\n')).toEqual(expected);
  expect(pastedTicket(JSON.stringify(raw))).toEqual(expected);
  const copied = JSON.stringify(raw).replace(/[:_<]/g, '\\$&');
  expect(pastedTicket(copied + '\r\n')).toEqual(expected);
});

it('preserves backslashes and quotes in raw logs and JSON strings', () => {
  const text = '[2026-09-30] [ERROR] C:\\new\\_logs\\file "failed"\r\npath\\n';
  const row = { position: 1, raw: { ticket_info: text } };
  expect(pastedTicket(text)).toEqual(row);
  expect(pastedTicket(JSON.stringify(text))).toEqual(row);
  expect(pastedTicket(JSON.stringify(text).replace(':', '\\:'))).toEqual(row);
});

it.each([
  '',
  '  ',
  '"  "',
  '"unfinished',
  '[]',
  '[1,2]',
  '[{"ticket_info":"test"}]',
  '{"ticket_info":"test"}',
  'Ticket A\none\nTicket B\ntwo',
  '"first"\n"second"',
])('rejects invalid single-ticket input %#', (input) => {
  expect(() => pastedTicket(input)).toThrow(InputError);
});
