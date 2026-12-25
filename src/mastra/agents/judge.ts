/**
 * Judge agent: for one ticket and one article, does the root cause explain it.
 * Specification: docs/specs/05-matcher-verify-judge.md
 */
import type { Agent } from '@mastra/core/agent';
import { NotImplementedError } from '../../lib/not-implemented.js';

export const JUDGE_AGENT_ID = 'judge';

export function createJudgeAgent(_model: string): Agent {
  throw new NotImplementedError('createJudgeAgent', 'stage 6');
}
