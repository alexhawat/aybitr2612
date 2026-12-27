import assert from 'node:assert/strict';
import { createMatcherAgent, requestMatch } from '../src/mastra/agents/matcher.js';
import { createJudgeAgent, requestJudgment } from '../src/mastra/agents/judge.js';

const article = {
  id: 'TEST-1',
  title: 'Worker disk full',
  category: 'Storage',
  symptoms: 'Worker cannot write a checkpoint because its disk is full.',
  root_cause: 'The worker disk ran out of free space.',
};
const ticket = { rawText: 'Checkpoint write failed because the worker disk is full.' };

const models = {
  openai: ['gpt-6-luna', 'gpt-6.3-astra'],
  anthropic: ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6'],
};

export const cases = (['openai', 'anthropic'] as const).flatMap((provider) =>
  models[provider].flatMap((id) => (['matcher', 'judge'] as const).map((role) => ({ id, role, provider }))),
);

export async function probeRole({ id, role, provider }: (typeof cases)[number]) {
  const model = provider + '/' + id;
  if (role === 'matcher') {
    const { output, modelId } = await requestMatch(createMatcherAgent(model), {
      articles: [article],
      ticket,
    });
    assert.equal(output.answer, article.id);
    const quote = output.candidates[0]!.evidence;
    assert.ok(quote.trim().length >= 12 && ticket.rawText.includes(quote));
    return modelId;
  } else {
    const { output, modelId } = await requestJudgment(createJudgeAgent(model), ticket, article);
    assert.equal(output.explains, true);
    return modelId;
  }
}

export async function checkRole(test: (typeof cases)[number]) {
  assert.equal(await probeRole(test), test.id);
}
