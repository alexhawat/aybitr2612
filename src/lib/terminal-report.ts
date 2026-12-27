import type { Measurements } from './measurements.js';
import type { RunOutput, TicketResult } from './schemas.js';
import { formatTicketDetails, terminalText } from './ticket-details.js';

function auditLines(metrics: Measurements) {
  const disagreements = [],
    errors = [];
  for (const { ticketId, audit } of metrics.rows) {
    if (!audit) continue;
    if ('error' in audit) errors.push(terminalText(ticketId + ' ' + audit.error));
    else if (!audit.agrees)
      disagreements.push(terminalText(ticketId + ' ' + audit.articleId + ' vs ' + audit.matcherAnswer));
  }
  if (!metrics.rows.some((r) => r.audit)) return [];
  return ['Audit disagreements', ...disagreements, 'Audit errors', ...errors];
}

const status = {
  matched: 'Matched',
  needs_child_error: 'Needs child error',
  no_match: 'No match',
  deferred: 'Deferred',
  failed: 'Failed',
};
const decider = {
  rule: 'Rule',
  classifier: 'Classifier',
  matcher: 'Matcher',
  'matcher+judge': 'Matcher + judge',
};
const separator = '  ·  ';

function decision(row: TicketResult) {
  const who = 'decidedBy' in row ? decider[row.decidedBy] : '—';
  return 'ruleId' in row ? who + ' ' + terminalText(row.ruleId) : who;
}

function cells(row: TicketResult, index: number) {
  return [
    String(index + 1),
    terminalText(row.ticketId),
    status[row.status],
    'articleId' in row ? terminalText(row.articleId) : '—',
    decision(row),
  ];
}

function table(results: TicketResult[]) {
  if (!results.length) return ['No tickets in this file.'];
  const header = ['#', 'Ticket', 'Outcome', 'Article', 'Decided by'];
  const rows = results.map(cells);
  const widths = header.map((name) => name.length);
  for (const row of rows)
    row.forEach((value, i) => {
      widths[i] = Math.max(widths[i]!, value.length);
    });
  const format = (row: string[]) =>
    row
      .map((value, i) => (i ? value.padEnd(widths[i]!) : value.padStart(widths[i]!)))
      .join('  ')
      .trimEnd();
  const lines = [format(header), format(widths.map((w) => '─'.repeat(w)))];
  results.forEach((result, i) => {
    lines.push(format(rows[i]!));
    if (result.flags.lowConfidence) lines.push('   ↳ Low confidence — review this selection.');
    if (result.status === 'failed') lines.push('   ↳ ' + terminalText(result.error));
  });
  return lines;
}

function counts<T extends string>(values: Record<T, number>, labels: Record<T, string>) {
  return (Object.keys(labels) as T[])
    .filter((key) => values[key])
    .map((key) => labels[key] + ' ' + values[key])
    .join(separator);
}

function duration(ms: number) {
  return ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(2) + ' s';
}

function usage(totals: Measurements['totals']['primary']) {
  const { calls, attempts, inputTokens, outputTokens, costUsd } = totals;
  if (!calls) return 'No model calls';
  const cost =
    costUsd === null
      ? 'Cost unavailable'
      : '$' + costUsd.toLocaleString('en-US', { maximumSignificantDigits: 5 });
  const stats = [calls + (calls === 1 ? ' call' : ' calls')];
  if (attempts !== calls) stats.push(attempts + ' attempts');
  stats.push(
    (inputTokens?.toLocaleString('en-US') ?? '?') +
      ' input / ' +
      (outputTokens?.toLocaleString('en-US') ?? '?') +
      ' output tokens',
    cost,
  );
  return stats.join(separator);
}

function batch({ results, summary }: RunOutput, timing: string) {
  const { total, byStatus, byDecider } = summary;
  const title = total + (total === 1 ? ' ticket' : ' tickets') + separator + timing;
  const lines = ['', 'AYBI  |  ' + title, '', ...table(results), ''];
  for (const { ticketId, positions } of summary.duplicateIds)
    lines.push('Duplicate ' + terminalText(ticketId) + ' at rows ' + positions.join(','));
  if (total) lines.push('Outcome     ' + counts(byStatus, status));
  const sources = counts(byDecider, { ...decider, rule: 'Rules' });
  if (sources) lines.push('Decisions   ' + sources);

  return lines;
}

// Keep long KB steps aligned under their text, leaving unbroken identifiers intact.
function wrap(line: string, width: number) {
  const indent = ' '.repeat(line.match(/^ *(?:- |[0-9]+[.] )?/)![0].length);
  const parts: string[] = [];
  while (line.length > width) {
    const split = line.lastIndexOf(' ', width);
    if (split <= indent.length) break;
    parts.push(line.slice(0, split));
    line = indent + line.slice(split + 1);
  }
  return [...parts, line];
}

function paste(row: TicketResult, timing: string) {
  const heading = [terminalText(row.ticketId), status[row.status]];
  if ('decidedBy' in row) heading.push(decision(row));
  const lines = ['', 'AYBI  |  ' + heading.join(separator)];
  if (row.flags.lowConfidence) lines.push('Low confidence — review this selection.');
  if (row.status === 'failed') lines.push('Failure — ' + terminalText(row.error));
  const width = Math.min(process.stdout.columns || 80, 88);
  lines.push(
    ...formatTicketDetails(row)
      .split('\n')
      .flatMap((line) => wrap(line, width)),
  );
  lines.push('', 'Run         ' + timing);
  return lines;
}

export function formatReport(output: RunOutput, metrics: Measurements) {
  const { run, results, summary } = output;
  const timing =
    duration(metrics.elapsedMs) + separator + 'KB ' + run.kbSource + ' (' + run.kbArticleCount + ' articles)';
  const pasted = run.ticketsFile === '-' && results.length === 1;
  const lines = pasted ? paste(results[0]!, timing) : batch(output, timing);
  if (
    run.models.matcher &&
    metrics.rows.some((row) =>
      row.calls.some((call) => call.stage === 'matcher' && call.purpose === 'primary'),
    )
  )
    lines.push('Matcher     ' + terminalText(run.models.matcher));
  lines.push('Usage       ' + usage(metrics.totals.primary));
  const audit = auditLines(metrics);
  if (audit.length || metrics.totals.audit.calls) {
    lines.push(
      'Audit       ' + usage(metrics.totals.audit),
      'Timing      Primary ' +
        duration(metrics.primaryElapsedMs) +
        separator +
        'Audit ' +
        duration(metrics.auditMs),
      '',
      ...audit,
    );
  }
  if (summary.byStatus.needs_child_error && !pasted)
    lines.push('', 'Needs child error — open the failed child run and resubmit its error.');
  return lines.join('\n');
}
