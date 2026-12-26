import assert from 'node:assert/strict';
import { createMatcherAgent, requestMatch } from '../src/mastra/agents/matcher.js';
import { createJudgeAgent, requestJudgment } from '../src/mastra/agents/judge.js';

const article = {
  id: 'TEST-1', title: 'Worker disk full', category: 'Storage',
  symptoms: 'Worker cannot write a checkpoint because its disk is full.',
  root_cause: 'The worker disk ran out of free space.',
};
const ticket = { rawText: 'Checkpoint write failed because the worker disk is full.' };

export const cases = ['claude-sonnet-5-6', 'claude-opus-5-6'].flatMap(id =>
  (['matcher', 'judge'] as const).map(role => ({ id, role })),
);

export async function checkRole({ id, role }: typeof cases[number]) {
  const model = 'anthropic/' + id;
  if (role === 'matcher') {
    const { output, modelId } = await requestMatch(createMatcherAgent(model), { articles: [article], ticket });
    assert.equal(modelId, id);
    assert.equal(output.answer, article.id);
    const quote = output.candidates[0]!.evidence;
    assert.ok(quote.trim().length >= 12 && ticket.rawText.includes(quote));
  } else {
    const { output, modelId } = await requestJudgment(createJudgeAgent(model), ticket, article);
    assert.equal(modelId, id);
    assert.equal(output.explains, true);
  }
}
