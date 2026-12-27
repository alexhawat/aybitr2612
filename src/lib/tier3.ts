/** One shared matcher repair, then ordered independent judge checks. */
import { z } from 'zod';
import { resolveWithJudge, type FinalAnswer } from './policy/judge.js';
import { withRetries } from './retry.js';
import {
  JudgeOutcomeSchema,
  JudgeResponseSchema,
  makeMatcherOutputSchema,
  type Article,
  type JudgeOutcome,
  type ParsedTicket,
  type Trail,
  type VerifyOutcome,
} from './schemas.js';
import { lookupThresholds } from './thresholds.js';
import {
  matcherAdvice,
  verifyMatcherOutput,
  type Advice,
  type MatcherAdvice,
  type JudgePolicy,
} from './verify.js';

export interface MatchRequest {
  articles: Pick<Article, 'id' | 'title' | 'category' | 'symptoms' | 'root_cause'>[];
  ticket: ParsedTicket;
  advice?: MatcherAdvice;
}
export interface JudgeRequest {
  ticket: ParsedTicket;
  symptoms: string;
  root_cause: string;
}
export interface Tier3Config {
  judgePolicy: JudgePolicy;
  matcherModel: string | null;
  matcherThreshold?: number;
}

interface Attempt {
  modelId?: string;
  usage?: unknown;
}
type Stage = 'matcher' | 'judge';
type Caller<T> = (input: T, signal: AbortSignal) => Promise<Attempt & { output: unknown }>;
export interface Tier3Deps {
  beforeChatCall?: (stage: Stage) => Promise<void>;
  match: Caller<MatchRequest>;
  judge?: Caller<JudgeRequest>;
  onCall?: (info: { stage: Stage; attempts: Attempt[]; elapsedMs: number }) => void;
  onFirstAnswer?: (answer: string) => void;
  onVerify?: (elapsedMs: number) => void;
  signal?: AbortSignal;
}
type TierTrail = Pick<Trail, 'matcher' | 'verify' | 'judge'>;
export type Tier3Result =
  | { trail: TierTrail; answer: FinalAnswer; failure?: never }
  | { trail: TierTrail; answer?: never; failure: { stage: Stage | 'verify'; error: string } };

function matchRequest(ticket: ParsedTicket, articles: readonly Article[], advice?: Advice): MatchRequest {
  return {
    articles: articles.map(({ id, title, category, symptoms, root_cause }) => ({
      id,
      title,
      category,
      symptoms,
      root_cause,
    })),
    ticket,
    ...(advice ? { advice: matcherAdvice(advice, articles) } : {}),
  };
}

/** Failed attempts also count. No provider error or response text enters the trace. */
async function call<T>(stage: Stage, request: Caller<T>, input: T, deps: Tier3Deps) {
  await deps.beforeChatCall?.(stage);
  const attempts: Attempt[] = [];
  const start = performance.now();
  const result = await withRetries(
    async (signal) => {
      const attempt: Attempt = {};
      attempts.push(attempt);
      const response = await request(input, signal);
      if (!signal.aborted) {
        attempt.modelId = response.modelId;
        attempt.usage = response.usage;
      }
      return response.output;
    },
    { signal: deps.signal },
  );
  if (attempts.length) deps.onCall?.({ stage, attempts, elapsedMs: performance.now() - start });
  return result;
}

/** Native schema failures can precede local Zod parsing. Refusals never trigger repairs. */
function invalidStructure(error: unknown) {
  if (error instanceof z.ZodError) return true;
  if (!error || typeof error !== 'object') return false;
  if ('id' in error && error.id === 'STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED') return true;
  return error instanceof Error && ['AI_TypeValidationError', 'AI_JSONParseError'].includes(error.name);
}

function cause(error: unknown) {
  if (error instanceof Error && error.name === 'TimeoutError') return 'Timeout';
  if (invalidStructure(error)) return 'Invalid response';
  return 'Unavailable';
}

async function judgeCandidate(input: JudgeRequest, deps: Tier3Deps) {
  if (!deps.judge) throw new Error('Missing judge caller');
  const response = await call('judge', deps.judge, input, deps);
  if (!response.ok) return { outcome: 'unavailable' as const, reason: cause(response.error) };
  const result = JudgeResponseSchema.safeParse(response.value);
  if (!result.success) return { outcome: 'unavailable' as const, reason: 'Invalid response' };
  return {
    outcome: result.data.explains ? ('accepted' as const) : ('rejected' as const),
    reason: result.data.reason,
  };
}

async function judgeCandidates(
  ticket: ParsedTicket,
  articles: readonly Article[],
  verify: VerifyOutcome,
  deps: Tier3Deps,
) {
  const verdicts: JudgeOutcome['verdicts'] = [];
  for (const { articleId } of verify.candidates) {
    const { symptoms, root_cause } = articles.find((a) => a.id === articleId)!;
    const verdict = await judgeCandidate({ ticket, symptoms, root_cause }, deps);
    verdicts.push({ ...verdict, articleId });
    if (verdict.outcome === 'accepted') break;
  }
  return JudgeOutcomeSchema.parse({
    verdicts,
    accepted: verdicts.find((v) => v.outcome === 'accepted')?.articleId ?? null,
    unavailable: verdicts.some((v) => v.outcome === 'unavailable'),
  });
}

function minConfidence(config: Tier3Config) {
  if (config.matcherThreshold !== undefined) return config.matcherThreshold;
  const [provider, modelId] = config.matcherModel!.split('/');
  return lookupThresholds('matcher', provider!, modelId!).minConfidence;
}

function failed(trail: TierTrail, stage: Stage | 'verify', error: string): Tier3Result {
  return { trail, failure: { stage, error } };
}

interface Context {
  ticket: ParsedTicket;
  articles: readonly Article[];
  advice?: Advice;
  config: Tier3Config;
  deps: Tier3Deps;
}

async function complete(
  ctx: Context,
  trail: Required<Pick<TierTrail, 'matcher' | 'verify'>>,
): Promise<Tier3Result> {
  const { verify, matcher } = trail;
  if (verify.route === 'failed')
    return failed(trail, 'verify', verify.candidates.length ? 'Invalid response' : 'No verified candidates');
  const { ticket, articles, config, deps } = ctx;
  if (verify.route === 'judge' && !deps.judge) return failed(trail, 'judge', 'Missing credentials');
  const judge = verify.route === 'judge' ? await judgeCandidates(ticket, articles, verify, deps) : undefined;
  const answer = resolveWithJudge(matcher, verify, judge, config.judgePolicy);
  const completed = judge ? { ...trail, judge } : trail;
  if ('failure' in answer) return { trail: completed, failure: answer.failure };
  return { trail: completed, answer };
}

function recordPrediction(previous: TierTrail, deps: Tier3Deps, answer: string) {
  if (!previous.matcher) deps.onFirstAnswer?.(answer);
}

async function matchAndVerify(ctx: Context): Promise<Tier3Result> {
  const { ticket, articles, advice, config, deps } = ctx;
  const request = matchRequest(ticket, articles, advice);
  const schema = makeMatcherOutputSchema(articles.map((a) => a.id));
  const thresholds = { matcher: { minConfidence: minConfidence(config) } };
  let previous: TierTrail = {};
  for (const canRepair of [true, false]) {
    const response = await call('matcher', deps.match, request, deps);
    if (!response.ok) {
      if (canRepair && invalidStructure(response.error)) continue;
      return failed(previous, 'matcher', cause(response.error));
    }
    const result = schema.safeParse(response.value);
    if (!result.success) {
      if (canRepair) continue;
      return failed(previous, 'matcher', 'Invalid response');
    }
    const matcher = result.data;
    recordPrediction(previous, deps, matcher.answer);
    const start = performance.now();
    const verify = verifyMatcherOutput({
      rules: advice?.rules,
      classifier: advice?.classifier,
      ticket,
      articles,
      matcher,
      thresholds,
      judgePolicy: config.judgePolicy,
      canRepair,
    });
    deps.onVerify?.(performance.now() - start);
    if (verify.route !== 'retry') return complete(ctx, { matcher, verify });
    previous = { matcher, verify };
  }
  throw new Error('Unexpected verification route after repair');
}

/** For audit use undefined advice and the off policy. The caller retains earlier trail entries. */
// eslint-disable-next-line max-params -- Plan 0040 D8 fixes the five-argument public interface.
export async function runTier3(
  ticket: ParsedTicket,
  articles: readonly Article[],
  advice: Advice | undefined,
  config: Tier3Config,
  deps: Tier3Deps,
): Promise<Tier3Result> {
  if (!config.matcherModel) return failed({}, 'matcher', 'Missing credentials');
  return matchAndVerify({ ticket, articles, advice, config, deps });
}
