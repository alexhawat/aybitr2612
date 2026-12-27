import { expect, it } from 'vitest';
import samples from '../data/tickets.json';
import challenge from '../data/tickets-set2.json';
import { parseTicket } from '../src/lib/parse.js';
import { ParsedTicketSchema } from '../src/lib/schemas.js';
import { ticket } from './fixtures/tickets.js';

function sample(id: string) {
  return parseTicket(ticket('INC-' + id), 1);
}
function parse(ticket_info: string) {
  return parseTicket({ ticket_info }, 7);
}

it.fails('parses all 84 IDs with untouched raw text [green after W3]', () => {
  const rows = [...samples, ...challenge];
  expect(rows).toHaveLength(84);
  for (const [index, row] of rows.entries()) {
    const parsed = parseTicket(row, index + 1);
    expect(ParsedTicketSchema.parse(parsed)).toEqual(parsed);
    expect(parsed.rawText).toBe(row.ticket_info);
    expect('Ticket ' + parsed.id).toBe(row.ticket_info.split('\n')[0]);
  }
});
it.fails('separates the description from the SQL message [green after W3]', () => {
  const result = sample('41544');
  expect(result.description).toMatch(/^PROD and TEST full load is failing/);
  expect(result.innermostError).toContain('Error Message: Could not find stored procedure');
  expect(result.innermostError).not.toContain('Description:');
  expect(result.flags.hasDescription).toBe(true);
});
it.fails('keeps description-only tickets with a bare category [green after W3]', () => {
  expect(sample('61993')).toMatchObject({
    title: 'PROD - Yard volume wrong data',
    jobName: null,
    environment: 'prod',
    start: null,
    end: null,
    durationSeconds: null,
    category: 'Data quality',
    categoryArea: 'Data quality',
    categoryRule: null,
    innermostError: '',
    flags: { hasDescription: true, defaultCategory: false },
  });
});
it.fails('distinguishes informative, default and missing categories [green after W3]', () => {
  expect(sample('84115')).toMatchObject({
    category: 'Integration runtime > Unavailable (rule: ir_offline)',
    categoryArea: 'Integration runtime',
    categoryRule: 'ir_offline',
    flags: { defaultCategory: false },
  });
  expect(sample('19494')).toMatchObject({
    categoryArea: 'Other',
    categoryRule: 'default',
    flags: { defaultCategory: true },
  });
  expect(sample('64810')).toMatchObject({
    category: null,
    categoryArea: null,
    categoryRule: null,
    flags: { defaultCategory: true },
  });
  expect(parse('Category: Other')).toMatchObject({ flags: { defaultCategory: true } });
  expect(parse('Category: A > B (rule: default)')).toMatchObject({ flags: { defaultCategory: true } });
});
it.fails('validates local calendar values and duration without deriving times [green after W3]', () => {
  expect(parse('Start: 2026-02-29 12:01:00\nEnd: 2026-02-28 24:00:00\nDuration: -3')).toMatchObject({
    start: null,
    end: null,
    durationSeconds: null,
  });
  expect(parse('Start: 2024-02-29 12:01:00\nEnd: 2024-02-29 12:10:00\nDuration: 0')).toMatchObject({
    start: '2024-02-29 12:01:00',
    end: '2024-02-29 12:10:00',
    durationSeconds: 0,
  });
  for (const value of ['2.5', '2e4', '9007199254740992', ''])
    expect(parse('Duration: ' + value).durationSeconds).toBeNull();
});
it.fails('reads only first header occurrences, before the first block [green after W3]', () => {
  const description = 'Job name: New\nMessage:\nEnvironment: test';
  expect(parse('\n Title \n Job name:  \nJob name: ignored\n Description: \n' + description)).toMatchObject({
    title: 'Title',
    jobName: null,
    environment: null,
    description,
    innermostError: '',
  });
  expect(parse('Ticket a\n\nNot a title\nDescription:')).toMatchObject({
    title: null,
    flags: { hasDescription: true },
  });
  for (const line of ['Type: SQL', 'Status: closed', 'https://pipeline.com/runs/0'])
    expect(parse(line)).toMatchObject({ title: null, innermostError: '' });
  expect(parse('Ticket b\nJob name: foo\n Message: \n error \nMessage:\nnext')).toMatchObject({
    title: null,
    jobName: 'foo',
    innermostError: 'error \nMessage:\nnext',
  });
});
it.fails('normalizes CR and CRLF only on the working copy [green after W3]', () => {
  const original = sample('41544');
  for (const eol of ['\r', '\r\n']) {
    const rawText = original.rawText.replaceAll('\n', eol);
    expect(parse(rawText)).toEqual({ ...original, rawText });
  }
});
it.fails('extracts seven operations outermost first [green after W4]', () => {
  expect(sample('29772')).toMatchObject({
    targetChain: [
      'Raw Vault Load Frequent',
      'TOS Load <ENTITY> Incremental',
      'Load <ENTITY> Incremental',
      'create_table',
      'create_table_helper',
      'check_job_status',
      'Fail1',
    ],
    innermostError: expect.stringMatching(/^FUNCTION ERROR:/),
  });
});
it.fails('recognizes platform errors and empty tails [green after W4]', () => {
  expect(sample('64810')).toMatchObject({
    targetChain: [],
    innermostError: 'InternalServerError executing request',
  });
  expect(sample('52445')).toMatchObject({
    durationSeconds: 601605,
    innermostError: '',
    flags: { emptyError: true, wrapperOnly: false },
  });
});
it.fails('distinguishes a pure wrapper from an inner SQL exception [green after W4]', () => {
  const pure = sample('76510');
  expect(pure.targetChain.at(-1)).toBe('Switch');
  expect(pure).toMatchObject({ innermostError: '', flags: { wrapperOnly: true, emptyError: true } });
  const sql = sample('16328');
  expect(sql.targetChain.at(-1)).toBe('Truncate Staging Table');
  expect(sql.innermostError).toContain('Cannot connect to SQL Database');
  expect(sql.flags.wrapperOnly).toBe(false);
});
it.fails('removes only a trailing attachment sentence [green after W4]', () => {
  expect(sample('19494').innermostError).toBe(
    'Folder already exists at path: "<DATA_LAKE>".staging.CMMS.<ENTITY>.',
  );
  const interior = 'Please see attachment for flow details. Further details.';
  expect(parse(interior).innermostError).toBe(interior);
});
it.fails('checks truncation before unwrapping and excludes descriptions [green after W4]', () => {
  for (const id of ['57931', '21265']) expect(sample(id).flags.truncated).toBe(true);
  expect(parse("Message:\r\n'Type=Sql'\r\n\r\nDescription:\r\nmore").flags.truncated).toBe(false);
  expect(parse("Operation on target 'Type=s failed: bad").flags.truncated).toBe(true);
});
it.fails('handles bare and empty text without unwrapping quoted fragments [green after W4]', () => {
  expect(parse('')).toMatchObject({
    id: 'ticket-7',
    title: null,
    innermostError: '',
    flags: { emptyError: true, wrapperOnly: false },
  });
  const error = 'message:\nError Message: Operation on target A failed: bad <HASH>';
  expect(parseTicket({ id: ' raw ', ticket_info: ' ' + error + ' ' }, 1)).toMatchObject({
    id: 'raw',
    title: null,
    innermostError: error,
    targetChain: [],
  });
  expect(parse('Operation on target A failed: ' + error)).toMatchObject({
    innermostError: error,
    targetChain: ['A'],
  });
});
