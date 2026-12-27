import { expect, it } from 'vitest';
import { formatTicketDetails, terminalText } from '../src/lib/ticket-details.js';
import { ticket } from './fixtures/tickets.js';
import snapshot from '../data/kb-articles.json';
import type { Trail, ParsedTicket } from '../src/lib/schemas.js';
import { renderResult, renderFailure } from '../src/lib/render.js';

const articles = snapshot;
const quote = '“First”  result\r\nsecond line';
function parsed(id = 'test', wrapperOnly = false): ParsedTicket {
  const rawText = id === 'test' ? quote : ticket(id).ticket_info;
  return {
    id,
    rawText,
    innermostError: wrapperOnly ? '' : rawText,
    title: null,
    jobName: null,
    environment: null,
    start: null,
    end: null,
    durationSeconds: null,
    description: null,
    category: null,
    categoryArea: null,
    categoryRule: null,
    targetChain: [],
    flags: {
      wrapperOnly,
      emptyError: wrapperOnly,
      truncated: false,
      defaultCategory: true,
      hasDescription: false,
    },
  };
}
function rule(articleId: string, evidence: string): Trail {
  const ruleId = 'R14';
  return {
    rules: { kind: 'decided', ruleId, articleId, evidence, hits: [{ articleId, ruleId, reasons: [] }] },
  };
}
const base = { ticket: parsed(), articles, kbFromSnapshot: true, tiers: [1, 2, 3] };
const first = { articleId: 'KB-015', reasoning: 'Network', evidence: quote };
const second = { ...first, articleId: 'KB-011', reasoning: 'Date' };
const candidates = [first, second];
const matcher = { answer: first.articleId, summary: 'Connection failed.', candidates, confidence: 1 };
const verify = { route: 'judge', reasons: [], candidates } as const;
const rejected = { articleId: first.articleId, outcome: 'rejected', reason: 'Offline' } as const;
const judgement: Trail = {
  matcher,
  verify: { ...verify, reasons: [] },
  judge: {
    verdicts: [rejected, { articleId: second.articleId, outcome: 'accepted', reason: 'Invalid date' }],
    accepted: second.articleId,
    unavailable: false,
  },
};

it('renders three KB-009 wrappers with all steps and no inferred leaf', () => {
  for (const id of ['INC-76510', 'INC-39260', 'INC-92238']) {
    const t = parsed(id, true);
    const evidence = 'Activity failed because an inner activity failed';
    const row = renderResult({ ...base, ticket: t, trail: rule('KB-009', evidence) });
    expect(row).toMatchObject({
      ticketId: id,
      status: 'needs_child_error',
      articleId: 'KB-009',
      resolutionSteps: articles[8]!.resolution_steps,
      evidence,
      summary: articles[8]!.title,
      action: expect.stringMatching(/child/i),
    });
  }
});
it('renders named failures and the SQL leaf as matches', () => {
  for (const [id, index] of [
    ['INC-26226', 10],
    ['INC-16328', 14],
  ] as const) {
    const t = parsed(id);
    const article = articles[index - 1]!;
    const row = renderResult({ ...base, ticket: t, trail: rule(article.id, t.rawText.slice(-30)) });
    expect(row).toMatchObject({
      status: 'matched',
      decidedBy: 'rule',
      ruleId: 'R14',
      summary: article.title + ' - Ticket ' + id,
      resolutionSteps: article.resolution_steps,
    });
    if (index === 14) expect(row).not.toHaveProperty('action');
    else expect(row).toHaveProperty('action', article.resolution_steps[0]);
  }
});

const childAction = 'Open the failed child run and run the resolver on its underlying error.';
const kb = (id: string) => articles.find((a) => a.id === id)!;
function matched(articleId: string, judged = false): Trail {
  const candidate = { articleId, reasoning: 'Parent reports the child failed', evidence: quote };
  const chosen = { answer: articleId, summary: 'Parent failure.', candidates: [candidate], confidence: 1 };
  if (!judged) return { matcher: chosen, verify: { route: 'render', reasons: [], candidates: [candidate] } };
  return {
    matcher: chosen,
    verify: { route: 'judge', reasons: [], candidates: [candidate] },
    judge: {
      verdicts: [{ articleId, outcome: 'accepted', reason: 'Explains the parent' }],
      accepted: articleId,
      unavailable: false,
    },
  };
}
function classified(articleId: string): Trail {
  return {
    classifier: {
      kind: 'decided',
      articleId,
      top: [
        { articleId, probability: 0.97 },
        { articleId: 'KB-001', probability: 0.01 },
      ],
      provider: 'openai',
      modelId: 'gpt-6-luna',
    },
  } as Trail;
}

it('asks for the child error whenever a child-diagnostic article is selected', () => {
  // The ticket is not a pure wrapper: the status comes from the article alone.
  for (const id of ['KB-009', 'KB-016'])
    for (const trail of [rule(id, quote), matched(id), matched(id, true), classified(id)]) {
      const row = renderResult({ ...base, trail });
      expect(row).toMatchObject({
        status: 'needs_child_error',
        articleId: id,
        action: childAction,
        resolutionSteps: kb(id).resolution_steps,
      });
    }
  // INC-38140 is the reviewed development case for KB-016.
  const t = parsed('INC-38140');
  const row = renderResult({ ...base, ticket: t, trail: rule('KB-016', t.rawText.slice(-30)) });
  expect(row).toMatchObject({ status: 'needs_child_error', articleId: 'KB-016', action: childAction });
});

it('keeps ordinary articles, KB-010 and unreviewed new articles as matches', () => {
  for (const id of ['KB-010', 'KB-014', 'KB-006', 'KB-015'])
    for (const trail of [rule(id, quote), matched(id)])
      expect(renderResult({ ...base, trail })).toMatchObject({ status: 'matched', articleId: id });
  // A new article is not child-diagnostic until it is reviewed and listed, whatever its steps say.
  const added = {
    ...kb('KB-016'),
    id: 'KB-028',
    title: 'New parent wrapper',
    resolution_steps: ['Open the child run and get the actual error.'],
  };
  const row = renderResult({ ...base, articles: [...articles, added], trail: matched('KB-028') });
  expect(row).toMatchObject({ status: 'matched', articleId: 'KB-028' });
  expect(row).not.toHaveProperty('action');
});

it('still treats a pure wrapper as needing the child error for any selected article', () => {
  const row = renderResult({ ...base, ticket: parsed('test', true), trail: classified('KB-014') });
  expect(row).toMatchObject({ status: 'needs_child_error', articleId: 'KB-014', action: childAction });
});

it('uses the export check only on a wait timeout when present', () => {
  const raw = parsed('INC-65642');
  const t = {
    ...raw,
    targetChain: ['Wait for non-empty file'],
    innermostError: raw.rawText.split('failed: ').at(-1)!.trim(),
  };
  const input = { ...base, ticket: t, trail: rule('KB-017', t.innermostError) };
  expect(renderResult(input)).toHaveProperty('action', articles[16]!.resolution_steps[2]);
  expect(
    renderResult({ ...input, articles: [{ ...articles[16]!, resolution_steps: ['Try again'] }] }),
  ).not.toHaveProperty('action');
  expect(renderResult({ ...input, ticket: { ...t, targetChain: [] } })).not.toHaveProperty('action');
});
it('summarizes classifier decisions from descriptions and defers unresolved hints', () => {
  const articleId = 'KB-026';
  const classifier = { provider: 'openai', modelId: 'm', top: [{ articleId, probability: 1 }] } as const;
  const common = { ...classifier, top: [...classifier.top] };
  const t = { ...parsed(), innermostError: '', description: '\n  ' + 'x'.repeat(220) + '\nnext' };
  const row = renderResult({
    ...base,
    ticket: t,
    trail: { classifier: { ...common, kind: 'decided', articleId } },
  });
  expect(row).toMatchObject({
    decidedBy: 'classifier',
    summary: articles[25]!.title + ' - ' + 'x'.repeat(200),
  });
  expect(row).not.toHaveProperty('evidence');
  expect(formatTicketDetails(row)).toContain('The classifier supplied scores only.');
  expect(formatTicketDetails(row)).toContain('ranked KB-026 first with probability 1');
  const trail = { classifier: { ...common, kind: 'hint', reason: 'veto' } } as const;
  const deferred = renderResult({ ...base, tiers: [2], trail });
  expect(deferred).toMatchObject({ status: 'deferred', trail, flags: { lowConfidence: false } });
  for (const key of ['articleId', 'resolutionSteps', 'decidedBy', 'nearest'])
    expect(deferred).not.toHaveProperty(key);
  expect(renderResult({ ...base, tiers: [1], trail: { rules: { kind: 'none' } } })).toHaveProperty(
    'status',
    'deferred',
  );
});
it('uses final verified spans and distinguishes matcher from changed judge answer', () => {
  const direct = renderResult({
    ...base,
    trail: { matcher, verify: { route: 'render', reasons: [], candidates } },
  });
  expect(direct).toMatchObject({ ...first, summary: matcher.summary, decidedBy: 'matcher' });
  expect(formatTicketDetails(direct)).toContain('Reasoning\n  Network');
  expect(formatTicketDetails(direct)).toContain('“First”  result\\u000d\\u000asecond line');
  const judged = renderResult({ ...base, trail: judgement });
  const details = formatTicketDetails(judged);
  expect(details).toContain('Reasoning\n  Date\n  Judge — Invalid date');
  expect(details).not.toContain('Network');
  expect(details).toContain('1. ' + terminalText(articles[10]!.resolution_steps[0]!));
  expect(judged).toMatchObject({
    ...second,
    decidedBy: 'matcher+judge',
    summary: articles[10]!.title,
    articleTitle: articles[10]!.title,
    flags: { lowConfidence: true },
  });
  expect(() =>
    renderResult({ ...base, ticket: { ...parsed(), rawText: 'missing' }, trail: judgement }),
  ).toThrow();
});
it('distinguishes rejection, unavailability and direct none for a wrapper', () => {
  const t = parsed('INC-84115');
  const candidates = [{ ...first, evidence: 'integration runtime' }];
  const trail: Trail = {
    matcher: { ...matcher, candidates },
    verify: { route: 'judge', reasons: [], candidates },
    judge: { accepted: null, unavailable: false, verdicts: [rejected] },
  };
  const row = renderResult({ ...base, ticket: t, trail });
  expect(row).toMatchObject({
    status: 'no_match',
    summary: 'No candidate explained this ticket.',
    nearest: { articleId: 'KB-015', articleTitle: articles[14]!.title, rejectedBecause: 'Offline' },
  });
  expect(JSON.stringify(row)).not.toContain('resolutionSteps');
  expect(formatTicketDetails(row)).toContain('Rejected KB-015 — Offline');
  expect(formatTicketDetails(row)).not.toMatch(/Resolution|Evidence/);
  trail.judge = { accepted: null, unavailable: true, verdicts: [{ ...rejected, outcome: 'unavailable' }] };
  const failure = renderResult({ ...base, ticket: t, trail });
  expect(failure).toMatchObject({ status: 'failed', trail, flags: { lowConfidence: true } });
  expect(failure).not.toHaveProperty('nearest');
  const none = renderResult({
    ...base,
    ticket: parsed('INC-76510', true),
    trail: {
      matcher: { ...matcher, answer: 'none', candidates: [] },
      verify: { route: 'render', reasons: ['none'], candidates: [] },
    },
  });
  expect(none).toMatchObject({ status: 'no_match', action: expect.stringMatching(/child/i) });
  expect(none).not.toHaveProperty('nearest');
});
it('fails before selection, preserves the trail and never echoes provider data', () => {
  const error = 'Authorization: Bearer sk-planted\nPrompt: hidden\nResponse: secret';
  const trail = rule('KB-009', quote);
  const row = renderResult({ ...base, trail, failure: { stage: 'render', error } });
  expect(row).toMatchObject({ status: 'failed', trail, flags: { lowConfidence: false } });
  expect(JSON.stringify(row)).not.toMatch(/planted|Authorization|hidden|secret/);
  expect(row).not.toHaveProperty('resolutionSteps');
  expect(renderFailure('ticket-1', 'Missing ticket_info', true)).toMatchObject({
    summary: 'The input row failed validation.',
    error: 'Missing ticket_info',
    trail: {},
  });
  expect(
    renderResult({ ...base, tiers: [2], trail: { classifier: { kind: 'error', reason: 'Timeout' } } }),
  ).toHaveProperty('status', 'failed');
});

it('explains both chat access paths when an implicit matcher is unavailable', () => {
  const input = { ...base, trail: { rules: { kind: 'none' } as const } };
  const row = renderResult(input);
  expect(row).toMatchObject({
    status: 'failed',
    action: expect.stringMatching(/API key.*sign in locally.*--local-subscription/),
  });
  expect(
    renderResult({ ...input, failure: { stage: 'matcher', error: new Error('Missing credentials') } }),
  ).toMatchObject({
    status: 'failed',
    error: 'Missing credentials',
    action: expect.stringContaining('API key'),
  });
});
it('limits direct warnings to disabled judging and handles exhausted evidence', () => {
  const trail: Trail = {
    matcher: { ...matcher, answer: 'none', candidates: [] },
    verify: { route: 'render', reasons: ['none', 'low_confidence'], candidates: [] },
  };
  expect(renderResult({ ...base, trail, judgePolicy: 'auto' }).flags.lowConfidence).toBe(false);
  expect(renderResult({ ...base, trail, judgePolicy: 'off' }).flags.lowConfidence).toBe(true);
  const failed: Trail = {
    matcher,
    verify: { route: 'failed', reasons: ['evidence_rejected', 'no_verified_candidates'], candidates: [] },
  };
  expect(renderResult({ ...base, trail: failed })).toMatchObject({
    status: 'failed',
    error: 'No verified candidates',
    trail: failed,
  });
});

it('escapes terminal controls without changing source text', () => {
  expect(terminalText('keep\u001b[31m\r\u202e')).toBe('keep\\u001b[31m\\u000d\\u202e');
  const failed = renderFailure('T', 'Timeout', true);
  expect(formatTicketDetails(failed)).toContain(failed.action);
  expect(formatTicketDetails(failed)).not.toContain('Resolution');
});

it('compares each hint with the accepted article, ignoring classifier runners-up', () => {
  const trail: Trail = {
    ...judgement,
    rules: {
      kind: 'hint',
      hits: [
        { ruleId: 'R01', articleId: 'KB-011', reasons: ['article_changed', 'conflict', 'rules_disabled'] },
        { ruleId: 'R02', articleId: 'KB-999', reasons: ['article_missing', 'conflict'] },
      ],
    },
    classifier: {
      kind: 'hint',
      provider: 'openai',
      modelId: 'm\n',
      reason: 'Conflicting rule vote',
      top: [
        { articleId: 'KB-015', probability: 0.98 },
        { articleId: 'KB-011', probability: 0.02 },
      ],
    },
  };
  const details = formatTicketDetails(renderResult({ ...base, trail }));
  expect(details).toContain(
    'Tier 1 · R01 → KB-011\n    KB article version differs from the rule. Rules pointed to different articles. Rules were set to hint only. Agrees with final decision (KB-011).',
  );
  expect(details).toContain(
    'Tier 1 · R02 → KB-999\n    Article missing from the KB (diagnostic only). Rules pointed to different articles. Disagrees',
  );
  expect(details).toContain(
    'Tier 2 · openai/m\\u000a → KB-015 (probability 0.98)\n    Conflicting rule vote. Disagrees with final decision (KB-011).',
  );
  expect(details).not.toContain('0.02');
});

it('distinguishes final none from a failed run without inventing a score', () => {
  const trail: Trail = {
    classifier: {
      kind: 'hint',
      provider: 'openai',
      modelId: 'm',
      reason: 'No probabilities returned',
      top: [{ articleId: 'none', probability: null }],
    },
    matcher: { ...matcher, answer: 'none', candidates: [] },
    verify: { route: 'render', reasons: ['none'], candidates: [] },
  };
  expect(formatTicketDetails(renderResult({ ...base, trail }))).toContain(
    '→ none\n    No probabilities returned. Agrees with final decision (none).',
  );
  const failed = renderResult({ ...base, trail, failure: { stage: 'render', error: 'failure' } });
  expect(formatTicketDetails(failed)).toContain('No final decision (failed).');
});
