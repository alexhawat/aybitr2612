import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ArticleSchema,
  ArticlesSchema,
  ClassifierOutcomeSchema,
  ExpectedLabelSchema,
  ExpectedLabelsSchema,
  JudgeOutcomeSchema,
  ParsedTicketSchema,
  RawTicketSchema,
  RuleOutcomeSchema,
  RunOutputSchema,
  ThresholdsFileSchema,
  TicketResultSchema,
  VerifyOutcomeSchema,
  makeMatcherOutputSchema,
} from '../src/lib/schemas.js';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

const flags = { lowConfidence: false, kbFromSnapshot: false };

const parsedTicket = {
  id: 'INC-1',
  title: 'PROD - Daily Load',
  environment: 'prod',
  jobName: 'Daily Load',
  start: null,
  end: null,
  durationSeconds: 9211,
  category: null,
  categoryArea: null,
  categoryRule: null,
  description: null,
  targetChain: ['Raw Vault Load Frequent', 'create_table'],
  innermostError: 'FUNCTION ERROR: Input text cannot be formatted to date',
  rawText: 'Ticket INC-1\n...',
  flags: {
    emptyError: false,
    wrapperOnly: false,
    truncated: false,
    hasDescription: false,
    defaultCategory: true,
  },
};

const matched = {
  ticketId: 'INC-1',
  status: 'matched',
  summary: 'Date value in a new format.',
  articleId: 'KB-011',
  articleTitle: 'Date/timestamp values in the source cannot be parsed in the staging view',
  resolutionSteps: ['Look at the offending value in the error.'],
  decidedBy: 'rule',
  ruleId: 'R09',
  evidence: 'cannot be formatted to date',
  flags,
  trail: {
    rules: { kind: 'decided', articleId: 'KB-011', ruleId: 'R09', evidence: 'cannot be formatted to date' },
  },
};

describe('repository data', () => {
  it('accepts all 27 knowledge base articles', () => {
    const articles = ArticlesSchema.parse(readJson('data/kb-articles.json'));
    expect(articles).toHaveLength(27);
  });

  it('accepts all 34 sample tickets', () => {
    const tickets = RawTicketSchema.array().parse(readJson('data/tickets.json'));
    expect(tickets).toHaveLength(34);
  });

  it('accepts the golden set: 34 reviewed labels', () => {
    const labels = ExpectedLabelsSchema.parse(readJson('eval/golden.json'));
    expect(labels).toHaveLength(34);
    const count = (status: string) => labels.filter((l) => l.expected_status === status).length;
    expect([count('matched'), count('needs_child_error'), count('no_match')]).toEqual([27, 3, 4]);
    expect(labels.every((l) => l.reviewed_by && l.reviewed_at)).toBe(true);
  });

  it('has one golden label per sample ticket, in the same order', () => {
    const labels = ExpectedLabelsSchema.parse(readJson('eval/golden.json'));
    const tickets = RawTicketSchema.array().parse(readJson('data/tickets.json'));
    const ids = tickets.map((t) => /^Ticket (\S+)/.exec(t.ticket_info)?.[1]);
    expect(labels.map((l) => l.ticket_id)).toEqual(ids);
  });

  it('still accepts the unreviewed proposal', () => {
    expect(ExpectedLabelsSchema.parse(readJson('eval/expected.json'))).toHaveLength(34);
  });

  it('accepts the thresholds file', () => {
    expect(() => ThresholdsFileSchema.parse(readJson('eval/thresholds.json'))).not.toThrow();
  });
});

describe('RawTicket', () => {
  it('requires ticket_info', () => {
    expect(RawTicketSchema.safeParse({}).success).toBe(false);
    expect(RawTicketSchema.safeParse({ ticket_info: '' }).success).toBe(false);
  });

  it('keeps unknown extra fields', () => {
    const parsed = RawTicketSchema.parse({ ticket_info: 'Ticket INC-1', priority: 'high' });
    expect(parsed).toMatchObject({ priority: 'high' });
  });
});

describe('Article', () => {
  const article = (readJson('data/kb-articles.json') as Record<string, unknown>[])[0]!;

  it('rejects an article with a missing required field', () => {
    const { root_cause: _omitted, ...rest } = article;
    expect(ArticleSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects a knowledge base with duplicate IDs', () => {
    expect(ArticlesSchema.safeParse([article, article]).success).toBe(false);
  });

  it('rejects an empty knowledge base', () => {
    expect(ArticlesSchema.safeParse([]).success).toBe(false);
  });
});

describe('ParsedTicket', () => {
  it('accepts a valid ticket', () => {
    expect(ParsedTicketSchema.safeParse(parsedTicket).success).toBe(true);
  });

  it('accepts nulls for every optional header field', () => {
    const sparse = { ...parsedTicket, title: null, environment: null, jobName: null, durationSeconds: null };
    expect(ParsedTicketSchema.safeParse(sparse).success).toBe(true);
  });

  it('rejects a ticket without flags', () => {
    const { flags: _omitted, ...rest } = parsedTicket;
    expect(ParsedTicketSchema.safeParse(rest).success).toBe(false);
  });
});

describe('RuleOutcome', () => {
  it('accepts each kind', () => {
    const outcomes = [
      { kind: 'decided', articleId: 'KB-003', ruleId: 'R01', evidence: 'Sql error number: 40197' },
      { kind: 'hint', hints: [{ ruleId: 'R01', articleId: 'KB-003', reason: 'article_changed' }] },
      { kind: 'none' },
    ];
    for (const outcome of outcomes) expect(RuleOutcomeSchema.safeParse(outcome).success).toBe(true);
  });

  it('rejects a decision without an article', () => {
    expect(RuleOutcomeSchema.safeParse({ kind: 'decided', ruleId: 'R01', evidence: 'x' }).success).toBe(
      false,
    );
  });

  it('rejects a hint outcome with no hints', () => {
    expect(RuleOutcomeSchema.safeParse({ kind: 'hint', hints: [] }).success).toBe(false);
  });
});

describe('ClassifierOutcome', () => {
  it.each(['openai', 'typesafe'])('accepts a %s hint with null probabilities', (provider) => {
    const outcome = {
      kind: 'hint',
      top: [{ articleId: 'KB-014', probability: null }],
      provider,
      modelId: provider === 'openai' ? 'gpt-6-luna' : 'jev-1.16.0',
      reason: 'provider returns no probabilities',
    };
    expect(ClassifierOutcomeSchema.safeParse(outcome).success).toBe(true);
  });

  it('rejects a chat-only provider even with a high score', () => {
    const outcome = {
      kind: 'decided',
      articleId: 'KB-001',
      top: [{ articleId: 'KB-001', probability: 1 }],
      provider: 'anthropic',
      modelId: 'claude-haiku-5-5',
    };
    expect(ClassifierOutcomeSchema.safeParse(outcome).success).toBe(false);
  });

  it('rejects more than three top options', () => {
    const option = { articleId: 'KB-001', probability: 0.2 };
    const outcome = {
      kind: 'decided',
      articleId: 'KB-001',
      top: [option, option, option, option],
      provider: 'openai',
      modelId: 'm',
    };
    expect(ClassifierOutcomeSchema.safeParse(outcome).success).toBe(false);
  });

  it('rejects a probability above 1', () => {
    const outcome = {
      kind: 'decided',
      articleId: 'KB-001',
      top: [{ articleId: 'KB-001', probability: 1.2 }],
      provider: 'openai',
      modelId: 'm',
    };
    expect(ClassifierOutcomeSchema.safeParse(outcome).success).toBe(false);
  });
});

describe('MatcherOutput', () => {
  const schema = makeMatcherOutputSchema(['KB-005', 'KB-006']);
  const candidate = (articleId: string) => ({
    articleId,
    evidence: 'Violation of PRIMARY KEY constraint',
    reasoning: 'Sink-side duplicate.',
  });
  const base = { confidence: 0.86, summary: 'Duplicate business key in staging.' };

  it('accepts an article answer that is the first candidate', () => {
    const output = { ...base, answer: 'KB-006', candidates: [candidate('KB-006'), candidate('KB-005')] };
    expect(schema.safeParse(output).success).toBe(true);
  });

  it('rejects an answer that is not the first candidate', () => {
    const output = { ...base, answer: 'KB-006', candidates: [candidate('KB-005'), candidate('KB-006')] };
    expect(schema.safeParse(output).success).toBe(false);
  });

  it('accepts "none" with candidates, and with no candidates', () => {
    expect(schema.safeParse({ ...base, answer: 'none', candidates: [candidate('KB-005')] }).success).toBe(
      true,
    );
    expect(schema.safeParse({ ...base, answer: 'none', candidates: [] }).success).toBe(true);
  });

  it('rejects an article that is not in the fetched set', () => {
    expect(schema.safeParse({ ...base, answer: 'KB-999', candidates: [candidate('KB-999')] }).success).toBe(
      false,
    );
    expect(schema.safeParse({ ...base, answer: 'none', candidates: [candidate('KB-999')] }).success).toBe(
      false,
    );
  });

  it('rejects "none" as a candidate', () => {
    expect(schema.safeParse({ ...base, answer: 'none', candidates: [candidate('none')] }).success).toBe(
      false,
    );
  });

  it('rejects more than three candidates', () => {
    const many = [candidate('KB-006'), candidate('KB-005'), candidate('KB-005'), candidate('KB-005')];
    expect(schema.safeParse({ ...base, answer: 'KB-006', candidates: many }).success).toBe(false);
  });

  it('cannot be built without article IDs', () => {
    expect(() => makeMatcherOutputSchema([])).toThrow();
  });
});

describe('VerifyOutcome', () => {
  it('routes to render only when there are no reasons', () => {
    expect(VerifyOutcomeSchema.safeParse({ route: 'render', reasons: [], candidates: [] }).success).toBe(
      true,
    );
    expect(VerifyOutcomeSchema.safeParse({ route: 'judge', reasons: ['none'], candidates: [] }).success).toBe(
      true,
    );
    expect(
      VerifyOutcomeSchema.safeParse({ route: 'render', reasons: ['low_confidence'], candidates: [] }).success,
    ).toBe(false);
    expect(VerifyOutcomeSchema.safeParse({ route: 'judge', reasons: [], candidates: [] }).success).toBe(
      false,
    );
  });
});

describe('JudgeOutcome', () => {
  it('accepts verdicts with an accepted article', () => {
    const outcome = {
      verdicts: [{ articleId: 'KB-015', explains: false, reason: 'Runtime is down, not the network.' }],
      accepted: null,
      unavailable: false,
    };
    expect(JudgeOutcomeSchema.safeParse(outcome).success).toBe(true);
  });
});

describe('TicketResult', () => {
  it('accepts a matched result', () => {
    expect(TicketResultSchema.safeParse(matched).success).toBe(true);
  });

  it('rejects a matched result without resolution steps', () => {
    expect(TicketResultSchema.safeParse({ ...matched, resolutionSteps: [] }).success).toBe(false);
    const { resolutionSteps: _omitted, ...rest } = matched;
    expect(TicketResultSchema.safeParse(rest).success).toBe(false);
  });

  it('requires an action for needs_child_error', () => {
    const result = { ...matched, status: 'needs_child_error', articleId: 'KB-009' };
    expect(TicketResultSchema.safeParse(result).success).toBe(false);
    expect(TicketResultSchema.safeParse({ ...result, action: 'Open the child run.' }).success).toBe(true);
  });

  it('accepts a no_match result with the nearest rejected article', () => {
    const result = {
      ticketId: 'INC-84115',
      status: 'no_match',
      summary: 'The self-hosted integration runtime is offline.',
      decidedBy: 'matcher+judge',
      action: 'Escalate to an engineer.',
      flags,
      trail: {},
      nearest: {
        articleId: 'KB-015',
        articleTitle: 'Cannot reach the on-premises source database',
        rejectedBecause: 'The runtime itself is down, not the network path to the source.',
      },
    };
    expect(TicketResultSchema.safeParse(result).success).toBe(true);
  });

  it('accepts a no_match result', () => {
    const result = {
      ticketId: 'INC-2',
      status: 'no_match',
      summary: 'Key vault secret expired.',
      decidedBy: 'matcher+judge',
      action: 'Escalate to an engineer.',
      flags,
      trail: {},
    };
    expect(TicketResultSchema.safeParse(result).success).toBe(true);
  });

  it('requires an error for a failed result', () => {
    const result = {
      ticketId: 'INC-3',
      status: 'failed',
      summary: '',
      action: 'Fix the input.',
      flags,
      trail: {},
    };
    expect(TicketResultSchema.safeParse(result).success).toBe(false);
    expect(TicketResultSchema.safeParse({ ...result, error: 'ticket_info is missing' }).success).toBe(true);
  });

  it('rejects an unknown status', () => {
    expect(TicketResultSchema.safeParse({ ...matched, status: 'no_known_article' }).success).toBe(false);
  });
});

describe('RunOutput', () => {
  it('accepts a complete results file', () => {
    const output = {
      run: {
        startedAt: '2026-12-25T10:00:00Z',
        ticketsFile: 'data/tickets.json',
        kbSource: 'endpoint',
        kbArticleCount: 27,
        models: { classifier: 'openai/gpt-6-luna', matcher: null, judge: null },
      },
      summary: {
        total: 1,
        byStatus: { matched: 1, needs_child_error: 0, no_match: 0, failed: 0 },
        byDecider: { rule: 1, classifier: 0, matcher: 0, 'matcher+judge': 0 },
        lowConfidence: 0,
        modelCalls: 0,
      },
      results: [matched],
    };
    expect(RunOutputSchema.safeParse(output).success).toBe(true);
  });
});

describe('ExpectedLabel', () => {
  it('rejects a no_match label that names an article', () => {
    const label = { ticket_id: 'INC-1', expected_status: 'no_match', expected_article_ids: ['KB-001'] };
    expect(ExpectedLabelSchema.safeParse(label).success).toBe(false);
  });

  it('rejects a matched label with no article', () => {
    const label = { ticket_id: 'INC-1', expected_status: 'matched', expected_article_ids: [] };
    expect(ExpectedLabelSchema.safeParse(label).success).toBe(false);
  });
});
