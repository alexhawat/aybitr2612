import fs, { mkdtemp, readFile, readdir, rm, stat, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import type { RunOutput, TicketResult } from '../src/lib/schemas.js';
import { buildRunOutput, formatSummaryTable, writeResults } from '../src/lib/results.js';
import { buildMeasurements, measureCall } from '../src/lib/measurements.js';
const run: RunOutput['run'] = {
  startedAt: '2026-12-25T10:00:00Z',
  ticketsFile: 'invalid-row.json',
  tiers: [1],
  judgePolicy: 'off',
  kbSource: 'snapshot',
  kbArticleCount: 27,
  models: { classifier: null, matcher: null, judge: null },
};
const failed: TicketResult = {
  ticketId: 'ticket-1',
  status: 'failed',
  summary: 'The input row failed validation.',
  error: 'Missing ticket_info',
  action: 'Supply a nonblank ticket_info string and retry.',
  flags: { lowConfidence: false, kbFromSnapshot: true },
  trail: {},
};
const deferred: TicketResult = {
  ticketId: 'A',
  status: 'deferred',
  summary: 'No rule matched.',
  action: 'Escalate.',
  flags: failed.flags,
  trail: { rules: { kind: 'none' } },
};
const positions = [failed, deferred, { ...deferred, ticketId: 'ticket-1' }, deferred, deferred].map(
  (result, i) => ({ result, position: i + 1 }),
);
async function make(input = positions) {
  const metrics = buildMeasurements({
    startedAt: run.startedAt,
    ticketsFile: run.ticketsFile,
    elapsedMs: 6,
    primaryElapsedMs: 6,
    auditMs: 0,
    rows: input.map(({ position, result }) => ({
      position,
      ticketId: result.ticketId,
      primaryMs: 2,
      stageMs: {},
      calls: [],
    })),
  });
  return { output: buildRunOutput(run, [...input].reverse(), metrics), metrics };
}
it('restores input order and reconciles duplicate positions, deferrals and failures', async () => {
  const { output, metrics } = await make();
  expect(output.results).toEqual(positions.map((p) => p.result));
  expect(output.run).toEqual(run);
  expect(output.summary).toEqual({
    total: 5,
    byStatus: { matched: 0, needs_child_error: 0, no_match: 0, deferred: 4, failed: 1 },
    byDecider: { rule: 0, classifier: 0, matcher: 0, 'matcher+judge': 0 },
    lowConfidence: 0,
    modelCalls: 0,
    duplicateIds: [
      { ticketId: 'ticket-1', positions: [1, 3] },
      { ticketId: 'A', positions: [2, 4, 5] },
    ],
  });
  const table = formatSummaryTable(output, metrics);
  expect(table).toContain('Missing ticket_info');
  expect(table).toContain('Usage       No model calls');
  expect(table.match(/snapshot/g)).toHaveLength(1);
  expect(table).not.toContain('Audit');
  const lines = table.split('\n');
  const header = lines.find((line) => line.includes('Decided by'))!;
  for (const row of lines.filter((line) => /^\d/.test(line))) {
    expect(row.indexOf('—')).toBe(header.indexOf('Article'));
  }
  expect(table).toContain('2,4,5');
  expect(() => buildRunOutput(run, [positions[0]!, positions[0]!], metrics)).toThrow();
  expect(() =>
    buildRunOutput({ ...run, models: { ...run.models, judge: 'openai/m' } }, positions, metrics),
  ).toThrow();
});
it('handles empty batches and the complete invalid input example', async () => {
  const empty = await make([]);
  expect(empty.output.summary).toMatchObject({ total: 0, duplicateIds: [], modelCalls: 0 });
  expect(empty.metrics.totals.primary.costUsd).toBe(0);
  expect(formatSummaryTable(empty.output, empty.metrics)).toContain('No tickets in this file.');
  const { output } = await make(positions.slice(0, 1));
  expect(output).toMatchObject({
    run,
    results: [failed],
    summary: { total: 1, byStatus: { failed: 1 }, duplicateIds: [] },
  });
});
it('validates both records before replacement and preserves existing files on a failed rename', async () => {
  const { output, metrics } = await make();
  const dir = await mkdtemp(join(tmpdir(), 'aybi-output-'));
  try {
    const out = join(dir, 'nested', 'results.json');
    await writeResults(out, output, metrics);
    const original = await readFile(out, 'utf8');
    const saved = JSON.parse(original);
    const generationId = saved.run.generationId;
    expect(generationId).toBeDefined();
    expect(saved).toEqual({ ...output, run: { ...output.run, generationId } });
    const sidecar = out + '.metrics.json';
    const measurements = JSON.parse(await readFile(sidecar, 'utf8'));
    expect(measurements).toEqual({ ...metrics, generationId });
    expect((await stat(out)).mode & 0o777).toBe(0o600);
    expect((await stat(sidecar)).mode & 0o777).toBe(0o600);
    expect(() => formatSummaryTable(saved, measurements)).not.toThrow();
    await expect(writeResults(out, saved, metrics)).rejects.toThrow('different run');
    await expect(
      writeResults(out, { ...output, summary: { ...output.summary, total: 10 } }, metrics),
    ).rejects.toThrow();
    await expect(writeResults(out, output, { ...metrics, ticketsFile: 'elsewhere' })).rejects.toThrow();
    await expect(writeResults(out, output, metrics, [out])).rejects.toThrow();
    await expect(writeResults(out, output, metrics, [out + '.metrics.json'])).rejects.toThrow();
    const spy = vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('simulated crash'));
    try {
      await expect(writeResults(out, output, metrics)).rejects.toThrow('simulated crash');
    } finally {
      spy.mockRestore();
    }
    expect(await readFile(out, 'utf8')).toBe(original);
    expect(await readdir(join(dir, 'nested'))).toHaveLength(2);
    await writeFile(out, 'old');
    await rm(sidecar);
    await mkdir(sidecar);
    await expect(writeResults(out, output, metrics)).rejects.toThrow();
    expect(await readFile(out, 'utf8')).toBe('old');
    expect(await readdir(join(dir, 'nested'))).toHaveLength(2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('keeps audit spend and errors independent from primary results and prints separate sections', () => {
  const rules = {
    kind: 'decided',
    ruleId: 'R01',
    articleId: 'KB-003',
    evidence: 'storage',
    hits: [{ ruleId: 'R01', articleId: 'KB-003', reasons: [] }],
  } as const;
  const result: TicketResult = {
    ticketId: 'T',
    summary: 'Storage',
    status: 'matched',
    flags: failed.flags,
    trail: { rules: { ...rules, hits: [{ ...rules.hits[0], reasons: [] }] } },
    articleId: 'KB-003',
    articleTitle: 'Storage',
    resolutionSteps: ['Review'],
    decidedBy: 'rule',
    ruleId: 'R01',
    evidence: 'storage',
  };
  const audit = { decidedBy: 'rule', articleId: 'KB-003' } as const;
  const call = measureCall(
    { purpose: 'audit', stage: 'matcher', auth: 'api', provider: 'openai', modelId: 'm', elapsedMs: 5 },
    [{ inputTokens: null, outputTokens: null }],
  );
  const rows = [
    { ...audit, matcherAnswer: 'none', agrees: false },
    { ...audit, error: 'Timeout' },
  ].map((a, i) => ({
    audit: a,
    position: i + 1,
    ticketId: 'T',
    stageMs: { rules: 1 },
    primaryMs: 2,
    calls: [call],
  }));
  const metadata = {
    startedAt: run.startedAt,
    ticketsFile: run.ticketsFile,
    primaryElapsedMs: 4,
    auditMs: 12,
    elapsedMs: 16,
  };
  const metrics = buildMeasurements({ ...metadata, rows });
  const config: RunOutput['run'] = { ...run, tiers: [1, 3], models: { ...run.models, matcher: 'openai/m' } };
  const primary = rows.map(({ position }) => ({ position, result }));
  const output = buildRunOutput(config, primary, metrics);
  const without = buildMeasurements({
    ...metadata,
    rows: rows.map(({ audit: _audit, ...other }) => ({ ...other, calls: [] })),
  });
  expect(output).toEqual(buildRunOutput(config, primary, without));
  expect(output.summary).toMatchObject({ modelCalls: 0, byDecider: { rule: 2 } });
  expect(formatSummaryTable(output, metrics)).toContain(
    ['Audit disagreements', 'T KB-003 vs none', 'Audit errors', 'T Timeout'].join('\n'),
  );
  // Spec 07 requires tier 3 for audit, even when missing credentials prevented a request.
  const unavailable = buildMeasurements({
    ...metadata,
    rows: rows.map((row) => ({ ...row, calls: [], audit: { ...audit, error: 'Missing credentials' } })),
  });
  expect(() => buildRunOutput(run, primary, unavailable)).toThrow(/audit requires tier 3/i);
  expect(buildRunOutput({ ...run, tiers: [1, 3] }, primary, unavailable).results).toEqual(output.results);
  expect(() => buildRunOutput(run, primary, metrics)).toThrow();
  expect(() => buildRunOutput(config, primary, { ...metrics, totals: without.totals })).toThrow();
});

const publicationFailures = [
  'create primary',
  'create sidecar',
  'write primary',
  'write sidecar',
  'rename sidecar',
];

it.each(publicationFailures)('preserves both existing files on failure to %s', async (step) => {
  const dir = await mkdtemp(join(tmpdir(), 'aybi-publish-'));
  const out = join(dir, 'output');
  const sidecar = out + '.metrics.json';
  try {
    const old = await make([]);
    await writeResults(out, old.output, old.metrics);
    const before = await Promise.all([readFile(out), readFile(sidecar)]);
    const next = await make();
    const failure = new Error(step);
    const open = fs.open;
    const rename = fs.rename;
    let count = 0;
    vi.spyOn(fs, 'open').mockImplementation(async (...args) => {
      const current = ++count === 1 ? 'primary' : 'sidecar';
      if (step === 'create ' + current) throw failure;
      const handle = await open(...args);
      if (step === 'write ' + current) vi.spyOn(handle, 'writeFile').mockRejectedValueOnce(failure);
      return handle;
    });
    const publish = vi.spyOn(fs, 'rename').mockImplementation(async (src, dest) => {
      if (dest === sidecar) throw failure;
      await rename(src, dest);
    });
    await expect(writeResults(out, next.output, next.metrics)).rejects.toThrow(step);
    if (step !== 'rename sidecar') expect(publish).not.toHaveBeenCalled();
    expect(await Promise.all([readFile(out), readFile(sidecar)])).toEqual(before);
    expect(await readdir(dir)).toHaveLength(2);
  } finally {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  }
});
it('rolls back a first publication and never takes over an existing writer lock', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aybi-publish-'));
  const out = join(dir, 'output');
  try {
    const { output, metrics } = await make();
    await mkdir(out + '.metrics.json');
    await expect(writeResults(out, output, metrics)).rejects.toThrow();
    expect(await readdir(dir)).toEqual(['output.metrics.json']);
    await rm(out + '.metrics.json', { recursive: true });
    await mkdir(out + '.publish');
    await expect(writeResults(out, output, metrics)).rejects.toThrow();
    expect(await readdir(dir)).toEqual(['output.publish']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('detects mismatched generations even when timestamps and rows are identical', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aybi-publish-'));
  const out = join(dir, 'output');
  try {
    const { output, metrics } = await make();
    await writeResults(out, output, metrics);
    const first = JSON.parse(await readFile(out, 'utf8'));
    await writeResults(out, output, metrics);
    const second = JSON.parse(await readFile(out, 'utf8'));
    const sidecar = JSON.parse(await readFile(out + '.metrics.json', 'utf8'));
    expect(() => formatSummaryTable(first, sidecar)).toThrow('different run');
    expect(() => formatSummaryTable(second, sidecar)).not.toThrow();
    expect(await readdir(dir)).toHaveLength(2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('retains the old primary for recovery if the rollback rename also fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aybi-publish-'));
  const out = join(dir, 'output');
  try {
    const old = await make([]);
    await writeResults(out, old.output, old.metrics);
    const previous = await readFile(out);
    const sidecar = await readFile(out + '.metrics.json');
    const next = await make();
    const rename = fs.rename;
    vi.spyOn(fs, 'rename').mockImplementationOnce(rename).mockRejectedValue(new Error('rename failed'));
    await expect(writeResults(out, next.output, next.metrics)).rejects.toThrow('rename failed');
    await expect(readFile(out)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readFile(join(out + '.publish', 'previous'))).toEqual(previous);
    expect(await readFile(out + '.metrics.json')).toEqual(sidecar);
    expect(await readdir(dir)).toHaveLength(2);
  } finally {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  }
});
