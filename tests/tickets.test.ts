import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';

async function input(text?: string) {
  const dir = await mkdtemp(join(tmpdir(), 'aybi-tickets-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'input.json');
  if (text !== undefined) await writeFile(path, text);
  return path;
}

const subject = '../src/lib/tickets.js';

it.fails(
  'rejects unreadable files, invalid JSON and non-array roots as InputError [green after W2]',
  async () => {
    const { loadTickets, InputError } = await import(subject);
    for (const text of [undefined, '{', 'null', '{}', '123']) {
      await expect(loadTickets(await input(text))).rejects.toBeInstanceOf(InputError);
    }
  },
);

it.fails('accepts an empty batch [green after W2]', async () => {
  const { loadTickets, findDuplicateIds } = await import(subject);
  const rows = await loadTickets(await input('[]'));
  expect(rows).toEqual([]);
  expect(findDuplicateIds(rows)).toEqual([]);
});

it.fails('preserves order and extra fields while isolating invalid rows [green after W2]', async () => {
  const { loadTickets } = await import(subject);
  const first = { ticket_info: 'Ticket T-1\r\nFirst', extra: true };
  const last = { ticket_info: 'Last', id: '  T-6  ' };
  const batch = [
    first,
    null,
    { ticket_info: ' \n ' },
    { ticket_info: 0 },
    { ticket_info: 'Title', id: '  ' },
    last,
  ];
  expect(await loadTickets(await input(JSON.stringify(batch)))).toEqual([
    { position: 1, raw: first },
    { position: 2, error: expect.stringMatching(/\S/) },
    { position: 3, error: expect.stringMatching(/\S/) },
    { position: 4, error: expect.stringMatching(/\S/) },
    { position: 5, error: expect.stringMatching(/\S/) },
    { position: 6, raw: last },
  ]);
});

it.fails(
  'prefers a first-line ticket token, then the trimmed id, then position [green after W2]',
  async () => {
    const { resolveTicketId } = await import(subject);
    for (const newline of ['\n', '\r', '\r\n']) {
      expect(resolveTicketId({ ticket_info: '  Ticket\tA-1  ' + newline + 'Title', id: 'B' }, 2)).toBe('A-1');
    }
    expect(resolveTicketId({ ticket_info: 'Title\nTicket B', id: '  C  ' }, 3)).toBe('C');
    expect(resolveTicketId({ ticket_info: 'Ticket an extra token' }, 4)).toBe('ticket-4');
    expect(resolveTicketId({ ticket_info: '\nTicket B' }, 5)).toBe('ticket-5');
  },
);

it.fails(
  'reports every duplicate position in first-seen order including fallback collisions [green after W2]',
  async () => {
    const { loadTickets, findDuplicateIds } = await import(subject);
    const batch = [
      { ticket_info: 'Ticket A' },
      { ticket_info: 'Ticket ticket-4' },
      { ticket_info: 'Title', id: 'ticket-5' },
      null,
      { ticket_info: 'Title' },
      { ticket_info: 'Title', id: ' A ' },
      { ticket_info: 'Ticket A' },
      { ticket_info: 'Ticket single' },
    ];
    const rows = await loadTickets(await input(JSON.stringify(batch)));
    expect(findDuplicateIds(rows)).toEqual([
      { ticketId: 'A', positions: [1, 6, 7] },
      { ticketId: 'ticket-4', positions: [2, 4] },
      { ticketId: 'ticket-5', positions: [3, 5] },
    ]);
  },
);
