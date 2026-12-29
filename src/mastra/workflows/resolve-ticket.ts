/** Resolve one input position, isolating all failures at the row boundary. */
import { createStep, createWorkflow } from '@mastra/core/workflows';
import { z } from 'zod';
import { requireDistinctModels, type RunConfig } from '../../lib/config.js';
import type { LoadedKb } from '../../lib/kb.js';
import { measureCall, type AttemptUsage, type MeasurementRow, type Pricing } from '../../lib/measurements.js';
import { parseTicket } from '../../lib/parse.js';
import { renderFailure, renderResult, type FailureStage } from '../../lib/render.js';
import { evaluateRules, ruleVotes } from '../../lib/rule-engine.js';
import { RULES } from '../../lib/rules.js';
import {
  RawTicketSchema,
  TicketResultSchema,
  TrailSchema,
  type ParsedTicket,
  type ThresholdSet,
  type TicketResult,
  type Trail,
} from '../../lib/schemas.js';
import { runTier3, type Tier3Deps } from '../../lib/tier3.js';
import type { TicketRow } from '../../lib/tickets.js';
import { authMode } from '../agents/chat-config.js';
import { createJudgeAgent, requestJudgment } from '../agents/judge.js';
import { createMatcherAgent, requestMatch } from '../agents/matcher.js';
import { classifyTicket } from '../classifiers/article-classifier.js';

export const RESOLVE_TICKET_WORKFLOW_ID = 'resolve-ticket';
export interface TicketDeps extends Partial<Pick<Tier3Deps, 'match' | 'judge' | 'signal'>> {
  rules?: typeof evaluateRules;
  classifier?: typeof classifyTicket;
  pricing?: Pricing;
  onFirstAnswer?: (id: string, answer: string) => void;
  matcherThreshold?: number;
  classifierThresholds?: ThresholdSet['classifier'];
}
export interface RoutedTicket {
  position: number;
  result: TicketResult;
  measurement: MeasurementRow;
}

type Stage = keyof MeasurementRow['stageMs'];
function addTime(row: MeasurementRow, stage: Stage, ms: number) {
  row.stageMs[stage] = (row.stageMs[stage] ?? 0) + ms;
}

const count = z.int().nonnegative().nullish().catch(null);
const usageSchema = z.object({
  inputTokens: count,
  outputTokens: count,
  cachedInputTokens: count,
  cacheCreationInputTokens: count,
  inputTokenDetails: z.object({ cacheReadTokens: count }).nullish(),
  costUsd: z.number().nonnegative().nullish().catch(null),
});
const cacheWrites = (written?: number | null) => (written ? { cacheWriteTokens: written } : {});
function tokens(usage: unknown): AttemptUsage {
  const u = usageSchema.safeParse(usage).data;
  return {
    inputTokens: u?.inputTokens ?? null,
    outputTokens: u?.outputTokens ?? null,
    cachedInputTokens: u?.inputTokenDetails?.cacheReadTokens ?? u?.cachedInputTokens ?? 0,
    ...cacheWrites(u?.cacheCreationInputTokens),
    costUsd: u?.costUsd,
  };
}

type ModelCall = Parameters<NonNullable<Tier3Deps['onCall']>>[0];
function chatCall(model: string, call: ModelCall, purpose: 'primary' | 'audit', pricing?: Pricing) {
  const [provider, modelId] = model.split('/');
  if ((provider !== 'anthropic' && provider !== 'openai') || !modelId)
    throw new Error('Unsupported chat model');
  const confirmedModelId = call.attempts.at(-1)?.modelId ?? null;
  return measureCall(
    {
      stage: call.stage,
      purpose,
      provider,
      modelId,
      auth: authMode(provider),
      confirmedModelId,
      elapsedMs: call.elapsedMs,
    },
    call.attempts.map((a) => tokens(a.usage)),
    pricing,
  );
}

export function tier3Deps(
  config: RunConfig,
  deps: TicketDeps,
  measurement: MeasurementRow,
  purpose: 'primary' | 'audit',
): Tier3Deps {
  const { matcherModel, judgeModel } = config;
  let matcher: ReturnType<typeof createMatcherAgent> | undefined;
  let judge: ReturnType<typeof createJudgeAgent> | undefined;
  return {
    signal: deps.signal,
    match:
      deps.match ??
      ((input, signal) => requestMatch((matcher ??= createMatcherAgent(matcherModel!)), input, signal)),
    judge:
      deps.judge ??
      ((input, signal) =>
        requestJudgment((judge ??= createJudgeAgent(judgeModel!)), input.ticket, input, signal)),
    onFirstAnswer(answer) {
      if (purpose === 'primary') deps.onFirstAnswer?.(measurement.ticketId, answer);
    },
    onCall(call) {
      const model = call.stage === 'matcher' ? matcherModel : judgeModel;
      measurement.calls.push(chatCall(model!, call, purpose, deps.pricing));
      if (purpose === 'primary') addTime(measurement, call.stage, call.elapsedMs);
    },
    onVerify(ms) {
      if (purpose === 'primary') addTime(measurement, 'verify', ms);
    },
  };
}

interface Context {
  ticket: ParsedTicket;
  kb: LoadedKb;
  config: RunConfig;
  deps: TicketDeps;
  trail: Trail;
  measurement: MeasurementRow;
  stage: FailureStage;
}

type DecisionCall = Parameters<NonNullable<NonNullable<Parameters<typeof classifyTicket>[3]>['onCall']>>[0];
function recordDecision(ctx: Context, call: DecisionCall) {
  const { config, deps, measurement } = ctx;
  if (!config.tier2 || !call.attempts) return;
  const final = call.finalUsage ?? call;
  const attempts = Array.from({ length: call.attempts }, (_, i) =>
    tokens(i === call.attempts - 1 ? final : undefined),
  );
  measurement.calls.push(
    measureCall(
      {
        stage: 'classifier',
        purpose: 'primary',
        ...config.tier2,
        auth: 'api',
        elapsedMs: call.elapsedMs,
      },
      attempts,
      deps.pricing,
    ),
  );
}

async function classify(ctx: Context) {
  const { ticket, kb, config, deps, trail, measurement } = ctx;
  const start = performance.now();
  try {
    const classifier = deps.classifier ?? classifyTicket;
    trail.classifier = await classifier(ticket, kb.articles, config.tier2, {
      ruleVotes: ruleVotes(trail.rules),
      thresholds: deps.classifierThresholds,
      signal: deps.signal,
      onCall: (call) => recordDecision(ctx, call),
    });
  } catch {
    trail.classifier = { kind: 'error', reason: 'Decision request failed' };
  } finally {
    if (config.tier2) addTime(measurement, 'classifier', performance.now() - start);
  }
}

function rules(ctx: Context) {
  const { ticket, kb, config, deps, trail, measurement } = ctx;
  const start = performance.now();
  try {
    const outcome = (deps.rules ?? evaluateRules)(ticket, RULES, kb.articles, config.rulesMode);
    if (outcome) trail.rules = outcome;
  } finally {
    addTime(measurement, 'rules', performance.now() - start);
  }
}

async function match(ctx: Context) {
  const { ticket, kb, config, deps, trail, measurement } = ctx;
  const advice = trail.rules || trail.classifier ? trail : undefined;
  const result = await runTier3(
    ticket,
    kb.articles,
    advice,
    {
      judgePolicy: config.judgePolicy,
      matcherModel: config.matcherModel,
      matcherThreshold: deps.matcherThreshold,
    },
    tier3Deps(config, deps, measurement, 'primary'),
  );
  Object.assign(trail, result.trail);
  return result.failure;
}

async function runTiers(ctx: Context) {
  for (const tier of ctx.config.tiers) {
    if (tier === 1) {
      ctx.stage = 'rules';
      rules(ctx);
      if (ctx.trail.rules?.kind === 'decided') return;
    } else if (tier === 2) {
      ctx.stage = 'classifier';
      await classify(ctx);
      if (ctx.trail.classifier?.kind === 'decided') return;
    } else {
      ctx.stage = 'matcher';
      return match(ctx);
    }
  }
}

async function resolve(ctx: Context): Promise<TicketResult> {
  const { ticket, kb, config, trail, measurement } = ctx;
  const kbFromSnapshot = kb.source === 'snapshot';

  try {
    const failure = await runTiers(ctx);
    ctx.stage = 'render';
    const start = performance.now();
    try {
      return renderResult({
        ticket,
        articles: kb.articles,
        kbFromSnapshot,
        tiers: config.tiers,
        judgePolicy: config.judgePolicy,
        trail,
        failure,
      });
    } finally {
      addTime(measurement, 'render', performance.now() - start);
    }
  } catch (error) {
    return renderFailure(ticket.id, error, kbFromSnapshot, {
      stage: ctx.stage,
      trail: TrailSchema.safeParse(trail).data,
    });
  }
}

export async function routeTicket(
  row: TicketRow,
  kb: LoadedKb,
  config: RunConfig,
  deps: TicketDeps = {},
): Promise<RoutedTicket> {
  const start = performance.now();
  requireDistinctModels(config.matcherModel, config.judgeModel);
  const { position } = row;
  const ticketId = 'ticket-' + position;
  const measurement: MeasurementRow = { position, ticketId, primaryMs: 0, stageMs: {}, calls: [] };
  const snapshot = kb.source === 'snapshot';
  let result: TicketResult;
  try {
    if ('error' in row) result = renderFailure(ticketId, 'Missing ticket_info', snapshot);
    else {
      const ticket = parseTicket(row.raw, position);
      measurement.ticketId = ticket.id;
      addTime(measurement, 'parse', performance.now() - start);
      result = await resolve({ ticket, kb, config, deps, measurement, trail: {}, stage: 'processing' });
    }
  } catch (error) {
    result = renderFailure(measurement.ticketId, error, snapshot);
  }
  measurement.primaryMs = performance.now() - start;
  return { position, result, measurement };
}

const inputSchema = z.object({
  row: z.union([
    z.strictObject({ position: z.int().positive(), raw: RawTicketSchema }),
    z.strictObject({ position: z.int().positive(), error: z.string() }),
  ]),
  kb: z.custom<LoadedKb>(),
  config: z.custom<RunConfig>(),
});
const outputSchema = z.object({
  position: z.int().positive(),
  result: TicketResultSchema,
  measurement: z.custom<MeasurementRow>(),
});

export function createTicketWorkflow(deps: TicketDeps = {}) {
  const workflow = createWorkflow({ id: RESOLVE_TICKET_WORKFLOW_ID, inputSchema, outputSchema });
  const step = <T extends string>(id: T) =>
    createStep({
      id,
      inputSchema,
      outputSchema,
      execute: async ({ inputData: { row, kb, config } }) => routeTicket(row, kb, config, deps),
    });
  return workflow
    .branch([
      [async ({ inputData }) => 'raw' in inputData.row, step('resolve')],
      [async ({ inputData }) => !('raw' in inputData.row), step('invalid')],
    ])
    .map(({ inputData }) => inputData.resolve ?? inputData.invalid!)
    .commit();
}
