import { resolve } from 'node:path';
import type { DecisionProvider } from './schemas.js';
import { type Flags, parseFlags, ProviderSetting, requireConfig } from './config-flags.js';
export { ConfigError } from './config-flags.js';

export const DEFAULTS = {
  outFile: 'out/results.json',
  concurrency: 4,
  kbSnapshot: 'data/kb-articles.json',
  thresholdsFile: 'eval/thresholds.json',
} as const;

// Each provider’s first ID is its default matcher. Wave 0080 confirmed all five chat IDs in both roles.
const luna = 'openai/gpt-6-luna';
const haiku = 'anthropic/claude-haiku-5-5';
const sonnet = 'anthropic/claude-sonnet-5-6';
const chatModels = {
  openai: [luna, 'openai/gpt-6.3-astra'],
  anthropic: [sonnet, haiku, 'anthropic/claude-opus-5-6'],
};
export const decisionModels = { openai: 'gpt-6-luna', typesafe: 'jev-1.16.0' };
type Env = NodeJS.ProcessEnv;
export type Tier = 1 | 2 | 3;
export type Tier2Setting = 'auto' | 'off' | DecisionProvider;

function classifierSetting(flags: Flags, env: Env, list?: string): Tier2Setting {
  if (list && !list.includes('2')) {
    requireConfig(!flags.tier2 || flags.tier2 === 'off', '--tier2 conflicts with selected tiers');
    return 'off';
  }
  const setting = ProviderSetting.safeParse(flags.tier2 ?? (env.DECISION_PROVIDER?.trim() || 'off'));
  requireConfig(setting.success, 'Invalid DECISION_PROVIDER');
  if (list && setting.data === 'off') {
    requireConfig(!flags.tier2, 'Tier 2 cannot be disabled in this plan');
    return 'auto';
  }
  return setting.data;
}

function selectedTiers(flags: Flags) {
  switch (flags.compare) {
    case 'models':
    case 'judge':
      return '3';
    case 'tiers':
      return '1,2,3';
    case 'providers':
      return '2,3';
    default:
      return flags.tiers;
  }
}

function rulesSetting(flags: Flags, list?: string) {
  const mode = flags.rules ?? 'decide';
  if (flags.tune) return 'off';
  if (!list) return mode;
  requireConfig(
    !flags.rules || (mode !== 'off') === list.includes('1'),
    '--rules conflicts with selected tiers',
  );
  return list.includes('1') ? mode : 'off';
}

export function resolveTierPlan(flags: Flags, env: Env) {
  const list = selectedTiers(flags);
  const rulesMode = rulesSetting(flags, list);
  const setting = classifierSetting(flags, env, list);
  const tiers = Object.freeze(
    ([1, 2, 3] as const).filter((tier) => {
      if (list) return list.includes(String(tier));
      if (tier === 1) return rulesMode !== 'off';
      return tier === 3 || setting !== 'off';
    }),
  );
  requireConfig(rulesMode !== 'hint' || tiers.length > 1, 'Rule hints need a later tier');
  const judgePolicy = flags.judge ?? 'off';
  requireConfig(judgePolicy === 'off' || tiers.includes(3), 'Judging requires tier 3');
  return { tiers, rulesMode, judgePolicy, setting } as const;
}

type Plan = ReturnType<typeof resolveTierPlan>;

function auth(env: Env, provider: 'OPENAI' | 'ANTHROPIC') {
  const mode = env[provider + '_AUTH']?.trim() || 'api';
  requireConfig(mode === 'api' || mode === 'subscription', 'Invalid ' + provider + '_AUTH');
  return mode;
}

function classifier({ setting }: Plan, flags: Flags, env: Env) {
  if (setting === 'off') return null;
  const openai = env.OPENAI_API_KEY?.trim();
  if (setting === 'auto' && (auth(env, 'OPENAI') !== 'api' || !openai)) {
    requireConfig(!selectedTiers(flags), 'Tier 2 needs a decision API key');
    return null;
  }
  const provider = setting === 'auto' ? 'openai' : setting;
  if (provider === 'openai' || flags.compare === 'providers') requireConfig(openai, 'Missing OPENAI_API_KEY');
  if (provider === 'typesafe') requireConfig(env.TYPESAFE_AI_API_KEY?.trim(), 'Missing TYPESAFE_AI_API_KEY');
  return Object.freeze({ provider, modelId: decisionModels[provider] });
}

function availableModels(
  env: Env,
  flags: Flags,
  provider: 'openai' | 'anthropic',
  developmentModels: readonly string[],
) {
  const prefix = provider === 'openai' ? 'OPENAI' : 'ANTHROPIC';
  if (auth(env, prefix) === 'subscription') {
    requireConfig(flags['local-subscription'], 'Subscription chat requires --local-subscription');
    return [...chatModels[provider], ...developmentModels.filter((id) => id.startsWith(provider + '/'))];
  } else if (!env[prefix + '_API_KEY']?.trim()) return [];
  return chatModels[provider];
}

function modelList(
  role: 'matcher' | 'judge',
  flags: Flags,
  env: Env,
  selection: { supported: string[]; fallback?: string },
) {
  const { supported, fallback } = selection;
  const id = flags[`${role}-model`] ?? env[role.toUpperCase() + '_MODEL']?.trim();
  const values = flags[`${role}-models`]?.split(',') ?? (id ? [id] : fallback ? [fallback] : []);
  requireConfig(new Set(values).size === values.length, 'Duplicate ' + role + ' model');
  requireConfig(
    values.every((value) => supported.includes(value)),
    'Unsupported ' + role + ' model or missing credentials',
  );
  return Object.freeze(values);
}

function chatRoles(plan: Plan, flags: Flags, env: Env) {
  const chat = plan.tiers.includes(3);
  const judge = plan.judgePolicy !== 'off';
  requireConfig(chat || !flags['matcher-model'], 'Matcher requires tier 3');
  requireConfig(
    judge || (!flags['judge-model'] && !flags['judge-models']),
    'Judge models require --judge auto or --judge always',
  );
  if (judge) requireConfig((env.JUDGE_MODE?.trim() || 'llm') === 'llm', 'Invalid JUDGE_MODE');
  const required = chat && (judge || flags.tiers || flags.compare || flags.tune);
  return { chat, judge, required };
}

export function requireDistinctModels(matcher: string | null, judge: string | null) {
  requireConfig(!judge || matcher !== judge, 'Matcher and judge must use different models');
}

function selectJudges(flags: Flags, env: Env, supported: string[], matchers: readonly string[]) {
  // Avoid silently opting into Astra or Opus for a single-provider invocation.
  const defaults = [haiku, luna, sonnet];
  const fallback = defaults.find((id) => supported.includes(id) && !matchers.includes(id));
  const judges = modelList('judge', flags, env, { supported, fallback });
  requireConfig(judges.length, 'Choose a different --judge-model or use --judge off');
  for (const matcher of matchers) {
    for (const judge of judges) requireDistinctModels(matcher, judge);
  }
  return judges;
}

export function selectProviders(
  plan: Plan,
  flags: Flags,
  env: Env,
  developmentModels: readonly string[] = [],
) {
  const tier2 = classifier(plan, flags, env);
  const { chat, judge, required } = chatRoles(plan, flags, env);
  const openai = chat ? availableModels(env, flags, 'openai', developmentModels) : [];
  const anthropic = chat ? availableModels(env, flags, 'anthropic', developmentModels) : [];
  const empty = Object.freeze([]);
  const supported = [...openai, ...anthropic];
  const matcherModels = chat
    ? modelList('matcher', flags, env, { supported, fallback: supported[0] })
    : empty;
  const matcherModel = matcherModels[0] ?? null;
  if (required) requireConfig(matcherModel, 'Chat credentials required');
  const judgeModels = judge ? selectJudges(flags, env, supported, matcherModels) : empty;
  return { tier2, matcherModels, matcherModel, judgeModels, judgeModel: judgeModels[0] ?? null };
}

function common(flags: Flags, env: Env, developmentModels: readonly string[] = []) {
  const plan = resolveTierPlan(flags, env);
  const { tiers, rulesMode, judgePolicy } = plan;
  const providers = selectProviders(plan, flags, env, developmentModels);
  const audit = flags.audit ?? flags.compare === 'audit';
  if (audit)
    requireConfig(
      tiers.includes(3) && (rulesMode === 'decide' || providers.tier2),
      'Audit requires tier 3 and an earlier decision tier',
    );
  return {
    tiers,
    rulesMode,
    judgePolicy,
    ...providers,
    audit,
    localSubscription: !!flags['local-subscription'],
    concurrency: flags.concurrency ?? DEFAULTS.concurrency,
  };
}

export function parseResolveArgs(argv: readonly string[], env: Env) {
  const { flags, paths } = parseFlags(argv, 'resolve');
  const ticketsFile = paths[0] === '-' ? '-' : resolve(paths[0]!);
  const out = resolve(flags.out ?? DEFAULTS.outFile);
  const inputs = [ticketsFile, resolve(DEFAULTS.kbSnapshot), resolve(DEFAULTS.thresholdsFile)];
  requireConfig(
    !inputs.includes(out) && !inputs.includes(out + '.metrics.json'),
    'Output would replace an input',
  );
  return Object.freeze({
    ...common(flags, env),
    ticketsFile,
    out,
    offlineKb: !!flags['offline-kb'],
    kbUrl: env.KB_URL?.trim() || undefined,
  });
}

export function parseEvalArgs(argv: readonly string[], env: Env, developmentModels: readonly string[] = []) {
  const { flags } = parseFlags(argv, 'eval');
  return Object.freeze({
    ...common(flags, env, !flags.tune && (!flags.set || flags.set === 'dev') ? developmentModels : []),
    set: flags.set ?? 'dev',
    compare: flags.compare,
    tune: !!flags.tune,
    offlineKb: true,
    kbUrl: undefined,
  });
}

export type RunConfig = ReturnType<typeof parseResolveArgs> | ReturnType<typeof parseEvalArgs>;
