/** Deterministic rule evaluation and evidence extraction per spec 03. */
import type { Article, ParsedTicket, RuleCondition, RuleHit, RuleOutcome } from './schemas.js';
import type { Rule } from './rules.js';

export type RulesMode = 'off' | 'hint' | 'decide';

interface Match {
  rule: Rule;
  patterns: { condition: string; offset: number; length: number }[];
  guards: RuleCondition[];
  start: number;
  end: number;
}

function match(ticket: ParsedTicket, rule: Rule): Match | undefined {
  let start = Infinity;
  let end = 0;
  const patterns: Match['patterns'] = [];
  for (const [index, pattern] of rule.all.entries()) {
    const found = pattern.exec(ticket.innermostError);
    if (!found) return;
    patterns.push({
      condition: rule.conditionNames?.[index] ?? 'Pattern ' + (index + 1),
      offset: found.index,
      length: found[0].length,
    });
    start = Math.min(start, found.index);
    end = Math.max(end, found.index + found[0].length);
  }
  const guarded = rule.guard?.(ticket);
  if (guarded === false) return;
  return { rule, start, end, patterns, guards: Array.isArray(guarded) ? guarded : [] };
}

/** The parser collapses CRLF to LF. Translate offsets only for the winning hit. */
function originalOffset(raw: string, offset: number) {
  let index = 0;
  for (let i = 0; i < offset; i++) {
    if (raw[index] === '\r' && raw[index + 1] === '\n') index++;
    index++;
  }
  return index;
}

function evidence({ rawText, innermostError }: ParsedTicket, { rule, start, end }: Match) {
  if (rule.id === 'R14' && !rule.all.length) return 'Activity failed because an inner activity failed';
  if (rule.id === 'R16' && !rule.all.length)
    return rawText.split(/\r\n?|\n/).find((line) => line.trimStart().startsWith('Duration:'));
  // Locate the leaf before any description, even when the description repeats the error.
  const normalized = rawText.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const description = lines.findIndex((line) => line.trim() === 'Description:');
  const body = description < 0 ? normalized : lines.slice(0, description).join('\n');
  const base = body
    .trimEnd()
    .replace(/Please see attachment for flow details\.$/, '')
    .lastIndexOf(innermostError);
  if (base < 0 || !Number.isFinite(start)) return;
  return rawText.slice(originalOffset(rawText, base + start), originalOffset(rawText, base + end));
}

// Use offsets in the winning raw span so repeated text in a description cannot
// change the original whitespace or line endings of any individual quote.
function explanation(ticket: ParsedTicket, primary: Match, span: string) {
  const { rule, patterns, guards, start } = primary;
  if (!rule.reasoning) return {};
  const matchedConditions: RuleCondition[] = patterns.map(({ condition, offset, length }) => ({
    condition,
    evidence: span.slice(originalOffset(span, offset - start), originalOffset(span, offset - start + length)),
  }));
  matchedConditions.push(...guards);
  if (rule.categoryAreas && !ticket.flags.defaultCategory && ticket.categoryArea) {
    matchedConditions.push({ condition: 'Compatible category', evidence: ticket.categoryArea });
  }
  return { explanation: { reasoning: rule.reasoning, matchedConditions } };
}

function hit(ticket: ParsedTicket, rule: Rule, article: Article | undefined): RuleHit {
  const reasons: RuleHit['reasons'] = [];
  if (!article) reasons.push('article_missing');
  else if (article.last_updated !== rule.articleLastUpdated) reasons.push('article_changed');
  if (
    !ticket.flags.defaultCategory &&
    rule.categoryAreas &&
    !rule.categoryAreas.includes(ticket.categoryArea ?? '')
  )
    reasons.push('category_mismatch');
  return { ruleId: rule.id, articleId: rule.articleId, reasons };
}

export function evaluateRules(
  ticket: ParsedTicket,
  rules: readonly Rule[],
  articles: readonly Article[],
  mode: RulesMode,
): RuleOutcome | undefined {
  if (mode === 'off') return;
  const matches = rules.map((rule) => match(ticket, rule)).filter((m) => m !== undefined);
  matches.sort((a, b) => a.rule.id.localeCompare(b.rule.id, 'en', { numeric: true }));
  const primary = matches[0];
  if (!primary) return { kind: 'none' };
  const conflict = matches.some(({ rule }) => rule.articleId !== primary.rule.articleId);
  const kb = new Map(articles.map((a) => [a.id, a]));
  const hits = matches.map(({ rule }) => {
    const record = hit(ticket, rule, kb.get(rule.articleId));
    if (conflict) record.reasons.push('conflict');
    if (mode === 'hint') record.reasons.push('rules_disabled');
    return record;
  });
  if (hits.some((h) => h.reasons.length)) return { kind: 'hint', hits };
  const span = evidence(ticket, primary);
  if (!span?.trim() || !ticket.rawText.includes(span))
    throw new Error('Rule evidence is absent from the ticket');
  return {
    kind: 'decided',
    ruleId: primary.rule.id,
    articleId: primary.rule.articleId,
    evidence: span,
    ...explanation(ticket, primary, span),
    hits,
  };
}

/** Stale and vetoed articles still vote. Missing articles remain diagnostics only. */
export function ruleVotes(outcome?: RuleOutcome): string[] {
  if (!outcome || outcome.kind === 'none') return [];
  return [
    ...new Set(outcome.hits.filter((h) => !h.reasons.includes('article_missing')).map((h) => h.articleId)),
  ];
}
