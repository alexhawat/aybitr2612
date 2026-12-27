/**
 * Data contracts: every object that crosses a step boundary.
 * Specification: docs/specs/01-data-contracts.md
 */
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { requiresChildError } from './child-diagnostic.js';

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

const nonblank = z.string().regex(/\S/);
const articleId = nonblank.refine((id) => id === id.trim() && id !== 'none');

export const RawTicketSchema = z.looseObject({
  ticket_info: nonblank,
  id: nonblank.optional(),
});
export type RawTicket = z.infer<typeof RawTicketSchema>;

export const ArticleSchema = z.looseObject({
  id: articleId,
  title: nonblank,
  category: nonblank,
  last_updated: z.iso.date(),
  symptoms: nonblank,
  /** Descriptive labels, not literal error text. May be empty. */
  error_signatures: z.array(z.string()),
  root_cause: nonblank,
  resolution_steps: z.array(nonblank).min(1),
  tags: z.array(z.string()),
});
export type Article = z.infer<typeof ArticleSchema>;

/** The whole knowledge base. Validated as a unit: IDs must be unique. */
export const ArticlesSchema = z
  .array(ArticleSchema)
  .min(1)
  .refine((articles) => new Set(articles.map((a) => a.id)).size === articles.length, {
    message: 'Article IDs must be unique',
  });

// ---------------------------------------------------------------------------
// Parse
// ---------------------------------------------------------------------------

export const LoadedKbSchema = z.object({
  articles: ArticlesSchema,
  source: z.enum(['endpoint', 'snapshot']),
});

const localTimestamp = z
  .string()
  .refine(
    (value) =>
      /^\d{4}-\d{2}-\d{2} [0-2]\d:[0-5]\d:[0-5]\d$/.test(value) &&
      Number(value.slice(11, 13)) < 24 &&
      z.iso.date().safeParse(value.slice(0, 10)).success,
  );

export const TicketFlagsSchema = z
  .object({
    /** innermostError is empty. */
    emptyError: z.boolean(),
    /** The message is only a wrapper with no underlying error. */
    wrapperOnly: z.boolean(),
    /** The message appears cut off. A weak hint only. */
    truncated: z.boolean(),
    hasDescription: z.boolean(),
    /** The category is absent or the ticket system's default best guess. */
    defaultCategory: z.boolean(),
  })
  .refine((f) => !f.wrapperOnly || f.emptyError);
export type TicketFlags = z.infer<typeof TicketFlagsSchema>;

export const ParsedTicketSchema = z
  .object({
    id: nonblank,
    title: z.string().nullable(),
    environment: z.string().nullable(),
    jobName: z.string().nullable(),
    start: localTimestamp.nullable(),
    end: localTimestamp.nullable(),
    durationSeconds: z.number().int().nonnegative().nullable(),
    /** The category line as written. Never one of a rule's two signals. */
    category: z.string().nullable(),
    /** The part before " > ", for example "Source system". */
    categoryArea: z.string().nullable(),
    /** The ticket system's own rule name, for example "ir_offline". */
    categoryRule: z.string().nullable(),
    description: z.string().nullable(),
    /** Step names from the wrapper prefixes, outermost first. */
    targetChain: z.array(z.string()),
    /** Message text after the wrappers are removed. May be empty. */
    innermostError: z.string(),
    /** The original ticket_info, used by the evidence check. */
    rawText: z.string(),
    flags: TicketFlagsSchema,
  })
  .refine((t) => t.flags.emptyError === (t.innermostError.length === 0));
export type ParsedTicket = z.infer<typeof ParsedTicketSchema>;

// ---------------------------------------------------------------------------
// Tier 1: rules
// ---------------------------------------------------------------------------

export const RuleHintReasonSchema = z.enum([
  'article_missing',
  'article_changed',
  'category_mismatch',
  'conflict',
  'rules_disabled',
]);

const reasonRank = {
  article_missing: 0,
  article_changed: 0,
  category_mismatch: 1,
  conflict: 2,
  rules_disabled: 3,
};
export const RuleHitSchema = z.strictObject({
  ruleId: nonblank,
  articleId,
  reasons: z
    .array(RuleHintReasonSchema)
    .refine((rs) => rs.every((r, i) => i === 0 || reasonRank[r] > reasonRank[rs[i - 1]!])),
});
export type RuleHit = z.infer<typeof RuleHitSchema>;

const hits = z
  .array(RuleHitSchema)
  .min(1)
  .refine((items) =>
    items.every(
      (hit, i) => i === 0 || items[i - 1]!.ruleId.localeCompare(hit.ruleId, 'en', { numeric: true }) < 0,
    ),
  )
  .refine((items) => {
    const conflict = new Set(items.map((h) => h.articleId)).size > 1;
    return items.every((h) => h.reasons.includes('conflict') === conflict);
  });

const conditionSchema = z.strictObject({ condition: nonblank, evidence: nonblank.optional() });
export type RuleCondition = z.infer<typeof conditionSchema>;
const ruleExplanation = z.strictObject({
  reasoning: nonblank,
  matchedConditions: z.array(conditionSchema).min(1),
});
export const RuleOutcomeSchema = z.discriminatedUnion('kind', [
  z
    .strictObject({
      kind: z.literal('decided'),
      articleId,
      ruleId: nonblank,
      evidence: nonblank,
      hits,
      explanation: ruleExplanation.optional(),
    })
    .refine(
      (o) =>
        o.ruleId === o.hits[0]?.ruleId &&
        o.hits.every((h) => h.articleId === o.articleId && !h.reasons.length),
    ),
  z.strictObject({ kind: z.literal('hint'), hits }).refine((o) => o.hits.some((h) => h.reasons.length)),
  z.strictObject({ kind: z.literal('none') }),
]);
export type RuleOutcome = z.infer<typeof RuleOutcomeSchema>;

export const DecisionProviderSchema = z.enum(['openai', 'typesafe']);
export type DecisionProvider = z.infer<typeof DecisionProviderSchema>;

const unit = z.number().min(0).max(1);
export const ClassifierOptionSchema = z.strictObject({
  articleId: nonblank,
  probability: unit.nullable(),
});

function distinct(items: { articleId: string }[]) {
  return new Set(items.map((i) => i.articleId)).size === items.length;
}

const classifierTop = z
  .array(ClassifierOptionSchema)
  .min(1)
  .max(3)
  .refine(distinct)
  .refine((items) =>
    items.every(({ probability }, i) => {
      if (probability === null) return items.length === 1;
      if (i === 0) return true;
      const previous = items[i - 1]!.probability;
      return previous !== null && (i === 1 ? previous > probability : previous >= probability);
    }),
  );
const classifierFields = { top: classifierTop, provider: DecisionProviderSchema, modelId: nonblank };

export const ClassifierOutcomeSchema = z.discriminatedUnion('kind', [
  z
    .strictObject({ kind: z.literal('decided'), articleId, ...classifierFields })
    .refine((o) => o.top[0]?.articleId === o.articleId && o.top[0].probability !== null),
  z.strictObject({ kind: z.literal('hint'), ...classifierFields, reason: nonblank }),
  z.strictObject({ kind: z.literal('skipped'), reason: nonblank }),
  z.strictObject({ kind: z.literal('error'), reason: nonblank }),
]);
export type ClassifierOutcome = z.infer<typeof ClassifierOutcomeSchema>;

// ---------------------------------------------------------------------------
// Tier 3: matcher, verify, judge
// ---------------------------------------------------------------------------

export const NO_ARTICLE = 'none' as const;

/** A candidate before its article ID is constrained to the fetched set. */
const candidateShape = z.strictObject({
  articleId: z.string(),
  evidence: z.string(),
  reasoning: z.string(),
});
export const CandidateSchema = candidateShape.extend({
  articleId,
  evidence: nonblank,
  reasoning: nonblank,
});
export type Candidate = z.infer<typeof CandidateSchema>;

// Keep provider schemas portable. Enforce length, range and cross-field checks locally.
export function makeMatcherRequestSchema(articleIds: readonly string[]) {
  if (!articleIds.length) throw new Error('Matcher needs at least one article ID');
  return z.strictObject({
    answer: z.enum([NO_ARTICLE, ...articleIds]),
    confidence: z.number(),
    candidates: z.array(candidateShape.extend({ articleId: z.enum(articleIds) })),
    summary: z.string(),
  });
}

export function makeMatcherOutputSchema(articleIds: readonly string[]) {
  const request = makeMatcherRequestSchema(articleIds);
  return request
    .extend({
      confidence: z.number().min(0).max(1),
      candidates: z
        .array(
          CandidateSchema.extend({
            articleId: request.shape.candidates.element.shape.articleId,
          }),
        )
        .max(3),
      summary: nonblank,
    })
    .refine((o) => o.answer === NO_ARTICLE || o.candidates[0]?.articleId === o.answer, {
      message: 'When the answer is an article it must be the first candidate',
      path: ['candidates'],
    });
}

export const JudgeRequestSchema = z.strictObject({ explains: z.boolean(), reason: z.string() });
export const JudgeResponseSchema = JudgeRequestSchema.extend({ reason: nonblank });

export type MatcherOutput = {
  answer: string;
  confidence: number;
  candidates: Candidate[];
  summary: string;
};

export const VerifyReasonSchema = z.enum([
  'none',
  'low_confidence',
  'hint_disagreement',
  'evidence_rejected',
  'no_verified_candidates',
]);
export type VerifyReason = z.infer<typeof VerifyReasonSchema>;
const verified = z.array(CandidateSchema).max(3).refine(distinct);
const reasons = z.array(VerifyReasonSchema).refine((rs) => new Set(rs).size === rs.length);

export const VerifyOutcomeSchema = z
  .discriminatedUnion('route', [
    z.strictObject({ route: z.literal('render'), reasons, candidates: verified }),
    z.strictObject({ route: z.literal('judge'), reasons, candidates: verified.min(1) }),
    z.strictObject({ route: z.literal('retry'), reasons, candidates: verified.max(0) }),
    z.strictObject({ route: z.literal('failed'), reasons, candidates: verified }),
  ])
  .refine((o) => {
    const exhausted = o.reasons.includes('no_verified_candidates');
    if (o.route === 'retry') return exhausted;
    if (o.route === 'failed')
      return o.candidates.length === 0 ? exhausted : !exhausted && o.reasons.includes('evidence_rejected');
    return !exhausted && (o.candidates.length > 0 || o.reasons.includes('none'));
  });
export type VerifyOutcome = z.infer<typeof VerifyOutcomeSchema>;

function consistentVerification(v: VerifyOutcome, m: MatcherOutput) {
  const none = m.answer === NO_ARTICLE;
  if (v.reasons.includes('none') !== none) return false;
  if (v.reasons.includes('no_verified_candidates') !== (m.candidates.length > 0 && v.candidates.length === 0))
    return false;
  let next = 0;
  for (const c of v.candidates) {
    const i = m.candidates.findIndex(
      (p, i) => i >= next && p.articleId === c.articleId && p.reasoning === c.reasoning,
    );
    if (i < 0) return false;
    next = i + 1;
  }
  return v.route !== 'render' || none || v.candidates.some((c) => c.articleId === m.answer);
}

/** Validate the policy-dependent routing table after shape validation. */
export function checkVerifyOutcome(
  v: VerifyOutcome,
  m: MatcherOutput,
  policy: 'off' | 'auto' | 'always',
  canRepair: boolean,
) {
  if (!consistentVerification(v, m)) throw new Error('Verification disagrees with matcher');
  let expected: VerifyOutcome['route'] = 'render';
  if (v.reasons.includes('no_verified_candidates')) expected = canRepair ? 'retry' : 'failed';
  else if (policy === 'off') {
    if (m.answer !== NO_ARTICLE && !v.candidates.some((c) => c.articleId === m.answer)) expected = 'failed';
  } else if (v.candidates.length && (policy === 'always' || v.reasons.length)) expected = 'judge';
  if (v.route !== expected) throw new Error('Unexpected verification route');
}

export const JudgeVerdictSchema = z.strictObject({
  articleId,
  outcome: z.enum(['accepted', 'rejected', 'unavailable']),
  reason: nonblank,
});

export const JudgeOutcomeSchema = z
  .strictObject({
    verdicts: z.array(JudgeVerdictSchema).min(1).max(3).refine(distinct),
    accepted: articleId.nullable(),
    unavailable: z.boolean(),
  })
  .refine((o) => {
    const winner = o.verdicts.find((v) => v.outcome === 'accepted');
    return (
      (!winner || winner === o.verdicts.at(-1)) &&
      (winner?.articleId ?? null) === o.accepted &&
      o.unavailable === o.verdicts.some((v) => v.outcome === 'unavailable')
    );
  });
export type JudgeOutcome = z.infer<typeof JudgeOutcomeSchema>;

export const ResultStatusSchema = z.enum(['matched', 'needs_child_error', 'no_match', 'deferred', 'failed']);
export type ResultStatus = z.infer<typeof ResultStatusSchema>;
export const DeciderSchema = z.enum(['rule', 'classifier', 'matcher', 'matcher+judge']);
export type Decider = z.infer<typeof DeciderSchema>;
export const ResultFlagsSchema = z.strictObject({ lowConfidence: z.boolean(), kbFromSnapshot: z.boolean() });

const matcherSchema = z
  .strictObject({
    answer: nonblank,
    confidence: unit,
    candidates: z.array(CandidateSchema).max(3),
    summary: nonblank,
  })
  .refine((m) => m.answer === NO_ARTICLE || m.candidates[0]?.articleId === m.answer);

export const TrailSchema = z
  .strictObject({
    rules: RuleOutcomeSchema.optional(),
    classifier: ClassifierOutcomeSchema.optional(),
    matcher: matcherSchema.optional(),
    verify: VerifyOutcomeSchema.optional(),
    judge: JudgeOutcomeSchema.optional(),
  })
  .refine(({ rules, classifier, matcher, verify, judge }) => {
    if (rules?.kind === 'decided' && (classifier || matcher)) return false;
    if (matcher && classifier?.kind === 'decided') return false;
    if (verify && (!matcher || !consistentVerification(verify, matcher))) return false;
    return consistentJudge(judge, verify);
  });
export type Trail = z.infer<typeof TrailSchema>;

function consistentJudge(judge?: JudgeOutcome, verify?: VerifyOutcome) {
  if (!judge) return true;
  if (verify?.route !== 'judge') return false;
  return (
    (judge.accepted !== null || judge.verdicts.length === verify.candidates.length) &&
    judge.verdicts.every((v, i) => verify.candidates[i]?.articleId === v.articleId)
  );
}

const resultBase = { ticketId: nonblank, summary: nonblank, flags: ResultFlagsSchema, trail: TrailSchema };
const articleFields = { articleId, articleTitle: nonblank, resolutionSteps: z.array(nonblank).min(1) };
// Reports saved before rule explanations can still be scored.
const ruleFields = {
  decidedBy: z.literal('rule'),
  ruleId: nonblank,
  evidence: nonblank,
  ...ruleExplanation.partial().shape,
};
const classifierFieldsResult = { decidedBy: z.literal('classifier'), reasoning: nonblank.optional() };
const matcherFields = {
  decidedBy: z.enum(['matcher', 'matcher+judge']),
  evidence: nonblank,
  reasoning: nonblank,
};
const matchedFields = {
  ...resultBase,
  ...articleFields,
  status: z.literal('matched'),
  action: nonblank.optional(),
};
const childFields = {
  ...resultBase,
  ...articleFields,
  status: z.literal('needs_child_error'),
  action: nonblank,
};

const articleResult = z.discriminatedUnion('decidedBy', [
  z.discriminatedUnion('status', [
    z.strictObject({ ...matchedFields, ...ruleFields }),
    z.strictObject({ ...childFields, ...ruleFields }),
  ]),
  z.discriminatedUnion('status', [
    z.strictObject({ ...matchedFields, ...classifierFieldsResult }),
    z.strictObject({ ...childFields, ...classifierFieldsResult }),
  ]),
  z.discriminatedUnion('status', [
    z.strictObject({ ...matchedFields, ...matcherFields }),
    z.strictObject({ ...childFields, ...matcherFields }),
  ]),
]);

function sameExplanation(
  row: Extract<z.infer<typeof articleResult>, { decidedBy: 'rule' }>,
  explanation?: z.infer<typeof ruleExplanation>,
) {
  return (
    explanation?.reasoning === row.reasoning &&
    isDeepStrictEqual(explanation?.matchedConditions, row.matchedConditions)
  );
}

function selectedByTrail(row: z.infer<typeof articleResult>) {
  const { rules, classifier } = row.trail;
  switch (row.decidedBy) {
    case 'rule':
      return (
        rules?.kind === 'decided' &&
        rules.articleId === row.articleId &&
        rules.ruleId === row.ruleId &&
        rules.evidence === row.evidence &&
        sameExplanation(row, rules.explanation)
      );
    case 'classifier':
      return classifier?.kind === 'decided' && classifier.articleId === row.articleId;
    default:
      return selectedByMatcher(row);
  }
}

function selectedByMatcher(
  row: Extract<z.infer<typeof articleResult>, { decidedBy: 'matcher' | 'matcher+judge' }>,
) {
  const { verify, judge, matcher } = row.trail;
  const selected = row.decidedBy === 'matcher+judge' ? judge?.accepted : matcher?.answer;
  if (row.decidedBy === 'matcher' && verify?.route !== 'render') return false;
  const c = verify?.candidates.find((c) => c.articleId === selected);
  return c?.articleId === row.articleId && c.evidence === row.evidence && c.reasoning === row.reasoning;
}

const noMatch = z
  .strictObject({
    ...resultBase,
    status: z.literal('no_match'),
    decidedBy: matcherFields.decidedBy,
    action: nonblank,
    nearest: z.strictObject({ articleId, articleTitle: nonblank, rejectedBecause: nonblank }).optional(),
  })
  .refine(({ trail, decidedBy, nearest }) => {
    if (decidedBy === 'matcher')
      return !nearest && trail.verify?.route === 'render' && trail.matcher?.answer === NO_ARTICLE;
    const judge = trail.judge;
    if (!judge || judge.accepted || judge.unavailable) return false;
    const first = judge.verdicts[0];
    return !nearest || (nearest.articleId === first?.articleId && nearest.rejectedBecause === first.reason);
  });

export const TicketResultSchema = z.discriminatedUnion('status', [
  articleResult.refine(selectedByTrail),
  noMatch,
  z
    .strictObject({ ...resultBase, status: z.literal('deferred'), action: nonblank })
    .refine(
      ({ trail, flags }) =>
        !trail.matcher &&
        trail.rules?.kind !== 'decided' &&
        trail.classifier?.kind !== 'decided' &&
        trail.classifier?.kind !== 'error' &&
        !flags.lowConfidence,
    ),
  z.strictObject({ ...resultBase, status: z.literal('failed'), action: nonblank, error: nonblank }),
]);
export type TicketResult = z.infer<typeof TicketResultSchema>;

function checkConditions(rule: RuleOutcome | undefined, rawText: string) {
  if (rule?.kind !== 'decided') return;
  for (const c of rule.explanation?.matchedConditions ?? []) {
    if (c.evidence && !rawText.includes(c.evidence)) throw new Error('Missing rule condition evidence');
  }
}

function checkTrail(trail: Trail, rawText: string, ids: Set<string>) {
  checkConditions(trail.rules, rawText);
  if (trail.matcher) makeMatcherOutputSchema([...ids]).parse(trail.matcher);
  if (trail.classifier && 'top' in trail.classifier) {
    for (const option of trail.classifier.top) {
      if (option.articleId !== NO_ARTICLE && !ids.has(option.articleId))
        throw new Error('Unknown classifier article');
    }
  }
  for (const candidate of trail.verify?.candidates ?? []) {
    if (!rawText.includes(candidate.evidence)) throw new Error('Missing verified span');
  }
}

/** Check a parsed result against the unchanged ticket and this run's article set. */
export function checkTicketResult(row: TicketResult, ticket: ParsedTicket, articles: readonly Article[]) {
  if (row.ticketId !== ticket.id) throw new Error('Wrong ticket');
  checkTrail(row.trail, ticket.rawText, new Set(articles.map((a) => a.id)));
  if (row.status === 'no_match' && row.nearest) {
    const nearest = row.nearest;
    if (articles.find((a) => a.id === nearest.articleId)?.title !== nearest.articleTitle)
      throw new Error('Wrong nearest title');
  }
  if (!('articleId' in row)) return;
  if (requiresChildError(ticket, row.articleId) !== (row.status === 'needs_child_error'))
    throw new Error('Wrong wrapper status');
  if ('evidence' in row && !ticket.rawText.includes(row.evidence)) throw new Error('Missing evidence');
  checkArticle(row, articles);
}

function checkArticle(row: z.infer<typeof articleResult>, articles: readonly Article[]) {
  const article = articles.find((a) => a.id === row.articleId);
  if (
    article?.title !== row.articleTitle ||
    article.resolution_steps.length !== row.resolutionSteps.length ||
    article.resolution_steps.some((step, i) => row.resolutionSteps[i] !== step)
  )
    throw new Error('Mismatched article fields');
}

/** The results file. Specification: docs/specs/06-render-and-output.md */
export const RunOutputSchema = z.object({
  run: z.object({
    tiers: z
      .array(z.union([z.literal(1), z.literal(2), z.literal(3)]))
      .min(1)
      .refine((t) => t.every((v, i) => !i || t[i - 1]! < v)),
    judgePolicy: z.enum(['auto', 'always', 'off']),
    startedAt: z.iso.datetime(),
    generationId: z.uuid().optional(),
    ticketsFile: z.string(),
    kbSource: z.enum(['endpoint', 'snapshot']),
    kbArticleCount: z.number().int().nonnegative(),
    models: z.object({
      classifier: z.string().nullable(),
      matcher: z.string().nullable(),
      judge: z.string().nullable(),
    }),
  }),
  summary: z.object({
    duplicateIds: z.array(
      z.strictObject({ ticketId: nonblank, positions: z.array(z.number().int().positive()).min(2) }),
    ),
    total: z.number().int().nonnegative(),
    byStatus: z.record(ResultStatusSchema, z.number().int().nonnegative()),
    byDecider: z.record(DeciderSchema, z.number().int().nonnegative()),
    lowConfidence: z.number().int().nonnegative(),
    modelCalls: z.number().int().nonnegative(),
  }),
  /** Same order as the input tickets. */
  results: z.array(TicketResultSchema),
});
export type RunOutput = z.infer<typeof RunOutputSchema>;

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

/** One entry of eval/golden.json (and of the proposal, eval/expected.json). Specification: docs/specs/08-evaluation.md */
export const ExpectedLabelSchema = z
  .looseObject({
    ticket_id: nonblank,
    expected_status: z.enum(['matched', 'needs_child_error', 'no_match']),
    /** Empty for no_match. A result is correct when its article is in the list. */
    expected_article_ids: z.array(z.string()),
    confidence: z.string().optional(),
    evidence: z.string().optional(),
    notes: z.string().optional(),
    /** Present once a person has confirmed the label. */
    reviewed_by: z.string().optional(),
    reviewed_at: z.string().optional(),
  })
  .refine((l) => (l.expected_status === 'no_match') === (l.expected_article_ids.length === 0), {
    message: 'expected_article_ids is empty exactly when the status is no_match',
    path: ['expected_article_ids'],
  });
export type ExpectedLabel = z.infer<typeof ExpectedLabelSchema>;

export const ExpectedLabelsSchema = z.array(ExpectedLabelSchema);

export const ThresholdSetSchema = z.strictObject({
  classifier: z.strictObject({ minProbability: unit, minGap: unit }),
  matcher: z.strictObject({ minConfidence: unit }),
});
export type ThresholdSet = z.infer<typeof ThresholdSetSchema>;

const identity = { provider: nonblank, modelId: nonblank };
const override = z.discriminatedUnion('stage', [
  z.strictObject({
    ...identity,
    stage: z.literal('classifier'),
    values: ThresholdSetSchema.shape.classifier,
  }),
  z.strictObject({ ...identity, stage: z.literal('matcher'), values: ThresholdSetSchema.shape.matcher }),
]);
const overrides = z.array(override).refine((entries) => {
  const keys = entries.map(({ stage, provider, modelId }) => JSON.stringify([stage, provider, modelId]));
  return new Set(keys).size === entries.length;
}, 'Duplicate stage, provider and model threshold override');

export const ThresholdsFileSchema = z.union([
  z.strictObject({ default: ThresholdSetSchema, overrides }),
  // Older empty provider maps carry no model-specific data.
  z
    .strictObject({ default: ThresholdSetSchema, providers: z.strictObject({}) })
    .transform(({ default: defaults }) => ({ default: defaults, overrides: [] })),
]);
export type ThresholdsFile = z.infer<typeof ThresholdsFileSchema>;
