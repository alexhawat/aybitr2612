import {
  DecisionProviderSchema,
  NO_ARTICLE,
  type ClassifierOutcome,
  type DecisionProvider,
  type ThresholdSet,
} from '../schemas.js';

export interface ClassifierAnswer {
  provider: DecisionProvider;
  modelId: string;
  /** IDs in the order offered to the native provider, including none. */
  options: readonly string[];
  choice: string;
  probabilities?: Record<string, number>;
}

function rank(options: readonly string[], scores: Record<string, number>) {
  if (!scores || typeof scores !== 'object' || Array.isArray(scores)) return;
  if (Object.keys(scores).length !== options.length) return;
  const ranked: { articleId: string; probability: number }[] = [];
  let total = 0;
  for (const articleId of options) {
    if (!Object.hasOwn(scores, articleId)) return;
    const probability = scores[articleId];
    if (probability === undefined || !Number.isFinite(probability) || probability < 0 || probability > 1)
      return;
    ranked.push({ articleId, probability });
    total += probability;
  }
  if (Math.abs(total - 1) > 1e-6) return;
  // Stable sort preserves question order for equal runners-up.
  return ranked.sort((a, b) => b.probability - a.probability).slice(0, 3);
}

function validQuestion({ options, choice, provider, modelId }: ClassifierAnswer) {
  return (
    DecisionProviderSchema.safeParse(provider).success &&
    !!modelId.trim() &&
    options.length >= 2 &&
    options.includes(NO_ARTICLE) &&
    new Set(options).size === options.length &&
    options.includes(choice)
  );
}

type Limits = ThresholdSet['classifier'];

export function decideFromClassifier(
  answer: ClassifierAnswer,
  ruleVotes: readonly string[],
  thresholds: Limits,
): ClassifierOutcome {
  if (!validQuestion(answer)) return { kind: 'error', reason: 'Invalid decision choice or provider' };
  const { provider, modelId, choice, options, probabilities } = answer;
  if (probabilities === undefined) {
    return {
      kind: 'hint',
      provider,
      modelId,
      reason: 'No probabilities returned',
      top: [{ articleId: choice, probability: null }],
    };
  }
  const top = rank(options, probabilities);
  const first = top?.[0];
  const second = top?.[1];
  if (!top || !first || !second || first.articleId !== choice || first.probability === second.probability)
    return { kind: 'error', reason: 'Invalid decision distribution' };

  const reason = hintReason(answer, ruleVotes, thresholds, {
    probability: first.probability,
    gap: first.probability - second.probability,
  });
  if (reason) return { kind: 'hint', provider, modelId, top, reason };
  return { kind: 'decided', provider, modelId, top, articleId: choice };
}

function hintReason(
  { choice, options }: ClassifierAnswer,
  votes: readonly string[],
  limits: Limits,
  { probability, gap }: { probability: number; gap: number },
) {
  if (choice === NO_ARTICLE) return 'No article selected';
  if (probability < limits.minProbability) return 'Probability below threshold';
  // A subtraction such as 0.7 - 0.2 can round just below the inclusive limit.
  if (gap + Number.EPSILON < limits.minGap) return 'Lead below threshold';
  if (votes.some((id) => id !== choice && id !== NO_ARTICLE && options.includes(id)))
    return 'Conflicting rule vote';
}
