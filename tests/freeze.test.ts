import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const modulePath = '../scripts/freeze.js';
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

  it.fails('records only counts, hashes and the selected configuration [green after W3]', async () => {
    const { freezeData, freezeConfig, verifyFreeze } = await import(modulePath);
    expect(await freezeData(root)).toEqual({ tickets: 1, idOverlap: 0, textOverlap: 0 });
    await verifyFreeze(root);
    const hashes = JSON.parse(await read()).hashes;
    for (const key of ['tickets', 'labels', 'kb']) expect(hashes[key]).toMatch(/^[a-f0-9]{64}$/);
    await freezeConfig(root, ['--tiers', '1,3'], { OPENAI_API_KEY: 'synthetic-secret' });
    const text = await read();
    expect(text).not.toContain('synthetic-secret');
    expect(text).not.toContain(fresh);
    expect(JSON.parse(text)).toMatchObject({
      hashes,
      tiers: [1, 3],
      models: { classifier: null, matcher: 'openai/gpt-6-luna', judge: 'openai/gpt-6-luna' },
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
  for (const path of [tickets, labels, snapshot]) {
    it.fails('detects changed bytes in ' + path + ' [green after W3]', async () => {
      const { freezeData, freezeConfig, verifyFreeze } = await import(modulePath);
      await freezeData(root);
      const original = await read();
      await writeFile(join(root, path), ' ', { flag: 'a' });
      await expect(verifyFreeze(root)).rejects.toThrow(/hash/i);
      await expect(freezeConfig(root, ['--tiers', '1'], {})).rejects.toThrow(/hash/i);
      expect(await read()).toBe(original);
    });
  }
  it.fails('counts both ID and near-text overlap and refuses to publish [green after W3]', async () => {
    const { freezeData } = await import(modulePath);
    await put('data/tickets.json', [row('fresh', 'unrelated')]);
    await put('data/tickets-set2.json', [row('another', fresh.toUpperCase() + ' today!')]);
    expect(await freezeData(root)).toEqual({ tickets: 1, idOverlap: 1, textOverlap: 1 });
    expect(existsSync(join(root, manifest))).toBe(false);
  });
  it.fails('rejects unmatched and unreviewed labels [green after W3]', async () => {
    const { freezeData } = await import(modulePath);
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

if (existsSync(manifest)) {
  it.fails('checks published data hashes without parsing the protected rows [green after W3]', async () => {
    const { verifyFreeze } = await import(modulePath);
    await verifyFreeze('.');
  });
}
