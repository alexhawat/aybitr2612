import type { ClassifierOutcome, DecisionProvider, RuleOutcome, ThresholdSet } from '../schemas.js';
import { NotImplementedError } from '../not-implemented.js';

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
