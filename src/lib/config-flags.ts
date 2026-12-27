import { z } from 'zod';

export class ConfigError extends Error {
  override name = 'ConfigError';
  readonly exitCode = 2;
}

export function requireConfig(condition: unknown, message: string): asserts condition {
  if (!condition) throw new ConfigError(message);
}

export const ProviderSetting = z.enum(['auto', 'off', 'openai', 'typesafe']);
const text = z.string().trim().min(1).optional();
const switchFlag = z.literal(true).optional();
const fields = {
  tiers: z.enum(['1', '2', '3', '1,2', '1,3', '2,3', '1,2,3']).optional(),
  rules: z.enum(['decide', 'hint', 'off']).optional(),
  tier2: ProviderSetting.optional(),
  judge: z.enum(['off', 'auto', 'always']).optional(),
  'matcher-model': text,
  'judge-model': text,
  concurrency: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().positive()).optional(),
  'local-subscription': switchFlag,
};
const resolveFlags = { out: z.string().optional(), audit: switchFlag, 'offline-kb': switchFlag };
const evalFlags = {
  set: z.enum(['dev', 'challenge', 'heldout', 'all']).optional(),
  tune: switchFlag,
  compare: z.enum(['tiers', 'providers', 'models', 'judge', 'audit']).optional(),
  'matcher-models': text,
  'judge-models': text,
};
const schema = z.strictObject({ ...fields, ...resolveFlags, ...evalFlags });
export type Flags = z.infer<typeof schema>;

function readArguments(argv: readonly string[], options: Record<string, unknown>) {
  const values: Record<string, string | true> = Object.create(null);
  const paths: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '-' || !arg.startsWith('-')) {
      requireConfig(arg.trim(), 'Empty path');
      paths.push(arg);
      continue;
    }
    const name = arg === '--no-rules' ? 'rules' : arg.slice(2);
    requireConfig(arg.startsWith('--') && Object.hasOwn(options, name), 'Unknown flag');
    requireConfig(!(name in values), 'Repeated --' + name);
    if (arg === '--no-rules') values.rules = 'off';
    else if (options[name] === switchFlag) values[name] = true;
    else {
      const value = argv[++i];
      requireConfig(value && value.trim() && !value.startsWith('--'), 'Missing value for --' + name);
      values[name] = value;
    }
  }
  return { paths, values };
}

function checkModels(flags: Flags) {
  const matcher = flags['matcher-models'];
  const judge = flags['judge-models'];
  if (flags.compare !== 'models') {
    requireConfig(!matcher && !judge, 'Model lists require --compare models');
    return;
  }
  requireConfig(!matcher || !flags['matcher-model'], 'Conflicting matcher options');
  requireConfig(!judge || (!flags['judge-model'] && flags.judge !== 'off'), 'Conflicting judge options');
  requireConfig(matcher?.includes(',') || judge?.includes(','), 'Provide at least two model configurations');
}

function checkExperiment(flags: Flags) {
  checkModels(flags);
  const { tune, compare, judge, rules, tier2 } = flags;
  if (!tune && !compare) return;
  requireConfig(
    !flags.tiers && (flags.set ?? 'dev') === 'dev',
    'Experiments require dev and control --tiers',
  );
  if (tune) {
    requireConfig(!compare && !rules, 'Tuning controls rules and cannot run with a comparison');
    requireConfig(judge === 'auto', 'Tuning requires --judge auto');
    return;
  }
  if (compare === 'audit') return;
  requireConfig(!rules, 'Comparison controls --rules');
  if (compare === 'providers') requireConfig(tier2 === 'typesafe', 'Opt in with --tier2 typesafe');
  if (['models', 'judge'].includes(compare!)) requireConfig(!tier2, 'Comparison excludes --tier2');
  if (compare === 'judge')
    requireConfig(
      judge === 'auto' || judge === 'always',
      'Judge comparison requires --judge auto or --judge always',
    );
}

export function parseFlags(argv: readonly string[], command: 'resolve' | 'eval') {
  const options = command === 'resolve' ? { ...fields, ...resolveFlags } : { ...fields, ...evalFlags };
  const { paths, values } = readArguments(argv, options);
  requireConfig(
    paths.length === (command === 'resolve' ? 1 : 0),
    'Expected one input for resolve and none for eval',
  );
  const parsed = schema.safeParse(values);
  if (!parsed.success) throw new ConfigError('Invalid --' + String(parsed.error.issues[0]?.path[0]));
  checkExperiment(parsed.data);
  return { flags: parsed.data, paths };
}
