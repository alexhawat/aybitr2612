/** Convert one complete HITL export. No response is inferred from the proposed answers. */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import originalProposals from '../eval/expected.json';
import set2Proposals from '../eval/golden-set2-proposed.json';
import { ArticlesSchema, ExpectedLabelsSchema, type ExpectedLabel } from '../src/lib/schemas.js';

class ReviewError extends Error {}

const nonblank = z.string().regex(/\S/);
const responseSchema = z.object({
  source_id: z.enum(['aybi-ground-truth-review', 'aybi-set2-review']),
  workflow_id: z.enum(['aybi-ticket-label', 'aybi-set2-ticket-label']),
  workflow_version: z.literal(1),
  item_revision: z.literal(1),
  external_id: nonblank,
  user_id: nonblank,
  status: z.literal('answered'),
  flagged: z.literal(false),
  submitted_at: z.iso.datetime({ offset: true }),
  answers: z.object({
    expected_status: z.enum(['matched', 'needs_child_error', 'no_match']),
    // The original HITL exporter omits an empty multiselect for no_match.
    expected_article_ids: z.array(nonblank).default([]),
    notes: z.string().optional(),
  }),
});
type Response = z.output<typeof responseSchema>;

// The offline Set 2 exporter shares the original workflow ID. Check ticket
// membership independently so relabelling an export cannot swap the two sources.
const originalIds = new Set(originalProposals.map((item) => item.ticket_id));
const set2Ids = new Set(set2Proposals.map((item) => item.ticket_id));

function validateSource(record: Response) {
  const original = record.source_id === 'aybi-ground-truth-review';
  if (original && record.workflow_id !== 'aybi-ticket-label')
    throw new ReviewError('Set 2 workflow does not belong to the original source');
  if ((original ? set2Ids : originalIds).has(record.external_id))
    throw new ReviewError('Ticket belongs to a different source');
}

function parseLine(text: string, line: number): Response {
  try {
    return responseSchema.parse(JSON.parse(text));
  } catch {
    throw new ReviewError(`Invalid or incomplete review at line ${line}`);
  }
}

function readResponses(jsonl: string) {
  const responses = new Map<string, Response>();
  let first: Response | undefined;
  for (const [i, line] of jsonl.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const record = parseLine(line, i + 1);
    validateSource(record);
    first ??= record;
    if (record.source_id !== first.source_id) throw new ReviewError('Review file contains multiple sources');
    if (record.workflow_id !== first.workflow_id)
      throw new ReviewError('Review file contains multiple workflows');
    if (responses.has(record.external_id)) throw new ReviewError('Duplicate review ID');
    responses.set(record.external_id, record);
  }
  return responses;
}

function checkArticles(status: string, ids: string[], known: Set<string>) {
  if ((status === 'no_match') !== (ids.length === 0))
    throw new ReviewError('Status conflicts with article selection');
  if (new Set(ids).size !== ids.length || ids.some((id) => !known.has(id)))
    throw new ReviewError('Unknown or duplicate article ID');
}

function reviewedLabel(proposal: ExpectedLabel, review: Response, known: Set<string>) {
  const { expected_status, expected_article_ids, notes } = review.answers;
  checkArticles(expected_status, expected_article_ids, known);
  checkArticles(proposal.expected_status, proposal.expected_article_ids, known);
  const changed =
    expected_status !== proposal.expected_status ||
    expected_article_ids.length !== proposal.expected_article_ids.length ||
    expected_article_ids.some((id) => !proposal.expected_article_ids.includes(id));
  return {
    ticket_id: proposal.ticket_id,
    expected_status,
    expected_article_ids,
    evidence: proposal.evidence,
    notes: notes ?? '',
    reviewed_by: review.user_id,
    reviewed_at: review.submitted_at,
    changed_in_review: changed,
    ...(changed
      ? { proposed_status: proposal.expected_status, proposed_article_ids: proposal.expected_article_ids }
      : {}),
  };
}

export function reviewToLabels(proposals: unknown, jsonl: string, articles: unknown) {
  const items = ExpectedLabelsSchema.safeParse(proposals);
  if (!items.success || !items.data.length) throw new ReviewError('Missing or invalid proposals');
  const kb = ArticlesSchema.safeParse(articles);
  if (!kb.success) throw new ReviewError('Invalid KB snapshot');
  const known = new Set(kb.data.map((a) => a.id));
  const reviews = readResponses(jsonl);
  if (new Set(items.data.map((p) => p.ticket_id)).size !== items.data.length)
    throw new ReviewError('Duplicate proposal ID');
  const labels = items.data.map((proposal) => {
    const review = reviews.get(proposal.ticket_id);
    if (!review) throw new ReviewError('Missing review for a proposed ticket');
    return reviewedLabel(proposal, review, known);
  });
  if (labels.length !== reviews.size) throw new ReviewError('Review contains extra tickets');
  return labels;
}

const amendmentSchema = z.strictObject({
  set: z.enum(['dev', 'challenge']),
  ticket_id: nonblank,
  from: z.enum(['matched', 'needs_child_error']),
  to: z.enum(['matched', 'needs_child_error']),
  decided_by: nonblank,
  decided_at: z.iso.date(),
  reason: nonblank,
});

/**
 * Apply recorded status decisions made after a review, without touching the
 * raw export or the proposals. An amendment may only switch between the two
 * article-selecting statuses; it never changes the article or abstention.
 */
export function applyAmendments<T extends { ticket_id: string; expected_status: string }>(
  labels: readonly T[],
  amendments: unknown,
  set: 'dev' | 'challenge',
) {
  const entries = z.array(amendmentSchema).parse(amendments);
  const wanted = entries.filter((entry) => entry.set === set);
  const seen = new Set<string>();
  const result = labels.map((label) => {
    const entry = wanted.find((item) => item.ticket_id === label.ticket_id);
    if (!entry) return label;
    if (entry.from === entry.to || label.expected_status !== entry.from)
      throw new ReviewError('Amendment does not match the reviewed status');
    seen.add(entry.ticket_id);
    const { to, from, decided_by, decided_at, reason } = entry;
    return {
      ...label,
      expected_status: to,
      amended_from: from,
      amended_by: decided_by,
      amended_at: decided_at,
      amended_reason: reason,
    };
  });
  if (seen.size !== wanted.length) throw new ReviewError('Amendment names an unknown or repeated ticket');
  return result;
}

async function convert(argv: string[]) {
  const [proposalPath, rawPath, outputPath] = argv;
  if (argv.length !== 3 || !proposalPath || !rawPath || !outputPath)
    throw new ReviewError(
      'Usage: tsx scripts/review-to-labels.ts <proposals.json> <review.raw.jsonl> <new-golden.json>',
    );
  const [proposals, raw, articles] = await Promise.all([
    readFile(proposalPath, 'utf8'),
    readFile(rawPath, 'utf8'),
    readFile('data/kb-articles.json', 'utf8'),
  ]);
  const labels = reviewToLabels(JSON.parse(proposals), raw, JSON.parse(articles));
  // Existing golden files and source inputs must never be replaced.
  await writeFile(outputPath, JSON.stringify(labels, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  const changed = labels.filter((l) => l.changed_in_review);
  console.log(`Reviewed ${labels.length} labels, changed ${changed.length}`);
  for (const label of changed) console.log(JSON.stringify(label.ticket_id));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  convert(process.argv.slice(2)).catch((error: unknown) => {
    console.error(
      error instanceof ReviewError ? error.message : 'Cannot read review inputs or create a new output file',
    );
    process.exitCode = 2;
  });
}
