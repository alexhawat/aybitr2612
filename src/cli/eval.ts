import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { promptVersions } from '../prompts/versions.js';
import { createScorer, runEvals } from '@mastra/core/evals';
import { CODEX_MODEL, ConfigError, DEFAULTS, parseEvalArgs } from '../lib/config.js';
import { loadDataset, type Dataset } from '../lib/eval/datasets.js';
import { assertFrozenConfig } from '../lib/eval/freeze.js';
import { metricTable, type RunArm } from '../lib/eval/report.js';
import { compare, comparisonArms } from '../lib/eval/compare.js';
import { tune } from '../lib/eval/tune.js';
import { score } from '../lib/scoring.js';
import { formatSummaryTable } from '../lib/results.js';
import { InputError } from '../lib/tickets.js';
import { createResolver } from '../mastra/workflows/resolve-tickets.js';
import { CHAT_EFFORT } from '../mastra/agents/chat-config.js';
import { loadEnvironment, preflightSubscriptions } from './preflight.js';
import { paceRole, serialPacer, CODEX_INTERVAL_MS } from './pacing.js';

type Config = ReturnType<typeof parseEvalArgs>;

function paceCodex(config: Config) {
  return (
    config.concurrency === 1 &&
    (config.matcherModels.includes(CODEX_MODEL) || config.judgeModels.includes(CODEX_MODEL))
  );
}

function runner({ rows, kb, ticketsFile, labels }: Dataset, base: Config): RunArm {
  const pace = paceCodex(base) ? serialPacer(CODEX_INTERVAL_MS) : undefined;
  return async (config, settings) => {
    const answers = new Map<string, string>();
    const target = createResolver({
      onFirstAnswer: (id, answer) => answers.set(id, answer),
      ...settings,
      beforeChatCall: (stage) => paceRole(stage, config, pace),
      loadTickets: async () => rows,
      loadArticles: async () => kb,
    }).getWorkflow('resolve-tickets');
    let result: Awaited<ReturnType<RunArm>> | undefined;
    await runEvals({
      target,
      data: [{ input: { ticketsFile, config } }],
      scorers: [
        createScorer({ id: 'exact', description: 'Exact status and approved article' }).generateScore(
          ({ run }) => {
            const batch = run.output as Awaited<ReturnType<RunArm>>;
            const scores = score(batch.output.results, labels, kb.articles);
            result = batch;
            return scores.exact.value ?? 0;
          },
        ),
      ],
    });
    if (!result) throw new Error('Evaluation workflow failed');
    return { ...result, rawMatcher: Object.fromEntries(answers) };
  };
}

async function hash(path: string) {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
}
function revision() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'unknown';
  }
}
async function provenance(dataset: Dataset, config: Config) {
  const providers = new Set([...config.matcherModels, ...config.judgeModels].map((id) => id.split('/')[0]!));
  const auth = Object.fromEntries(
    [...providers].map((p) => [
      p,
      process.env[p.toUpperCase() + '_AUTH']?.trim() === 'subscription' ? 'subscription' : 'api',
    ]),
  );
  return {
    revision: revision(),
    config,
    auth,
    minimumCallIntervalMs: paceCodex(config) ? CODEX_INTERVAL_MS : 0,
    effort: CHAT_EFFORT,
    hashes: { ...dataset.hashes, thresholds: await hash(DEFAULTS.thresholdsFile) },
    prompts: promptVersions(config.matcherModel),
  };
}
function previewModels(config: Config, count: number) {
  const pairs = comparisonArms(config).map(({ matcherModel, judgeModel }) => [matcherModel, judgeModel]);
  const maximumLogicalCalls = count * pairs.length * (config.judgePolicy === 'off' ? 2 : 5);
  console.log(JSON.stringify({ pairs, policy: config.judgePolicy, tickets: count, maximumLogicalCalls }));
}
async function evaluate(dataset: Dataset, config: Config) {
  const run = runner(dataset, config);
  if (config.compare) {
    if (config.compare === 'models') previewModels(config, dataset.rows.length);
    const report = await compare(config, run, dataset);
    console.log(report.table);
    return {
      failed: report.arms.some((arm) => arm.output.summary.byStatus.failed === dataset.rows.length),
      report,
    };
  }
  if (config.tune) {
    const report = await tune(config, run, dataset.labels);
    console.log(report.reason ?? JSON.stringify(report.winner));
    return { failed: !report.winner, report };
  }
  const result = await run(config);
  const scores = score(result.output.results, dataset.labels, dataset.kb.articles);
  console.log(formatSummaryTable(result.output, result.metrics));
  console.log(metricTable(scores));
  return { failed: scores.failureRate.value === 1, report: { ...result, scores } };
}

async function main(argv: string[]) {
  const env = loadEnvironment();
  const config = parseEvalArgs(argv, env);
  const names = config.set === 'all' ? (['dev', 'challenge', 'heldout'] as const) : [config.set];
  const datasets: Dataset[] = [];
  for (const name of names) datasets.push(await loadDataset(name));
  const heldout = datasets.find((dataset) => dataset.name === 'heldout');
  if (heldout) await assertFrozenConfig('.', config, env, heldout.hashes);
  await preflightSubscriptions(config);
  await mkdir('out/eval', { recursive: true });
  const dir = await mkdtemp('out/eval/run-');
  let code = 0;
  for (const dataset of datasets) {
    console.log('Evaluation set', dataset.name);
    const record = await provenance(dataset, { ...config, set: dataset.name });
    const { failed, report } = await evaluate(dataset, record.config);
    const file = dir + '/' + dataset.name + '.json';
    await writeFile(file, JSON.stringify({ ...record, ...report }, null, 2) + '\n', { mode: 0o600 });
    console.log('Report', file);
    if (failed) code = 1;
  }
  return code;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  const invalid = error instanceof ConfigError || error instanceof InputError;
  console.error(invalid ? error.message : 'Unexpected error evaluating tickets');
  process.exitCode = invalid ? 2 : 1;
}
