import { setTimeout as pause } from 'node:timers/promises';
import type { RunConfig } from '../lib/config.js';
import type { LocalTransport } from '../mastra/agents/chat-config.js';

export const CODEX_MODEL = 'openai/gpt-5.6-luna';
export const developmentModels = [CODEX_MODEL];

// Back-to-back Codex CLI calls hit 429s. Share one clock across all serial arms.
export function diagnosticInterval(config: RunConfig) {
  const models = [...config.matcherModels, ...config.judgeModels];
  return config.concurrency === 1 && models.includes(CODEX_MODEL) ? 16_000 : 0;
}

type Respond = LocalTransport['respond'];

export function pacedResponse(respond: Respond, intervalMs: number): Respond {
  let next = 0;
  return async (agent, input, schema, signal) => {
    if (intervalMs && agent.provider + '/' + agent.id === CODEX_MODEL) {
      const delay = next - performance.now();
      if (delay > 0) await pause(delay, undefined, { signal });
      signal?.throwIfAborted();
      next = performance.now() + intervalMs;
    }
    return respond(agent, input, schema, signal);
  };
}
