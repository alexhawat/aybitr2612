/** Logical model calls and independent primary/audit accounting (spec 06). */
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { sanitize } from './render.js';

const amount = z.number().nonnegative();
const count = z.int().nonnegative();
const text = z.string().regex(/\S/);
const pricingSchema = z
  .strictObject({
    version: text,
    rates: z.array(
      z.strictObject({
        provider: text,
        modelId: text,
        effectiveDate: z.iso.date(),
        input: amount,
        output: amount,
        cachedInput: amount.optional(),
        cacheWrite: amount.optional(),
        /** Largest request these rates cover. Providers charge more for longer prompts. */
        maxInputTokens: count.optional(),
      }),
    ),
  })
  .refine(
    ({ rates }) => new Set(rates.map((r) => JSON.stringify([r.provider, r.modelId]))).size === rates.length,
  );
export type Pricing = z.infer<typeof pricingSchema>;
const usageSchema = z
  .strictObject({
    inputTokens: count.nullable(),
    outputTokens: count.nullable(),
    cachedInputTokens: count.default(0),
    /** Input tokens billed at the cache-write rate. Absent when the provider reports none. */
    cacheWriteTokens: count.optional(),
    costUsd: amount.nullish(),
  })
  .refine((u) => u.inputTokens === null || u.cachedInputTokens + (u.cacheWriteTokens ?? 0) <= u.inputTokens);
export type AttemptUsage = z.input<typeof usageSchema>;

const stage = z.enum(['classifier', 'matcher', 'judge']);
const requestSchema = z
  .strictObject({
    purpose: z.enum(['primary', 'audit']),
    stage,
    provider: text,
    modelId: text,
    elapsedMs: amount,
    auth: z.enum(['api', 'subscription']),
    confirmedModelId: text.nullable().optional(),
  })
  .refine((r) => r.purpose === 'primary' || r.stage === 'matcher');
export type CallRequest = z.infer<typeof requestSchema>;

function sum(values: (number | null)[]) {
  return values.reduce<number | null>((a, b) => (a === null || b === null ? null : a + b), 0);
}

/** Cached and cache-write tokens are part of the input total. Null means a needed rate is missing. */
function inputCost(total: number, u: z.output<typeof usageSchema>, rate: Pricing['rates'][number]) {
  const { cachedInputTokens: cached, cacheWriteTokens: written = 0 } = u;
  if ((cached && rate.cachedInput === undefined) || (written && rate.cacheWrite === undefined)) return null;
  return (
    (total - cached - written) * rate.input +
    cached * (rate.cachedInput ?? 0) +
    written * (rate.cacheWrite ?? 0)
  );
}

function price(request: CallRequest, u: z.output<typeof usageSchema>, pricing?: Pricing) {
  if (u.costUsd != null) return { ...u, source: 'reported' as const, costUsd: u.costUsd };
  const rate = pricing?.rates.find((r) => r.provider === request.provider && r.modelId === request.modelId);
  const unknown = { ...u, source: 'unknown' as const, costUsd: null };
  if (request.auth === 'subscription' || !rate || u.inputTokens === null || u.outputTokens === null)
    return unknown;
  // Decision models report no cache split, so a list price would be a guess.
  if (request.stage === 'classifier' || u.inputTokens > (rate.maxInputTokens ?? Infinity)) return unknown;
  const input = inputCost(u.inputTokens, u, rate);
  if (input === null) return unknown;
  return { ...u, source: 'rate' as const, costUsd: (input + rate.output * u.outputTokens) / 1_000_000 };
}

export function measureCall(request: CallRequest, usage: readonly AttemptUsage[], pricing?: Pricing) {
  const info = requestSchema.parse(request);
  const attempts = z.array(usageSchema).min(1).parse(usage);
  const rates = pricingSchema.optional().parse(pricing);
  const charges = attempts.map((u) => price(info, u, rates));
  const chat =
    info.stage === 'classifier'
      ? {}
      : { effort: 'low' as const, confirmedModelId: info.confirmedModelId ?? null };
  return {
    ...info,
    ...chat,
    attempts: charges.length,
    charges,
    inputTokens: sum(charges.map((c) => c.inputTokens)),
    outputTokens: sum(charges.map((c) => c.outputTokens)),
    costUsd: sum(charges.map((c) => c.costUsd)),
    knownCostUsd: charges.reduce((n, c) => n + (c.costUsd ?? 0), 0),
  };
}
export type MeasuredCall = ReturnType<typeof measureCall>;

function validateCall(call: MeasuredCall, pricing?: Pricing) {
  const {
    charges,
    attempts: _attempts,
    knownCostUsd: _known,
    costUsd: _cost,
    inputTokens: _input,
    outputTokens: _output,
    ...info
  } = call;
  if ('effort' in info) delete info.effort;
  const usage = charges.map(({ source, costUsd, ...rest }) => ({
    ...rest,
    costUsd: source === 'reported' ? costUsd : null,
  }));
  if (!isDeepStrictEqual(call, measureCall(info, usage, pricing))) throw new Error('Invalid call accounting');
}

function totals(calls: MeasuredCall[]) {
  return {
    calls: calls.length,
    attempts: calls.reduce((n, c) => n + c.attempts, 0),
    inputTokens: sum(calls.map((c) => c.inputTokens)),
    outputTokens: sum(calls.map((c) => c.outputTokens)),
    costUsd: sum(calls.map((c) => c.costUsd)),
    knownCostUsd: calls.reduce((n, c) => n + c.knownCostUsd, 0),
  };
}

function group(calls: MeasuredCall[]) {
  const byStage: Partial<Record<MeasuredCall['stage'], ReturnType<typeof totals>>> = {};
  for (const name of stage.options) {
    const selected = calls.filter((c) => c.stage === name);
    if (selected.length) byStage[name] = totals(selected);
  }
  return {
    ...totals(calls),
    byStage,
    byAuth: {
      api: totals(calls.filter((c) => c.auth === 'api')),
      subscription: totals(calls.filter((c) => c.auth === 'subscription')),
    },
  };
}

const decision = { decidedBy: z.enum(['rule', 'classifier']), articleId: text };
const auditSchema = z.union([
  z
    .strictObject({ ...decision, matcherAnswer: text, agrees: z.boolean() })
    .refine((a) => a.agrees === (a.matcherAnswer === a.articleId)),
  z.strictObject({ ...decision, error: text.transform(sanitize) }),
]);
export type Audit = z.input<typeof auditSchema>;
const rowSchema = z.strictObject({
  position: z.int().positive(),
  ticketId: text,
  primaryMs: amount,
  stageMs: z.partialRecord(
    z.enum(['rules', 'classifier', 'matcher', 'verify', 'judge', 'render', 'parse']),
    amount,
  ),
  calls: z.array(z.custom<MeasuredCall>()),
  audit: auditSchema.optional(),
});
export type MeasurementRow = z.input<typeof rowSchema>;

const inputSchema = z.strictObject({
  startedAt: z.iso.datetime(),
  generationId: z.uuid().optional(),
  ticketsFile: text,
  primaryElapsedMs: amount,
  elapsedMs: amount,
  auditMs: amount,
  rows: z.array(rowSchema),
  pricing: pricingSchema.optional(),
});
export type MeasurementInput = z.input<typeof inputSchema>;

function auditSummary(rows: MeasurementRow[]) {
  let errors = 0,
    compared = 0,
    disagreements = 0;
  for (const { audit } of rows) {
    if (!audit) continue;
    if ('error' in audit) errors++;
    else {
      compared++;
      if (!audit.agrees) disagreements++;
    }
  }
  return { compared, disagreements, errors, disagreementRate: compared ? disagreements / compared : null };
}

function measureRow(row: MeasurementRow, i: number) {
  if (row.position !== i + 1) throw new Error('Missing or duplicate measurement position');
  const spend = (purpose: MeasuredCall['purpose']) =>
    sum(row.calls.filter((c) => c.purpose === purpose).map((c) => c.costUsd));
  return { ...row, costUsd: { primary: spend('primary'), audit: spend('audit') } };
}

export function buildMeasurements(input: MeasurementInput) {
  const data = inputSchema.parse(input);
  const rows = data.rows.sort((a, b) => a.position - b.position).map(measureRow);
  const calls = rows.flatMap((r) => r.calls);
  for (const call of calls) validateCall(call, data.pricing);
  const primary = group(calls.filter((c) => c.purpose === 'primary'));
  const audit = group(calls.filter((c) => c.purpose === 'audit'));
  return {
    ...data,
    pricing: data.pricing ?? null,
    rows,
    totals: { primary, audit },
    auditSummary: auditSummary(rows),
  };
}
export type Measurements = ReturnType<typeof buildMeasurements>;

export function checkMeasurements(metrics: Measurements) {
  const { pricing, rows, totals: _totals, auditSummary: _summary, ...rest } = metrics;
  const input = rows.map(({ costUsd: _cost, ...row }) => row);
  const rebuilt = buildMeasurements({ ...rest, rows: input, pricing: pricing ?? undefined });
  if (!isDeepStrictEqual(metrics, rebuilt)) throw new Error('Inconsistent measurement totals');
}
