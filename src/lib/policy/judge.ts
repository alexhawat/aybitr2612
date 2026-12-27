/** Resolve evidence-backed selections after the ladder of checks in spec 05. */
import {
  JudgeOutcomeSchema,
  NO_ARTICLE,
  type JudgeOutcome,
  type MatcherOutput,
  type VerifyOutcome,
} from '../schemas.js';
import type { JudgePolicy } from '../verify.js';

export interface FinalAnswer {
  articleId: string | null;
  decidedBy: 'matcher' | 'matcher+judge';
  lowConfidence: boolean;
  nearestEligible: boolean;
  evidence?: string;
  reasoning?: string;
}
export interface Inconclusive {
  failure: { stage: 'judge'; error: 'Unavailable' };
  lowConfidence: true;
  action: string;
}

function checkPrefix(verify: VerifyOutcome, judge: JudgeOutcome) {
  JudgeOutcomeSchema.parse(judge);
  if (verify.route !== 'judge') throw new Error('Unrequested judge check');
  if (!judge.accepted && judge.verdicts.length !== verify.candidates.length)
    throw new Error('Missing checks');
  if (!judge.verdicts.every((v, i) => verify.candidates[i]?.articleId === v.articleId))
    throw new Error('Judge checked candidates out of order');
}

function direct(matcher: MatcherOutput, verify: VerifyOutcome, policy: JudgePolicy): FinalAnswer {
  if (verify.route !== 'render') throw new Error('Direct render requires verified selection');
  const lowConfidence = policy === 'off' && verify.reasons.some((r) => r !== 'none');
  const base = { decidedBy: 'matcher' as const, lowConfidence, nearestEligible: false };
  if (matcher.answer === NO_ARTICLE) return { ...base, articleId: null };
  const winner = verify.candidates.find((c) => c.articleId === matcher.answer);
  if (!winner) throw new Error('Unverified matcher selection');
  return { ...base, ...winner };
}

export function resolveWithJudge(
  matcher: MatcherOutput,
  verify: VerifyOutcome,
  judge?: JudgeOutcome,
  policy: JudgePolicy = 'auto',
): FinalAnswer | Inconclusive {
  if (!judge) return direct(matcher, verify, policy);
  if (policy === 'off') throw new Error('Judge is disabled');
  checkPrefix(verify, judge);
  if (judge.unavailable && !judge.accepted)
    return {
      failure: { stage: 'judge', error: 'Unavailable' },
      lowConfidence: true,
      action: 'Retry the unavailable judge check.',
    };
  const lowConfidence = judge.unavailable || (judge.accepted ?? NO_ARTICLE) !== matcher.answer;
  const base = {
    decidedBy: 'matcher+judge' as const,
    lowConfidence,
    nearestEligible: judge.accepted === null,
  };
  if (!judge.accepted) return { ...base, articleId: null };
  const selected = verify.candidates[judge.verdicts.length - 1]!;
  return { ...base, ...selected };
}
