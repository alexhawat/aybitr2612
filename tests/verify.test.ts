import { expect, it } from 'vitest';
import { parseTicket } from '../src/lib/parse.js';
import articles from '../data/kb-articles.json';
import type { MatcherOutput, Trail } from '../src/lib/schemas.js';
import { verifyMatcherOutput } from '../src/lib/verify.js';

const raw = 'Disk “storage”\r\n failed';
const ticket = parseTicket({ ticket_info: raw }, 1);
const a = { articleId: 'KB-001', evidence: 'Disk "storage" failed', reasoning: 'Storage' };
const b = { ...a, articleId: 'KB-002' };
const bad = { ...a, evidence: 'invented quote' };
const matcher = { answer: a.articleId, confidence: 0.8, summary: 'Disk failed.', candidates: [a, b] };
const thresholds = { matcher: { minConfidence: 0.8 }, classifier: { minProbability: 0.9, minGap: 0.5 } };
function verify(
  patch: Partial<MatcherOutput> = {},
  judgePolicy: 'auto' | 'always' | 'off' = 'auto',
  advice: Trail = {},
  canRepair = true,
) {
  const input = {
    ticket,
    articles,
    matcher: { ...matcher, ...patch },
    judgePolicy,
    ...advice,
    canRepair,
    thresholds,
    rules: advice.rules ?? { kind: 'none' as const },
    classifier: advice.classifier ?? { kind: 'skipped' as const, reason: 'off' },
  };
  return verifyMatcherOutput(input);
}
it.fails('replays exact threshold and uncertain winners under all three policies [green after W3]', () => {
  for (const policy of ['auto', 'always', 'off'] as const) {
    expect(verify({}, policy)).toMatchObject({
      route: policy === 'always' ? 'judge' : 'render',
      reasons: [],
      candidates: [
        { ...a, evidence: raw },
        { ...b, evidence: raw },
      ],
    });
    expect(verify({ confidence: 0.799 }, policy)).toMatchObject({
      route: policy === 'off' ? 'render' : 'judge',
      reasons: ['low_confidence'],
    });
  }
});
it.fails(
  'renders explicit empty none even under always and judges alternatives when enabled [green after W3]',
  () => {
    for (const policy of ['auto', 'always', 'off'] as const) {
      expect(verify({ answer: 'none', candidates: [] }, policy)).toEqual({
        route: 'render',
        reasons: ['none'],
        candidates: [],
      });
      expect(verify({ answer: 'none' }, policy)).toMatchObject({
        route: policy === 'off' ? 'render' : 'judge',
        reasons: ['none'],
      });
    }
  },
);
it.fails('does not silently promote a survivor and ignores a dropped alternative [green after W3]', () => {
  expect(verify({ candidates: [bad, b] }, 'off')).toEqual({
    route: 'failed',
    reasons: ['evidence_rejected'],
    candidates: [{ ...b, evidence: raw }],
  });
  expect(verify({ candidates: [bad, b] })).toMatchObject({ route: 'judge', reasons: ['evidence_rejected'] });
  expect(verify({ candidates: [a, { ...bad, articleId: b.articleId }] })).toMatchObject({
    route: 'render',
    reasons: [],
  });
});
it.fails('retries only exhausted proposals and fails after the budget [green after W3]', () => {
  expect(verify({ candidates: [bad] })).toEqual({
    route: 'retry',
    reasons: ['evidence_rejected', 'no_verified_candidates'],
    candidates: [],
  });
  expect(verify({ answer: 'none', candidates: [bad] }, 'off', {}, false)).toEqual({
    route: 'failed',
    reasons: ['none', 'no_verified_candidates'],
    candidates: [],
  });
});
it.fails(
  'deduplicates survivors after evidence filtering without losing the first rejection [green after W3]',
  () => {
    const repaired = { ...a, reasoning: 'Duplicate' };
    expect(verify({ candidates: [bad, a, repaired] }, 'off')).toEqual({
      route: 'render',
      reasons: ['evidence_rejected'],
      candidates: [{ ...a, evidence: raw }],
    });
  },
);
it.fails(
  'compares all eligible rule votes and only the classifier winner, including none [green after W3]',
  () => {
    const classifier = {
      kind: 'hint',
      provider: 'openai',
      modelId: 'm',
      top: [
        { articleId: a.articleId, probability: 0.7 },
        { articleId: b.articleId, probability: 0.3 },
      ],
      reason: 'Uncertain',
    } as const;
    const hint = { ...classifier, top: [...classifier.top] };
    expect(verify({}, 'auto', { classifier: hint })).toMatchObject({ route: 'render', reasons: [] });
    expect(
      verify({}, 'auto', { classifier: { ...hint, top: [{ articleId: 'none', probability: null }] } }),
    ).toMatchObject({ route: 'judge', reasons: ['hint_disagreement'] });
    const rules: Trail['rules'] = {
      kind: 'hint',
      hits: [
        { ruleId: 'R01', articleId: a.articleId, reasons: ['conflict'] },
        { ruleId: 'R02', articleId: b.articleId, reasons: ['conflict'] },
      ],
    };
    expect(verify({}, 'auto', { rules, classifier: hint })).toMatchObject({
      route: 'judge',
      reasons: ['hint_disagreement'],
    });
    expect(
      verify({}, 'auto', {
        classifier: { kind: 'error', reason: 'Timeout' },
        rules: {
          kind: 'hint',
          hits: [{ ruleId: 'R01', articleId: 'missing', reasons: ['article_missing'] }],
        },
      }).route,
    ).toBe('render');
  },
);
