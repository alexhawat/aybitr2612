import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cases, checkRole } from '../scripts/model-cases.js';
import { createJudgeAgent, requestJudgment } from '../src/mastra/agents/judge.js';
import {
  checkLogin,
  installLocalSubscription,
  uninstallLocalSubscription,
} from '../src/local/subscription.js';

let bin: string;
beforeEach(async () => {
  bin = await mkdtemp(join(tmpdir(), 'aybi-test-'));
  vi.stubEnv('PATH', bin);
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', undefined);
  vi.stubEnv('OPENAI_AUTH', 'subscription');
  vi.stubEnv('ANTHROPIC_AUTH', 'subscription');
  vi.stubEnv('OPENAI_API_KEY', 'do-not-use');
  vi.stubEnv('ANTHROPIC_API_KEY', 'do-not-use');
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      throw new Error('Unexpected API call');
    }),
  );
  installLocalSubscription();
});

afterEach(async () => {
  uninstallLocalSubscription();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(bin, { recursive: true, force: true });
});

async function install(name: string, source: string) {
  const file = join(bin, name);
  await writeFile(file, '#!' + process.execPath + '\n' + source);
  await chmod(file, 0o700);
}

it.each(cases)('uses local login and native schema for $id $role', async (test) => {
  const openai = test.provider === 'openai';
  await install(
    openai ? 'codex' : 'claude',
    `
    if (process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY) process.exit(1);
    const args = process.argv.slice(2);
    if (args[0] === 'auth') return console.log('{"loggedIn":true,"authMethod":"claude.ai"}');
    if (args[0] === 'login') return console.error('Logged in using ChatGPT');
    const fs = require('node:fs');
    const arg = name => args[args.indexOf(name) + 1];
    const id = arg('--model');
    if (args[0] === 'exec' ? !args.includes('model_reasoning_effort="low"') : arg('--effort') !== 'low') process.exit(1);
    const schema = JSON.parse(args[0] === 'exec' ? fs.readFileSync(arg('--output-schema')) : arg('--json-schema'));
    const prompt = fs.readFileSync(0, 'utf8');
    if (!prompt.includes('worker disk is full')) process.exit(1);
    const object = schema.properties.explains ? { explains: true, reason: 'Disk full.' } : {
      answer: 'TEST-1', summary: 'Disk full.', confidence: 1,
      candidates: [{ articleId: 'TEST-1', evidence: 'worker disk is full', reasoning: 'No space.' }]
    };
    if (args[0] === 'exec') {
      console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify(object) } }));
      console.log(JSON.stringify({ type: 'turn.completed', model: id }));
    } else console.log(JSON.stringify({ subtype: 'success', structured_output: object, modelUsage: { [id]: {} } }));
  `,
  );
  await checkRole(test);
  expect(fetch).not.toHaveBeenCalled();
});

const judge = () =>
  requestJudgment(createJudgeAgent('openai/gpt-6-luna'), {}, { symptoms: 's', root_cause: 'r' });

it('rejects API login without a billing fallback', async () => {
  await install('codex', "console.error('Logged in using an API key')");
  await expect(judge()).rejects.toThrow('ChatGPT');
  expect(fetch).not.toHaveBeenCalled();
});

it('rejects a different served model', async () => {
  await install(
    'codex',
    `
    if (process.argv[2] === 'login') return console.error('Logged in using ChatGPT');
    console.log('{"type":"item.completed","item":{"type":"agent_message","text":"{}"}}');
    console.log('{"type":"turn.completed","model":"different"}');
  `,
  );
  await expect(judge()).rejects.toThrow('Unexpected Codex model');
});

it('keeps unconfirmed Codex replies out of live qualification', async () => {
  await install(
    'codex',
    `
    if (process.argv[2] === 'login') return console.error('Logged in using ChatGPT');
    const text = JSON.stringify({ explains: true, reason: 'Disk full.' });
    console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text } }));
    console.log('{"type":"turn.completed"}');
  `,
  );
  expect((await judge()).modelId).toBeUndefined();
  await expect(checkRole({ provider: 'openai', role: 'judge', id: 'gpt-6-luna' })).rejects.toThrow(
    /strictly equal/,
  );
});

it('selects authentication independently for each provider', async () => {
  vi.stubEnv('ANTHROPIC_AUTH', 'api');
  expect(createJudgeAgent('anthropic/claude-opus-5-6')).toHaveProperty('generate');
  expect(createJudgeAgent('openai/gpt-6-luna')).toMatchObject({ provider: 'openai' });
  vi.stubEnv('OPENAI_AUTH', 'automatic');
  expect(() => createJudgeAgent('openai/gpt-6-luna')).toThrow('Invalid OPENAI_AUTH');
});

it('refuses subscription mode unless a local entry point loaded it', () => {
  uninstallLocalSubscription();
  expect(() => createJudgeAgent('openai/gpt-6-luna')).toThrow('local testing only');
  // The API path never needs the local transport.
  vi.stubEnv('OPENAI_AUTH', 'api');
  expect(createJudgeAgent('openai/gpt-6-luna')).toHaveProperty('generate');
});

it('accepts a dated model ID reported by Claude Code', async () => {
  await install(
    'claude',
    `
    const args = process.argv.slice(2);
    if (args[0] === 'auth') return console.log('{"loggedIn":true,"authMethod":"claude.ai"}');
    const id = args[args.indexOf('--model') + 1];
    console.log(JSON.stringify({ subtype: 'success',
      structured_output: { explains: true, reason: 'Disk full.' }, modelUsage: { [id + '-20261001']: {} } }));
  `,
  );
  const result = await requestJudgment(
    createJudgeAgent('anthropic/claude-haiku-5-5'),
    {},
    { symptoms: 's', root_cause: 'r' },
  );
  expect(result.output.explains).toBe(true);
});

it('passes an explicit OAuth token only to Claude login and inference via the environment', async () => {
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', '  test-oauth-secret  ');
  vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'do-not-use');
  await install(
    'claude',
    `
    const token = process.env.CLAUDE_CODE_OAUTH_TOKEN;
    if (token !== 'test-oauth-secret' || process.argv.join(' ').includes(token)) process.exit(1);
    if (process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) process.exit(1);
    if (process.argv[2] === 'auth') return console.log('{"loggedIn":true,"authMethod":"oauth_token","apiProvider":"firstParty"}');
    if (require('node:fs').readFileSync(0,'utf8').includes(token)) process.exit(1);
    console.log(JSON.stringify({ subtype:'success', structured_output: { explains:true,reason:'Disk full.' },
      modelUsage:{'claude-sonnet-5-6':{}} }));
  `,
  );
  await checkRole({ provider: 'anthropic', id: 'claude-sonnet-5-6', role: 'judge' });
  await install(
    'codex',
    `
    if (process.env.CLAUDE_CODE_OAUTH_TOKEN) process.exit(1);
    console.error('Logged in using ChatGPT');
  `,
  );
  await checkLogin('openai');
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  [undefined, 'oauth_token', true, 'firstParty'],
  ['test-oauth-secret', 'claude.ai', true, 'firstParty'],
  ['test-oauth-secret', 'oauth_token', false, 'firstParty'],
  ['test-oauth-secret', 'oauth_token', true, 'bedrock'],
  ['test-oauth-secret', 'api_key', true, 'firstParty'],
] as const)(
  'rejects mismatched Claude authentication %#',
  async (token, authMethod, loggedIn, apiProvider) => {
    vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', token);
    await install(
      'claude',
      'console.log(' + JSON.stringify(JSON.stringify({ authMethod, loggedIn, apiProvider })) + ')',
    );
    await expect(checkLogin('anthropic')).rejects.toThrow(/Claude/);
    expect(fetch).not.toHaveBeenCalled();
  },
);
