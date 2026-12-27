import { lookupThresholds } from '../src/lib/thresholds.js';
import { describe, expect, it } from 'vitest';
import { ThresholdsFileSchema } from '../src/lib/schemas.js';
import defaults from '../eval/thresholds.json';

const matcher = { stage: 'matcher', provider: 'openai', modelId: 'a', values: { minConfidence: 0.6 } };
const classifier = {
  stage: 'classifier',
  provider: 'openai',
  modelId: 'a',
  values: { minProbability: 0.7, minGap: 0.2 },
};
const file = (overrides: unknown[]) => ({ default: defaults.default, overrides });

describe('thresholds', () => {
  it('looks up each stage, provider and model', () => {
    const config = ThresholdsFileSchema.parse(
      file([matcher, classifier, { ...matcher, modelId: 'b', values: { minConfidence: 0.3 } }]),
    );
    expect(lookupThresholds('matcher', 'openai', 'a', config)).toEqual(matcher.values);
    expect(lookupThresholds('classifier', 'openai', 'a', config)).toEqual(classifier.values);
    expect(lookupThresholds('matcher', 'openai', 'b', config)).toEqual({ minConfidence: 0.3 });
    expect(lookupThresholds('matcher', 'anthropic', 'a', config)).toEqual(defaults.default.matcher);
    expect(lookupThresholds('classifier', 'openai', 'b')).toEqual(defaults.default.classifier);
  });
  it('migrates only empty legacy provider maps', () => {
    expect(ThresholdsFileSchema.parse({ default: defaults.default, providers: {} })).toEqual(file([]));
    expect(
      ThresholdsFileSchema.safeParse({ default: defaults.default, providers: { openai: defaults.default } })
        .success,
    ).toBe(false);
  });
  it('rejects duplicate keys, incomplete blocks, extra values and invalid numbers', () => {
    for (const overrides of [
      [matcher, matcher],
      [{ ...classifier, values: matcher.values }],
      [{ ...matcher, values: { ...matcher.values, minGap: 0 } }],
      ...[-1, 1.1, Infinity, NaN].map((minConfidence) => [{ ...matcher, values: { minConfidence } }]),
    ]) {
      expect(ThresholdsFileSchema.safeParse(file(overrides)).success).toBe(false);
    }
    expect(
      ThresholdsFileSchema.safeParse({ default: { matcher: matcher.values }, overrides: [] }).success,
    ).toBe(false);
  });
});

it('applies the selected confidence only to the Haiku 5.5 matcher', () => {
  expect(lookupThresholds('matcher', 'anthropic', 'claude-haiku-5-5')).toEqual({ minConfidence: 0.7 });
  for (const id of ['claude-sonnet-5-6', 'claude-opus-5-6']) {
    expect(lookupThresholds('matcher', 'anthropic', id)).toEqual({ minConfidence: 0.8 });
  }
});
