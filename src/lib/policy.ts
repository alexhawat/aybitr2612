/**
 * Decision policy in code: when the classifier may decide, and how the judge's
 * verdicts become a final answer.
 * Specifications: docs/specs/04-classifier.md, docs/specs/05-matcher-verify-judge.md
 */
import type {
  ClassifierOutcome,
  DecisionProvider,
  JudgeOutcome,
  MatcherOutput,
  RuleOutcome,
  ThresholdSet,
} from './schemas.js';
import { NotImplementedError } from './not-implemented.js';

export interface ClassifierAnswer {
  /** An article ID, or "none". */
  choice: string;
  /** Absent on providers that return no probabilities. */
  probabilities?: Record<string, number>;
  provider: DecisionProvider;
  modelId: string;
}

export function decideFromClassifier(
  _answer: ClassifierAnswer,
  _rules: RuleOutcome,
  _thresholds: ThresholdSet,
): ClassifierOutcome {
  throw new NotImplementedError('decideFromClassifier', 'stage 8');
}

export interface FinalAnswer {
  /** Null means no match. */
  articleId: string | null;
  lowConfidence: boolean;
}

export function resolveWithJudge(_matcher: MatcherOutput, _judge: JudgeOutcome): FinalAnswer {
  throw new NotImplementedError('resolveWithJudge', 'stage 6');
}
