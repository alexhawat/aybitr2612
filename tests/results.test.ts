import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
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
    expect(JSON.parse(original)).toEqual(output);
    expect(JSON.parse(await readFile(out + '.metrics.json', 'utf8'))).toEqual(metrics);
    await expect(
      writeResults(out, { ...output, summary: { ...output.summary, total: 10 } }, metrics),
    ).rejects.toThrow();
    await expect(writeResults(out, output, { ...metrics, ticketsFile: 'elsewhere' })).rejects.toThrow();
    await expect(writeResults(out, output, metrics, [out])).rejects.toThrow();
    await expect(writeResults(out, output, metrics, [out + '.metrics.json'])).rejects.toThrow();
    const fs = await import('node:fs/promises');
    const spy = vi.spyOn(fs.default, 'rename').mockRejectedValueOnce(new Error('simulated crash'));
    try {
      await expect(writeResults(out, output, metrics)).rejects.toThrow('simulated crash');
    } finally {
      spy.mockRestore();
    }
    expect(await readFile(out, 'utf8')).toBe(original);
    expect(await readdir(join(dir, 'nested'))).toHaveLength(2);
    await writeFile(out, 'old');
    await rm(out + '.metrics.json');
    await mkdir(out + '.metrics.json');
    await expect(writeResults(out, output, metrics)).rejects.toThrow();
    expect(await readFile(out, 'utf8')).toBe(original);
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
