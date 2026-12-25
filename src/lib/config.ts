/**
 * Environment and command-line settings, and provider selection.
 * Specification: docs/specs/07-cli-and-config.md
 */
import type { DecisionProvider } from './schemas.js';
import { NotImplementedError } from './not-implemented.js';

export type Tier2Setting = 'auto' | 'off' | DecisionProvider;

export interface ResolveOptions {
  ticketsFile: string;
  outFile: string;
  tier2: Tier2Setting;
  rulesDecide: boolean;
  audit: boolean;
  concurrency: number;
  offlineKb: boolean;
}

export interface ProviderPlan {
  /** Null when tier 2 is off or no key is available. */
  classifier: { provider: DecisionProvider; modelId: string; mayDecide: boolean } | null;
  /** Null when no chat key is available. */
  matcherModel: string | null;
  judgeModel: string | null;
  judgeMode: 'llm' | 'decision';
}

export const DEFAULTS = {
  outFile: 'out/results.json',
  concurrency: 4,
  kbSnapshot: 'data/kb-articles.json',
  thresholdsFile: 'eval/thresholds.json',
} as const;

/** Reads flags and environment into options. */
export function parseResolveArgs(_argv: readonly string[], _env: NodeJS.ProcessEnv): ResolveOptions {
  throw new NotImplementedError('parseResolveArgs', 'stage 4');
}

/** Picks classifier, matcher and judge from the available keys. */
export function selectProviders(_tier2: Tier2Setting, _env: NodeJS.ProcessEnv): ProviderPlan {
  throw new NotImplementedError('selectProviders', 'stage 4');
}
