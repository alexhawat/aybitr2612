/** Checked, ordered output and same-directory file replacement (spec 06). */
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { DEFAULTS } from './config.js';
import { checkMeasurements, type Measurements, type MeasurementRow } from './measurements.js';
import { RunOutputSchema, type RunOutput, type TicketResult } from './schemas.js';
import { terminalText } from './ticket-details.js';
import { sanitize } from './render.js';

type Run = RunOutput['run'];
export type PositionedResult = { position: number; result: TicketResult };

export function summarize(results: readonly TicketResult[], modelCalls: number): RunOutput['summary'] {
  const summary: RunOutput['summary'] = {
    total: results.length,
    modelCalls,
    lowConfidence: 0,
    byStatus: { matched: 0, needs_child_error: 0, no_match: 0, deferred: 0, failed: 0 },
    byDecider: { rule: 0, classifier: 0, matcher: 0, 'matcher+judge': 0 },
    duplicateIds: [],
  };
  const positions = new Map<string, number[]>();
  results.forEach((row, i) => {
    summary.byStatus[row.status]++;
    if ('decidedBy' in row) summary.byDecider[row.decidedBy]++;
    if (row.flags.lowConfidence) summary.lowConfidence++;
    const indices = positions.get(row.ticketId) ?? [];
    indices.push(i + 1);
    positions.set(row.ticketId, indices);
  });
  for (const [ticketId, list] of positions) {
    if (list.length > 1) summary.duplicateIds.push({ ticketId, positions: list });
  }
  return summary;
}

function checkModels({ tiers, judgePolicy, models }: Run) {
  if (!tiers.includes(3) && (judgePolicy !== 'off' || models.matcher)) throw new Error('Unexpected matcher');
  if (!tiers.includes(2) && models.classifier !== null) throw new Error('Unexpected classifier');
  if (judgePolicy === 'off' && models.judge !== null) throw new Error('Unexpected judge');
  for (const id of Object.values(models)) {
    if (id !== null && !/^[^/\s]+\/\S+$/.test(id)) throw new Error('Unqualified model');
  }
}
function checkRow(row: TicketResult, m: MeasurementRow, run: Run) {
  if (row.ticketId !== m.ticketId || row.flags.kbFromSnapshot !== (run.kbSource === 'snapshot'))
    throw new Error('Mismatched measurement or KB source');
  if (row.status === 'failed' && sanitize(row.error) !== row.error) throw new Error('Unsafe failure');
  if (row.status === 'deferred' && run.tiers.includes(3)) throw new Error('Unexpected deferral');
  checkStages(row, run);
  checkCalls(row, m, run);
  // Spec 07 requires a tier 3 matcher for audit, including no-call failures.
  if (m.audit && !run.tiers.includes(3)) throw new Error('Audit requires tier 3');
  if (m.audit) checkAudit(row, m.audit);
}
function checkStages({ trail }: TicketResult, { tiers, models }: Run) {
  if (trail.rules && !tiers.includes(1)) throw new Error('Unexpected rules');
  if (trail.classifier && !tiers.includes(2)) throw new Error('Unexpected classifier');
  if (trail.matcher && !models.matcher) throw new Error('Unexpected matcher');
  if (trail.judge && !models.judge) throw new Error('Unexpected judge');
}
function checkCalls(row: TicketResult, m: MeasurementRow, run: Run) {
  if (run.judgePolicy === 'off' && (row.trail.judge || m.stageMs.judge !== undefined))
    throw new Error('Disabled judge');
  for (const c of m.calls) {
    const qualified = c.modelId.startsWith(c.provider + '/') ? c.modelId : c.provider + '/' + c.modelId;
    if (run.models[c.stage] !== qualified) throw new Error('Call to disabled or different model');
  }
}
function checkAudit(row: TicketResult, audit: NonNullable<MeasurementRow['audit']>) {
  if (!('articleId' in row) || row.decidedBy !== audit.decidedBy || row.articleId !== audit.articleId)
    throw new Error('Audit does not match primary decision');
}

function validate(output: RunOutput, metrics: Measurements) {
  const parsed = RunOutputSchema.parse(output);
  const { run, summary, results } = parsed;
  checkModels(run);
  checkMeasurements(metrics);
  if (
    run.generationId !== metrics.generationId ||
    run.startedAt !== metrics.startedAt ||
    run.ticketsFile !== metrics.ticketsFile ||
    results.length !== metrics.rows.length
  )
    throw new Error('Measurements from different run');
  results.forEach((row, i) => checkRow(row, metrics.rows[i]!, run));
  if (!isDeepStrictEqual(summary, summarize(results, metrics.totals.primary.calls)))
    throw new Error('Inconsistent summary');
  return parsed;
}

export function buildRunOutput(
  run: Run,
  rows: readonly PositionedResult[],
  metrics: Measurements,
): RunOutput {
  const results = [...rows]
    .sort((a, b) => a.position - b.position)
    .map(({ position, result }, i) => {
      if (position !== i + 1) throw new Error('Missing or duplicate input position');
      return result;
    });
  return validate({ run, results, summary: summarize(results, metrics.totals.primary.calls) }, metrics);
}

async function stage(path: string, text: string) {
  const tmp = resolve(dirname(path), '.aybi-' + randomUUID() + '.tmp');
  const handle = await fs.open(tmp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(text);
    } finally {
      await handle.close();
    }
    return tmp;
  } catch (error) {
    await fs.rm(tmp, { force: true });
    throw error;
  }
}

// Keep the old file reachable during both renames. A missing destination has no backup.
async function preserve(path: string, backup: string) {
  try {
    await fs.link(path, backup);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

async function restore(path: string, backup: string) {
  try {
    await fs.rename(backup, path);
  } catch (error) {
    // Don't expose the new result alongside the old sidecar if rollback is blocked.
    await fs.unlink(path);
    throw error;
  }
}

async function publish(path: string, sidecar: string, primary: string, measurements: string) {
  const lock = path + '.publish';
  const backup = resolve(lock, 'previous');
  // One writer per output. Never remove a lock created by another writer.
  await fs.mkdir(lock, { mode: 0o700 });
  const pending: string[] = [];
  let keepBackup = false;
  try {
    pending.push(await stage(path, primary));
    pending.push(await stage(sidecar, measurements));
    const previous = await preserve(path, backup);
    await fs.rename(pending[0]!, path);
    try {
      await fs.rename(pending[1]!, sidecar);
    } catch (error) {
      // If restoration itself fails, retain the previous file and lock for recovery.
      keepBackup = previous;
      if (previous) await restore(path, backup);
      else await fs.unlink(path);
      keepBackup = false;
      throw error;
    }
  } finally {
    await Promise.all(pending.map((tmp) => fs.rm(tmp, { force: true })));
    if (!keepBackup) {
      await fs.rm(backup, { force: true });
      await fs.rmdir(lock);
    }
  }
}

async function canonical(path: string) {
  try {
    return await fs.realpath(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return resolve(path);
  }
}

export async function writeResults(
  out: string,
  output: RunOutput,
  metrics: Measurements,
  inputPaths: readonly string[] = [],
) {
  const parsed = validate(output, metrics);
  const generationId = randomUUID();
  const primary = JSON.stringify({ ...parsed, run: { ...parsed.run, generationId } }, null, 2) + '\n';
  const measurements = JSON.stringify({ ...metrics, generationId }, null, 2) + '\n';
  const paths = [parsed.run.ticketsFile, DEFAULTS.kbSnapshot, DEFAULTS.thresholdsFile, ...inputPaths];
  const inputs = await Promise.all(paths.map(canonical));
  const path = resolve(out);
  const sidecar = path + '.metrics.json';
  if (inputs.includes(await canonical(path)) || inputs.includes(await canonical(sidecar)))
    throw new Error('Output would replace an input');
  await fs.mkdir(dirname(path), { recursive: true });
  await publish(path, sidecar, primary, measurements);
}

function line(row: TicketResult, i: number) {
  const warnings = [];
  if (row.flags.lowConfidence) warnings.push('low confidence');
  if (row.flags.kbFromSnapshot) warnings.push('snapshot');
  if (row.status === 'failed') warnings.push(row.error);
  return [
    i + 1,
    terminalText(row.ticketId),
    row.status,
    'articleId' in row ? terminalText(row.articleId) : '-',
    'decidedBy' in row ? row.decidedBy : '-',
    'ruleId' in row ? row.ruleId : '-',
    warnings.join(', ') || '-',
  ].join('\t');
}

function auditLines(metrics: Measurements) {
  const disagreements = [],
    errors = [];
  for (const { ticketId, audit } of metrics.rows) {
    if (!audit) continue;
    if ('error' in audit) errors.push(terminalText(ticketId + ' ' + audit.error));
    else if (!audit.agrees)
      disagreements.push(terminalText(ticketId + ' ' + audit.articleId + ' vs ' + audit.matcherAnswer));
  }
  if (!metrics.rows.some((r) => r.audit)) return [];
  return ['Audit disagreements', ...disagreements, 'Audit errors', ...errors];
}

export function formatSummaryTable(output: RunOutput, metrics: Measurements) {
  const { results, summary } = validate(output, metrics);
  const lines = ['#\tTicket\tStatus\tArticle\tDecider\tRule\tWarnings', ...results.map(line)];
  for (const { ticketId, positions } of summary.duplicateIds)
    lines.push('Duplicate ' + terminalText(ticketId) + ' ' + positions.join(','));
  lines.push('Status ' + JSON.stringify(summary.byStatus), 'Decider ' + JSON.stringify(summary.byDecider));
  for (const [purpose, t] of Object.entries(metrics.totals)) {
    lines.push(
      [
        purpose,
        t.calls + ' calls',
        t.attempts + ' attempts',
        (t.inputTokens ?? '?') + ' in',
        (t.outputTokens ?? '?') + ' out',
        t.costUsd === null ? 'unknown spend' : '$' + t.costUsd,
      ].join(' '),
    );
  }
  lines.push(
    'Elapsed ' +
      metrics.elapsedMs +
      ' ms, primary ' +
      metrics.primaryElapsedMs +
      ' ms, audit ' +
      metrics.auditMs +
      ' ms',
  );
  return [...lines, ...auditLines(metrics)].join('\n');
}
