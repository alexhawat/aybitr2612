import type { ComparedRow } from './compare.js';
import type { pairArms } from './judge-replay.js';

type NumberOrNull = number | null;
function value(n: NumberOrNull) {
  return n === null ? 'N/A' : String(+n.toPrecision(6));
}
function signed(n: NumberOrNull) {
  return n !== null && n > 0 ? '+' + value(n) : value(n);
}
function rate(r: { numerator: number; denominator: number }) {
  return (
    r.numerator +
    '/' +
    r.denominator +
    ' ' +
    (r.denominator ? value((100 * r.numerator) / r.denominator) + '%' : 'N/A')
  );
}
function list(ids: string[]) {
  return ids.length + ' ' + ids.join(',');
}

function mainRow(row: ComparedRow) {
  const { tiers, models, judgePolicy } = row.output.run;
  const usage = row.metrics.totals.primary;
  return [
    row.order,
    tiers.join(','),
    row.rulesMode,
    models.classifier ?? '-',
    models.matcher ?? '-',
    models.judge ?? '-',
    judgePolicy,
    row.inputs,
    row.decisions,
    row.deferrals,
    row.failures,
    rate(row.score.coverage),
    rate(row.score.exact),
    rate(row.decidedAccuracy),
    rate(row.score.falseMatchRate),
    usage.calls,
    usage.attempts,
    value(usage.inputTokens),
    value(usage.outputTokens),
    value(row.costUsd),
    value(row.usdPerInput),
    value(row.primarySeconds),
    value(row.throughput),
    value(row.meanMs),
    value(row.p50Ms),
    value(row.p95Ms),
  ].join('\t');
}

function roleRows(row: ComparedRow) {
  const lines = [];
  for (const [stage, r] of Object.entries(row.roles)) {
    lines.push(
      [
        row.order,
        stage,
        r.reached,
        r.calls,
        r.retries,
        value(r.inputTokens),
        value(r.outputTokens),
        r.cachedTokens,
        value(r.costUsd),
        value(r.elapsedMs),
        r.auth.join(',') || '-',
        r.revisions.map((id) => id ?? 'unconfirmed').join(',') || '-',
      ].join('\t'),
    );
  }
  return lines;
}
function diagnostics(row: ComparedRow) {
  const lines = [];
  const { audit, replay } = row;
  if (audit) {
    lines.push(
      [
        'Audit ' + row.order,
        'primary ' + rate(audit.primary),
        'matcher ' + rate(audit.matcher),
        'disagreement ' + rate(audit.disagreement),
        'errors ' + list(audit.errorIds),
      ].join(' | '),
    );
  }
  if (replay) {
    lines.push(
      [
        'Off-policy replay ' + row.order,
        'off ' + rate(replay.offExact),
        'enabled ' + rate(replay.enabledExact),
        'corrections ' + list(replay.corrections),
        'regressions ' + list(replay.regressions),
        'changed wrong ' + list(replay.changedWrong),
      ].join(' | '),
    );
    if (!row.roles.judge.calls) lines.push('Judge quality unmeasured for arm ' + row.order);
  }
  return lines;
}
export function comparisonTable(
  arms: ComparedRow[],
  paired: ReturnType<typeof pairArms>,
  cost: NumberOrNull,
) {
  const lines = [
    'Dev comparison. Low effort, independent runs. USD excludes local compute.',
    '#\tTiers\tRules\tClassifier\tMatcher\tJudge\tPolicy\tInputs\tDecisions\tDeferred\tFailed\tCoverage\tExact\tDecided accuracy\tFalse matches\tCalls\tAttempts\tIn\tOut\tUSD\tUSD/input\tSeconds\tInputs/s\tMean ms\tp50 ms\tp95 ms',
    ...arms.map(mainRow),
    '#\tRole\tReached\tCalls\tRetries\tIn\tOut\tCached\tUSD\tRole ms\tAuth\tRevisions',
    ...arms.flatMap(roleRows),
    '#\tTier\tReached\tUSD/reached\tms/reached',
    ...arms.flatMap((a) =>
      a.tiers.map((t, i) =>
        [a.order, i + 1, t.reached, value(t.costPerReached), value(t.msPerReached)].join('\t'),
      ),
    ),
    '#\tRaw classifier\tClassifier coverage\tRaw matcher\tFinal choice',
    ...arms.map((a) =>
      [
        a.order,
        a.output.run.tiers.includes(2) ? rate(a.rawClassifier) : 'N/A',
        a.output.run.tiers.includes(2) ? rate(a.classifierCoverage) : 'N/A',
        a.output.run.tiers.includes(3) ? rate(a.rawMatcher) : 'N/A',
        rate(a.finalChoice),
      ].join('\t'),
    ),
    'Signed changes versus the listed baseline. Rates in percentage points.',
    '#\tBaseline\tExact pp\tFalse match pp\tFailures\tUSD\tUSD/input\tSeconds\tMean ms\tp50 ms\tp95 ms',
    ...arms.slice(1).map((a) => [a.order, a.baseline, ...Object.values(a.delta).map(signed)].join('\t')),
    'Total experiment USD ' + value(cost),
    ...arms.flatMap(diagnostics),
  ];
  if (paired.length) {
    lines.push('Full runs include matcher variation. Paired scores use identical judge inputs and routing.');
    const excluded = arms.filter((a) => !a.rankEligible).map((a) => a.order);
    if (excluded.length)
      lines.push('Excluded from ranking due to unconfirmed or unmeasured roles: ' + excluded.join(', '));
  }
  for (const p of paired)
    lines.push(
      [
        p.left + ' vs ' + p.right,
        'changed answers ' + list(p.changedAnswers),
        'changed candidates ' + list(p.changedCandidates),
        'changed routes ' + list(p.changedRoutes),
        'identical ' + p.identicalCount,
        rate(p.leftExact),
        rate(p.rightExact),
      ].join('\t'),
    );
  return lines.join('\n');
}
