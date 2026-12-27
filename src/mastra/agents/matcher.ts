import type { MatcherAdvice } from '../../lib/verify.js';
import { type Article, makeMatcherOutputSchema, makeMatcherRequestSchema } from '../../lib/schemas.js';
import { matcherInstructionsFor } from '../../prompts/index.js';
import { generateStructured, createChatAgent, type ChatAgent } from './structured.js';

export const MATCHER_AGENT_ID = 'matcher';

export function createMatcherAgent(model: string): ChatAgent {
  return createChatAgent({
    id: MATCHER_AGENT_ID,
    name: 'Matcher',
    model,
    instructions: matcherInstructionsFor(model),
  });
}

export function requestMatch(
  agent: ChatAgent,
  input: {
    articles: readonly Pick<Article, 'id' | 'title' | 'category' | 'symptoms' | 'root_cause'>[];
    ticket: unknown;
    advice?: MatcherAdvice;
  },
  signal?: AbortSignal,
) {
  const articles = input.articles.map(({ id, title, category, symptoms, root_cause }) => ({
    id,
    title,
    category,
    symptoms,
    root_cause,
  }));
  const ids = articles.map(({ id }) => id);
  return generateStructured(
    agent,
    { articles, ticket: input.ticket, advice: input.advice },
    makeMatcherRequestSchema(ids),
    makeMatcherOutputSchema(ids),
    signal,
  );
}
