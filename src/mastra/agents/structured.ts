import type { Agent } from '@mastra/core/agent';
import type { z } from 'zod';

/** One attempt. The caller owns transport retries and matcher repair. */
export async function generateStructured<T extends object>(
  agent: Agent, input: unknown, schema: z.ZodObject, validator: z.ZodType<T>,
) {
  const result = await agent.generate(JSON.stringify(input), {
    structuredOutput: { schema, jsonPromptInjection: false, errorStrategy: 'strict' },
    maxSteps: 1,
    modelSettings: { maxRetries: 0 },
    abortSignal: AbortSignal.timeout(30_000),
  });
  if (result.finishReason !== 'stop') throw new Error('Incomplete structured response');
  return { output: validator.parse(result.object), modelId: result.response?.modelId, usage: result.usage };
}
