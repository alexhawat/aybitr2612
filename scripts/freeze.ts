/** Operator-only holdout checks. Print counts, never IDs, examples or parser diagnostics. */
import { createHash, randomUUID } from 'node:crypto';
import { link, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { parseEvalArgs } from '../src/lib/config.js';
import { ArticlesSchema, RawTicketSchema, ThresholdsFileSchema } from '../src/lib/schemas.js';
import { joinLabels } from '../src/lib/scoring.js';
import { resolveTicketId } from '../src/lib/tickets.js';

const manifest = 'eval/FREEZE.json';
const ticketsPath = 'data/tickets-heldout.json';
const labelPath = 'eval/golden-heldout.json';
const kbPath = 'data/kb-articles.json';
const thresholdPath = 'eval/thresholds.json';
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const dataOnly = z.strictObject({ hashes: z.strictObject({ tickets: digest, labels: digest, kb: digest }) });
const model = z
  .string()
  .regex(/^[a-z]+\/[a-zA-Z0-9._-]+$/)
  .nullable();
const complete = dataOnly.extend({
  tiers: z
    .array(z.union([z.literal(1), z.literal(2), z.literal(3)]))
    .min(1)
    .refine((tiers) => tiers.every((v, i) => !i || tiers[i - 1]! < v)),
  models: z.strictObject({ classifier: model, matcher: model, judge: model }),
  judgePolicy: z.enum(['off', 'auto', 'always']),
  rulesMode: z.enum(['decide', 'hint', 'off']),
  thresholds: ThresholdsFileSchema,
});
function consistent(entry: z.infer<typeof complete>) {
  const { tiers, models, judgePolicy, rulesMode } = entry;
  return (
    tiers.includes(1) === (rulesMode !== 'off') &&
    tiers.includes(2) === !!models.classifier &&
    tiers.includes(3) === !!models.matcher &&
    !!models.judge === (judgePolicy !== 'off') &&
    (!models.judge || !!models.matcher)
  );
}
const record = z.union([dataOnly, complete.refine(consistent)]);

async function readInputs(root: string) {
  const [tickets, labels, kb] = (await Promise.all(
    [ticketsPath, labelPath, kbPath].map((p) => readFile(join(root, p))),
  )) as [Buffer, Buffer, Buffer];
  const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
  return { tickets, labels, kb, hashes: { tickets: hash(tickets), labels: hash(labels), kb: hash(kb) } };
}

// Normalize identifiers and boilerplate before comparing token trigrams.
function shingles(text: string) {
  const body = text
    .split(/\r\n?|\n/)
    .filter((line, i) => {
      const value = line.trim();
      return (
        !(i === 0 && /^Ticket\s+\S+$/.test(value)) &&
        !/^https?:\/\//i.test(value) &&
        !['Message:', 'Description:'].includes(value)
      );
    })
    .join(' ');
  const tokens =
    body
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  if (tokens.length < 3) return new Set([tokens.join(' ')]);
  return new Set(tokens.slice(2).map((_, i) => tokens.slice(i, i + 3).join(' ')));
}

function similar(a: Set<string>, b: Set<string>) {
  let common = 0;
  for (const token of a) if (b.has(token)) common++;
  return common / (a.size + b.size - common) >= 0.8;
}

function rows(bytes: Buffer) {
  return RawTicketSchema.array()
    .min(1)
    .parse(JSON.parse(bytes.toString('utf8')))
    .map((raw, i) => ({ id: resolveTicketId(raw, i + 1), text: shingles(raw.ticket_info) }));
}

async function publish(root: string, entry: z.infer<typeof record>, initial: boolean) {
  const destination = join(root, manifest);
  const temp = destination + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, JSON.stringify(record.parse(entry), null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    if (initial) await link(temp, destination);
    else await rename(temp, destination);
  } finally {
    await rm(temp, { force: true });
  }
}

/** Counts refer to holdout rows, irrespective of how many earlier examples they resemble. */
export async function freezeData(root: string) {
  const { tickets, labels, kb, hashes } = await readInputs(root);
  const fresh = rows(tickets);
  const articles = ArticlesSchema.parse(JSON.parse(kb.toString('utf8')));
  joinLabels(
    fresh.map((row) => row.id),
    JSON.parse(labels.toString('utf8')),
    new Set(articles.map((a) => a.id)),
  );
  const prior = [
    ...rows(await readFile(join(root, 'data/tickets.json'))),
    ...rows(await readFile(join(root, 'data/tickets-set2.json'))),
  ];
  const priorIds = new Set(prior.map((row) => row.id));
  const idOverlap = fresh.filter((t) => priorIds.has(t.id)).length;
  const textOverlap = fresh.filter((t) => prior.some((p) => similar(t.text, p.text))).length;
  if (!idOverlap && !textOverlap) await publish(root, { hashes }, true);
  return { tickets: fresh.length, idOverlap, textOverlap };
}

async function thresholds(root: string) {
  return ThresholdsFileSchema.parse(JSON.parse(await readFile(join(root, thresholdPath), 'utf8')));
}

/** Hash the original file bytes only. Do not parse held-out rows during ordinary checks. */
export async function verifyFreeze(root: string) {
  const entry = record.parse(JSON.parse(await readFile(join(root, manifest), 'utf8')));
  const { hashes } = await readInputs(root);
  if (JSON.stringify(hashes) !== JSON.stringify(entry.hashes)) throw new Error('Frozen data hash mismatch');
  if ('thresholds' in entry && JSON.stringify(await thresholds(root)) !== JSON.stringify(entry.thresholds))
    throw new Error('Frozen thresholds differ');
  return entry;
}

export async function freezeConfig(root: string, argv: string[], env: NodeJS.ProcessEnv) {
  const entry = await verifyFreeze(root);
  if ('models' in entry) throw new Error('Already frozen');
  const config = parseEvalArgs(['--set', 'heldout', ...argv], env);
  const { tier2, matcherModel, judgeModel, judgePolicy, rulesMode, tiers } = config;
  if (config.localSubscription || (tiers.includes(3) && !matcherModel))
    throw new Error('Expected available API models');
  const models = {
    classifier: tier2 ? tier2.provider + '/' + tier2.modelId : null,
    matcher: matcherModel,
    judge: judgeModel,
  };
  await publish(
    root,
    {
      ...entry,
      tiers: tiers.filter((tier) => tier !== 2 || tier2 !== null),
      models,
      judgePolicy,
      rulesMode,
      thresholds: await thresholds(root),
    },
    false,
  );
}

async function main([command, ...args]: string[]) {
  if (command === 'data' && !args.length) {
    const counts = await freezeData('.');
    console.log(JSON.stringify(counts));
    if (counts.idOverlap || counts.textOverlap) process.exitCode = 1;
  } else if (command === 'config') await freezeConfig('.', args, process.env);
  else if (command === 'verify' && !args.length) await verifyFreeze('.');
  else throw new Error('Invalid command');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).catch(() => {
    console.error('Freeze failed. Check data, review, configuration and existing hashes.');
    process.exitCode = 1;
  });
}
