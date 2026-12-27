/** Resolve one ordered batch, then measure independent audits before publication. */
import { Mastra } from '@mastra/core';
import { createStep, createWorkflow } from '@mastra/core/workflows';
import { z } from 'zod';
import { auditDecision } from '../../lib/audit.js';
import { DEFAULTS, requireDistinctModels, type RunConfig } from '../../lib/config.js';
import { loadArticles, type LoadedKb } from '../../lib/kb.js';
import { buildMeasurements, type Measurements } from '../../lib/measurements.js';
import { renderFailure } from '../../lib/render.js';
import { buildRunOutput } from '../../lib/results.js';
import { LoadedKbSchema, type RunOutput } from '../../lib/schemas.js';
import { InputError, loadTickets, resolveTicketId, type TicketRow } from '../../lib/tickets.js';
import {
  RESOLVE_TICKET_WORKFLOW_ID,
  createTicketWorkflow,
  tier3Deps,
  type TicketDeps,
  type RoutedTicket,
} from './resolve-ticket.js';

export const RESOLVE_TICKETS_WORKFLOW_ID = 'resolve-tickets';

export interface BatchDeps extends TicketDeps {
  loadTickets?: typeof loadTickets;
  loadArticles?: typeof loadArticles;
  audit?: typeof auditDecision;
}

const inputSchema = z.object({ ticketsFile: z.string().min(1), config: z.custom<RunConfig>() });
const outputSchema = z.custom<{ output: RunOutput; metrics: Measurements }>();
type Input = z.infer<typeof inputSchema>;
interface Batch extends Input {
  rows: TicketRow[];
  kb: LoadedKb;
  start: number;
  startedAt: string;
}

async function prepare({ ticketsFile, config }: Input, deps: BatchDeps): Promise<Batch> {
  requireDistinctModels(config.matcherModel, config.judgeModel);
  const startedAt = new Date().toISOString();
  const start = performance.now();
  let rows: TicketRow[];
  try {
    rows = await (deps.loadTickets ?? loadTickets)(ticketsFile);
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError('Cannot read the ticket file');
  }
  try {
    const kb = await (deps.loadArticles ?? loadArticles)({
      url: config.kbUrl,
      offline: config.offlineKb,
      snapshotPath: DEFAULTS.kbSnapshot,
    });
    return { ticketsFile, config, rows, kb: LoadedKbSchema.parse(kb), start, startedAt };
  } catch {
    throw new InputError('Cannot load a valid knowledge base');
  }
}

async function runOne(
  row: TicketRow,
  batch: Batch,
  workflow: ReturnType<typeof createTicketWorkflow>,
): Promise<RoutedTicket> {
  const { kb, config } = batch;
  const start = performance.now();
  try {
    const run = await workflow.createRun();
    const response = await run.start({ inputData: { row, kb, config } });
    if (response.status === 'success') return response.result;
  } catch {
    // An engine error belongs to this position. Never forward its payload.
  }
  const position = row.position;
  const ticketId = 'raw' in row ? resolveTicketId(row.raw, position) : 'ticket-' + position;
  return {
    position,
    result: renderFailure(ticketId, 'Processing error', kb.source === 'snapshot'),
    measurement: { position, ticketId, primaryMs: performance.now() - start, stageMs: {}, calls: [] },
  };
}

async function auditOne({ result, position, measurement }: RoutedTicket, batch: Batch, deps: BatchDeps) {
  if (!('articleId' in result) || (result.decidedBy !== 'rule' && result.decidedBy !== 'classifier')) return;
  const { rows, config, kb } = batch;
  try {
    const audit = await (deps.audit ?? auditDecision)(
      { row: rows[position - 1]!, config, kb, result: structuredClone(result) },
      tier3Deps(config, deps, measurement, 'audit'),
    );
    if (audit) measurement.audit = audit;
  } catch {
    measurement.audit = {
      articleId: result.articleId,
      decidedBy: result.decidedBy,
      error: 'Processing error',
    };
  }
}

async function runAudits(ordered: RoutedTicket[], batch: Batch, deps: BatchDeps) {
  if (!batch.config.audit || !ordered.length) return 0;
  const start = performance.now();
  const pending = ordered.values();
  async function worker() {
    for (const row of pending) await auditOne(row, batch, deps);
  }
  await Promise.all(Array.from({ length: Math.min(batch.config.concurrency, ordered.length) }, worker));
  return performance.now() - start;
}

function metadata({ ticketsFile, startedAt, config, kb }: Batch): RunOutput['run'] {
  const { tiers, judgePolicy, tier2, matcherModel, judgeModel } = config;
  return {
    ticketsFile,
    startedAt,
    tiers: [...tiers],
    judgePolicy,
    kbSource: kb.source,
    kbArticleCount: kb.articles.length,
    models: {
      classifier: tier2 ? tier2.provider + '/' + tier2.modelId : null,
      matcher: matcherModel,
      judge: judgeModel,
    },
  };
}

async function assemble(input: RoutedTicket[], batch: Batch, deps: BatchDeps) {
  const ordered = [...input].sort((a, b) => a.position - b.position);
  if (ordered.length !== batch.rows.length) throw new Error('Missing workflow results');
  const primaryElapsedMs = performance.now() - batch.start;
  const auditMs = await runAudits(ordered, batch, deps);
  const metrics = buildMeasurements({
    ticketsFile: batch.ticketsFile,
    startedAt: batch.startedAt,
    primaryElapsedMs,
    auditMs,
    elapsedMs: performance.now() - batch.start,
    rows: ordered.map((row) => row.measurement),
    pricing: deps.pricing,
  });
  return { output: buildRunOutput(metadata(batch), ordered, metrics), metrics };
}

function createBatchWorkflow(deps: BatchDeps, workflow: ReturnType<typeof createTicketWorkflow>) {
  const load = createStep({
    id: 'load-batch',
    inputSchema,
    outputSchema: z.custom<Batch>(),
    execute: ({ inputData }) => prepare(inputData, deps),
  });
  const primary = createStep({
    id: 'process-row',
    inputSchema: z.custom<TicketRow>(),
    outputSchema: z.custom<RoutedTicket>(),
    execute: async ({ inputData, getStepResultAsync }) =>
      runOne(inputData, await getStepResultAsync(load), workflow),
  });
  const collect = createStep({
    id: 'collect-batch',
    inputSchema: z.array(z.custom<RoutedTicket>()),
    outputSchema,
    execute: async ({ inputData, getStepResultAsync }) =>
      assemble(inputData, await getStepResultAsync(load), deps),
  });
  return createWorkflow({ id: RESOLVE_TICKETS_WORKFLOW_ID, inputSchema, outputSchema })
    .then(load)
    .map(({ inputData }) => inputData.rows)
    .foreach(primary, {
      concurrency: ({ getInitData }) => inputSchema.parse(getInitData()).config.concurrency,
    })
    .then(collect)
    .commit();
}

/** Keep the same quiet logger for both the batch and its nested ticket runs. */
export function createResolver(deps: BatchDeps = {}) {
  const ticket = createTicketWorkflow(deps);
  return new Mastra({
    logger: false,
    workflows: {
      [RESOLVE_TICKET_WORKFLOW_ID]: ticket,
      [RESOLVE_TICKETS_WORKFLOW_ID]: createBatchWorkflow(deps, ticket),
    },
  });
}

export async function resolveTickets(ticketsFile: string, config: RunConfig, deps: BatchDeps = {}) {
  const run = await createResolver(deps).getWorkflow(RESOLVE_TICKETS_WORKFLOW_ID).createRun();
  const response = await run.start({ inputData: { ticketsFile, config } });
  if (response.status === 'success') return response.result;
  // Mastra returns a serialized error, without its original prototype.
  if (response.status === 'failed' && response.error.name === 'InputError')
    throw new InputError(response.error.message);
  throw new Error('Batch resolution failed');
}
