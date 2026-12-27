import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it, vi } from 'vitest';

it('runs both ChatGPT probes with no API fallback and labels missing served IDs', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'aybi-chatgpt-'));
  try {
    await writeFile(
      join(cwd, 'codex'),
      `#!${process.execPath}
      if (process.env.OPENAI_API_KEY || process.env.CLAUDE_CODE_OAUTH_TOKEN) process.exit(1);
      if (process.argv[2] === 'login') return console.error('Logged in using ChatGPT');
      if (!process.argv.includes('gpt-5.6-luna')) process.exit(1);
      const fs = require('node:fs');
      fs.readFileSync(0);
      const judge = JSON.parse(fs.readFileSync('schema.json')).properties.explains;
      const text = JSON.stringify(judge ? { explains: true, reason: 'Disk full.' } : {
        answer: 'TEST-1', summary: 'Disk full.', confidence: 1,
        candidates: [{ articleId: 'TEST-1', evidence: 'worker disk is full', reasoning: 'No space.' }]
      });
      console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text } }));
      console.log(JSON.stringify({ type: 'turn.completed', model: judge ? undefined : 'gpt-5.6-luna' }));
    `,
      { mode: 0o700 },
    );
    const result = spawnSync(
      process.execPath,
      ['--import', createRequire(import.meta.url).resolve('tsx'), resolve('scripts/chatgpt.ts'), 'smoke'],
      {
        cwd,
        env: {
          HOME: cwd,
          PATH: cwd,
          OPENAI_AUTH: 'api',
          OPENAI_API_KEY: 'unused',
          CLAUDE_CODE_OAUTH_TOKEN: 'unused',
        },
        encoding: 'utf8',
        timeout: 20000,
      },
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('matcher gpt-5.6-luna PASS');
    expect(result.stdout).toContain('judge gpt-5.6-luna Valid output, model unconfirmed');
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

it('pins the development batch to one worker and the two ChatGPT roles', async () => {
  const original = process.argv;
  const env = process.env;
  vi.doMock('../src/cli/eval.js', () => ({}));
  try {
    for (const [mode, flags] of [
      ['batch', ['--tiers', '3']],
      ['judge', ['--compare', 'judge']],
    ] as const) {
      vi.resetModules();
      process.env = { ...env, OPENAI_AUTH: 'api', ANTHROPIC_API_KEY: 'unused', OPENAI_API_KEY: 'unused' };
      process.argv = ['node', 'chatgpt.ts', mode, '--judge', 'always'];
      await import('../scripts/chatgpt.js');
      expect(process.argv.slice(2)).toEqual([
        '--local-subscription',
        ...flags,
        '--concurrency',
        '1',
        '--matcher-model',
        'openai/gpt-5.6-luna',
        '--judge-model',
        'openai/gpt-5.6-luna',
        '--judge',
        'always',
      ]);
      expect(process.env.OPENAI_AUTH).toBe('subscription');
      expect(process.env.OPENAI_API_KEY).toBe('');
      expect(process.env.ANTHROPIC_API_KEY).toBe('');
    }
  } finally {
    process.env = env;
    process.argv = original;
    vi.doUnmock('../src/cli/eval.js');
    vi.resetModules();
  }
});

it('reports Codex throttling without printing CLI diagnostics', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'aybi-throttle-'));
  try {
    await writeFile(
      join(cwd, 'codex'),
      `#!${process.execPath}
      if (process.argv[2] === 'login') return console.error('Logged in using ChatGPT');
      console.error('sensitive-fixture-text 429 Too Many Requests');
      process.exit(1);
    `,
      { mode: 0o700 },
    );
    const result = spawnSync(
      process.execPath,
      ['--import', createRequire(import.meta.url).resolve('tsx'), resolve('scripts/chatgpt.ts'), 'smoke'],
      {
        cwd,
        env: { HOME: cwd, PATH: cwd },
        encoding: 'utf8',
        timeout: 20000,
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('rate limited (429)');
    expect(result.stderr + result.stdout).not.toContain('sensitive-fixture-text');
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

it('paces consecutive Codex starts while counting time already spent on the earlier request', async () => {
  const { serialPacer } = await import('../src/cli/pacing.js');
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  try {
    const pace = serialPacer(16000);
    await pace();
    await vi.advanceTimersByTimeAsync(6000);
    const second = pace();
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(10000);
    await second;
    await vi.advanceTimersByTimeAsync(18000);
    await pace();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it('paces only the Codex role of each mixed arm, including after roles switch', async () => {
  const { paceRole } = await import('../src/cli/pacing.js');
  const gpt = 'openai/gpt-5.6-luna';
  const claude = 'anthropic/claude-sonnet-5-6';
  const pace = vi.fn().mockResolvedValue(undefined);
  for (const [matcherModel, judgeModel] of [
    [claude, gpt],
    [gpt, claude],
  ] as const) {
    pace.mockClear();
    const arm = { matcherModel, judgeModel };
    await paceRole('matcher', arm, pace);
    expect(pace).toHaveBeenCalledTimes(matcherModel === gpt ? 1 : 0);
    await paceRole('judge', arm, pace);
    expect(pace).toHaveBeenCalledTimes(1);
  }
});
