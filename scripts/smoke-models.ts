import { cases, checkRole } from './model-cases.js';
import { CHAT_EFFORT, authMode } from '../src/mastra/agents/chat-config.js';
import { checkLogin, installLocalSubscription } from '../src/local/subscription.js';

async function main() {
  const group = process.argv[2];
  const selected = cases.filter((c) => group === 'all' || group === c.provider);
  if (!selected.length) throw new Error('Choose openai, anthropic or all');
  for (const provider of new Set(selected.map((c) => c.provider))) {
    if (authMode(provider) === 'subscription') {
      // This script is a local entry point: it may load the subscription transport.
      installLocalSubscription();
      await checkLogin(provider);
    } else {
      const key = provider.toUpperCase() + '_API_KEY';
      if (!process.env[key]?.trim()) throw new Error('Export ' + key + ' before running live tests');
    }
  }
  for (const test of selected) {
    const label = [test.id, test.role, CHAT_EFFORT, authMode(test.provider)].join(' ');
    try {
      await checkRole(test);
      console.log('PASS', label);
    } catch (error) {
      console.error('FAIL', label, error instanceof Error ? error.name : 'unknown error');
      process.exitCode = 1;
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Preflight failed');
  process.exitCode = 1;
});
