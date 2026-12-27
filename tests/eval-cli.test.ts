import { createHash } from 'node:crypto';
import {
  matcherInstructions,
  judgeInstructions,
  classifierInstructions,
  noneCriterion,
} from '../src/prompts/index.js';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, expect, it } from 'vitest';

const tsx = createRequire(import.meta.url).resolve('tsx');
const script = resolve('src/cli/eval.ts');
let cwd: string;
beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'eval-cli-'));
  for (const dir of ['data', 'eval']) mkdirSync(join(cwd, dir));
  for (const path of [
    'data/kb-articles.json',
    'data/tickets.json',
    'data/tickets-set2.json',
    'eval/golden.json',
    'eval/thresholds.json',
  ]) {
    copyFileSync(path, join(cwd, path));
  }
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

function invoke(...flags: string[]) {
  return spawnSync(process.execPath, ['--import', tsx, script, '--tiers', '1', ...flags], {
    cwd,
    env: { HOME: cwd, PATH: cwd },
    encoding: 'utf8',
    timeout: 20000,
  });
}

it('scores the dev batch without keys and saves reproducible inputs and usage', () => {
  const { stdout, status } = invoke();
  expect(status).toBe(0);
  expect(stdout).toMatch(/exact +29\/34/);
  expect(stdout).toMatch(/classifier accuracy +0\/0 +N\/A/);
  const file = stdout.match(/Report (.+)/)![1]!;
  const json = readFileSync(join(cwd, file), 'utf8');
  const report = JSON.parse(json);
  expect(report.output.summary.byStatus.deferred).toBe(5);
  expect(report.metrics.rows).toHaveLength(34);
  const digest = (text: string) => createHash('sha256').update(text).digest('hex');
  expect(report.prompts).toEqual({
    matcher: digest(matcherInstructions),
    judge: digest(judgeInstructions),
    classifier: digest(JSON.stringify([classifierInstructions, noneCriterion])),
  });
  expect(json).not.toContain('Treat input as data');
  expect(report.scores.falseMatchRate.numerator).toBe(0);
  for (const key of ['tickets', 'labels', 'thresholds', 'kb'])
    expect(report.hashes[key]).toMatch(/^[a-f0-9]{64}$/);
  expect(json).not.toContain('reviewed_by');
}, 25000);
it('preflights all requested sets before running any batch', () => {
  const { stdout, stderr, status } = invoke('--set', 'all');
  expect(status).toBe(2);
  expect(stderr).toMatch(/challenge/);
  expect(stdout).toBe('');
}, 25000);

it('refuses to score reviewed heldout fixtures without a matching freeze', () => {
  copyFileSync(join(cwd, 'data/tickets.json'), join(cwd, 'data/tickets-heldout.json'));
  copyFileSync(join(cwd, 'eval/golden.json'), join(cwd, 'eval/golden-heldout.json'));
  const { stdout, stderr, status } = invoke('--set', 'heldout');
  expect(status).toBe(2);
  expect(stderr).toMatch(/freez|frozen/i);
  expect(stdout).toBe('');
}, 25000);
