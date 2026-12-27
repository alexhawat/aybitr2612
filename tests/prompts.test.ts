import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';

// Capture the instructions delivered to the shared agent factory without creating a provider.
vi.mock('../src/mastra/agents/structured.js', () => ({
  createChatAgent: (options: unknown) => options,
}));

it('preserves the exact instruction bytes used before extraction', async () => {
  const { matcherInstructions, judgeInstructions, classifierInstructions, noneCriterion } =
    await import('../src/prompts/index.js');
  const digest = (text: string) => createHash('sha256').update(text).digest('hex');
  expect(digest(matcherInstructions)).toBe(
    '71bc5e0250ad71bbe30fb15f23c8a685f40aed32cf885d9b8a470ad377ed276e',
  );
  expect(digest(judgeInstructions)).toBe('d1277b62ea4ed29a0278352869a052b9f1546662f4a86f284ef451e113006ef7');
  expect(digest(classifierInstructions)).toBe(
    '4480aadd63d5bb0ace41bc5690ead367a47321e1977bd5c8d763f84ce0da5692',
  );
  expect(digest(noneCriterion)).toBe('bb917a5029907f52b34b766303729ee97e7b89f91132c18e32d968cd85821ae2');
});

it('uses each JSON file in its own role and joins lines without trailing newlines', async () => {
  vi.resetModules();
  vi.doMock('../src/prompts/matcher.json', () => ({ default: { instructions: ['m1', 'm2'] } }));
  vi.doMock('../src/prompts/judge.json', () => ({ default: { instructions: ['j1', 'j2'] } }));
  vi.doMock('../src/prompts/classifier.json', () => ({
    default: { instructions: ['c1', 'c2'], noneCriterion: 'escape' },
  }));
  try {
    const { createMatcherAgent } = await import('../src/mastra/agents/matcher.js');
    const { createJudgeAgent } = await import('../src/mastra/agents/judge.js');
    const { buildArticleQuestion } = await import('../src/mastra/classifiers/article-classifier.js');
    expect(createMatcherAgent('test/model')).toMatchObject({ instructions: 'm1\nm2' });
    expect(createJudgeAgent('test/model')).toMatchObject({ instructions: 'j1\nj2' });
    expect(buildArticleQuestion([])).toMatchObject({ instructions: 'c1\nc2', criteria: { none: 'escape' } });
  } finally {
    vi.doUnmock('../src/prompts/matcher.json');
    vi.doUnmock('../src/prompts/judge.json');
    vi.doUnmock('../src/prompts/classifier.json');
    vi.resetModules();
  }
});

it('routes only the qualified Haiku matcher to the cause-check experiment and fingerprints its exact text', async () => {
  const { createMatcherAgent } = await import('../src/mastra/agents/matcher.js');
  const { createJudgeAgent } = await import('../src/mastra/agents/judge.js');
  const { promptVersions } = await import('../src/prompts/versions.js');
  const { matcherInstructions, judgeInstructions } = await import('../src/prompts/index.js');
  const haiku = 'anthropic/claude-haiku-5-5';
  const expected = '6f5eb06765d93a535dfe1d22af4b747d2bf46a445f5d006aad3187230a95b0f8';
  const actual = createMatcherAgent(haiku) as unknown as { instructions: string };
  expect(createHash('sha256').update(actual.instructions).digest('hex')).toBe(expected);
  expect(promptVersions(haiku)).toEqual({ ...promptVersions(null), matcher: expected });
  expect(createJudgeAgent(haiku)).toMatchObject({ instructions: judgeInstructions });
  for (const model of [
    'anthropic/claude-sonnet-5-6',
    'anthropic/claude-opus-5-6',
    'openai/gpt-6-luna',
    'openai/gpt-6.3-astra',
  ]) {
    expect(createMatcherAgent(model)).toMatchObject({ instructions: matcherInstructions });
    expect(promptVersions(model)).toEqual(promptVersions(null));
  }
});
