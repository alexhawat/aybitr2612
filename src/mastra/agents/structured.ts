import { Agent } from '@mastra/core/agent';
import type { z } from 'zod';
import { CHAT_EFFORT, authMode, getLocalTransport, type LocalAgent } from './chat-config.js';

export type ChatAgent = Agent | LocalAgent;

const requestedModels = new WeakMap<Agent, string>();

function checkServedModel(expected: string | undefined, served: string | undefined) {
  if (!expected || served === undefined || served === expected) return;
  const suffix = served.slice(expected.length);
  if (!served.startsWith(expected) || !/^-(?:\d{8}|\d{4}-\d{2}-\d{2})$/.test(suffix))
    throw new Error('Unexpected chat model');
}

export function createChatAgent(options: {
  id: string;
  name: string;
  model: string;
  instructions: string;
}): ChatAgent {
  const [provider, id] = options.model.split('/');
  if (
    (provider !== 'openai' && provider !== 'anthropic') ||
    !id ||
    !/^[a-z0-9.-]+$/.test(id) ||
    options.model !== provider + '/' + id
  )
    throw new Error('Invalid chat model');
  if (authMode(provider) === 'subscription') {
    getLocalTransport(); // Throws unless a local entry point registered the transport.
    return { provider, id, instructions: options.instructions };
  }
  const agent = new Agent(options);
  requestedModels.set(agent, id);
  return agent;
}

/** One attempt. The caller owns transport retries and matcher repair. */
// eslint-disable-next-line max-params -- Keep the four-argument structured call compatible with existing smoke checks.
export async function generateStructured<T extends object>(
  agent: ChatAgent,
  input: unknown,
  schema: z.ZodObject,
  validator: z.ZodType<T>,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  if (!(agent instanceof Agent)) {
    const result = await getLocalTransport().respond(agent, input, schema, signal);
    checkServedModel(agent.id, result.modelId);
    return { output: validator.parse(result.object), modelId: result.modelId, usage: result.usage };
  }
  const result = await agent.generate(JSON.stringify(input), {
    structuredOutput: { schema, jsonPromptInjection: false, errorStrategy: 'strict' },
    maxSteps: 1,
    providerOptions: { openai: { reasoningEffort: CHAT_EFFORT }, anthropic: { effort: CHAT_EFFORT } },
    modelSettings: { maxRetries: 0 },
    abortSignal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(30_000)])
      : AbortSignal.timeout(30_000),
  });
  if (result.finishReason !== 'stop') throw new Error('Incomplete structured response');
  checkServedModel(requestedModels.get(agent), result.response?.modelId);
  return { output: validator.parse(result.object), modelId: result.response?.modelId, usage: result.usage };
}
