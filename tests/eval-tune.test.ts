import { tune } from '../src/lib/eval/tune.js';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import golden from '../eval/golden.json';
import { parseEvalArgs, type RunConfig } from '../src/lib/config.js';
import {
  ExpectedLabelsSchema,
  type RunOutput,
  type TicketResult,
  type ThresholdSet,
} from '../src/lib/schemas.js';
import type { Measurements } from '../src/lib/measurements.js';

const labels = ExpectedLabelsSchema.parse(golden);
const env = { OPENAI_API_KEY: 'o', ANTHROPIC_API_KEY: 'a' };
const tuneFlags = ['--tune', '--judge', 'auto', '--matcher-model', 'anthropic/claude-sonnet-5-6'];
const active = parseEvalArgs([...tuneFlags, '--tier2', 'openai'], env);
const disabled = parseEvalArgs([...tuneFlags, '--tier2', 'off'], env);
const original = {
  default: { classifier: { minProbability: 0.9, minGap: 0.5 }, matcher: { minConfidence: 0.8 } },
  overrides: [
    { stage: 'matcher', provider: 'anthropic', modelId: 'claude-haiku-5-5', values: { minConfidence: 0.4 } },
    {
      stage: 'matcher',
      provider: 'anthropic',
      modelId: 'claude-sonnet-5-6',
      values: { minConfidence: 0.65 },
    },
    {
      stage: 'classifier',
      provider: 'openai',
      modelId: 'gpt-6-luna',
      values: { minProbability: 0.93, minGap: 0.55 },
    },
  ],
};
let directory: string;
let path: string;
beforeEach(async () => {
  directory = await fs.mkdtemp(join(tmpdir(), 'thresholds-'));
  path = join(directory, 'test.json');
  await fs.writeFile(path, JSON.stringify(original));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(directory, { recursive: true, force: true });
});

function replay(misses = 0, probability: number | null = 0.5): TicketResult[] {
  return labels.map((label) => {
    let articleId = label.expected_article_ids[0];
    if (misses > 0 && articleId) {
      misses--;
      articleId = undefined;
    }
    const evidence = 'Ticket evidence';
    const reasoning = 'Article fits';
    const candidates = articleId ? [{ articleId, evidence, reasoning }] : [];
    const base = {
      ticketId: label.ticket_id,
      summary: 'test',
      flags: { lowConfidence: false, kbFromSnapshot: true },
      decidedBy: 'matcher' as const,
      action: 'inspect',
      trail: {
        matcher: { answer: articleId ?? 'none', confidence: 1, candidates, summary: 'test' },
        verify: { route: 'render' as const, candidates, reasons: articleId ? [] : ['none' as const] },
        classifier: {
          kind: 'hint' as const,
          provider: 'openai' as const,
          modelId: 'gpt-6-luna',
          top: [{ articleId: 'none', probability }],
          reason: 'test',
        },
      },
    };
    if (!articleId) return { ...base, status: 'no_match' };
    return {
      ...base,
      status: label.expected_status === 'matched' ? 'matched' : 'needs_child_error',
      articleId,
      articleTitle: 'Article',
      resolutionSteps: ['step'],
      evidence,
      reasoning,
    };
  });
}

function arm(results = replay(), modelCalls = 50) {
  return { output: { results, summary: { modelCalls } } as RunOutput, metrics: {} as Measurements };
}

type Settings = { matcherThreshold?: number; classifierThresholds?: ThresholdSet['classifier'] };

it('sweeps the full grid plus mixed-provider baseline, rechecks, and preserves unrelated overrides', async () => {
  const run = vi.fn(async (_config: RunConfig, _settings?: Settings) => arm());
  const result = await tune(active, run, labels, path);
  expect(run).toHaveBeenCalledTimes(38);
  expect(run.mock.calls[0]).toMatchObject([
    { rulesMode: 'off', tiers: [2, 3] },
    { classifierThresholds: original.overrides[2]!.values, matcherThreshold: 0.65 },
  ]);
  expect(result.winner).toEqual({
    classifier: { minProbability: 0.95, minGap: 0.8 },
    matcher: { minConfidence: 0.9 },
  });
  expect(run.mock.calls.at(-1)).toMatchObject([
    { rulesMode: 'decide', tiers: [1, 2, 3] },
    { classifierThresholds: result.winner!.classifier, matcherThreshold: 0.9 },
  ]);
  const file = JSON.parse(await fs.readFile(path, 'utf8'));
  expect(file.default).toEqual(original.default);
  expect(file.overrides).toHaveLength(3);
  expect(file.overrides).toContainEqual(original.overrides[0]);
  expect(file.overrides).toContainEqual({ ...original.overrides[1], values: result.winner!.matcher });
  expect(file.overrides).toContainEqual({ ...original.overrides[2], values: result.winner!.classifier });
});
it('ranks exact matches before calls and accepts 27 of 30 positives', async () => {
  const run = async (_config: RunConfig, s?: Settings) =>
    arm(replay(s?.matcherThreshold === 0.9 ? 3 : 2), s?.matcherThreshold === 0.7 ? 10 : 12);
  const result = await tune(disabled, run, labels, path);
  expect(result.winner!.matcher.minConfidence).toBe(0.7);
  expect(JSON.parse(await fs.readFile(path, 'utf8')).overrides).toContainEqual(original.overrides[2]);
});
it('holds a hint-only classifier fixed and avoids duplicate grid runs', async () => {
  const run = vi.fn(async () => arm(replay(3, null)));
  const result = await tune(active, run, labels, path);
  expect(result.winner!.classifier).toEqual(original.overrides[2]!.values);
  expect(run).toHaveBeenCalledTimes(5);
  expect(JSON.parse(await fs.readFile(path, 'utf8')).overrides).toContainEqual(original.overrides[2]);
});
for (const reason of ['grid', 'recheck', 'false-match', 'unavailable', 'failed']) {
  it('keeps the original bytes on unsuccessful ' + reason, async () => {
    const run = async (config: RunConfig) => {
      const rows = replay(
        reason === 'grid' || (reason === 'recheck' && config.rulesMode === 'decide') ? 4 : 0,
      );
      if (reason === 'false-match') rows[0] = { ...rows[1]!, ticketId: rows[0]!.ticketId };
      if (reason === 'unavailable') rows[0]!.trail.classifier = { kind: 'error', reason: 'unavailable' };
      if (reason === 'failed')
        rows[0] = {
          ticketId: rows[0]!.ticketId,
          status: 'failed',
          error: 'failed',
          action: 'inspect',
          summary: 'failed',
          flags: { lowConfidence: false, kbFromSnapshot: true },
          trail: {},
        };
      return arm(rows);
    };
    const result = await tune(active, run, labels, path);
    expect(result.winner).toBeNull();
    expect(result.reason).toBeTruthy();
    expect(await fs.readFile(path, 'utf8')).toBe(JSON.stringify(original));
  });
}
it('cleans up an interrupted atomic replacement', async () => {
  vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('rename failed'));
  await expect(tune(disabled, async () => arm(), labels, path)).rejects.toThrow('rename failed');
  expect(await fs.readFile(path, 'utf8')).toBe(JSON.stringify(original));
  expect(await fs.readdir(directory)).toEqual(['test.json']);
});

it('includes an in-grid baseline once and migrates an empty legacy provider map', async () => {
  await fs.writeFile(path, JSON.stringify({ default: original.default, providers: {} }));
  const run = vi.fn(async () => arm());
  const result = await tune(disabled, run, labels, path);
  expect(run).toHaveBeenCalledTimes(4);
  expect(result.trials).toHaveLength(3);
  expect(JSON.parse(await fs.readFile(path, 'utf8'))).toEqual({
    default: original.default,
    overrides: [
      {
        stage: 'matcher',
        provider: 'anthropic',
        modelId: 'claude-sonnet-5-6',
        values: { minConfidence: 0.9 },
      },
    ],
  });
});

it('preserves intervening changes while the recheck runs', async () => {
  const changed = JSON.stringify({ ...original, overrides: [] });
  const run = async (config: RunConfig) => {
    if (config.rulesMode === 'decide') await fs.writeFile(path, changed);
    return arm();
  };
  await expect(tune(disabled, run, labels, path)).rejects.toThrow('changed during tuning');
  expect(await fs.readFile(path, 'utf8')).toBe(changed);
  expect(await fs.readdir(directory)).toEqual(['test.json']);
});

it('cannot promote a scoreless classifier trial in a variable grid', async () => {
  const run = async (_config: RunConfig, s?: Settings) =>
    arm(s?.matcherThreshold === 0.65 ? replay(1) : replay(0, null));
  const result = await tune(active, run, labels, path);
  expect(result.winner?.matcher.minConfidence).toBe(0.65);
  expect(result.trials.slice(1).every((t) => !t.eligible)).toBe(true);
});
