import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
export function installLocalSubscription(): void {
  setLocalTransport({ respond: localResponse });
}

export function uninstallLocalSubscription(): void {
  setLocalTransport(undefined);
}

function claudeToken() {
  return process.env.CLAUDE_CODE_OAUTH_TOKEN?.trim() || undefined;
}

// Only the official Claude CLI receives its subscription token. Never pass API keys.
function run(provider: Provider, args: string[], cwd: string, input = ''): Promise<string> {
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
      { cwd, env, timeout: 30_000, maxBuffer: 2 ** 20 },
      (err, stdout, stderr) => {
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

export async function checkLogin(provider: Provider) {
  if (provider === 'openai') {
    const status = await run(provider, ['login', 'status'], tmpdir());
    if (!/logged in using chatgpt/i.test(status)) throw new Error('Run codex login with ChatGPT');
  } else {
    verifyClaudeLogin(await run(provider, ['auth', 'status', '--json'], tmpdir()));
  }
}

type LocalResult = { object: unknown; modelId?: string; usage?: unknown };

async function askClaude(id: string, json: string, cwd: string, prompt: string): Promise<LocalResult> {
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
      prompt,
    ),
  );
  if (result.is_error || result.subtype !== 'success') throw new Error('Claude Code failed');
  const models = Object.keys(result.modelUsage ?? {});
  // The tool may report a dated ID such as <id>-20261001.
  if (!models.some((m) => m === id || m.startsWith(id + '-'))) throw new Error('Unconfirmed Claude model');
  return { object: result.structured_output, modelId: id, usage: result.usage };
}

async function askCodex(id: string, json: string, cwd: string, prompt: string): Promise<LocalResult> {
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
    prompt,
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
): Promise<LocalResult> {
  const { provider, id, instructions } = agent;
  await checkLogin(provider);
  const cwd = await mkdtemp(join(tmpdir(), 'aybi-'));
  try {
    const json = JSON.stringify(z.toJSONSchema(schema, { target: 'draft-7' }));
    const prompt = instructions + '\nInput data:\n' + JSON.stringify(input);
    return await (provider === 'anthropic' ? askClaude : askCodex)(id, json, cwd, prompt);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
