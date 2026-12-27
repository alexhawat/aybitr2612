/** Deterministic ticket parsing per spec 02. Only rawText preserves the original line endings. */
import { ParsedTicketSchema, type ParsedTicket, type RawTicket } from './schemas.js';
import { resolveTicketId } from './tickets.js';

const label = /^(Job name|Type|Environment|Status|Start|End|Duration|Category):(.*)$/;
const url = /^https?:\/\//i;

function blocks(text: string) {
  const lines = text.split('\n');
  const descriptionAt = lines.findIndex((line) => line.trim() === 'Description:');
  const before = descriptionAt < 0 ? lines : lines.slice(0, descriptionAt);
  const messageAt = before.findIndex((line) => line.trim() === 'Message:');
  const headers = messageAt < 0 ? before : before.slice(0, messageAt);
  const hasDescription = descriptionAt >= 0;
  return {
    headers: headers.map((line) => line.trim()),
    message:
      messageAt < 0
        ? ''
        : before
            .slice(messageAt + 1)
            .join('\n')
            .trim(),
    description: hasDescription
      ? lines
          .slice(descriptionAt + 1)
          .join('\n')
          .trim()
      : null,
    hasDescription,
    hasBlock: hasDescription || messageAt >= 0,
  };
}

function readLabels(headers: string[]) {
  const values = new Map<string, string>();
  for (const line of headers) {
    const match = label.exec(line);
    if (match && !values.has(match[1]!)) values.set(match[1]!, match[2]!.trim());
  }
  return values;
}

function readHeaders(headers: string[], hasBlock: boolean) {
  const values = readLabels(headers);
  const hasId = /^Ticket\s+\S+$/.test(headers[0] ?? '');
  const structured = hasBlock || hasId || values.size > 0 || headers.some((line) => url.test(line));
  const candidate = hasId ? headers[1] : headers.find(Boolean);
  const title = structured && candidate && !label.test(candidate) && !url.test(candidate) ? candidate : null;
  return { structured, title, values };
}

function timings(values: Map<string, string>) {
  const duration = values.get('Duration') ?? '';
  const seconds = /^\d+$/.test(duration) ? Number(duration) : null;
  const { start, end } = ParsedTicketSchema.shape;
  return {
    start: start.safeParse(values.get('Start')).data ?? null,
    end: end.safeParse(values.get('End')).data ?? null,
    durationSeconds: Number.isSafeInteger(seconds) ? seconds : null,
  };
}

function categoryFields(category: string | null) {
  const categoryArea = category?.split(' > ', 1)[0]?.trim() || null;
  const categoryRule = category?.match(/\(rule: ([^,)]+)(?:, best guess)?\)$/)?.[1]?.trim() || null;
  const defaultCategory = !category || categoryArea === 'Other' || categoryRule === 'default';
  return { categoryArea, categoryRule, defaultCategory };
}

const operation = /^Operation on target (.+?) failed:\s*/;
const activity = /^Activity failed because an inner activity failed; Inner activity name: (.+?), Error:\s*/;

function unwrap(message: string) {
  const cleaned = message.replace(/Please see attachment for flow details\.$/, '').trim();
  const truncated = cleaned.includes("'Type=") && !cleaned.endsWith("'");
  const targetChain: string[] = [];
  let remaining = cleaned;
  while (remaining) {
    const prefix = operation.exec(remaining) ?? activity.exec(remaining);
    if (!prefix) break;
    targetChain.push(prefix[1]!);
    remaining = remaining.slice(prefix[0].length);
  }
  const wrapperOnly = remaining === 'Activity failed because an inner activity failed';
  const innermostError = wrapperOnly ? '' : remaining;
  return { targetChain, innermostError, wrapperOnly, truncated };
}

/** Position is one-based. Direct callers may supply empty text even though the loader rejects it. */
export function parseTicket(raw: RawTicket, position: number): ParsedTicket {
  const rawText = raw.ticket_info;
  const text = rawText.replace(/\r\n?/g, '\n');
  const { headers, hasBlock, hasDescription, message, description } = blocks(text);
  const { structured, title, values } = readHeaders(headers, hasBlock);
  const category = values.get('Category') || null;
  const { categoryArea, categoryRule, defaultCategory } = categoryFields(category);
  const { targetChain, innermostError, wrapperOnly, truncated } = unwrap(structured ? message : text.trim());
  return {
    rawText,
    id: resolveTicketId(raw, position),
    title,
    environment: values.get('Environment') || null,
    jobName: values.get('Job name') || null,
    ...timings(values),
    category,
    categoryArea,
    categoryRule,
    description,
    targetChain,
    innermostError,
    flags: {
      hasDescription,
      defaultCategory,
      emptyError: !innermostError,
      wrapperOnly,
      truncated,
    },
  };
}
