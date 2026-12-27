import type { JudgeOutcome, MatcherOutput } from '../schemas.js';
import { NotImplementedError } from '../not-implemented.js';

export interface FinalAnswer {
  /** Null means no match. */
  articleId: string | null;
  lowConfidence: boolean;
}

export function resolveWithJudge(_matcher: MatcherOutput, _judge: JudgeOutcome): FinalAnswer {
  throw new NotImplementedError('resolveWithJudge', 'stage 6');
}
