import { NO_ARTICLE, type RuleHit, type TicketResult } from './schemas.js';

type Selection = Extract<TicketResult, { articleId: string }>;

// Keep controls in untrusted ticket, model and KB text inert on the terminal.
// The JSON report retains the original strings.
export function terminalText(value: string) {
  return value.replace(
    /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu,
    (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'),
  );
}

const reasons: Record<RuleHit['reasons'][number], string> = {
  article_missing: 'Article missing from the KB (diagnostic only).',
  article_changed: 'KB article version differs from the rule.',
  category_mismatch: 'Ticket category is outside the rule’s allowed categories.',
  conflict: 'Rules pointed to different articles.',
  rules_disabled: 'Rules were set to hint only.',
};

function comparison(row: TicketResult, suggestion: string) {
  if (row.status === 'deferred' || row.status === 'failed') return 'No final decision (' + row.status + ').';
  const final = row.status === 'no_match' ? NO_ARTICLE : row.articleId;
  const outcome = final === suggestion ? 'Agrees' : 'Disagrees';
  return outcome + ' with final decision (' + terminalText(final) + ').';
}

function hints(row: TicketResult) {
  const { rules, classifier } = row.trail;
  const lines: string[] = [];
  if (rules?.kind === 'hint') {
    for (const hit of rules.hits) {
      const why = hit.reasons.map((r) => reasons[r]).join(' ') || 'Another rule hit blocked a decision.';
      lines.push(
        '  Tier 1 · ' + terminalText(hit.ruleId) + ' → ' + terminalText(hit.articleId),
        '    ' + why + ' ' + comparison(row, hit.articleId),
      );
    }
  }
  if (classifier?.kind === 'hint') {
    const { articleId, probability } = classifier.top[0]!;
    const score = probability === null ? '' : ' (probability ' + probability + ')';
    lines.push(
      '  Tier 2 · ' +
        terminalText(classifier.provider + '/' + classifier.modelId) +
        ' → ' +
        terminalText(articleId) +
        score,
      '    ' + terminalText(classifier.reason) + '. ' + comparison(row, articleId),
    );
  }
  return lines.length ? ['', 'Hints', ...lines] : [];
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
    return [...lines, '', 'Next action', '  ' + terminalText(row.action), ...hints(row)].join('\n');
  }
  const lines = [
    terminalText(row.articleId) + ' — ' + terminalText(row.articleTitle),
    ...(row.action ? ['', 'Next action', '  ' + terminalText(row.action)] : []),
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
  lines.push(...hints(row));
  lines.push(
    '',
    'Resolution',
    ...row.resolutionSteps.map((step, i) => '  ' + (i + 1) + '. ' + terminalText(step)),
  );
  return lines.join('\n');
}
