import type { RunConfig } from '../config.js';
import type { Measurements } from '../measurements.js';
import type { RunOutput, ThresholdSet } from '../schemas.js';
import type { score } from '../scoring.js';

export type RunArm = (
  config: RunConfig,
  settings?: {
    matcherThreshold?: number;
    classifierThresholds?: ThresholdSet['classifier'];
  },
) => Promise<{ output: RunOutput; metrics: Measurements; rawMatcher?: Record<string, string> }>;

function rateLine(name: string, rate: { numerator: number; denominator: number; value: number | null }) {
  const value = rate.value === null ? 'N/A' : (100 * rate.value).toFixed(2) + '%';
  return [name.padEnd(30), rate.numerator + '/' + rate.denominator, value].join('  ');
}

export function metricTable(scores: ReturnType<typeof score>) {
  const { byDecider, ...rates } = scores;
  const lines = Object.entries(rates).flatMap(([name, rate]) =>
    typeof rate === 'object' && 'numerator' in rate ? [rateLine(name, rate)] : [],
  );
  for (const [name, row] of Object.entries(byDecider)) {
    lines.push(rateLine(name + ' share', row.share), rateLine(name + ' accuracy', row.accuracy));
  }
  return lines.join('\n');
}
