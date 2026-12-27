import { createHash } from 'node:crypto';
import { classifierInstructions, judgeInstructions, matcherInstructions, noneCriterion } from './index.js';

function digest(text: string) {
  return createHash('sha256').update(text).digest('hex');
}

// Hash the exact static text, independent of JSON indentation or agent implementation.
export const promptVersions = Object.freeze({
  classifier: digest(JSON.stringify([classifierInstructions, noneCriterion])),
  matcher: digest(matcherInstructions),
  judge: digest(judgeInstructions),
});
