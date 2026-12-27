import classifier from './classifier.json';
import judge from './judge.json';
import haiku from './matcher-haiku.json';
import matcher from './matcher.json';

export const matcherInstructions = matcher.instructions.join('\n');
const haikuInstructions = haiku.instructions.join('\n');

export function matcherInstructionsFor(model: string | null) {
  return model === 'anthropic/claude-haiku-5-5' ? haikuInstructions : matcherInstructions;
}

export const judgeInstructions = judge.instructions.join('\n');
export const classifierInstructions = classifier.instructions.join('\n');
export const noneCriterion = classifier.noneCriterion;
