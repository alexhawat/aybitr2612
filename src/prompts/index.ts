import classifier from './classifier.json';
import judge from './judge.json';
import matcher from './matcher.json';

export const matcherInstructions = matcher.instructions.join('\n');
export const judgeInstructions = judge.instructions.join('\n');
export const classifierInstructions = classifier.instructions.join('\n');
export const noneCriterion = classifier.noneCriterion;
