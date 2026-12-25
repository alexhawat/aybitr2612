/**
 * Ticket text to ParsedTicket. Never throws on any string input.
 * Specification: docs/specs/02-load-and-parse.md
 */
import type { ParsedTicket, RawTicket } from './schemas.js';
import { NotImplementedError } from './not-implemented.js';

/** `position` is the 1-based index in the file, used when the text has no ID. */
export function parseTicket(_raw: RawTicket, _position: number): ParsedTicket {
  throw new NotImplementedError('parseTicket', 'stage 2');
}
