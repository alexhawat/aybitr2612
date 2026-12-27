import { Agent } from '@mastra/core/agent';
import type { z } from 'zod';
import { CHAT_EFFORT, authMode, getLocalTransport, type LocalAgent } from './chat-config.js';

export type ChatAgent = Agent | LocalAgent;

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
  return new Agent(options);
}

/** One attempt. The caller owns transport retries and matcher repair. */
export async function generateStructured<T extends object>(
  agent: ChatAgent,
  input: unknown,
  schema: z.ZodObject,
  validator: z.ZodType<T>,
) {
  if (!(agent instanceof Agent)) {
    const result = await getLocalTransport().respond(agent, input, schema);
    return { output: validator.parse(result.object), modelId: result.modelId, usage: result.usage };
  }
  const result = await agent.generate(JSON.stringify(input), {
    structuredOutput: { schema, jsonPromptInjection: false, errorStrategy: 'strict' },
    maxSteps: 1,
    providerOptions: { openai: { reasoningEffort: CHAT_EFFORT }, anthropic: { effort: CHAT_EFFORT } },
    modelSettings: { maxRetries: 0 },
    abortSignal: AbortSignal.timeout(30_000),
  });
  if (result.finishReason !== 'stop') throw new Error('Incomplete structured response');
  return { output: validator.parse(result.object), modelId: result.response?.modelId, usage: result.usage };
}
