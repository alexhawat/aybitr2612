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

it('pins only the matcher and worker count and forwards a distinct judge', async () => {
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
      process.argv = ['node', 'chatgpt.ts', mode, '--judge', 'always', '--judge-model', 'openai/gpt-6-luna'];
      await import('../scripts/chatgpt.js');
      expect(process.argv.slice(2)).toEqual([
        '--local-subscription',
        ...flags,
        '--concurrency',
        '1',
        '--matcher-model',
        'openai/gpt-5.6-luna',
        '--judge',
        'always',
        '--judge-model',
        'openai/gpt-6-luna',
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

it('limits the diagnostic model to explicit development subscription evaluations', async () => {
  const { parseEvaluation } = await import('../src/cli/preflight.js');
  const { parseEvalArgs, parseResolveArgs } = await import('../src/lib/config.js');
  const { CODEX_MODEL, diagnosticInterval } = await import('../src/local/diagnostics.js');
  const env = { OPENAI_AUTH: 'subscription' };
  const flags = ['--tiers', '3', '--matcher-model', CODEX_MODEL, '--concurrency', '1'];
  const local = [...flags, '--local-subscription'];
  await expect(parseEvaluation(flags, env)).rejects.toThrow();
  await expect(parseEvaluation(local, { OPENAI_API_KEY: 'unused' })).rejects.toThrow();
  expect(() => parseEvalArgs(local, env)).toThrow();
  expect(() => parseResolveArgs(['tickets.json', ...local], env)).toThrow();
  for (const set of ['challenge', 'heldout', 'all'])
    await expect(parseEvaluation([...local, '--set', set], env)).rejects.toThrow();
  await expect(
    parseEvaluation(
      ['--tune', '--judge', 'auto', '--local-subscription', '--matcher-model', CODEX_MODEL],
      env,
    ),
  ).rejects.toThrow();
  await expect(
    parseEvaluation([...local, '--judge', 'always', '--judge-model', CODEX_MODEL], env),
  ).rejects.toThrow(/different models/);
  const config = await parseEvaluation(
    [...local, '--judge', 'always', '--judge-model', 'openai/gpt-6-luna'],
    env,
  );
  expect(config).toMatchObject({ matcherModel: CODEX_MODEL, judgeModel: 'openai/gpt-6-luna', tiers: [3] });
  expect(diagnosticInterval(config)).toBe(16000);
  expect(diagnosticInterval({ ...config, concurrency: 2 })).toBe(0);
});

it('shares a serial clock across Codex roles, skips Claude and cancels pending calls', async () => {
  const { pacedResponse } = await import('../src/local/diagnostics.js');
  const { z } = await import('zod');
  const schema = z.object({});
  const matcher = { provider: 'openai', id: 'gpt-5.6-luna', instructions: 'match' } as const;
  const judge = { ...matcher, instructions: 'judge' };
  const respond = vi.fn().mockResolvedValue({ object: {} });
  const send = pacedResponse(respond, 16000);
  // Control the elapsed time but keep the native abortable Node timer real.
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  try {
    await send(matcher, {}, schema);
    clock.mockReturnValue(6000);
    await send({ provider: 'anthropic', id: 'claude-sonnet-5-6', instructions: 'judge' }, {}, schema);
    const abort = new AbortController();
    const pending = send(judge, {}, schema, abort.signal);
    abort.abort();
    await expect(pending).rejects.toThrow();
    expect(respond).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(16000);
    await send(judge, {}, schema);
    expect(respond).toHaveBeenCalledTimes(3);
  } finally {
    clock.mockRestore();
  }
});
