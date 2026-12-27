/** File and row validation for spec 02. File errors stop the batch, row errors retain their positions. */
import { readFile } from 'node:fs/promises';
import { type RawTicket, RawTicketSchema } from './schemas.js';

export class InputError extends Error {
  override name = 'InputError';
}

export type TicketRow = { position: number; raw: RawTicket } | { position: number; error: string };

export async function loadTickets(path: string): Promise<TicketRow[]> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    throw new InputError('Cannot read the ticket file');
  }
  let rows: unknown;
  try {
    rows = JSON.parse(text);
  } catch {
    throw new InputError('Ticket file contains invalid JSON');
  }
  if (!Array.isArray(rows)) throw new InputError('Ticket file must contain a JSON array');

  return rows.map((row, index) => {
    const position = index + 1;
    const parsed = RawTicketSchema.safeParse(row);
    if (parsed.success) return { position, raw: parsed.data };
    return { position, error: 'Expected a nonblank ticket_info string and a nonblank string id if supplied' };
  });
}

function fallbackId(position: number) {
  return `ticket-${position}`;
}

export function resolveTicketId(raw: RawTicket, position: number): string {
  const firstLine = raw.ticket_info.split(/[\r\n]/, 1)[0]?.trim();
  return firstLine?.match(/^Ticket\s+(\S+)$/)?.[1] || raw.id?.trim() || fallbackId(position);
}

export function findDuplicateIds(rows: readonly TicketRow[]) {
  const byId = new Map<string, number[]>();
  for (const row of rows) {
    const id = 'raw' in row ? resolveTicketId(row.raw, row.position) : fallbackId(row.position);
    const positions = byId.get(id);
    if (positions) positions.push(row.position);
    else byId.set(id, [row.position]);
  }
  return [...byId]
    .filter(([, positions]) => positions.length > 1)
    .map(([ticketId, positions]) => ({ ticketId, positions }));
}
