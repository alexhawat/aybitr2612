import { expect, it } from 'vitest';
import { ClassifierOutcomeSchema } from '../src/lib/schemas.js';
import { decideFromClassifier as decide } from '../src/lib/policy.js';

const decideFromClassifier = decide as unknown as (...args: unknown[]) => unknown;
const base = { provider: 'openai' as const, modelId: 'gpt-6-luna', choice: 'A', options: ['A', 'none'] };
const scores = { ...base, probabilities: { A: 0.75, none: 0.25 } };
const thresholds = { minProbability: 0.75, minGap: 0.5 };

it.fails(
  'rejects invalid scores, unknown choices and non-native providers without changing votes [green after W3]',
  () => {
    const votes = Object.freeze(['B']);
    for (const answer of [
      { ...base, choice: 'unlisted' },
      { ...scores, provider: 'chat' },
      { ...scores, choice: 'none' },
      ...[
        null,
        [],
        { A: 1 },
        { A: 0.7, none: 0.3, B: 0 },
        { A: 0.5, none: 0.5 },
        { A: 0.9, none: 0.2 },
        { A: '1', none: 0 },
        { A: NaN, none: 0 },
        { A: Infinity, none: 0 },
        { A: 1.1, none: -0.1 },
        { A: 0.9, none: 0.100002 },
      ].map((probabilities) => ({ ...base, probabilities })),
    ]) {
      const row = ClassifierOutcomeSchema.parse(decideFromClassifier(answer, votes, thresholds));
      expect(row.kind).toBe('error');
      expect(votes).toEqual(['B']);
    }
  },
);

it.fails('keeps only the returned choice when either provider supplies no scores [green after W3]', () => {
  for (const provider of ['openai', 'typesafe'] as const) {
    const result = decideFromClassifier({ ...base, provider }, [], thresholds);
    expect(result).toMatchObject({ kind: 'hint', provider, top: [{ articleId: 'A', probability: null }] });
  }
});

it.fails(
  'includes none in both first and second place and uses inclusive thresholds [green after W3]',
  () => {
    const decision = decideFromClassifier(scores, [], thresholds);
    expect(ClassifierOutcomeSchema.parse(decision)).toMatchObject({
      kind: 'decided',
      articleId: 'A',
      top: [
        { articleId: 'A', probability: 0.75 },
        { articleId: 'none', probability: 0.25 },
      ],
    });
    for (const t of [
      { ...thresholds, minGap: 0.5001 },
      { ...thresholds, minProbability: 0.7501 },
    ]) {
      expect(decideFromClassifier(scores, [], t)).toMatchObject({ kind: 'hint' });
    }
    expect(
      decideFromClassifier({ ...base, choice: 'none', probabilities: { none: 0.9, A: 0.1 } }, [], thresholds),
    ).toMatchObject({ kind: 'hint', top: [{ articleId: 'none' }, { articleId: 'A' }] });
  },
);

it.fails(
  'orders lower ties by offered order, retains three and tolerates small rounding errors [green after W3]',
  () => {
    const answer = {
      ...base,
      options: ['A', 'C', 'B', 'none'],
      probabilities: { B: 0.05, none: 0.05, A: 0.8500005, C: 0.05 },
    };
    expect(decideFromClassifier(answer, [], thresholds)).toMatchObject({
      kind: 'decided',
      top: [{ articleId: 'A' }, { articleId: 'C' }, { articleId: 'B' }],
    });
  },
);

it.fails('requires agreement from every rule vote still present in the KB [green after W3]', () => {
  const answer = { ...scores, options: ['A', 'B', 'none'], probabilities: { A: 0.75, none: 0.25, B: 0 } };
  for (const votes of [[], ['A'], ['missing'], ['A', 'missing']]) {
    expect(decideFromClassifier(answer, votes, thresholds)).toMatchObject({ kind: 'decided' });
  }
  for (const votes of [['B'], ['A', 'B']]) {
    expect(decideFromClassifier(answer, votes, thresholds)).toMatchObject({ kind: 'hint' });
  }
});
