/**
 * Coverage ratchet: fails when line or branch coverage of src/lib drops below
 * coverage-baseline.json. Raise the baseline when coverage improves; never
 * lower it. Usage: tsx scripts/ci/check-coverage-ratchet.ts [--update]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export interface Coverage {
  lines: number;
  branches: number;
}

const TOLERANCE = 0.01;

export function compareCoverage(baseline: Coverage, current: Coverage): { ok: boolean; drops: string[] } {
  const drops = (['lines', 'branches'] as const)
    .filter((key) => current[key] + TOLERANCE < baseline[key])
    .map((key) => `${key}: ${current[key]}% is below the baseline ${baseline[key]}%`);
  return { ok: drops.length === 0, drops };
}

function readCurrent(): Coverage {
  const summary = JSON.parse(readFileSync('coverage/coverage-summary.json', 'utf8')) as {
    total: { lines: { pct: number }; branches: { pct: number } };
  };
  return { lines: summary.total.lines.pct, branches: summary.total.branches.pct };
}

function main(): void {
  const current = readCurrent();
  if (process.argv.includes('--update')) {
    writeFileSync('coverage-baseline.json', JSON.stringify(current, null, 2) + '\n');
    console.log(`Coverage baseline set to lines ${current.lines}%, branches ${current.branches}%.`);
    return;
  }
  const baseline = JSON.parse(readFileSync('coverage-baseline.json', 'utf8')) as Coverage;
  const { ok, drops } = compareCoverage(baseline, current);
  if (!ok) {
    for (const drop of drops) console.error(`Coverage dropped. ${drop}`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `Coverage holds: lines ${current.lines}% (baseline ${baseline.lines}%), branches ${current.branches}% (baseline ${baseline.branches}%).`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
