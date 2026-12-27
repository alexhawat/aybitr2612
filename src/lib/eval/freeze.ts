/** Shared schema for the operator freeze tool and final evaluation preflight. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { promptVersions } from '../../prompts/versions.js';
import { ConfigError, type RunConfig } from '../config.js';
import { ThresholdsFileSchema } from '../schemas.js';
export const manifest = 'eval/FREEZE.json';
const thresholdPath = 'eval/thresholds.json';
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const dataOnly = z.strictObject({ hashes: z.strictObject({ tickets: digest, labels: digest, kb: digest }) });
const model = z
  .string()
  .regex(/^[a-z]+\/[a-zA-Z0-9._-]+$/)
  .nullable();
const chatAuth = z
  .strictObject({
    provider: z.enum(['openai', 'anthropic']),
    mode: z.enum(['api', 'subscription']),
  })
  .nullable();
const complete = dataOnly.extend({
  prompts: z.strictObject({ classifier: digest, matcher: digest, judge: digest }),
  localSubscription: z.boolean(),
  concurrency: z.int().positive(),
  auth: z.strictObject({
    classifier: z
      .strictObject({ provider: z.enum(['openai', 'typesafe']), mode: z.literal('api') })
      .nullable(),
    matcher: chatAuth,
    judge: chatAuth,
  }),
  tiers: z
    .array(z.union([z.literal(1), z.literal(2), z.literal(3)]))
    .min(1)
    .refine((tiers) => tiers.every((v, i) => !i || tiers[i - 1]! < v)),
  models: z.strictObject({ classifier: model, matcher: model, judge: model }),
  judgePolicy: z.enum(['off', 'auto', 'always']),
  rulesMode: z.enum(['decide', 'hint', 'off']),
  thresholds: ThresholdsFileSchema,
});
function consistentAuth({ auth, models, localSubscription }: z.infer<typeof complete>) {
  for (const role of ['classifier', 'matcher', 'judge'] as const) {
    const access = auth[role];
    if (access?.provider !== models[role]?.split('/')[0]) return false;
    if (access?.mode === 'subscription' && !localSubscription) return false;
  }
  return consistentChat(auth.matcher, auth.judge);
}

function consistentChat(a: z.infer<typeof chatAuth>, b: z.infer<typeof chatAuth>) {
  return a?.provider !== b?.provider || a?.mode === b?.mode;
}

function consistent(entry: z.infer<typeof complete>) {
  const { tiers, models, judgePolicy, rulesMode } = entry;
  return (
    tiers.includes(1) === (rulesMode !== 'off') &&
    tiers.includes(2) === !!models.classifier &&
    tiers.includes(3) === !!models.matcher &&
    !!models.judge === (judgePolicy !== 'off') &&
    (!models.judge || !!models.matcher)
  );
}
const verified = complete.refine(consistent).refine(consistentAuth);
export const record = z.union([dataOnly, verified]);

export async function thresholds(root: string) {
  return ThresholdsFileSchema.parse(JSON.parse(await readFile(join(root, thresholdPath), 'utf8')));
}

function chatAccess(modelId: string | null, env: NodeJS.ProcessEnv): z.infer<typeof chatAuth> {
  if (!modelId) return null;
  const provider = modelId.split('/')[0]!;
  const mode = env[provider.toUpperCase() + '_AUTH']?.trim() || 'api';
  return chatAuth.parse({ provider, mode });
}

type Hashes = z.infer<typeof dataOnly>['hashes'];

export async function frozenSettings(
  root: string,
  config: RunConfig,
  env: NodeJS.ProcessEnv,
  hashes: Hashes,
) {
  const { tier2, matcherModel, judgeModel, judgePolicy, rulesMode, tiers } = config;
  if (tiers.includes(3) && !matcherModel) throw new Error('Expected an available matcher');
  const models = {
    classifier: tier2 ? tier2.provider + '/' + tier2.modelId : null,
    matcher: matcherModel,
    judge: judgeModel,
  };
  return verified.parse({
    hashes,
    prompts: promptVersions(config.matcherModel),
    tiers: tiers.filter((tier) => tier !== 2 || tier2 !== null),
    models,
    concurrency: config.concurrency,
    localSubscription: config.localSubscription,
    auth: {
      classifier: tier2 ? { provider: tier2.provider, mode: 'api' } : null,
      matcher: chatAccess(matcherModel, env),
      judge: chatAccess(judgeModel, env),
    },
    judgePolicy,
    rulesMode,
    thresholds: await thresholds(root),
  });
}

/** Compare the hashes of the exact buffers loaded by the evaluator. Never reopen the ticket or label files. */
export async function assertFrozenConfig(
  root: string,
  config: RunConfig,
  env: NodeJS.ProcessEnv,
  hashes: Hashes,
) {
  try {
    const saved = verified.parse(JSON.parse(await readFile(join(root, manifest), 'utf8')));
    const expected = await frozenSettings(root, config, env, hashes);
    if (isDeepStrictEqual(saved, expected)) return;
  } catch {
    // Use a single safe diagnostic even for malformed JSON or filesystem failures.
  }
  throw new ConfigError('Missing, invalid or mismatched holdout freeze');
}
