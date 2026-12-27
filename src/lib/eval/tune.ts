/** Dev-only threshold selection and atomic publication, spec 08. */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { ConfigError, DEFAULTS, requireDistinctModels, type RunConfig } from '../config.js';
import {
  ThresholdsFileSchema,
  type ExpectedLabel,
  type ThresholdSet,
  type ThresholdsFile,
  type TicketResult,
} from '../schemas.js';
import { lookupThresholds } from '../thresholds.js';
import { score } from '../scoring.js';
import type { RunArm } from './report.js';

function models(config: RunConfig, labels: readonly ExpectedLabel[]) {
  if (!('tune' in config) || !config.tune || config.set !== 'dev' || config.rulesMode !== 'off')
    throw new ConfigError('Tuning requires the rules-off dev plan');
  if (labels.length !== 34 || labels.filter((row) => row.expected_article_ids.length).length !== 30)
    throw new ConfigError('Tuning requires the reviewed dev set');
  return selectedModels(config);
}

function selectedModels(config: RunConfig) {
  const [provider, modelId] = config.matcherModel?.split('/') ?? [];
  if (!provider || !modelId || !config.judgeModel || config.judgePolicy !== 'auto')
    throw new ConfigError('Tuning requires both chat models and automatic judging');
  requireDistinctModels(config.matcherModel, config.judgeModel);
  return { matcher: { provider, modelId }, classifier: config.tier2 };
}
type Models = ReturnType<typeof models>;

function current(file: ThresholdsFile, { matcher, classifier }: Models): ThresholdSet {
  return {
    matcher: lookupThresholds('matcher', matcher.provider, matcher.modelId, file),
    classifier: classifier
      ? lookupThresholds('classifier', classifier.provider, classifier.modelId, file)
      : file.default.classifier,
  };
}

function grid(baseline: ThresholdSet, variable: boolean) {
  const classifiers = variable
    ? [0.7, 0.8, 0.9, 0.95].flatMap((minProbability) =>
        [0.3, 0.5, 0.8].map((minGap) => ({ minProbability, minGap })),
      )
    : [baseline.classifier];
  return classifiers
    .flatMap((classifier) =>
      [0.7, 0.8, 0.9].map((minConfidence) => ({ classifier, matcher: { minConfidence } })),
    )
    .filter(
      ({ classifier, matcher }) =>
        classifier.minProbability !== baseline.classifier.minProbability ||
        classifier.minGap !== baseline.classifier.minGap ||
        matcher.minConfidence !== baseline.matcher.minConfidence,
    );
}

function unavailable(row: TicketResult) {
  const { classifier, judge } = row.trail;
  return classifier?.kind === 'error' || judge?.unavailable;
}

function hasProbabilities(row: TicketResult) {
  const { classifier } = row.trail;
  return (
    classifier?.kind === 'decided' || (classifier?.kind === 'hint' && classifier.top[0]?.probability !== null)
  );
}

async function trial(
  run: RunArm,
  config: RunConfig,
  labels: readonly ExpectedLabel[],
  thresholds: ThresholdSet,
) {
  const { output, metrics } = await run(config, {
    matcherThreshold: thresholds.matcher.minConfidence,
    classifierThresholds: thresholds.classifier,
  });
  const scores = score(output.results, labels);
  const available = !output.results.some(unavailable);
  const eligible =
    available &&
    scores.falseMatchRate.numerator === 0 &&
    scores.failureRate.numerator === 0 &&
    scores.articleAccuracy.numerator >= 27;
  return {
    thresholds,
    scores,
    metrics,
    available,
    eligible,
    modelCalls: output.summary.modelCalls,
    scoredClassifier: output.results.some(hasProbabilities),
  };
}
type Trial = Awaited<ReturnType<typeof trial>>;

function compare(a: Trial, b: Trial) {
  return (
    b.scores.exact.numerator - a.scores.exact.numerator ||
    a.modelCalls - b.modelCalls ||
    b.thresholds.classifier.minProbability - a.thresholds.classifier.minProbability ||
    b.thresholds.classifier.minGap - a.thresholds.classifier.minGap ||
    b.thresholds.matcher.minConfidence - a.thresholds.matcher.minConfidence
  );
}

function update(file: ThresholdsFile, ids: Models, winner: ThresholdSet, variable: boolean) {
  const changes: ThresholdsFile['overrides'] = [{ stage: 'matcher', ...ids.matcher, values: winner.matcher }];
  if (variable && ids.classifier)
    changes.push({ stage: 'classifier', ...ids.classifier, values: winner.classifier });
  const overrides = [...file.overrides];
  for (const next of changes) {
    const index = overrides.findIndex(
      (o) => o.stage === next.stage && o.provider === next.provider && o.modelId === next.modelId,
    );
    if (index < 0) overrides.push(next);
    else overrides[index] = next;
  }
  return ThresholdsFileSchema.parse({ ...file, overrides });
}

async function publish(path: string, original: string, file: ThresholdsFile) {
  const temp = path + '.' + randomUUID() + '.tmp';
  const handle = await fs.open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(JSON.stringify(file, null, 2) + '\n');
    } finally {
      await handle.close();
    }
    if ((await fs.readFile(path, 'utf8')) !== original) throw new Error('Thresholds changed during tuning');
    await fs.rename(temp, path);
  } catch (error) {
    await fs.rm(temp, { force: true });
    throw error;
  }
}

export async function tune(
  config: RunConfig,
  run: RunArm,
  labels: readonly ExpectedLabel[],
  path: string = DEFAULTS.thresholdsFile,
) {
  const ids = models(config, labels);
  const original = await fs.readFile(path, 'utf8');
  const file = ThresholdsFileSchema.parse(JSON.parse(original));
  const baseline = current(file, ids);
  const first = await trial(run, config, labels, baseline);
  const variable = !!ids.classifier && first.scoredClassifier;
  const trials = [first];
  for (const point of grid(baseline, variable)) {
    const candidate = await trial(run, config, labels, point);
    // Without probabilities the classifier thresholds were never exercised.
    if (variable && !candidate.scoredClassifier) candidate.eligible = false;
    trials.push(candidate);
  }
  const winner = trials.filter((t) => t.eligible).sort(compare)[0]?.thresholds;
  if (!winner)
    return { winner: null, reason: 'No configuration passed the tuning gates', trials, recheck: null };
  const recheck = await trial(
    run,
    { ...config, rulesMode: 'decide', tiers: [1, ...config.tiers] },
    labels,
    winner,
  );
  if (!recheck.eligible) return { winner: null, reason: 'Rules-enabled recheck failed', trials, recheck };
  await publish(path, original, update(file, ids, winner, variable));
  return { winner, reason: null, trials, recheck };
}
