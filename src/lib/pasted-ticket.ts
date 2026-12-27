import { InputError, type TicketRow } from './tickets.js';

// Chat clients sometimes add Markdown escapes to a copied JSON string.
// Preserve JSON-escaped backslashes, including literal Windows paths.
function decodeQuoted(value: string): string {
  try {
    return JSON.parse(value);
  } catch {
    try {
      return JSON.parse(value.replace(/\\(\\|[:_<>])/g, (pair, ch) => (ch === '\\' ? pair : ch)));
    } catch {
      throw new InputError('Invalid quoted ticket. Paste one JSON string or plain multiline text.');
    }
  }
}

function isBatch(value: string) {
  if (value.startsWith('{')) return true;
  if (!value.startsWith('[')) return false;
  try {
    return Array.isArray(JSON.parse(value));
  } catch {
    // Timestamps and log levels also start with a bracket.
    return false;
  }
}

export function pastedTicket(input: string): TicketRow {
  const value = input.trim();
  if (isBatch(value)) throw new InputError('Paste one ticket as text, not a JSON batch.');
  const ticket_info = value.startsWith('"') ? decodeQuoted(value) : input.replace(/\r?\n$/, '');
  if (!ticket_info.trim()) throw new InputError('Empty ticket on standard input');
  if ((ticket_info.match(/^[ \t]*Ticket[ \t]+\S+[ \t]*$/gm)?.length ?? 0) > 1)
    throw new InputError('Expected one ticket on standard input');
  return { position: 1, raw: { ticket_info } };
}
