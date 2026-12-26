import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';

export const CHAT_EFFORT = 'low' as const;
export type Provider = 'openai' | 'anthropic';
export type LocalAgent = { provider: Provider; id: string; instructions: string };

export function authMode(provider: Provider) {
  const name = provider.toUpperCase() + '_AUTH';
  const mode = process.env[name]?.trim() || 'api';
  if (mode !== 'api' && mode !== 'subscription') throw new Error(`Invalid ${name}`);
  return mode;
}

// Only the official CLI accesses the user's login. Never pass API credentials to it.
function run(provider: Provider, args: string[], cwd: string, input = ''): Promise<string> {
  const env = Object.fromEntries(['PATH', 'HOME', 'USER', 'TMPDIR', 'CODEX_HOME', 'CLAUDE_CONFIG_DIR']
    .map(key => [key, process.env[key]]));
  const command = provider === 'openai' ? 'codex' : 'claude';
  return new Promise((resolve, reject) => {
    const child = execFile(command, args, { cwd, env, timeout: 30_000, maxBuffer: 2 ** 20 },
      (err, stdout, stderr) => {
        if (err) return reject(new Error(`${command} failed. Check installation, login and model access.`));
        resolve(args[0] === 'login' ? stdout + stderr : stdout);
      });
    child.stdin?.on('error', () => reject(new Error('CLI input failed')));
    child.stdin?.end(input);
  });
}

export async function checkLogin(provider: Provider) {
  if (provider === 'openai') {
    const status = await run(provider, ['login', 'status'], tmpdir());
    if (!/logged in using chatgpt/i.test(status)) throw new Error('Run codex login with ChatGPT');
  } else {
    const raw = await run(provider, ['auth', 'status'], tmpdir());
    let status;
    try {
      status = JSON.parse(raw);
    } catch {
      throw new Error('Unable to verify Claude Code login');
    }
    if (!status.loggedIn || status.authMethod !== 'claude.ai') throw new Error('Run claude auth login with Claude.ai');
  }
}

export async function localResponse(agent: LocalAgent, input: unknown, schema: z.ZodObject) {
  const { provider, id, instructions } = agent;
  await checkLogin(provider);
  const cwd = await mkdtemp(join(tmpdir(), 'aybi-'));
  try {
    const json = JSON.stringify(z.toJSONSchema(schema, { target: 'draft-7' }));
    const prompt = instructions + '\nInput data:\n' + JSON.stringify(input);
    if (provider === 'anthropic') {
      const result = JSON.parse(await run(provider, [
        '-p', '--effort', CHAT_EFFORT, '--safe-mode', '--no-session-persistence', '--tools', '', '--disable-slash-commands',
        '--model', id, '--output-format', 'json', '--json-schema', json,
      ], cwd, prompt));
      if (result.is_error || result.subtype !== 'success') throw new Error('Claude Code failed');
      const models = Object.keys(result.modelUsage ?? {});
      if (!models.includes(id)) throw new Error('Unconfirmed Claude model');
      return { object: result.structured_output, modelId: id, usage: result.usage };
    }
    await writeFile(join(cwd, 'schema.json'), json, { mode: 0o600 });
    const output = await run(provider, [
      'exec', '--ephemeral', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check',
      '--sandbox', 'read-only', '--disable', 'shell_tool', '--disable', 'unified_exec',
      '--disable', 'plugins', '--disable', 'multi_agent', '-c', 'web_search="disabled"',
      '-c', `model_reasoning_effort="${CHAT_EFFORT}"`, '-c', 'forced_login_method="chatgpt"',
      '--model', id, '--output-schema', 'schema.json', '--json', '-',
    ], cwd, prompt);
    const events = output.trim().split('\n').map(line => JSON.parse(line));
    const last = events.at(-1);
    const messages = events.filter(e => e.type === 'item.completed' && e.item?.type === 'agent_message');
    if (last?.type !== 'turn.completed' || messages.length !== 1) throw new Error('Incomplete Codex response');
    const modelId = last.model ?? events.find(e => e.type === 'thread.started')?.model;
    if (modelId && modelId !== id) throw new Error('Unexpected Codex model');
    return { object: JSON.parse(messages[0].item.text), modelId, usage: last.usage };
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
