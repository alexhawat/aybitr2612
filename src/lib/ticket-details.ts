import type { TicketResult } from './schemas.js';

type Selection = Extract<TicketResult, { articleId: string }>;

// Keep controls in untrusted ticket, model and KB text inert on the terminal.
// The JSON report retains the original strings.
export function terminalText(value: string) {
  return value.replace(
    /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu,
    (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'),
  );
}

function evidence(row: Selection) {
  if (row.decidedBy === 'classifier') return ['  The classifier supplied scores only.'];
  if (row.decidedBy !== 'rule' || !row.matchedConditions) return ['  ' + terminalText(row.evidence)];
  return row.matchedConditions.map(
    ({ condition, evidence }) =>
      '  - ' + terminalText(condition) + (evidence ? ' — ' + terminalText(evidence) : ''),
  );
}

export function formatTicketDetails(row: TicketResult) {
  if (!('articleId' in row)) {
    const lines = [terminalText(row.summary)];
    if ('nearest' in row && row.nearest)
      lines.push(
        'Rejected ' + terminalText(row.nearest.articleId) + ' — ' + terminalText(row.nearest.rejectedBecause),
      );
    return [...lines, 'Next action', '  ' + terminalText(row.action)].join('\n');
  }
  const lines = [
    terminalText(row.articleId) + ' — ' + terminalText(row.articleTitle),
    '',
    'Evidence',
    ...evidence(row),
    '',
    'Reasoning',
    '  ' + terminalText(row.reasoning ?? row.summary),
  ];
  const verdict = row.trail.judge?.verdicts.find(
    (v) => v.articleId === row.articleId && v.outcome === 'accepted',
  );
  if (verdict) lines.push('  Judge — ' + terminalText(verdict.reason));
  if (row.action) lines.push('', 'Next action', '  ' + terminalText(row.action));
  lines.push(
    '',
    'Resolution',
    ...row.resolutionSteps.map((step, i) => '  ' + (i + 1) + '. ' + terminalText(step)),
  );
  return lines.join('\n');
}
