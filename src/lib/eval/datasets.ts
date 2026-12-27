/** Read each requested artifact once and hash the same bytes used for scoring. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DEFAULTS } from '../config.js';
import type { LoadedKb } from '../kb.js';
import { ArticlesSchema, RawTicketSchema, type ExpectedLabel } from '../schemas.js';
import { joinLabels } from '../scoring.js';
import { InputError, resolveTicketId, type TicketRow } from '../tickets.js';

const files = {
  dev: { ticketsFile: 'data/tickets.json', labelsFile: 'eval/golden.json' },
  challenge: { ticketsFile: 'data/tickets-set2.json', labelsFile: 'eval/golden-set2.json' },
  heldout: { ticketsFile: 'data/tickets-heldout.json', labelsFile: 'eval/golden-heldout.json' },
} as const;

export type DatasetName = keyof typeof files;
export interface Dataset {
  name: DatasetName;
  ticketsFile: string;
  labelsFile: string;
  rows: TicketRow[];
  labels: ExpectedLabel[];
  kb: LoadedKb;
  hashes: { tickets: string; labels: string; kb: string };
}

type Reader = (path: string) => Promise<Buffer>;

async function readJson(path: string, read: Reader) {
  try {
    const bytes = await read(path);
    const value: unknown = JSON.parse(bytes.toString('utf8'));
    return { value, hash: createHash('sha256').update(bytes).digest('hex') };
  } catch {
    throw new InputError('Missing, unreadable or invalid JSON file ' + path);
  }
}

function ticketRows(value: unknown) {
  const parsed = RawTicketSchema.array().min(1).safeParse(value);
  if (!parsed.success) throw new InputError('Expected a nonempty array of valid tickets');
  // Only these two fields are resolver inputs. Never pass through review annotations.
  return parsed.data.map(({ ticket_info, id }, i) => ({
    position: i + 1,
    raw: id === undefined ? { ticket_info } : { ticket_info, id },
  }));
}

export async function loadDataset(name: DatasetName, read: Reader = readFile): Promise<Dataset> {
  if (!Object.hasOwn(files, name)) throw new InputError('Unknown evaluation set');
  const { ticketsFile, labelsFile } = files[name];
  try {
    const tickets = await readJson(ticketsFile, read);
    const rows = ticketRows(tickets.value);
    const reviewed = await readJson(labelsFile, read);
    const snapshot = await readJson(DEFAULTS.kbSnapshot, read);
    const parsed = ArticlesSchema.safeParse(snapshot.value);
    if (!parsed.success) throw new InputError('Invalid KB snapshot');
    const ids = rows.map(({ raw, position }) => resolveTicketId(raw, position));
    const labels = joinLabels(ids, reviewed.value, new Set(parsed.data.map((a) => a.id)));
    return {
      name,
      ticketsFile,
      labelsFile,
      rows,
      labels,
      kb: { articles: parsed.data, source: 'snapshot' },
      hashes: { tickets: tickets.hash, labels: reviewed.hash, kb: snapshot.hash },
    };
  } catch (error) {
    const reason = error instanceof InputError ? error.message : 'Invalid dataset';
    throw new InputError(name + ' evaluation set — ' + reason);
  }
}
