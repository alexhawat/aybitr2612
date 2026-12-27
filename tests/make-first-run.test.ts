import { spawnSync } from 'node:child_process';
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
    `npm --silent run resolve -- "data/tickets.json" ${flags} --out out/new-results.json`,
  );
  expect(dryRun('resolve', 'FILE=out/my tickets.json').stdout).toContain(
    `npm --silent run resolve -- "out/my tickets.json" ${flags}`,
  );
  for (const goals of [['resolve', 'paste'], ['paste']])
    expect(dryRun(...goals).stdout).toContain(
      `npm --silent run resolve -- - ${flags} --out out/pasted-result.json`,
    );
  expect(dryRun('resolve').stdout).toContain('npm --silent run resolve -- "out/tickets.json"');
});

it('ignores a FILE variable inherited from the shell', () => {
  const run = (...goals: string[]) =>
    spawnSync('make', ['-n', ...goals], {
      encoding: 'utf8',
      env: { ...clean, OPENAI_API_KEY: 'placeholder', FILE: 'from-the-shell.json' },
    }).stdout;
  expect(run('resolve', 'data/tickets.json')).toContain('npm --silent run resolve -- "data/tickets.json"');
  expect(run('resolve')).toContain('npm --silent run resolve -- "out/tickets.json"');
  expect(run('resolve', 'FILE=typed.json')).toContain('npm --silent run resolve -- "typed.json"');
  expect(run('offline')).toContain('npm --silent run resolve -- "out/tickets.json" --tiers 1');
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
});

// Stand-ins on PATH, so the host's Node.js and the network play no part.
function fakeTools(version: string) {
  const bin = mkdtempSync(join(tmpdir(), 'fake-bin-'));
  const tool = (name: string, body: string) =>
    writeFileSync(join(bin, name), '#!/bin/sh\n' + body, { mode: 0o755 });
  tool('node', `echo v${version}\n`);
  tool('npm', 'echo 10.0.0\n');
  for (const name of ['curl', 'wget']) tool(name, 'echo download-attempted >&2\nexit 22\n');
  return bin + ':/usr/bin:/bin';
}
const setupNode = (dir: string, version: string) =>
  spawnSync('sh', ['scripts/make/setup-node.sh'], {
    cwd: dir,
    env: { PATH: fakeTools(version) },
    encoding: 'utf8',
  });

it('accepts Node.js 22.13 and newer in the 22 line without downloading', () => {
  for (const version of ['22.13.0', '22.24.1']) {
    const result = setupNode(sandbox(), version);
    expect(result.status, version).toBe(0);
    expect(result.stdout).toContain(`Node.js v${version} and npm 10.0.0 are ready.`);
    expect(result.stderr).not.toContain('download-attempted');
  }
});

it('goes to download for an older, newer-major or missing-minor Node.js and installs nothing on failure', () => {
  for (const version of ['22.12.9', '20.19.0', '24.1.0']) {
    const dir = sandbox();
    const result = setupNode(dir, version);
    expect(result.status, version).not.toBe(0);
    expect(result.stdout).toContain('Downloading the latest Node.js 22');
    expect(result.stderr).toContain('download-attempted');
    expect(result.stderr).toContain('Could not download Node.js from nodejs.org');
    expect(() => statSync(join(dir, '.tools/node/bin/node'))).toThrow();
  }
});

it('installs nothing when the download does not match the published checksum', () => {
  const os = process.platform === 'darwin' ? 'darwin' : 'linux';
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  const dir = sandbox();
  const bin = mkdtempSync(join(tmpdir(), 'fake-bin-'));
  writeFileSync(join(bin, 'node'), '#!/bin/sh\necho v20.0.0\n', { mode: 0o755 });
  // Serves a checksum list whose entry cannot match the file it then serves.
  const curl = `#!/bin/sh
while [ $# -gt 1 ]; do
  [ "$1" = -o ] && out=$2
  shift
done
case "$1" in
  *SHASUMS256.txt) echo "${'0'.repeat(64)}  node-v22.99.0-${os}-${arch}.tar.gz" >"$out" ;;
  *) echo not-a-real-archive >"$out" ;;
esac
`;
  writeFileSync(join(bin, 'curl'), curl, { mode: 0o755 });
  const result = spawnSync('sh', ['scripts/make/setup-node.sh'], {
    cwd: dir,
    env: { PATH: bin + ':/usr/bin:/bin' },
    encoding: 'utf8',
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('Checksum mismatch for node-v22.99.0-');
  expect(() => statSync(join(dir, '.tools/node/bin/node'))).toThrow();
});

const save = (dir: string, input: string) =>
  spawnSync('sh', ['scripts/make/check-env.sh', '--key-from-stdin'], {
    cwd: dir,
    env: clean,
    input,
    encoding: 'utf8',
  });
const envLines = (dir: string, name: string) =>
  readFileSync(join(dir, '.env'), 'utf8')
    .split('\n')
    .filter((line) => line.startsWith(name));

it('saves an OpenAI key over the blank line and leaves the rest of .env alone', () => {
  const dir = sandbox();
  const result = save(dir, '  fake-openai-key \n');
  expect(result.status).toBe(0);
  expect(result.stdout + result.stderr).not.toContain('fake-openai-key');
  expect(envLines(dir, 'OPENAI_API_KEY=')).toEqual(['OPENAI_API_KEY=fake-openai-key']);
  expect(envLines(dir, 'OPENAI_AUTH=')).toEqual(['OPENAI_AUTH=api']);
  expect(envLines(dir, 'ANTHROPIC_API_KEY=')).toEqual(['ANTHROPIC_API_KEY=']);
  const template = readFileSync('.env.example', 'utf8').replace(
    'OPENAI_API_KEY=\n',
    'OPENAI_API_KEY=fake-openai-key\n',
  );
  expect(readFileSync(join(dir, '.env'), 'utf8')).toBe(template);
  expect(statSync(join(dir, '.env')).mode & 0o077).toBe(0);
  expect(check(dir, {}).stdout).toContain('Ready: OPENAI_API_KEY');
});

it('routes an sk-ant- key to Anthropic', () => {
  const dir = sandbox();
  expect(save(dir, 'sk-ant-fake\n').status).toBe(0);
  expect(envLines(dir, 'ANTHROPIC_API_KEY=')).toEqual(['ANTHROPIC_API_KEY=sk-ant-fake']);
  expect(envLines(dir, 'ANTHROPIC_AUTH=')).toEqual(['ANTHROPIC_AUTH=api']);
  expect(envLines(dir, 'OPENAI_API_KEY=')).toEqual(['OPENAI_API_KEY=']);
});

it('drops duplicate lines, appends missing ones and forces api auth', () => {
  const dir = sandbox();
  writeFileSync(join(dir, '.env'), 'OPENAI_API_KEY=\nKB_URL=\nOPENAI_API_KEY=\nOPENAI_AUTH=subscription\n');
  expect(save(dir, 'fake-openai-key\n').status).toBe(0);
  expect(readFileSync(join(dir, '.env'), 'utf8')).toBe(
    'OPENAI_API_KEY=fake-openai-key\nKB_URL=\nOPENAI_AUTH=api\n',
  );

  writeFileSync(join(dir, '.env'), 'KB_URL=\n');
  expect(save(dir, 'fake-openai-key').status).toBe(0);
  expect(readFileSync(join(dir, '.env'), 'utf8')).toBe(
    'KB_URL=\nOPENAI_API_KEY=fake-openai-key\nOPENAI_AUTH=api\n',
  );
});

it('saves nothing for empty input', () => {
  const dir = sandbox();
  for (const input of ['', '\n', '   \n']) {
    const result = save(dir, input);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('No key entered');
    expect(readFileSync(join(dir, '.env'), 'utf8')).toBe(readFileSync('.env.example', 'utf8'));
  }
});

it('keeps the normal reviewer command quiet while preserving the report', () => {
  const dir = sandbox();
  mkdirSync(join(dir, 'node_modules'));
  for (const name of ['package-lock.json', 'package.json', 'node_modules/.package-lock.json', 'tickets.json'])
    writeFileSync(join(dir, name), '{}');
  writeFileSync(join(dir, '.env'), 'OPENAI_API_KEY=placeholder\n');
  writeFileSync(join(dir, 'node'), '#!/bin/sh\necho v22.24.0\n', { mode: 0o755 });
  writeFileSync(join(dir, 'npm'), '#!/bin/sh\n[ "$1" = --silent ] || exit 1\necho report\n', {
    mode: 0o755,
  });
  const result = spawnSync('make', ['resolve', 'tickets.json'], {
    cwd: dir,
    env: { PATH: dir + ':' + clean.PATH },
    encoding: 'utf8',
  });
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout.trim()).toBe('report');
});
