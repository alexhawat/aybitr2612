import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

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
