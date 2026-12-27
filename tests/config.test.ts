import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import * as config from '../src/lib/config.js';

const keys = { OPENAI_API_KEY: 'o', ANTHROPIC_API_KEY: 'a', TYPESAFE_AI_API_KEY: 't' };
const openai = 'openai/gpt-6-luna';
const anthropic = 'anthropic/claude-sonnet-5-6';
const haiku = 'anthropic/claude-haiku-5-5';
const astra = 'openai/gpt-6.3-astra';
const pair = openai + ',' + anthropic;
const input = 'in.json';
const invalid = expect.objectContaining({ name: 'ConfigError', exitCode: 2 });

function run(flags: string, env: NodeJS.ProcessEnv = keys) {
  return config.parseResolveArgs([input, ...flags.split(' ').filter(Boolean)], env);
}
function evaluate(flags: string, env: NodeJS.ProcessEnv = keys) {
  return config.parseEvalArgs(flags.split(' ').filter(Boolean), env);
}

for (const list of ['1', '2', '3', '1,2', '1,3', '2,3', '1,2,3']) {
  it('resolves both commands with tiers ' + list, () => {
    const expected = {
      tiers: list.split(',').map(Number),
      judgePolicy: 'off',
      rulesMode: list.includes('1') ? 'decide' : 'off',
    };
    expect(run('--tiers ' + list)).toMatchObject(expected);
    expect(evaluate('--tiers ' + list)).toMatchObject(expected);
  });
}

it('resolves immutable defaults and options', () => {
  const defaults = run('');
  expect(defaults).toMatchObject({
    ticketsFile: resolve(input),
    out: resolve('out/results.json'),
    tiers: [1, 3],
    judgePolicy: 'off',
    tier2: null,
    matcherModel: openai,
    judgeModel: null,
    concurrency: 4,
    audit: false,
    offlineKb: false,
  });
  expect(Object.isFrozen(defaults)).toBe(true);
  for (const value of Object.values(defaults)) expect(Object.isFrozen(value)).toBe(true);
  expect(run('--audit --tier2 openai --offline-kb --out foo --concurrency 10 --rules hint')).toMatchObject({
    audit: true,
    offlineKb: true,
    out: resolve('foo'),
    concurrency: 10,
    rulesMode: 'hint',
  });
  expect(evaluate('')).toMatchObject({ set: 'dev', offlineKb: true });
  expect(run('--no-rules --tier2 off')).toMatchObject({ tiers: [3] });
  expect(run('--rules off', { ...keys, DECISION_PROVIDER: 'off' })).toMatchObject({ tiers: [3] });
});

for (const flags of [
  '--tiers 2 --tier2 off',
  '--tiers 3 --rules hint',
  '--tiers 3 --tier2 auto',
  '--tiers 1 --rules off',
  '--tiers 1 --rules hint',
  '--tiers 1 --judge auto',
  '--tiers 2 --judge always',
  '--tiers 3 --audit',
  '--tiers 1,3 --rules hint --audit',
  '--tiers 1,2 --audit',
  '--tiers 1 --matcher-model ' + openai,
  '--judge off --judge-model ' + openai,
  '--tiers 1,1',
  '--tiers 3,2',
  '--tiers 4',
  '--tiers 1,',
  '--tiers 01',
  '--tiers',
  '--x',
  '--audit --audit',
  '--rules off --rules off',
  '--rules off --no-rules',
  '--judge --audit',
  '--rules bogus',
  '--judge on',
  '--tier2 anthropic',
  '--concurrency 0',
  '--concurrency -1',
  '--concurrency 1.5',
  '--concurrency abc',
  '--concurrency 1e4',
  '--concurrency 9007199254740992',
  'extra',
  '--out ./in.json',
  '--matcher-model openai/unknown',
  '--judge-model bad',
  '--set dev',
  '--matcher-models ' + pair,
]) {
  it('resolve rejects ' + flags, () => {
    expect(() => run(flags)).toThrow(invalid);
  });
}
it('checks input and associated output paths', () => {
  for (const args of [
    [],
    [''],
    [input, '--tiers', ''],
    ['abc.metrics.json', '--out', 'abc'],
    [input, '--out', 'data/kb-articles.json'],
    [input, '--out', 'eval/thresholds.json'],
  ]) {
    expect(() => config.parseResolveArgs(args, keys)).toThrow(invalid);
  }
});

for (const flags of [
  '--tune',
  '--compare judge',
  '--compare models --judge-models ' + pair,
  '--tune --compare tiers',
  '--set all --tune',
  '--set challenge --compare judge',
  '--set heldout --tune',
  '--tiers 3 --tune',
  '--tune --judge off',
  '--tune --judge always',
  '--tune --rules decide',
  '--compare tiers --tiers 1',
  '--compare tiers --rules hint',
  '--compare providers',
  '--compare judge --no-rules',
  '--compare judge --tier2 off',
  '--compare judge --judge off',
  '--compare models',
  '--compare models --matcher-models ' + openai,
  '--compare models --matcher-models ' + pair + ' --matcher-model ' + openai,
  '--compare models --judge-models ' + pair + ' --judge off',
  '--compare models --matcher-models ' + pair + ' --tier2 auto',
  '--compare models --matcher-models ' + pair + ',',
  '--compare models --matcher-models ' + openai + ',' + openai,
  '--judge-models ' + pair,
  '--set bogus',
  '--compare bogus',
  '--audit',
  'file.json',
]) {
  it('eval rejects ' + flags, () => {
    expect(() => evaluate(flags)).toThrow(invalid);
  });
}
it('resolves experiment settings and preflights every arm', () => {
  expect(evaluate('--compare judge --judge always')).toMatchObject({ tiers: [3], judgePolicy: 'always' });
  expect(evaluate('--compare tiers --tier2 typesafe')).toMatchObject({ tier2: { provider: 'typesafe' } });
  expect(evaluate('--compare providers --tier2 typesafe')).toMatchObject({ tiers: [2, 3] });
  expect(evaluate('--compare audit')).toMatchObject({ audit: true });
  expect(evaluate('--tune --judge auto')).toMatchObject({ rulesMode: 'off', tiers: [3] });
  const flags = '--compare models --matcher-models ' + pair;
  expect(evaluate(flags, { ...keys, MATCHER_MODEL: 'bad' })).toMatchObject({
    tiers: [3],
    matcherModels: [openai, anthropic],
    judgeModel: null,
  });
  expect(() => evaluate(flags, { OPENAI_API_KEY: 'o' })).toThrow(invalid);
  expect(() => evaluate('--compare providers --tier2 typesafe', { ...keys, OPENAI_API_KEY: '' })).toThrow(
    invalid,
  );
});

for (let mask = 0; mask < 8; mask++) {
  const env = {
    OPENAI_API_KEY: mask & 1 ? 'o' : '',
    ANTHROPIC_API_KEY: mask & 2 ? 'a' : '',
    TYPESAFE_AI_API_KEY: mask & 4 ? 't' : '',
  };
  it('selects implicit providers with key mask ' + mask, () => {
    const plan = {
      tiers: [1, 3],
      matcherModel: mask & 1 ? openai : mask & 2 ? anthropic : null,
      judgePolicy: 'off',
      judgeModel: null,
      tier2: null,
    };
    expect(run('', env)).toMatchObject(plan);
    expect(evaluate('', env)).toMatchObject(plan);
  });
}

it('honours model and provider overrides and ignores disabled roles', () => {
  const env = {
    ...keys,
    DECISION_PROVIDER: 'off',
    MATCHER_MODEL: 'bogus',
    JUDGE_MODEL: 'bad',
    JUDGE_MODE: 'invalid',
  };
  expect(run('--tiers 1', env)).toMatchObject({ judgeModel: null, matcherModel: null, tier2: null });
  expect(run('--tiers 2', env)).toMatchObject({ tier2: { provider: 'openai' } });
  expect(run('--tiers 2 --tier2 typesafe', { TYPESAFE_AI_API_KEY: 't' })).toMatchObject({
    tier2: { provider: 'typesafe', modelId: 'jev-1.16.0' },
  });
  expect(run('--judge off --matcher-model ' + openai, env)).toMatchObject({
    matcherModel: openai,
    judgeModel: null,
  });
  expect(evaluate('--matcher-model ' + openai, { ...keys, MATCHER_MODEL: anthropic })).toMatchObject({
    matcherModel: openai,
    judgeModel: null,
  });
  expect(
    run('--judge always --judge-model ' + openai, {
      ...keys,
      MATCHER_MODEL: anthropic,
      JUDGE_MODEL: anthropic,
    }),
  ).toMatchObject({ matcherModel: anthropic, judgeModel: openai });
});

it('isolates subscription chat from decision billing', () => {
  for (const provider of ['OPENAI', 'ANTHROPIC']) {
    const env = { ...keys, [provider + '_AUTH']: 'subscription' };
    expect(() => run('', env)).toThrow(invalid);
    for (const decision of ['openai', 'typesafe'])
      expect(run('--local-subscription --tier2 ' + decision, env)).toMatchObject({
        tier2: { provider: decision },
        localSubscription: true,
      });
  }
  const env = { ...keys, OPENAI_AUTH: 'subscription' };
  expect(run('--local-subscription', env)).toMatchObject({ tier2: null });
  expect(run('--local-subscription --tier2 auto', env)).toMatchObject({ tier2: null });
  expect(() => run('--local-subscription --tiers 2', env)).toThrow(invalid);
});

it('rejects invalid provider settings and missing explicit credentials', () => {
  for (const flags of [
    '--tiers 2',
    '--tiers 3',
    '--tier2 typesafe',
    '--tier2 openai',
    '--matcher-model ' + openai,
  ])
    expect(() => run(flags, { OPENAI_API_KEY: '  ' })).toThrow(invalid);
  for (const env of [
    { OPENAI_AUTH: 'bad' },
    { ANTHROPIC_AUTH: 'bad' },
    { DECISION_PROVIDER: 'anthropic' },

    { MATCHER_MODEL: 'bad' },
  ])
    expect(() => run('', { ...keys, ...env })).toThrow(invalid);
});

it('requires explicit tier 2 selection even when an OpenAI key is available', () => {
  const env = { OPENAI_API_KEY: 'o' };
  expect(run('', env).tier2).toBeNull();
  for (const flags of ['--tier2 openai', '--tier2 auto', '--tiers 2', '--tiers 1,2,3']) {
    expect(run(flags, env).tier2?.provider).toBe('openai');
  }
  expect(run('', { ...env, DECISION_PROVIDER: 'openai' }).tier2?.provider).toBe('openai');
  expect(evaluate('--tier2 typesafe').tier2?.provider).toBe('typesafe');
});

it('chooses a distinct inexpensive judge only with explicit enablement', () => {
  expect(run('--judge auto').judgeModel).toBe(haiku);
  expect(run('--judge always', { ANTHROPIC_API_KEY: 'a' }).judgeModel).toBe(haiku);
  expect(run('--judge auto --matcher-model ' + haiku).judgeModel).toBe(openai);
  expect(run('--judge auto --matcher-model ' + haiku, { ANTHROPIC_API_KEY: 'a' }).judgeModel).toBe(anthropic);
  const env = { OPENAI_API_KEY: 'o' };
  expect(() => run('--judge auto', env)).toThrow(/--judge-model/);
  expect(run('--judge auto --judge-model ' + astra, env).judgeModel).toBe(astra);
  expect(run('--judge always --matcher-model ' + astra, env).judgeModel).toBe(openai);
  expect(() => run('--judge auto', { ...keys, JUDGE_MODE: 'invalid' })).toThrow(invalid);
  expect(() => run('--judge auto', {})).toThrow(invalid);
  expect(() => run('--judge-model ' + haiku)).toThrow(invalid);
});

it('rejects same-model roles including overrides, tuning and non-first matrix intersections', () => {
  expect(() => run('--judge auto --judge-model ' + openai)).toThrow(/different models/);
  expect(() => run('--judge always', { ...keys, JUDGE_MODEL: openai })).toThrow(/different models/);
  expect(() => evaluate('--tune --judge auto --judge-model ' + openai)).toThrow(/different models/);
  expect(() =>
    evaluate(
      '--compare models --judge auto --matcher-models ' + pair + ' --judge-models ' + haiku + ',' + anthropic,
    ),
  ).toThrow(/different models/);
  expect(evaluate('--compare models --judge auto --matcher-models ' + pair).judgeModel).toBe(haiku);
});
