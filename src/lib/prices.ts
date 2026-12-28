/**
 * Standard API list prices in USD per million tokens, copied by hand from the provider pages:
 * https://developers.openai.com/api/docs/pricing
 * https://platform.claude.com/docs/en/about-claude/pricing
 * Update `version` and `effectiveDate` with the rates. A model without a rate has an unknown cost.
 */
import type { Pricing } from './measurements.js';

const effectiveDate = '2026-12-28'; // The date the pages were read.

export const API_PRICES: Pricing = {
  version: effectiveDate,
  rates: [
    {
      provider: 'openai',
      modelId: 'gpt-6-luna',
      effectiveDate,
      input: 0.1,
      cachedInput: 0.01,
      cacheWrite: 0.125, // 30-minute lifetime, the default.
      output: 0.5,
      maxInputTokens: 272_000,
    },
    {
      provider: 'openai',
      modelId: 'gpt-6.3-astra',
      effectiveDate,
      input: 8,
      cachedInput: 0.4,
      cacheWrite: 10,
      output: 40,
      maxInputTokens: 272_000,
    },
    {
      provider: 'anthropic',
      modelId: 'claude-haiku-5-5',
      effectiveDate,
      input: 0.1,
      cachedInput: 0.01,
      cacheWrite: 0.125, // 5-minute lifetime, the default.
      output: 0.5,
      maxInputTokens: 100_000,
    },
    {
      provider: 'anthropic',
      modelId: 'claude-sonnet-5-6',
      effectiveDate,
      input: 2,
      cachedInput: 0.1,
      cacheWrite: 2.5,
      output: 10,
    },
    {
      provider: 'anthropic',
      modelId: 'claude-opus-5-6',
      effectiveDate,
      input: 4,
      cachedInput: 0.2,
      cacheWrite: 5,
      output: 20,
    },
  ],
};
