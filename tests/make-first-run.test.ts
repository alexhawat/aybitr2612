import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// A throwaway copy, so the checks never read or write the real .env.
function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'first-run-'));
  mkdirSync(join(dir, 'scripts/make'), { recursive: true });
  for (const file of ['Makefile', '.env.example', 'scripts/make/check-env.sh', 'scripts/make/setup-node.sh'])
    cpSync(file, join(dir, file));
  return dir;
}
const clean = { PATH: process.env.PATH ?? '' };
const check = (dir: string, env: Record<string, string>) =>
  spawnSync('sh', ['scripts/make/check-env.sh'], { cwd: dir, env: { ...clean, ...env }, encoding: 'utf8' });
const dryRun = (...goals: string[]) =>
  spawnSync('make', ['-n', ...goals], { encoding: 'utf8', env: { ...clean, OPENAI_API_KEY: 'placeholder' } });

it('accepts a key from the shell or from .env and creates a private .env', () => {
  const dir = sandbox();
  const fromShell = check(dir, { OPENAI_API_KEY: 'placeholder' });
  expect(fromShell.status).toBe(0);
  expect(fromShell.stdout).toContain('Ready: OPENAI_API_KEY');
  expect(statSync(join(dir, '.env')).mode & 0o077).toBe(0);

  const env = readFileSync(join(dir, '.env'), 'utf8').replace(
    /^ANTHROPIC_API_KEY=$/m,
    'ANTHROPIC_API_KEY="placeholder"',
  );
  writeFileSync(join(dir, '.env'), env);
  const fromFile = check(dir, {});
  expect(fromFile.status).toBe(0);
  expect(fromFile.stdout).toContain('Ready: ANTHROPIC_API_KEY');
  expect(fromFile.stdout + fromFile.stderr).not.toContain('placeholder');
});

it('refuses a key whose auth mode is not api', () => {
  const result = check(sandbox(), { OPENAI_API_KEY: 'placeholder', OPENAI_AUTH: 'subscription' });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Set OPENAI_AUTH=api');
});

it('passes a file, a quoted FILE or the word paste to the resolver', () => {
  const flags = '--tiers 1,3 --judge off --offline-kb';
  expect(dryRun('resolve', 'data/tickets.json').stdout).toContain(
    `npm run resolve -- "data/tickets.json" ${flags} --out out/new-results.json`,
  );
  expect(dryRun('resolve', 'FILE=out/my tickets.json').stdout).toContain(
    `npm run resolve -- "out/my tickets.json" ${flags}`,
  );
  for (const goals of [['resolve', 'paste'], ['paste']])
    expect(dryRun(...goals).stdout).toContain(`npm run resolve -- - ${flags} --out out/pasted-result.json`);
  expect(dryRun('resolve').stdout).toContain('npm run resolve -- "out/tickets.json"');
});

it('rejects two arguments and unknown targets', () => {
  const two = dryRun('resolve', 'a.json', 'b.json');
  expect(two.status).not.toBe(0);
  expect(two.stderr).toContain('Give one file or the word paste');
  expect(dryRun('nosuchtarget').status).not.toBe(0);
});

it('chains resolve to check-resolve, install and setup-resolve', () => {
  const makefile = readFileSync('Makefile', 'utf8');
  expect(makefile).toMatch(/^resolve: check-resolve /m);
  expect(makefile).toMatch(/^check-resolve: install /m);
  expect(makefile).toMatch(/^install: setup-resolve /m);
  const out = execFileSync('sh', ['scripts/make/setup-node.sh'], { encoding: 'utf8' });
  expect(out).toMatch(/Node\.js v22\.\d+\.\d+/);
});
