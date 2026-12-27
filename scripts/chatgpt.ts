import { CODEX_MODEL } from '../src/local/diagnostics.js';
import { installLocalSubscription } from '../src/local/subscription.js';
import { probeRole } from './model-cases.js';

// Pin both roles even on machines also configured for Claude. Block .env API defaults.
process.env.OPENAI_AUTH = 'subscription';
process.env.ANTHROPIC_AUTH = 'api';
for (const key of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'TYPESAFE_AI_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN'])
  process.env[key] = '';

async function smoke() {
  installLocalSubscription();
  const id = CODEX_MODEL.split('/')[1]!;
  for (const role of ['matcher', 'judge'] as const) {
    try {
      const served = await probeRole({ provider: 'openai', id, role });
      console.log(
        role,
        id,
        served === id ? 'PASS' : 'Valid output, model unconfirmed. Exclude from rankings.',
      );
    } catch {
      console.error(role, id, 'FAILED. Check codex login status, model access and structured output.');
      process.exitCode = 1;
    }
  }
}

if (process.argv[2] === 'smoke') await smoke();
else if (process.argv[2] === 'judge' || process.argv[2] === 'batch') {
  const plan = process.argv[2] === 'judge' ? ['--compare', 'judge'] : ['--tiers', '3'];
  process.argv = [
    ...process.argv.slice(0, 2),
    '--local-subscription',
    ...plan,
    '--concurrency',
    '1',
    '--matcher-model',
    CODEX_MODEL,
    '--judge-model',
    CODEX_MODEL,
    ...process.argv.slice(3),
  ];
  await import('../src/cli/eval.js');
} else throw new Error('Choose smoke, batch or judge');
