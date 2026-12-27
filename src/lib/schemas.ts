/**
 * Data contracts: every object that crosses a step boundary.
 * Specification: docs/specs/01-data-contracts.md
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

/** One element of the tickets file. The ID is inside the text, not a field. */
export const RawTicketSchema = z.looseObject({
  ticket_info: z.string().min(1),
  /** Not in the sample data. Used only when the text carries no ID. */
  id: z.string().min(1).optional(),
});
export type RawTicket = z.infer<typeof RawTicketSchema>;

const nonblank = z.string().regex(/\S/);

export const ArticleSchema = z.looseObject({
  id: nonblank.refine((id) => id === id.trim() && id !== 'none'),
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

export const TicketFlagsSchema = z.object({
  /** innermostError is empty. */
  emptyError: z.boolean(),
  /** The message is only a wrapper with no underlying error. */
  wrapperOnly: z.boolean(),
  /** The message appears cut off. A weak hint only. */
  truncated: z.boolean(),
  hasDescription: z.boolean(),
  /** The category is absent or the ticket system's default best guess. */
  defaultCategory: z.boolean(),
});
export type TicketFlags = z.infer<typeof TicketFlagsSchema>;

export const ParsedTicketSchema = z.object({
  id: z.string().min(1),
  title: z.string().nullable(),
  environment: z.string().nullable(),
  jobName: z.string().nullable(),
  start: z.string().nullable(),
  end: z.string().nullable(),
  durationSeconds: z.number().nonnegative().nullable(),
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
});
export type ParsedTicket = z.infer<typeof ParsedTicketSchema>;

// ---------------------------------------------------------------------------
// Tier 1: rules
// ---------------------------------------------------------------------------

export const RuleHintReasonSchema = z.enum([
  'article_changed',
  'article_missing',
  'conflict',
  'category_mismatch',
  'rules_disabled',
]);

export const RuleHintSchema = z.object({
  ruleId: z.string(),
  articleId: z.string(),
  reason: RuleHintReasonSchema,
});
export type RuleHint = z.infer<typeof RuleHintSchema>;

export const RuleOutcomeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('decided'),
    articleId: z.string(),
    ruleId: z.string(),
    /** The matched text. May be empty for guard-only rules. */
    evidence: z.string(),
  }),
  z.object({ kind: z.literal('hint'), hints: z.array(RuleHintSchema).min(1) }),
  z.object({ kind: z.literal('none') }),
]);
export type RuleOutcome = z.infer<typeof RuleOutcomeSchema>;

// ---------------------------------------------------------------------------
// Tier 2: classifier
// ---------------------------------------------------------------------------

export const DecisionProviderSchema = z.enum(['openai', 'typesafe']);
export type DecisionProvider = z.infer<typeof DecisionProviderSchema>;

export const ClassifierOptionSchema = z.object({
  /** An article ID, or "none". */
  articleId: z.string(),
  /** Null when the provider returns no probabilities. */
  probability: z.number().min(0).max(1).nullable(),
});

const classifierTop = z.array(ClassifierOptionSchema).max(3);

export const ClassifierOutcomeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('decided'),
    articleId: z.string(),
    top: classifierTop,
    provider: DecisionProviderSchema,
    modelId: z.string(),
  }),
  z.object({
    kind: z.literal('hint'),
    top: classifierTop,
    provider: DecisionProviderSchema,
    modelId: z.string(),
    /** Why it did not decide. */
    reason: z.string(),
  }),
  z.object({ kind: z.literal('skipped'), reason: z.string() }),
  z.object({ kind: z.literal('error'), reason: z.string() }),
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
  articleId: nonblank,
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
]);
export type VerifyReason = z.infer<typeof VerifyReasonSchema>;

export const VerifyOutcomeSchema = z
  .object({
    route: z.enum(['render', 'judge']),
    reasons: z.array(VerifyReasonSchema),
    /** Candidates whose evidence passed the check. */
    candidates: z.array(CandidateSchema),
  })
  .refine((o) => (o.route === 'render') === (o.reasons.length === 0), {
    message: 'Route is "render" exactly when there are no reasons',
    path: ['route'],
  });
export type VerifyOutcome = z.infer<typeof VerifyOutcomeSchema>;

export const JudgeVerdictSchema = z.object({
  articleId: z.string(),
  explains: z.boolean(),
  reason: z.string(),
});

export const JudgeOutcomeSchema = z.object({
  /** One per candidate checked, in order. */
  verdicts: z.array(JudgeVerdictSchema).max(3),
  /** The first candidate the judge accepted. */
  accepted: z.string().nullable(),
  /** True when a judge call failed and a candidate could not be confirmed. */
  unavailable: z.boolean(),
});
export type JudgeOutcome = z.infer<typeof JudgeOutcomeSchema>;

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

/** matched, needs_child_error and no_match are the names in eval/golden.json. */
export const ResultStatusSchema = z.enum(['matched', 'needs_child_error', 'no_match', 'failed']);
export type ResultStatus = z.infer<typeof ResultStatusSchema>;

export const DeciderSchema = z.enum(['rule', 'classifier', 'matcher', 'matcher+judge']);
export type Decider = z.infer<typeof DeciderSchema>;

export const ResultFlagsSchema = z.object({
  /** Matcher and judge disagreed, or the judge was unavailable. */
  lowConfidence: z.boolean(),
  /** Articles came from the snapshot, not the endpoint. */
  kbFromSnapshot: z.boolean(),
});

/** How far the ticket got, tier by tier. */
export const TrailSchema = z.object({
  rules: RuleOutcomeSchema.optional(),
  classifier: ClassifierOutcomeSchema.optional(),
  matcher: z
    .object({
      answer: z.string(),
      confidence: z.number(),
      candidates: z.array(CandidateSchema),
      summary: z.string(),
    })
    .optional(),
  verify: VerifyOutcomeSchema.optional(),
  judge: JudgeOutcomeSchema.optional(),
});
export type Trail = z.infer<typeof TrailSchema>;

const resultBase = {
  ticketId: z.string().min(1),
  /** What failed, in one sentence. */
  summary: z.string(),
  flags: ResultFlagsSchema,
  trail: TrailSchema,
};

const articleFields = {
  articleId: z.string(),
  articleTitle: z.string(),
  /** Copied from the article unchanged. */
  resolutionSteps: z.array(z.string()).min(1),
  decidedBy: DeciderSchema,
  ruleId: z.string().optional(),
  /** Literal text from the ticket. Classifier decisions have none. */
  evidence: z.string().optional(),
  reasoning: z.string().optional(),
};

export const TicketResultSchema = z.discriminatedUnion('status', [
  z.object({
    ...resultBase,
    status: z.literal('matched'),
    ...articleFields,
    /** Optional note, for example that a job run output must be read. */
    action: z.string().optional(),
  }),
  z.object({
    ...resultBase,
    status: z.literal('needs_child_error'),
    ...articleFields,
    action: z.string(),
  }),
  z.object({
    ...resultBase,
    status: z.literal('no_match'),
    decidedBy: DeciderSchema,
    action: z.string(),
    /** The closest article and why it was rejected, when there is one. */
    nearest: z
      .object({ articleId: z.string(), articleTitle: z.string(), rejectedBecause: z.string() })
      .optional(),
  }),
  z.object({
    ...resultBase,
    status: z.literal('failed'),
    action: z.string(),
    error: z.string(),
  }),
]);
export type TicketResult = z.infer<typeof TicketResultSchema>;

/** The results file. Specification: docs/specs/06-render-and-output.md */
export const RunOutputSchema = z.object({
  run: z.object({
    startedAt: z.string(),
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
    ticket_id: z.string().min(1),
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

export const ThresholdSetSchema = z.object({
  classifier: z.object({
    minProbability: z.number().min(0).max(1),
    minGap: z.number().min(0).max(1),
  }),
  matcher: z.object({ minConfidence: z.number().min(0).max(1) }),
});
export type ThresholdSet = z.infer<typeof ThresholdSetSchema>;

/** eval/thresholds.json: a default set, with optional overrides per provider. */
export const ThresholdsFileSchema = z.object({
  default: ThresholdSetSchema,
  providers: z.partialRecord(DecisionProviderSchema, ThresholdSetSchema),
});
export type ThresholdsFile = z.infer<typeof ThresholdsFileSchema>;
