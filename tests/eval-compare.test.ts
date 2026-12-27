import { expect, it, vi } from 'vitest';
import { parseEvalArgs, type RunConfig } from '../src/lib/config.js';
import { buildMeasurements, type Audit } from '../src/lib/measurements.js';
import { buildRunOutput } from '../src/lib/results.js';
import { ExpectedLabelsSchema, type RunOutput } from '../src/lib/schemas.js';
import { routeTicket, type TicketDeps } from '../src/mastra/workflows/resolve-ticket.js';
import articles from '../data/kb-articles.json';
import tickets from '../data/tickets.json';
import labels from '../eval/golden.json';
import thresholds from '../eval/thresholds.json';
import { compare } from '../src/lib/eval/compare.js';
const env = { OPENAI_API_KEY: 'fake', ANTHROPIC_API_KEY: 'fake', TYPESAFE_AI_API_KEY: 'fake' };
const config = (name: string, ...flags: string[]) => parseEvalArgs(['--compare', name, ...flags], env);
const models = ['openai/gpt-6-luna', 'anthropic/claude-sonnet-5-6'];
const kb = { articles, source: 'snapshot' as const };
const dev = {
  name: 'dev' as const,
  ticketsFile: 'data/tickets.json',
  labelsFile: 'eval/golden.json',
  kb,
  hashes: { tickets: 'a', labels: 'b', kb: 'c' },
  rows: tickets.map((raw, i) => ({ raw, position: i + 1 })),
  labels: ExpectedLabelsSchema.parse(labels),
};
const ids = ['correction', 'regression', 'unchanged', 'timeout'];
const sample = {
  ...dev,
  rows: ids.map((id, i) => ({
    position: i + 1,
    raw: { ticket_info: 'Ticket ' + id + '\nMessage:\nMissing resource detected' },
  })),
  labels: ids.map((ticket_id) => ({
    ticket_id,
    expected_status: 'matched' as const,
    reviewed_by: 'Fixture reviewer',
    reviewed_at: '2026-01-01T00:00:00Z',
    expected_article_ids: ['KB-001'],
  })),
};
const none = { output: { answer: 'none', confidence: 1, candidates: [], summary: 'No fitting cause.' } };
const calls: TicketDeps = {
  classifier: async (_ticket, _articles, tier2, options) => {
    options?.onCall?.({ attempts: 1, inputTokens: 2, outputTokens: 1, elapsedMs: 1 });
    return { ...tier2!, kind: 'hint', reason: 'No scores', top: [{ articleId: 'none', probability: null }] };
  },
  match: async () => none,
};
async function execute(plan: RunConfig, dataset = dev, deps: TicketDeps = calls, audits: Audit[] = []) {
  const rows = await Promise.all(dataset.rows.map((row) => routeTicket(row, kb, plan, deps)));
  const primaryElapsedMs = plan.judgePolicy === 'off' ? 1000 : 1500;
  const identity = { startedAt: '2026-01-01T00:00:00Z', ticketsFile: dataset.ticketsFile };
  const metrics = buildMeasurements({
    ...identity,
    elapsedMs: primaryElapsedMs,
    primaryElapsedMs,
    auditMs: 0,
    rows: rows.map(({ measurement }, i) => ({ ...measurement, primaryMs: i + 1, audit: audits[i] })),
  });
  const run: RunOutput['run'] = {
    ...identity,
    tiers: [...plan.tiers],
    judgePolicy: plan.judgePolicy,
    kbSource: 'snapshot',
    kbArticleCount: articles.length,
    models: {
      matcher: plan.matcherModel,
      judge: plan.judgeModel,
      classifier: plan.tier2 ? plan.tier2.provider + '/' + plan.tier2.modelId : null,
    },
  };
  return { output: buildRunOutput(run, rows, metrics), metrics };
}

function judged(plan: RunConfig, alternate = false) {
  const response = { usage: { inputTokens: 3, outputTokens: 1, costUsd: 0.01 } };
  return execute(plan, sample, {
    match: async ({ ticket, advice }) => {
      expect(advice).toBeUndefined();
      const swap = ticket.id === 'correction' || (alternate && ticket.id === 'unchanged');
      const ids = swap ? ['KB-002', 'KB-001'] : ['KB-001', 'KB-002'];
      const candidates = ids.map((articleId) => ({
        articleId,
        evidence: 'Missing resource detected',
        reasoning: 'Reason.',
      }));
      return {
        ...response,
        modelId: plan.matcherModel!.split('/')[1],
        output: { answer: ids[0], candidates, summary: 'Failure.', confidence: 0.1 },
      };
    },
    judge: async ({ ticket, symptoms }) => {
      if (ticket.id === 'timeout') throw Error('Timeout');
      const correct = symptoms === articles[0]!.symptoms;
      return {
        ...response,
        modelId: plan.judgeModel!.split('/')[1],
        output: { explains: ticket.id === 'regression' ? !correct : correct, reason: 'Evidence.' },
      };
    },
  });
}

it('runs seven independent tier plans plus hint arms, reporting raw choices even at zero coverage', async () => {
  const run = vi.fn((plan: RunConfig) => execute(plan));
  const report = await compare(config('tiers'), run, dev);
  expect(run.mock.calls.map(([p]) => p.tiers.join(',') + ':' + p.rulesMode)).toEqual([
    '1:decide',
    '2:off',
    '3:off',
    '1,2:decide',
    '1,3:decide',
    '2,3:off',
    '1,2,3:decide',
    '1,3:hint',
    '1,2,3:hint',
  ]);
  expect(report.arms[0]).toMatchObject({
    decisions: 29,
    deferrals: 5,
    failures: 0,
    costUsd: 0,
    primarySeconds: 1,
    p50Ms: 17,
    p95Ms: 33,
  });
  expect(report.arms[1]).toMatchObject({
    decisions: 0,
    deferrals: 34,
    decidedAccuracy: { denominator: 0 },
    rawClassifier: { numerator: 4, denominator: 34 },
  });
  expect(report.arms[2]).toMatchObject({
    rawMatcher: { numerator: 4, denominator: 34 },
    roles: { classifier: { calls: 0 } },
  });
  expect(report.arms.slice(-2).map((a) => a.baseline)).toEqual([3, 6]);
  expect(report.table).toContain('N/A');
});
it('holds the counterpart fixed and runs matcher-major matrices with a common threshold', async () => {
  const list = models.join(',');
  for (const flags of [
    ['--matcher-models', list, '--judge', 'off'],
    ['--matcher-model', models[0]!, '--judge-models', list],
    ['--matcher-models', list, '--judge-models', list],
  ]) {
    const run = vi.fn((plan: RunConfig, _settings?: { matcherThreshold?: number }) =>
      judged(plan, plan.matcherModel === models[1]),
    );
    const report = await compare(config('models', ...flags), run, sample);
    const matchers = flags.includes('--matcher-models') ? models : [models[0]];
    const judges = flags.includes('off') ? [null] : models;
    expect(run.mock.calls.map(([p, s]) => [p.matcherModel, p.judgeModel, s?.matcherThreshold])).toEqual(
      matchers.flatMap((m) => judges.map((j) => [m, j, thresholds.default.matcher.minConfidence])),
    );
    expect(report.arms[0]!.roles.matcher.calls).toBe(4);
    if (flags.includes('off')) {
      expect(report.arms[0]!.roles.judge.calls).toBe(0);
      expect(report.experimentCostUsd).toBeCloseTo(0.08);
    } else expect(report.arms[0]!.roles.judge).toMatchObject({ calls: 7, reached: 4, retries: 0 });
    if (matchers.length === 2 && judges.length === 2) {
      expect(report.paired).toContainEqual(
        expect.objectContaining({ changedCandidates: ['unchanged'], identicalCount: 3 }),
      );
    }
  }
  expect(() => config('models', '--matcher-models', models[0] + ',' + models[0])).toThrow();
  expect(() => config('models', '--judge', 'off', '--judge-models', list)).toThrow();
});
it('replays the same proposals with no calls and reports signed live effects for both policies', async () => {
  for (const policy of ['auto', 'always']) {
    const run = vi.fn((plan: RunConfig) => judged(plan));
    const report = await compare(config('judge', '--judge', policy), run, sample);
    expect(run.mock.calls.map(([p]) => [p.tiers, p.judgePolicy, p.tier2, p.audit])).toEqual([
      [[3], 'off', null, false],
      [[3], policy, null, false],
    ]);
    expect(report.arms[1]).toMatchObject({
      replay: {
        corrections: ['correction'],
        regressions: ['regression', 'timeout'],
        offExact: { numerator: 3, denominator: 4 },
        enabledExact: { numerator: 2, denominator: 4 },
      },
      delta: { exactPp: -25, failures: 1, costUsd: null, primarySeconds: 0.5 },
    });
    expect(report.table).toContain('-25');
    expect(report.table).toContain('+0.5');
    expect(report.experimentCostUsd).toBeNull();
  }
});
it('exposes zero eligible checks and scores the first schema-valid answer before repair', async () => {
  const run = vi.fn(async (plan: RunConfig) => ({
    ...(await execute(plan, sample)),
    rawMatcher: { correction: 'KB-001', regression: 'none' },
  }));
  const report = await compare(config('judge'), run, sample);
  expect(report.arms[1]).toMatchObject({
    rawMatcher: { numerator: 1, denominator: 4 },
    finalChoice: { numerator: 0, denominator: 4 },
    roles: { judge: { calls: 0, reached: 0 } },
  });
  expect(report.table).toMatch(/unmeasured/i);
  expect(run).toHaveBeenCalledTimes(2);
});
it('compares both opted-in decision providers while keeping chat roles fixed', async () => {
  const run = vi.fn((plan: RunConfig) => execute(plan, sample));
  const report = await compare(config('providers', '--tier2', 'typesafe'), run, sample);
  expect(run.mock.calls.map(([p]) => p.tier2?.provider)).toEqual(['openai', 'typesafe']);
  expect(run.mock.calls[0]![0].matcherModel).toBe(run.mock.calls[1]![0].matcherModel);
  expect(report.arms[1]).toMatchObject({
    roles: { matcher: { calls: 4 } },
    classifierCoverage: { numerator: 0, denominator: 4 },
  });
});
it('keeps audit errors outside primary accuracy and scores only completed pairs', async () => {
  const dataset = { ...dev, rows: dev.rows.slice(0, 2), labels: dev.labels.slice(0, 2) };
  const run = vi.fn((plan: RunConfig) =>
    execute(plan, dataset, calls, [
      { decidedBy: 'rule', articleId: 'KB-024', matcherAnswer: 'none', agrees: false },
      { decidedBy: 'rule', articleId: 'KB-011', error: 'Timeout' },
    ]),
  );
  const report = await compare(config('audit'), run, dataset);
  expect(report.arms[0]).toMatchObject({
    score: { exact: { numerator: 2, denominator: 2 } },
    audit: {
      errors: 1,
      disagreement: { numerator: 1, denominator: 1 },
      primary: { numerator: 1, denominator: 1 },
      matcher: { numerator: 0, denominator: 1 },
    },
  });
  expect(run).toHaveBeenCalledTimes(1);
});

it('replays a dropped winner as failed and leaves earlier failures untouched', async () => {
  const dataset = { ...sample, rows: sample.rows.slice(0, 2), labels: sample.labels.slice(0, 2) };
  const run = vi.fn((plan: RunConfig) =>
    execute(plan, dataset, {
      match: async ({ ticket }) => {
        if (ticket.id === 'regression') throw new Error('Rejected');
        return {
          output: {
            answer: 'KB-002',
            confidence: 1,
            summary: 'Failed.',
            candidates: [
              { articleId: 'KB-002', evidence: 'fabricated evidence', reasoning: 'Wrong.' },
              { articleId: 'KB-001', evidence: 'Missing resource detected', reasoning: 'Matched.' },
            ],
          },
        };
      },
      judge: async () => ({ output: { explains: true, reason: 'Matched.' } }),
    }),
  );
  const report = await compare(config('judge'), run, dataset);
  expect(report.arms[1]!.replay).toMatchObject({
    offExact: { numerator: 0, denominator: 2 },
    enabledExact: { numerator: 1, denominator: 2 },
    corrections: ['correction'],
  });
  expect(report.arms[1]!.rankEligible).toBe(false);
  expect(run).toHaveBeenCalledTimes(2);
});

it('retains first answers, excludes inherited keys and counts processing failures as incorrect', async () => {
  const rawMatcher = Object.assign(Object.create({ correction: 'KB-001' }), {
    timeout: 'KB-001',
    unchanged: 'KB-001',
  });
  const run = async (plan: RunConfig) => ({ ...(await judged(plan)), rawMatcher });
  const report = await compare(config('judge'), run, sample);
  expect(report.arms[1]!.rawMatcher).toMatchObject({ numerator: 1, denominator: 4 });
  expect(report.arms[1]!.firstAnswers).toMatchObject({ timeout: 'KB-001', unchanged: 'KB-001' });
});

it('reports the effective matcher prompt for each comparison arm independently', async () => {
  const ids = ['anthropic/claude-opus-5-6', 'anthropic/claude-haiku-5-5', 'anthropic/claude-sonnet-5-6'];
  const plan = config('models', '--matcher-models', ids.join(','), '--judge', 'off');
  const { arms } = await compare(plan, (config) => judged(config), sample);
  const [opus, haiku, sonnet] = arms.map((arm) => arm.prompts);
  expect(opus).toEqual(sonnet);
  expect(haiku?.matcher).not.toBe(sonnet?.matcher);
  expect(haiku?.judge).toBe(sonnet?.judge);
});
