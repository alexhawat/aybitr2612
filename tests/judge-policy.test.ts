import { expect, it } from 'vitest';
import type { JudgeOutcome, VerifyOutcome } from '../src/lib/schemas.js';
const policy = () => import('../src/lib/' + 'policy/judge.js');
const first = { articleId: 'A', reasoning: 'first', evidence: 'Original  span' };
const second = { articleId: 'B', reasoning: 'second', evidence: 'Next “quoted” span' };
const candidates = [first, second];
const matcher = { answer: 'A', candidates, summary: 'Failure.', confidence: 1 };
const verify: VerifyOutcome = { route: 'judge', candidates, reasons: [] };
function verdicts(...outcomes: JudgeOutcome['verdicts'][number]['outcome'][]): JudgeOutcome {
  const verdicts = outcomes.map((outcome, i) => ({
    outcome,
    articleId: candidates[i]!.articleId,
    reason: 'Finding',
  }));
  return {
    verdicts,
    accepted: verdicts.find((v) => v.outcome === 'accepted')?.articleId ?? null,
    unavailable: outcomes.includes('unavailable'),
  };
}
it.fails(
  'credits immediate acceptance and uses the final candidate after a change [green after W4]',
  async () => {
    const { resolveWithJudge } = await policy();
    expect(resolveWithJudge(matcher, verify, verdicts('accepted'))).toMatchObject({
      ...first,
      decidedBy: 'matcher+judge',
      lowConfidence: false,
      nearestEligible: false,
    });
    for (const outcome of ['rejected', 'unavailable'] as const)
      expect(resolveWithJudge(matcher, verify, verdicts(outcome, 'accepted'))).toMatchObject({
        ...second,
        decidedBy: 'matcher+judge',
        lowConfidence: true,
        nearestEligible: false,
      });
  },
);
it.fails(
  'allows nearest only after explicit rejections and fails an inconclusive check [green after W4]',
  async () => {
    const { resolveWithJudge } = await policy();
    for (const answer of ['A', 'none'])
      expect(
        resolveWithJudge({ ...matcher, answer }, verify, verdicts('rejected', 'rejected')),
      ).toMatchObject({
        articleId: null,
        decidedBy: 'matcher+judge',
        lowConfidence: answer !== 'none',
        nearestEligible: true,
      });
    const failed = resolveWithJudge(matcher, verify, verdicts('unavailable', 'rejected'));
    expect(failed).toMatchObject({
      failure: { stage: 'judge' },
      lowConfidence: true,
      action: expect.stringMatching(/retry/i),
    });
    expect(failed).not.toHaveProperty('decidedBy');
  },
);
it.fails(
  'does not infer low confidence from none alone or promote alternatives when off [green after W4]',
  async () => {
    const { resolveWithJudge } = await policy();
    const direct: VerifyOutcome = { ...verify, route: 'render', reasons: ['none'] };
    expect(resolveWithJudge({ ...matcher, answer: 'none' }, direct, undefined, 'off')).toMatchObject({
      articleId: null,
      lowConfidence: false,
      nearestEligible: false,
      decidedBy: 'matcher',
    });
    expect(
      resolveWithJudge(matcher, { ...direct, reasons: ['hint_disagreement'] }, undefined, 'off'),
    ).toMatchObject({ ...first, lowConfidence: true });
    expect(
      resolveWithJudge(matcher, { ...direct, reasons: ['low_confidence'] }, undefined, 'auto'),
    ).toMatchObject({ lowConfidence: false });
  },
);
