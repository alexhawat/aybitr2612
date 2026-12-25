/**
 * Matcher agent: ranked candidates with quoted evidence.
 * Specification: docs/specs/05-matcher-verify-judge.md
 */
import type { Agent } from '@mastra/core/agent';
import { NotImplementedError } from '../../lib/not-implemented.js';

export const MATCHER_AGENT_ID = 'matcher';

export function createMatcherAgent(_model: string): Agent {
  throw new NotImplementedError('createMatcherAgent', 'stage 4');
}
