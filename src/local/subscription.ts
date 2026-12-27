import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunConfig } from '../lib/config.js';
import { diagnosticInterval, pacedResponse } from './diagnostics.js';
import { z } from 'zod';
import {
  CHAT_EFFORT,
  setLocalTransport,
  type LocalAgent,
  type Provider,
} from '../mastra/agents/chat-config.js';

/**
 * LOCAL TESTING ONLY. Reaches a chat model through the operator's own signed-in
 * Codex or Claude Code command-line tool instead of an API key.
 *
 * This path does not use Mastra and is not part of the resolver. It exists so
 * the matcher and judge prompts can be tried locally without API credit. The
 * resolver never imports this file; a local entry point must call
 * installLocalSubscription() first. Deleting src/local/ leaves the resolver
 * working unchanged.
 */
export function installLocalSubscription(config?: RunConfig) {
  const interval = config ? diagnosticInterval(config) : 0;
  setLocalTransport({ respond: pacedResponse(localResponse, interval) });
  return interval;
}

export function uninstallLocalSubscription(): void {
  setLocalTransport(undefined);
}

function claudeToken() {
  return process.env.CLAUDE_CODE_OAUTH_TOKEN?.trim() || undefined;
}

// Only the official Claude CLI receives its subscription token. Never pass API keys.
function run(
  provider: Provider,
  args: string[],
  cwd: string,
  { input = '', signal }: { input?: string; signal?: AbortSignal } = {},
): Promise<string> {
  signal?.throwIfAborted();
  const env = Object.fromEntries(
    ['PATH', 'HOME', 'USER', 'TMPDIR', 'CODEX_HOME', 'CLAUDE_CONFIG_DIR'].map((key) => [
      key,
      process.env[key],
    ]),
  );
  const token = provider === 'anthropic' ? claudeToken() : undefined;
  if (token) env.CLAUDE_CODE_OAUTH_TOKEN = token;
  const command = provider === 'openai' ? 'codex' : 'claude';
  return new Promise((resolve, reject) => {
    const child = execFile(
      command,
      args,
      { cwd, env, signal, timeout: 30_000, maxBuffer: 2 ** 20 },
      (err, stdout, stderr) => {
        if (err && command === 'codex' && /429 Too Many Requests/i.test(stdout + stderr)) {
          console.error('Codex subscription rate limited (429). Pause before another batch.');
          return reject(new Error('Codex rate limited'));
        }
        if (err) return reject(new Error(`${command} failed. Check installation, login and model access.`));
        resolve(args[0] === 'login' ? stdout + stderr : stdout);
      },
    );
    child.stdin?.on('error', () => reject(new Error('CLI input failed')));
    child.stdin?.end(input);
  });
}

function verifyClaudeLogin(raw: string) {
  let status;
  try {
    status = JSON.parse(raw);
  } catch {
    throw new Error('Unable to verify Claude Code login');
  }
  const expected = claudeToken() ? 'oauth_token' : 'claude.ai';
  if (
    status?.loggedIn !== true ||
    status.authMethod !== expected ||
    (status.apiProvider !== undefined && status.apiProvider !== 'firstParty')
  )
    throw new Error('Check Claude Code subscription login or setup token');
}

export async function checkLogin(provider: Provider, signal?: AbortSignal) {
  if (provider === 'openai') {
    const status = await run(provider, ['login', 'status'], tmpdir(), { signal });
    if (!/logged in using chatgpt/i.test(status)) throw new Error('Run codex login with ChatGPT');
  } else {
    verifyClaudeLogin(await run(provider, ['auth', 'status', '--json'], tmpdir(), { signal }));
  }
}

type LocalResult = { object: unknown; modelId?: string; usage?: unknown };

type Request = { id: string; json: string; cwd: string; prompt: string; signal?: AbortSignal };

async function askClaude({ id, json, cwd, prompt, signal }: Request): Promise<LocalResult> {
  const result = JSON.parse(
    await run(
      'anthropic',
      [
        '-p',
        '--effort',
        CHAT_EFFORT,
        '--safe-mode',
        '--no-session-persistence',
        '--tools',
        '',
        '--disable-slash-commands',
        '--model',
        id,
        '--output-format',
        'json',
        '--json-schema',
        json,
      ],
      cwd,
      { input: prompt, signal },
    ),
  );
  if (result.is_error || result.subtype !== 'success') throw new Error('Claude Code failed');
  const models = Object.keys(result.modelUsage ?? {});
  // The tool may report a dated ID such as <id>-20261001.
  if (!models.some((m) => m === id || m.startsWith(id + '-'))) throw new Error('Unconfirmed Claude model');
  return { object: result.structured_output, modelId: id, usage: result.usage };
}

async function askCodex({ id, json, cwd, prompt, signal }: Request): Promise<LocalResult> {
  await writeFile(join(cwd, 'schema.json'), json, { mode: 0o600 });
  const output = await run(
    'openai',
    [
      'exec',
      '--ephemeral',
      '--ignore-user-config',
      '--ignore-rules',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      '--disable',
      'shell_tool',
      '--disable',
      'unified_exec',
      '--disable',
      'plugins',
      '--disable',
      'multi_agent',
      '-c',
      'web_search="disabled"',
      '-c',
      `model_reasoning_effort="${CHAT_EFFORT}"`,
      '-c',
      'forced_login_method="chatgpt"',
      '--model',
      id,
      '--output-schema',
      'schema.json',
      '--json',
      '-',
    ],
    cwd,
    { input: prompt, signal },
  );
  const events = output
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  const last = events.at(-1);
  const messages = events.filter((e) => e.type === 'item.completed' && e.item?.type === 'agent_message');
  if (last?.type !== 'turn.completed' || messages.length !== 1) throw new Error('Incomplete Codex response');
  const modelId = last.model ?? events.find((e) => e.type === 'thread.started')?.model;
  if (modelId && modelId !== id) throw new Error('Unexpected Codex model');
  return { object: JSON.parse(messages[0].item.text), modelId, usage: last.usage };
}

export async function localResponse(
  agent: LocalAgent,
  input: unknown,
  schema: z.ZodObject,
  signal?: AbortSignal,
): Promise<LocalResult> {
  const { provider, id, instructions } = agent;
  await checkLogin(provider, signal);
  const cwd = await mkdtemp(join(tmpdir(), 'aybi-'));
  try {
    const json = JSON.stringify(z.toJSONSchema(schema, { target: 'draft-7' }));
    const prompt = instructions + '\nInput data:\n' + JSON.stringify(input);
    return await (provider === 'anthropic' ? askClaude : askCodex)({ id, json, cwd, prompt, signal });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
