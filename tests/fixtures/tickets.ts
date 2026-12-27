import dev from '../../data/tickets.json';
import challenge from '../../data/tickets-set2.json';
import golden from '../../eval/golden.json';
import { ExpectedLabelSchema, RawTicketSchema } from '../../src/lib/schemas.js';

const tickets = [...dev, ...challenge];

export function ticket(id: string) {
  const row = tickets.find(({ ticket_info }) => ticket_info.split('\n', 1)[0]?.trim() === `Ticket ${id}`);
  if (!row) throw new Error(`Unknown ticket fixture ${id}`);
  return RawTicketSchema.parse(row);
}

export function label(id: string) {
  const row = golden.find(({ ticket_id }) => ticket_id === id);
  if (!row) throw new Error(`Unknown label fixture ${id}`);
  return ExpectedLabelSchema.parse(row);
}
