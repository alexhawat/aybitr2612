import { createHash } from 'node:crypto';
import { classifierInstructions, judgeInstructions, matcherInstructionsFor, noneCriterion } from './index.js';

function digest(text: string) {
  return createHash('sha256').update(text).digest('hex');
}

// Hash the exact static text, independent of JSON indentation or agent implementation.
export function promptVersions(matcherModel: string | null) {
  return Object.freeze({
    classifier: digest(JSON.stringify([classifierInstructions, noneCriterion])),
    matcher: digest(matcherInstructionsFor(matcherModel)),
    judge: digest(judgeInstructions),
  });
}
