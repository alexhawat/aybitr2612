import { JudgeRequestSchema, JudgeResponseSchema } from '../../lib/schemas.js';
import { judgeInstructions } from '../../prompts/index.js';
import { generateStructured, createChatAgent, type ChatAgent } from './structured.js';

export const JUDGE_AGENT_ID = 'judge';

export function createJudgeAgent(model: string): ChatAgent {
  return createChatAgent({
    id: JUDGE_AGENT_ID,
    name: 'Judge',
    model,
    instructions: judgeInstructions,
  });
}

export function requestJudgment(
  agent: ChatAgent,
  ticket: unknown,
  {
    symptoms,
    root_cause,
  }: {
    symptoms: string;
    root_cause: string;
  },
  signal?: AbortSignal,
) {
  return generateStructured(
    agent,
    { ticket, symptoms, root_cause },
    JudgeRequestSchema,
    JudgeResponseSchema,
    signal,
  );
}
