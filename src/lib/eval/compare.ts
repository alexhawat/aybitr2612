/** Controlled comparisons. Never share responses between arms or modify the threshold file. */
import { decisionModels, requireDistinctModels, type RunConfig, type Tier } from '../config.js';
import type { Measurements } from '../measurements.js';
import type { TicketResult } from '../schemas.js';
import { acceptable, score, rate } from '../scoring.js';
import thresholds from '../../../eval/thresholds.json';
import type { Dataset } from './datasets.js';
import type { RunArm } from './report.js';
import { pairedReplay, pairArms } from './judge-replay.js';
import { comparisonTable } from './comparison-tables.js';

type EvalPlan = Extract<RunConfig, { set: string }>;
type Observation = Awaited<ReturnType<RunArm>>;
function arm(base: EvalPlan, settings: Partial<EvalPlan>): EvalPlan {
  const plan = { ...base, ...settings };
  const chat = plan.tiers.includes(3);
  const judgePolicy = chat ? plan.judgePolicy : 'off';
  const matcherModel = chat ? plan.matcherModel : null;
  const judgeModel = judgePolicy === 'off' ? null : plan.judgeModel;
  requireDistinctModels(matcherModel, judgeModel);
  return {
    ...plan,
    tiers: Object.freeze([...plan.tiers]),
    rulesMode: plan.tiers.includes(1) ? plan.rulesMode : 'off',
    tier2: plan.tiers.includes(2) ? plan.tier2 : null,
    judgePolicy,
    matcherModel,
    judgeModel,
    matcherModels: matcherModel ? [matcherModel] : [],
    judgeModels: judgeModel ? [judgeModel] : [],
    audit: false,
  };
}

const plans: Tier[][] = [[1], [2], [3], [1, 2], [1, 3], [2, 3], [1, 2, 3]];
export function comparisonArms(config: RunConfig): RunConfig[] {
  if (!('compare' in config) || config.set !== 'dev') throw new Error('Comparisons require dev');
  switch (config.compare) {
    case 'tiers':
      return [
        ...plans.map((tiers) => arm(config, { tiers, rulesMode: 'decide' })),
        arm(config, { tiers: [1, 3], rulesMode: 'hint' }),
        arm(config, { tiers: [1, 2, 3], rulesMode: 'hint' }),
      ];
    case 'judge':
      return [arm(config, { judgePolicy: 'off' }), arm(config, {})];
    case 'models': {
      const judges = config.judgePolicy === 'off' ? [null] : config.judgeModels;
      return config.matcherModels.flatMap((matcherModel) =>
        judges.map((judgeModel) => arm(config, { matcherModel, judgeModel })),
      );
    }
    case 'providers':
      return [
        arm(config, { tier2: { provider: 'openai', modelId: decisionModels.openai } }),
        arm(config, {}),
      ];
    case 'audit':
      requireDistinctModels(config.matcherModel, config.judgeModel);
      return [config];
    default:
      throw new Error('No comparison selected');
  }
}

function sum(values: (number | null)[]) {
  return values.reduce<number | null>((a, b) => (a === null || b === null ? null : a + b), 0);
}

function role(metrics: Measurements, stage: 'classifier' | 'matcher' | 'judge') {
  const groups = metrics.rows.map((r) => r.calls.filter((c) => c.stage === stage && c.purpose === 'primary'));
  const calls = groups.flat();
  const attempts = calls.reduce((n, c) => n + c.attempts, 0);
  const revisions = [...new Set(calls.map((c) => c.confirmedModelId ?? null))];
  return {
    reached: groups.filter((g) => g.length).length,
    calls: calls.length,
    attempts,
    retries: attempts - calls.length,
    auth: [...new Set(calls.map((c) => c.auth))],
    revisions,
    confirmed: calls.length > 0 && !revisions.includes(null),
    inputTokens: sum(calls.map((c) => c.inputTokens)),
    outputTokens: sum(calls.map((c) => c.outputTokens)),
    cachedTokens: calls.flatMap((c) => c.charges).reduce((n, c) => n + c.cachedInputTokens, 0),
    costUsd: sum(calls.map((c) => c.costUsd)),
    elapsedMs: sum(calls.map((c) => c.elapsedMs)),
  };
}

function tier(metrics: Measurements, index: Tier) {
  const stages = ({ 1: ['rules'], 2: ['classifier'], 3: ['matcher', 'verify', 'judge'] } as const)[index];
  const rows = metrics.rows.filter((row) => stages.some((s) => row.stageMs[s] !== undefined));
  const reached = rows.length;
  const calls = rows.flatMap((r) =>
    r.calls.filter((c) => c.purpose === 'primary' && stages.some((s) => s === c.stage)),
  );
  const costUsd = sum(calls.map((c) => c.costUsd));
  const elapsedMs = rows.reduce((n, row) => n + stages.reduce((t, s) => t + (row.stageMs[s] ?? 0), 0), 0);
  return {
    reached,
    costUsd,
    elapsedMs,
    costPerReached: reached && costUsd !== null ? costUsd / reached : null,
    msPerReached: reached ? elapsedMs / reached : null,
  };
}

function rawScores(observation: Observation, dataset: Dataset) {
  const { output, rawMatcher } = observation;
  const accuracy = (choice: (row: TicketResult) => string | undefined) => {
    const correct = output.results.filter((row, i) => {
      const id = choice(row);
      return id !== undefined && acceptable(id === 'none' ? null : id, dataset.labels[i]!);
    });
    return rate(correct.length, output.results.length);
  };
  const rawClassifier = accuracy(({ trail: { classifier: c } }) =>
    c && 'top' in c ? c.top[0]?.articleId : undefined,
  );
  const matcher = accuracy((row) => {
    if (row.status === 'failed') return undefined;
    if (!rawMatcher) return row.trail.matcher?.answer;
    return Object.hasOwn(rawMatcher, row.ticketId) ? rawMatcher[row.ticketId] : undefined;
  });
  const finalChoice = accuracy((row) =>
    'articleId' in row ? row.articleId : row.status === 'no_match' ? 'none' : undefined,
  );
  const classifierCoverage = rate(output.summary.byDecider.classifier, output.results.length);
  return { rawClassifier, rawMatcher: matcher, finalChoice, classifierCoverage };
}

function auditScores(metrics: Measurements, dataset: Dataset) {
  let primary = 0,
    matcher = 0;
  const errors: string[] = [],
    disagreements: string[] = [];
  metrics.rows.forEach(({ ticketId, audit }, i) => {
    if (!audit) return;
    if ('error' in audit) {
      errors.push(ticketId);
      return;
    }
    const label = dataset.labels[i]!;
    if (acceptable(audit.articleId, label)) primary++;
    if (acceptable(audit.matcherAnswer === 'none' ? null : audit.matcherAnswer, label)) matcher++;
    if (!audit.agrees) disagreements.push(ticketId);
  });
  const n = metrics.auditSummary.compared;
  return {
    errors: errors.length,
    errorIds: errors,
    disagreements,
    disagreement: rate(disagreements.length, n),
    primary: rate(primary, n),
    matcher: rate(matcher, n),
  };
}

function stats(metrics: Measurements) {
  const times = metrics.rows.map((r) => r.primaryMs).sort((a, b) => a - b);
  const n = times.length;
  const primarySeconds = metrics.primaryElapsedMs / 1000;
  const { costUsd } = metrics.totals.primary;
  return {
    primarySeconds,
    throughput: primarySeconds ? n / primarySeconds : null,
    meanMs: times.reduce((a, b) => a + b, 0) / n,
    p50Ms: times[Math.ceil(n * 0.5) - 1]!,
    p95Ms: times[Math.ceil(n * 0.95) - 1]!,
    costUsd,
    usdPerInput: costUsd === null ? null : costUsd / n,
    roles: {
      classifier: role(metrics, 'classifier'),
      matcher: role(metrics, 'matcher'),
      judge: role(metrics, 'judge'),
    },
    tiers: [tier(metrics, 1), tier(metrics, 2), tier(metrics, 3)],
  };
}

function describe(observed: Observation, config: RunConfig, dataset: Dataset, order: number) {
  const { output, metrics } = observed;
  if (output.results.some((r, i) => r.ticketId !== dataset.labels[i]?.ticket_id))
    throw new Error('Unexpected comparison order');
  const scores = score(output.results, dataset.labels, dataset.kb.articles);
  const { byStatus, total } = output.summary;
  const costs = stats(metrics);
  const rankEligible =
    costs.roles.matcher.confirmed && (config.judgePolicy === 'off' || costs.roles.judge.confirmed);
  return {
    order,
    output,
    metrics,
    rulesMode: config.rulesMode,
    concurrency: config.concurrency,
    inputs: total,
    decisions: scores.coverage.numerator,
    deferrals: byStatus.deferred,
    failures: byStatus.failed,
    score: scores,
    decidedAccuracy: scores.decisionAccuracy,
    ...costs,
    rankEligible,
    firstAnswers: observed.rawMatcher,
    ...rawScores(observed, dataset),
    replay: config.judgePolicy === 'off' ? null : pairedReplay(output, dataset),
    audit: config.audit ? auditScores(metrics, dataset) : null,
  };
}

export type ComparisonRow = ReturnType<typeof describe>;
function differences(base: ComparisonRow, row: ComparisonRow) {
  const difference = (a: number | null, b: number | null, scale = 1) =>
    a === null || b === null ? null : (b - a) * scale;
  return {
    exactPp: difference(base.score.exact.value, row.score.exact.value, 100),
    falseMatchPp: difference(base.score.falseMatchRate.value, row.score.falseMatchRate.value, 100),
    failures: row.failures - base.failures,
    costUsd: difference(base.costUsd, row.costUsd),
    usdPerInput: difference(base.usdPerInput, row.usdPerInput),
    primarySeconds: row.primarySeconds - base.primarySeconds,
    meanMs: row.meanMs - base.meanMs,
    p50Ms: row.p50Ms - base.p50Ms,
    p95Ms: row.p95Ms - base.p95Ms,
  };
}
export type ComparedRow = ComparisonRow & { baseline: number; delta: ReturnType<typeof differences> };

export async function compare(config: RunConfig, run: RunArm, dataset: Dataset) {
  if (dataset.name !== 'dev' || !('compare' in config)) throw new Error('Comparisons require dev');
  const rows: ComparisonRow[] = [];
  const matcherThreshold = config.compare === 'models' ? thresholds.default.matcher.minConfidence : undefined;
  for (const plan of comparisonArms(config)) {
    const observed = await run(plan, matcherThreshold === undefined ? undefined : { matcherThreshold });
    rows.push(describe(observed, plan, dataset, rows.length + 1));
  }
  const arms = rows.map((row) => {
    const baseline =
      row.rulesMode === 'hint' && config.compare === 'tiers'
        ? rows.find((r) => r.output.run.tiers.join(',') === row.output.run.tiers.slice(1).join(','))!
        : rows[0]!;
    return { ...row, baseline: baseline.order, delta: differences(baseline, row) };
  });
  const paired = config.compare === 'models' ? pairArms(arms, dataset) : [];
  const experimentCostUsd = sum(arms.flatMap((a) => [a.costUsd, a.metrics.totals.audit.costUsd]));
  const table = comparisonTable(arms, paired, experimentCostUsd);
  return { table, arms, paired, experimentCostUsd, matcherThreshold, effort: 'low' };
}
