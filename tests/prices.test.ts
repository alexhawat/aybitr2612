import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';
import { buildMeasurements, measureCall, type AttemptUsage } from '../src/lib/measurements.js';
import { API_PRICES } from '../src/lib/prices.js';
import { ticket } from './fixtures/tickets.js';

const chat = { purpose: 'primary', stage: 'matcher', auth: 'api', elapsedMs: 1 } as const;
const luna = { ...chat, provider: 'openai', modelId: 'gpt-6-luna' };
const cost = (usage: AttemptUsage, request: Parameters<typeof measureCall>[0] = luna) =>
  measureCall(request, [usage], API_PRICES).costUsd;

it.each([
  ['openai', 'gpt-6-luna', 0.0006],
  ['openai', 'gpt-6.3-astra', 0.048],
  ['anthropic', 'claude-haiku-5-5', 0.0006],
  ['anthropic', 'claude-sonnet-5-6', 0.012],
  ['anthropic', 'claude-opus-5-6', 0.024],
])('prices the supported chat model %s/%s', (provider, modelId, expected) => {
  const usage = { inputTokens: 1000, outputTokens: 1000 };
  expect(cost(usage, { ...chat, provider, modelId })).toBeCloseTo(expected, 10);
});

it('charges cache reads and writes at their own rates within the input total', () => {
  const usage = { inputTokens: 10_000, cachedInputTokens: 4000, cacheWriteTokens: 5000, outputTokens: 200 };
  // 1,000 ordinary, 4,000 read, 5,000 written and 200 output tokens.
  expect(cost(usage)).toBeCloseTo((1000 * 0.1 + 4000 * 0.01 + 5000 * 0.125 + 200 * 0.5) / 1e6, 12);
  expect(() => cost({ ...usage, inputTokens: 8999 })).toThrow();
  const call = measureCall(luna, [usage], API_PRICES);
  const row = { position: 1, ticketId: 'T', primaryMs: 1, stageMs: {}, calls: [call] };
  const batch = { startedAt: '2026-12-28T10:00:00Z', ticketsFile: 't', primaryElapsedMs: 1, elapsedMs: 1 };
  const metrics = buildMeasurements({ ...batch, auditMs: 0, rows: [row], pricing: API_PRICES });
  expect(metrics.totals.primary.costUsd).toBe(call.costUsd);
});

it('leaves the cost unknown when the listed rates do not apply', () => {
  const usage = { inputTokens: 10, outputTokens: 1 };
  expect(cost({ inputTokens: 272_000, outputTokens: 1 })).not.toBeNull();
  expect(cost({ inputTokens: 272_001, outputTokens: 1 })).toBeNull();
  expect(cost(usage, { ...luna, modelId: 'other' })).toBeNull();
  expect(cost(usage, { ...luna, stage: 'classifier' })).toBeNull();
  expect(cost(usage, { ...luna, auth: 'subscription' })).toBeNull();
  const rates = API_PRICES.rates.map(({ cacheWrite: _write, ...rate }) => rate);
  expect(measureCall(luna, [{ ...usage, cacheWriteTokens: 5 }], { ...API_PRICES, rates }).costUsd).toBeNull();
});

// Replaces fetch in the child process, so the real CLI and SDK run without a network call.
const fakeOpenAi = `globalThis.fetch = async (url) => {
  if (new URL(url).hostname !== 'api.openai.com') throw new Error('Unexpected request');
  const text = JSON.stringify({ answer: 'none', confidence: 0.9, candidates: [], summary: 'No fit.' });
  return Response.json({
    id: 'r', object: 'response', created_at: 1, model: 'gpt-6-luna', status: 'completed',
    output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed',
      content: [{ type: 'output_text', text, annotations: [] }] }],
    usage: { input_tokens: 3642, input_tokens_details: { cached_tokens: 1000, cache_write_tokens: 2000 },
      output_tokens: 98, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 3740 },
  });
};`;

it('shows the cost of a matcher call in the resolve summary', () => {
  const dir = mkdtempSync(join(tmpdir(), 'prices-'));
  try {
    const stub = join(dir, 'openai.mjs');
    const tickets = join(dir, 'tickets.json');
    writeFileSync(stub, fakeOpenAi);
    writeFileSync(tickets, JSON.stringify([ticket('INC-95319')]));
    const flags = ['--offline-kb', '--tiers', '3', '--judge', 'off', '--out', join(dir, 'out.json')];
    const args = ['--import', pathToFileURL(stub).href, '--import', 'tsx', 'src/cli/resolve.ts', tickets];
    const run = spawnSync(process.execPath, [...args, ...flags], {
      env: { HOME: dir, PATH: dir, OPENAI_API_KEY: 'stub', MATCHER_MODEL: 'openai/gpt-6-luna' },
      encoding: 'utf8',
      timeout: 20_000,
    });
    // 642 ordinary, 1,000 read, 2,000 written and 98 output tokens at the listed Luna rates.
    expect(run.stdout).toContain('3,642 input / 98 output tokens  ·  $0.0003732');
    expect(run.status).toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 25_000);
