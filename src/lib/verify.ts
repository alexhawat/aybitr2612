/** Deterministic evidence checks, votes and policy routing (spec 05). */
import { findEvidenceSpan } from './normalize.js';
import {
  checkVerifyOutcome,
  makeMatcherOutputSchema,
  VerifyOutcomeSchema,
  NO_ARTICLE,
  type Article,
  type Candidate,
  type MatcherOutput,
  type ParsedTicket,
  type ThresholdSet,
  type Trail,
  type VerifyOutcome,
  type VerifyReason,
} from './schemas.js';

export type JudgePolicy = 'off' | 'auto' | 'always';
export type Advice = Pick<Trail, 'rules' | 'classifier'>;
export interface MatcherAdvice {
  rules: string[];
  classifier?: string;
}
export interface VerifyInput extends Advice {
  ticket: ParsedTicket;
  matcher: MatcherOutput;
  articles: readonly Article[];
  thresholds: Pick<ThresholdSet, 'matcher'>;
  judgePolicy: JudgePolicy;
  canRepair: boolean;
}

/** The matcher and verifier must see the same votes, even after a repair. */
export function matcherAdvice({ rules, classifier }: Advice, articles: readonly Article[]): MatcherAdvice {
  const ids = new Set(articles.map((a) => a.id));
  const hits = rules?.kind === 'hint' ? rules.hits : [];
  const votes = new Set(hits.map((hit) => hit.articleId).filter((id) => ids.has(id)));
  const top = classifier?.kind === 'hint' ? classifier.top[0]?.articleId : undefined;
  if (top && (top === NO_ARTICLE || ids.has(top))) return { rules: [...votes], classifier: top };
  return { rules: [...votes] };
}

function verifyQuotes(matcher: MatcherOutput, rawText: string, reasons: VerifyReason[]) {
  const survivors = new Map<string, Candidate>();
  matcher.candidates.forEach((candidate, i) => {
    if (survivors.has(candidate.articleId)) return;
    const evidence = findEvidenceSpan(candidate.evidence, rawText);
    if (evidence) survivors.set(candidate.articleId, { ...candidate, evidence });
    else if (i === 0 && matcher.answer !== NO_ARTICLE) reasons.push('evidence_rejected');
  });
  if (matcher.candidates.length && !survivors.size) reasons.push('no_verified_candidates');
  return [...survivors.values()];
}

function route(input: VerifyInput, reasons: VerifyReason[], candidates: Candidate[]): VerifyOutcome['route'] {
  if (reasons.includes('no_verified_candidates')) return input.canRepair ? 'retry' : 'failed';
  if (!candidates.length) return 'render';
  if (input.judgePolicy === 'off') {
    const answer = input.matcher.answer;
    return answer === NO_ARTICLE || candidates.some((c) => c.articleId === answer) ? 'render' : 'failed';
  }
  return input.judgePolicy === 'always' || reasons.length ? 'judge' : 'render';
}

export function verifyMatcherOutput(input: VerifyInput): VerifyOutcome {
  const { ticket, articles, thresholds, judgePolicy, canRepair } = input;
  const matcher = makeMatcherOutputSchema(articles.map((a) => a.id)).parse(input.matcher);
  const votes = matcherAdvice(input, articles);
  const reasons: VerifyReason[] = [];
  if (matcher.answer === NO_ARTICLE) reasons.push('none');
  if (matcher.confidence < thresholds.matcher.minConfidence) reasons.push('low_confidence');
  if ([...votes.rules, votes.classifier].some((id) => id !== undefined && id !== matcher.answer))
    reasons.push('hint_disagreement');
  const candidates = verifyQuotes(matcher, ticket.rawText, reasons);
  const verified = VerifyOutcomeSchema.parse({
    route: route(input, reasons, candidates),
    reasons,
    candidates,
  });
  checkVerifyOutcome(verified, matcher, judgePolicy, canRepair);
  return verified;
}
