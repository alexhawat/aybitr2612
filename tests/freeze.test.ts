import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { parseEvalArgs, ConfigError } from '../src/lib/config.js';
import { assertFrozenConfig } from '../src/lib/eval/freeze.js';
import { freezeData, freezeConfig, verifyFreeze } from '../scripts/freeze.js';
import { HOLDOUT_NEGATIVES } from './fixtures/holdout-negatives.js';
const manifest = 'eval/FREEZE.json';
const tickets = 'data/tickets-heldout.json';
const labels = 'eval/golden-heldout.json';
const snapshot = 'data/kb-articles.json';
const thresholds = {
  default: { classifier: { minProbability: 0.9, minGap: 0.5 }, matcher: { minConfidence: 0.8 } },
  overrides: [],
};
const fresh = 'Unexpected missing delimiter in input caused a failed transfer before the copy phase started';
const row = (id: string, message: string) => ({
  ticket_info: 'Ticket ' + id + '\nhttps://run.local/' + id + '\nMessage:\n' + message,
});
const label = {
  ticket_id: 'fresh',
  expected_status: 'no_match',
  expected_article_ids: [],
  reviewed_by: 'Test reviewer',
  reviewed_at: '2026-01-01',
};
const kb = [
  {
    id: 'sample',
    title: 'Article',
    category: 'test',
    last_updated: '2026-01-01',
    symptoms: 'test',
    error_signatures: [],
    root_cause: 'test',
    resolution_steps: ['inspect'],
    tags: [],
  },
];

describe('synthetic freeze', () => {
  let root: string;
  const put = (name: string, data: unknown) => writeFile(join(root, name), JSON.stringify(data));
  const read = () => readFile(join(root, manifest), 'utf8');
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'freeze-test-'));
    await mkdir(join(root, 'data'));
    await mkdir(join(root, 'eval'));
    await put(tickets, [row('fresh', fresh)]);
    await put(labels, [label]);
    await put(snapshot, kb);
    await put('eval/thresholds.json', thresholds);
    await put('data/tickets.json', [row('dev', 'database offline')]);
    await put('data/tickets-set2.json', [row('challenge', 'authentication failed')]);
  });
  afterEach(async () => rm(root, { recursive: true, force: true }));

  it('records only counts, hashes and the selected configuration', async () => {
    expect(await freezeData(root)).toEqual({ tickets: 1, idOverlap: 0, textOverlap: 0 });
    await verifyFreeze(root);
    const hashes = JSON.parse(await read()).hashes;
    for (const key of ['tickets', 'labels', 'kb']) expect(hashes[key]).toMatch(/^[a-f0-9]{64}$/);
    await freezeConfig(root, ['--tiers', '1,3', '--judge', 'auto', '--judge-model', 'openai/gpt-6.3-astra'], {
      OPENAI_API_KEY: 'synthetic-secret',
    });
    const text = await read();
    expect(text).not.toContain('synthetic-secret');
    expect(text).not.toContain(fresh);
    expect(JSON.parse(text)).toMatchObject({
      hashes,
      tiers: [1, 3],
      models: { classifier: null, matcher: 'openai/gpt-6-luna', judge: 'openai/gpt-6.3-astra' },
      concurrency: 4,
      localSubscription: false,
      auth: {
        classifier: null,
        matcher: { provider: 'openai', mode: 'api' },
        judge: { provider: 'openai', mode: 'api' },
      },
      judgePolicy: 'auto',
      thresholds,
    });
    await verifyFreeze(root);
    await expect(freezeConfig(root, [], {})).rejects.toThrow();
    await expect(freezeData(root)).rejects.toThrow();
    await put('eval/thresholds.json', {
      ...thresholds,
      default: { ...thresholds.default, matcher: { minConfidence: 0.9 } },
    });
    await expect(verifyFreeze(root)).rejects.toThrow(/threshold/i);
  });
  it('records only active stages and rejects inconsistent model metadata', async () => {
    await freezeData(root);
    await freezeConfig(root, [], { ANTHROPIC_API_KEY: 'synthetic-secret' });
    const frozen = JSON.parse(await read());
    expect(frozen.tiers).toEqual([1, 3]);
    frozen.models.matcher = null;
    await put(manifest, frozen);
    await expect(verifyFreeze(root)).rejects.toThrow();
  });
  it('keeps subscriptions available on dev but refuses them for the final freeze', async () => {
    await freezeData(root);
    const original = await read();
    const env = { ANTHROPIC_AUTH: 'subscription' };
    const args = ['--local-subscription', '--tiers', '1,3'];
    expect(parseEvalArgs(args, env).localSubscription).toBe(true);
    await expect(freezeConfig(root, args, env)).rejects.toThrow(/API path/);
    await expect(freezeConfig(root, ['--local-subscription', '--tiers', '1'], {})).rejects.toThrow(
      /API path/,
    );
    expect(await read()).toBe(original);
  });
  it('rejects inconsistent frozen role modes, providers and concurrency', async () => {
    await freezeData(root);
    await freezeConfig(root, ['--tiers', '1,3', '--judge', 'auto', '--judge-model', 'openai/gpt-6.3-astra'], {
      OPENAI_API_KEY: 'synthetic-secret',
    });
    const saved = JSON.parse(await read());
    for (const bad of [
      { localSubscription: true },
      { concurrency: 0 },
      { models: { ...saved.models, judge: saved.models.matcher } },
      { auth: { ...saved.auth, judge: null } },
      { auth: { ...saved.auth, judge: { provider: 'openai', mode: 'subscription' } } },
      { auth: { ...saved.auth, matcher: { provider: 'anthropic', mode: 'api' } } },
      { auth: { ...saved.auth, classifier: { provider: 'openai', mode: 'api' } } },
    ]) {
      await put(manifest, { ...saved, ...bad });
      await expect(verifyFreeze(root)).rejects.toThrow();
    }
  });
  it('requires a complete freeze with matching data, settings, modes and thresholds before scoring', async () => {
    const env = { ANTHROPIC_API_KEY: 'synthetic-secret' };
    const args = ['--tiers', '1,3'];
    const config = parseEvalArgs(['--set', 'heldout', ...args], env);
    const missing = { tickets: '', labels: '', kb: '' };
    await expect(assertFrozenConfig(root, config, env, missing)).rejects.toThrow(ConfigError);
    await freezeData(root);
    const { hashes } = JSON.parse(await read());
    await expect(assertFrozenConfig(root, config, env, hashes)).rejects.toThrow(ConfigError);
    await freezeConfig(root, args, env);
    await assertFrozenConfig(root, config, env, hashes);
    await expect(
      assertFrozenConfig(root, { ...config, localSubscription: true }, env, hashes),
    ).rejects.toThrow(ConfigError);
    const original = JSON.parse(await read());
    expect(original.prompts.matcher).toMatch(/^[a-f0-9]{64}$/);
    await put(manifest, { ...original, prompts: { ...original.prompts, matcher: '0'.repeat(64) } });
    await expect(verifyFreeze(root)).rejects.toThrow(/prompt/i);
    await expect(assertFrozenConfig(root, config, env, hashes)).rejects.toThrow(ConfigError);
    await put(manifest, original);
    for (const field of ['tickets', 'labels', 'kb']) {
      await expect(
        assertFrozenConfig(root, config, env, { ...hashes, [field]: '0'.repeat(64) }),
      ).rejects.toThrow(ConfigError);
    }
    await expect(assertFrozenConfig(root, { ...config, concurrency: 1 }, env, hashes)).rejects.toThrow(
      ConfigError,
    );
    await expect(assertFrozenConfig(root, { ...config, judgePolicy: 'always' }, env, hashes)).rejects.toThrow(
      ConfigError,
    );
    await expect(
      assertFrozenConfig(root, config, { ANTHROPIC_AUTH: 'subscription' }, hashes),
    ).rejects.toThrow(ConfigError);
    await put('eval/thresholds.json', {
      ...thresholds,
      default: { ...thresholds.default, matcher: { minConfidence: 0.6 } },
    });
    await expect(assertFrozenConfig(root, config, env, hashes)).rejects.toThrow(ConfigError);
  });
  for (const path of [tickets, labels, snapshot]) {
    it('detects changed bytes in ' + path, async () => {
      await freezeData(root);
      const original = await read();
      await writeFile(join(root, path), ' ', { flag: 'a' });
      await expect(verifyFreeze(root)).rejects.toThrow(/hash/i);
      await expect(freezeConfig(root, ['--tiers', '1'], {})).rejects.toThrow(/hash/i);
      expect(await read()).toBe(original);
    });
  }
  it('counts both ID and near-text overlap and refuses to publish', async () => {
    await put('data/tickets.json', [row('fresh', 'unrelated')]);
    await put('data/tickets-set2.json', [row('another', fresh.toUpperCase() + ' today!')]);
    expect(await freezeData(root)).toEqual({ tickets: 1, idOverlap: 1, textOverlap: 1 });
    expect(existsSync(join(root, manifest))).toBe(false);
  });
  it('blocks every retired ID even with unrelated text and valid review metadata', async () => {
    await put(
      tickets,
      HOLDOUT_NEGATIVES.map(({ id }) => row(id, fresh)),
    );
    await put(
      labels,
      HOLDOUT_NEGATIVES.map(({ id }) => ({ ...label, ticket_id: id })),
    );
    expect(await freezeData(root)).toEqual({ tickets: 10, idOverlap: 10, textOverlap: 0 });
    expect(existsSync(join(root, manifest))).toBe(false);
  });
  it('blocks retired text reused under new IDs without exposing any cases', async () => {
    const ids = HOLDOUT_NEGATIVES.map((_, i) => 'new-' + i);
    await put(
      tickets,
      HOLDOUT_NEGATIVES.map(({ raw }, i) => ({
        ticket_info: raw.toUpperCase().replace(/^TICKET .+/, 'Ticket ' + ids[i]),
      })),
    );
    await put(
      labels,
      ids.map((ticket_id) => ({ ...label, ticket_id })),
    );
    expect(await freezeData(root)).toEqual({ tickets: 10, idOverlap: 0, textOverlap: 10 });
    expect(existsSync(join(root, manifest))).toBe(false);
  });
  it('rejects unmatched and unreviewed labels', async () => {
    for (const bad of [
      { ...label, reviewed_by: '' },
      { ...label, ticket_id: 'other' },
    ]) {
      await put(labels, [bad]);
      await expect(freezeData(root)).rejects.toThrow();
      expect(existsSync(join(root, manifest))).toBe(false);
    }
  });
});

describe('published freeze', () => {
  it('checks the public snapshot and pinned API configuration without private rows', async () => {
    const saved = JSON.parse(await readFile(manifest, 'utf8'));
    const env = { OPENAI_API_KEY: 'offline-test', OPENAI_AUTH: 'api' };
    const config = parseEvalArgs(
      [
        '--set',
        'heldout',
        '--tiers',
        '1,3',
        '--judge',
        'off',
        '--matcher-model',
        'openai/gpt-6-luna',
        '--concurrency',
        '4',
      ],
      env,
    );
    const kb = createHash('sha256')
      .update(await readFile(snapshot))
      .digest('hex');
    await assertFrozenConfig('.', config, env, { ...saved.hashes, kb });
  });
  if (existsSync(tickets) || existsSync(labels)) {
    it('checks both private files when present without parsing the protected rows', async () => {
      await verifyFreeze('.');
    });
  }
});
