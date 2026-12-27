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
  checkTicketResult,
  checkVerifyOutcome,
  type VerifyOutcome,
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
    rules: {
      kind: 'decided',
      articleId: 'KB-011',
      ruleId: 'R09',
      hits: [{ ruleId: 'R09', articleId: 'KB-011', reasons: [] }],
      evidence: 'cannot be formatted to date',
    },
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
    expect([count('matched'), count('needs_child_error'), count('no_match')]).toEqual([26, 4, 4]);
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
      {
        kind: 'decided',
        articleId: 'KB-003',
        ruleId: 'R01',
        hits: [{ ruleId: 'R01', articleId: 'KB-003', reasons: [] }],
        evidence: 'Sql error number: 40197',
      },
      { kind: 'hint', hits: [{ ruleId: 'R01', articleId: 'KB-003', reasons: ['article_changed'] }] },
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
    expect(RuleOutcomeSchema.safeParse({ kind: 'hint', hits: [] }).success).toBe(false);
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
  it('permits an empty render for none and requires survivors for judging', () => {
    expect(
      VerifyOutcomeSchema.safeParse({ route: 'render', reasons: ['none'], candidates: [] }).success,
    ).toBe(true);
    expect(
      VerifyOutcomeSchema.safeParse({ route: 'judge', reasons: ['none'], candidates: [candidate] }).success,
    ).toBe(true);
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
      verdicts: [{ articleId: 'KB-015', outcome: 'accepted', reason: 'Network issue.' }],
      accepted: 'KB-015',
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
    const result = { ...matched, status: 'needs_child_error' };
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
      trail: {
        matcher: { ...matcher, answer: 'none', candidates: [{ ...candidate, articleId: 'KB-015' }] },
        verify: { ...verify, reasons: ['none'], candidates: [{ ...candidate, articleId: 'KB-015' }] },
        judge: {
          accepted: null,
          unavailable: false,
          verdicts: [
            {
              ...rejected,
              articleId: 'KB-015',
              reason: 'The runtime itself is down, not the network path to the source.',
            },
          ],
        },
      },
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
      trail: {
        matcher: { ...matcher, answer: 'none' },
        verify: { ...verify, reasons: ['none'] },
        judge: { accepted: null, unavailable: false, verdicts: [rejected] },
      },
    };
    expect(TicketResultSchema.safeParse(result).success).toBe(true);
  });

  it('requires an error for a failed result', () => {
    const result = {
      ticketId: 'INC-3',
      status: 'failed',
      summary: 'Invalid input.',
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
        tiers: [1, 2],
        judgePolicy: 'off',
        startedAt: '2026-12-25T10:00:00Z',
        ticketsFile: 'data/tickets.json',
        kbSource: 'endpoint',
        kbArticleCount: 27,
        models: { classifier: 'openai/gpt-6-luna', matcher: null, judge: null },
      },
      summary: {
        total: 1,
        duplicateIds: [],
        byStatus: { deferred: 0, matched: 1, needs_child_error: 0, no_match: 0, failed: 0 },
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

const hit = { ruleId: 'R14', articleId: 'KB-009', reasons: [] };
const evidence = 'Switch activity failed';
const rules = { kind: 'decided', articleId: hit.articleId, ruleId: hit.ruleId, evidence, hits: [hit] };
const top = [{ articleId: hit.articleId, probability: 1 }];
const classifier = { provider: 'openai', modelId: 'm', top };
const hint = { ...classifier, kind: 'hint', reason: 'veto' };
const decided = { ...classifier, kind: 'decided', articleId: hit.articleId };
const candidate = { articleId: hit.articleId, evidence, reasoning: 'No detail' };
const matcher = { candidates: [candidate], answer: hit.articleId, summary: 'Wrapper', confidence: 1 };
const verify: VerifyOutcome = { candidates: [candidate], route: 'judge', reasons: [] };
const accepted = { articleId: hit.articleId, outcome: 'accepted', reason: 'Wrapper' };
const rejected = { ...accepted, outcome: 'rejected' };
const unavailable = { articleId: 'KB-010', outcome: 'unavailable', reason: 'Timeout' };
const base = { ticketId: parsedTicket.id, summary: matcher.summary, flags, action: 'Investigate.' };
const deferred = { ...base, status: 'deferred', trail: { classifier: hint } };

describe('contract invariants', () => {
  it('rejects invalid articles', () => {
    const article = ArticlesSchema.parse(readJson('data/kb-articles.json'))[0];
    for (const patch of [
      { id: 'none' },
      { id: ' KB-009' },
      { resolution_steps: [' '] },
      { last_updated: '2025-02-29' },
      { last_updated: '2024-01-01junk' },
    ]) {
      expect(ArticleSchema.safeParse({ ...article, ...patch }).success).toBe(false);
    }
  });

  it('rejects whitespace-only inputs and inconsistent parsed flags', () => {
    expect(RawTicketSchema.safeParse({ ticket_info: ' ' }).success).toBe(false);
    expect(RawTicketSchema.safeParse({ ticket_info: 'x', id: ' ' }).success).toBe(false);
    expect(ParsedTicketSchema.safeParse({ ...parsedTicket, durationSeconds: 1.2 }).success).toBe(false);
    expect(
      ParsedTicketSchema.safeParse({ ...parsedTicket, flags: { ...parsedTicket.flags, wrapperOnly: true } })
        .success,
    ).toBe(false);
  });

  it('requires the first eligible hit and ordered reasons', () => {
    expect(RuleOutcomeSchema.safeParse({ ...rules, ruleId: 'R15' }).success).toBe(false);
    expect(RuleOutcomeSchema.safeParse({ ...rules, articleId: 'KB-011' }).success).toBe(false);
    expect(RuleOutcomeSchema.safeParse({ ...rules, hits: [hit, hit] }).success).toBe(false);
    expect(RuleOutcomeSchema.safeParse({ ...rules, hits: undefined }).success).toBe(false);
    expect(
      RuleOutcomeSchema.safeParse({
        kind: 'hint',
        hits: [{ ...hit, reasons: ['rules_disabled', 'article_changed'] }],
      }).success,
    ).toBe(false);
    expect(RuleOutcomeSchema.parse(rules)).toEqual(rules);
  });

  it('requires each classifier variant field', () => {
    for (const record of [
      hint,
      decided,
      { kind: 'skipped', reason: 'off' },
      { kind: 'error', reason: 'timeout' },
    ]) {
      expect(ClassifierOutcomeSchema.parse(record)).toEqual(record);
      for (const key of Object.keys(record))
        expect(ClassifierOutcomeSchema.safeParse({ ...record, [key]: undefined }).success).toBe(false);
    }
  });

  it('rejects invalid classifier rankings and votes', () => {
    for (const patch of [
      { articleId: 'KB-010' },
      { top: [] },
      { top: [...top, ...top] },
      { top: [{ articleId: hit.articleId, probability: null }] },
      { articleId: 'none', top: [{ articleId: 'none', probability: 1 }] },
    ]) {
      expect(ClassifierOutcomeSchema.safeParse({ ...decided, ...patch }).success).toBe(false);
    }
  });

  it('checks verification routes against survivors and policy', () => {
    for (const route of ['retry', 'failed']) {
      const row = { route, reasons: ['evidence_rejected', 'no_verified_candidates'], candidates: [] };
      expect(VerifyOutcomeSchema.parse(row)).toEqual(row);
      expect(VerifyOutcomeSchema.safeParse({ ...row, reasons: undefined }).success).toBe(false);
    }

    const render: VerifyOutcome = { ...verify, route: 'render', reasons: ['low_confidence'] };
    expect(() => checkVerifyOutcome(render, matcher, 'off', false)).not.toThrow();
    expect(() => checkVerifyOutcome(render, matcher, 'auto', false)).toThrow();
    expect(() => checkVerifyOutcome(verify, matcher, 'always', false)).not.toThrow();
    expect(() => checkVerifyOutcome({ ...render, candidates: [] }, matcher, 'off', false)).toThrow();
  });

  it('validates verdict order, acceptance and unavailable flags', () => {
    const row = { verdicts: [unavailable, accepted], accepted: hit.articleId, unavailable: true };
    for (const valid of [
      row,
      { verdicts: [rejected], accepted: null, unavailable: false },
      { verdicts: [unavailable], accepted: null, unavailable: true },
    ]) {
      expect(JudgeOutcomeSchema.parse(valid)).toEqual(valid);
      for (const key of Object.keys(valid))
        expect(JudgeOutcomeSchema.safeParse({ ...valid, [key]: undefined }).success).toBe(false);
    }
    for (const patch of [
      { accepted: null },
      { unavailable: false },
      { verdicts: [accepted, unavailable] },
      { verdicts: [unavailable, unavailable, accepted] },
      { verdicts: [] },
    ]) {
      expect(JudgeOutcomeSchema.safeParse({ ...row, ...patch }).success).toBe(false);
    }
  });

  it('allows deferrals without a fix, nearest or credit', () => {
    expect(TicketResultSchema.parse(deferred)).toEqual(deferred);
    expect(TicketResultSchema.safeParse({ ...deferred, trail: { rules: { kind: 'none' } } }).success).toBe(
      true,
    );
    for (const patch of [
      { resolutionSteps: ['Fix'] },
      { decidedBy: 'classifier' },
      { nearest: { articleId: hit.articleId, articleTitle: 'A', rejectedBecause: 'B' } },
      { action: undefined },
      { trail: { classifier: decided } },
    ]) {
      expect(TicketResultSchema.safeParse({ ...deferred, ...patch }).success).toBe(false);
    }
  });

  it('validates KB-009 wrapper provenance', () => {
    const articles = ArticlesSchema.parse(readJson('data/kb-articles.json'));
    const article = articles.find((a) => a.id === hit.articleId)!;
    const ticket = {
      ...parsedTicket,
      rawText: evidence,
      innermostError: '',
      flags: { ...parsedTicket.flags, emptyError: true, wrapperOnly: true },
    };
    const row = {
      ...base,
      status: 'needs_child_error',
      articleId: article.id,
      articleTitle: article.title,
      resolutionSteps: article.resolution_steps,
      decidedBy: 'rule',
      ruleId: hit.ruleId,
      evidence,
      trail: { rules },
    };

    expect(() => checkTicketResult(TicketResultSchema.parse(row), ticket, articles)).not.toThrow();
    const explanation = {
      reasoning: 'Wrapper failed',
      matchedConditions: [{ condition: 'Wrapper', evidence: 'invented' }],
    };
    const explained = { ...row, ...explanation, trail: { rules: { ...rules, explanation } } };
    expect(() => checkTicketResult(TicketResultSchema.parse(explained), ticket, articles)).toThrow(
      'Missing rule condition evidence',
    );
    expect(TicketResultSchema.safeParse({ ...explained, reasoning: 'Different reason' }).success).toBe(false);
    expect(TicketResultSchema.safeParse({ ...explained, matchedConditions: [] }).success).toBe(false);
    for (const patch of [
      { articleId: 'KB-010' },
      { articleTitle: 'Wrong' },
      { resolutionSteps: ['Wrong'] },
      { evidence: 'invented' },
      { trail: { rules: { kind: 'none' } } },
    ]) {
      expect(() =>
        checkTicketResult(TicketResultSchema.parse({ ...row, ...patch }), ticket, articles),
      ).toThrow();
    }
  });

  it('retains the trail on late failure and forbids fixes on abstentions', () => {
    const trail = {
      matcher,
      verify,
      judge: { verdicts: [{ ...unavailable, articleId: hit.articleId }], accepted: null, unavailable: true },
    };
    const failed = {
      ...base,
      status: 'failed',
      error: 'Judge timeout',
      flags: { ...flags, lowConfidence: true },
      trail,
    };
    expect(TicketResultSchema.parse(failed)).toEqual(failed);
    expect(TicketResultSchema.safeParse({ ...failed, articleId: hit.articleId }).success).toBe(false);
    const abstained = {
      ...base,
      status: 'no_match',
      decidedBy: 'matcher',
      trail: {
        matcher: { ...matcher, answer: 'none', candidates: [] },
        verify: { route: 'render', candidates: [], reasons: ['none'] },
      },
    };
    expect(TicketResultSchema.parse(abstained)).toEqual(abstained);
    for (const patch of [{ action: undefined }, { articleId: hit.articleId }, { resolutionSteps: ['bad'] }])
      expect(TicketResultSchema.safeParse({ ...abstained, ...patch }).success).toBe(false);
  });
});

describe('boundary checks', () => {
  const articles = ArticlesSchema.parse(readJson('data/kb-articles.json'));
  const article = articles.find((a) => a.id === hit.articleId)!;
  const ticket = { ...parsedTicket, rawText: evidence };
  // KB-009 is child-diagnostic, so every selection of it needs the child error.
  const selection = {
    ...base,
    status: 'needs_child_error',
    action: 'Open the failed child run and run the resolver on its underlying error.',
    articleId: article.id,
    articleTitle: article.title,
    resolutionSteps: article.resolution_steps,
  };
  const direct = {
    ...selection,
    ...candidate,
    decidedBy: 'matcher',
    trail: { matcher, verify: { ...verify, route: 'render' } },
  };
  const judged = {
    ...direct,
    decidedBy: 'matcher+judge',
    trail: { matcher, verify, judge: { verdicts: [accepted], accepted: hit.articleId, unavailable: false } },
  };
  const classified = { ...selection, decidedBy: 'classifier', trail: { classifier: decided } };
  const check = (row: unknown) => checkTicketResult(TicketResultSchema.parse(row), ticket, articles);
  it('requires local dates with calendar and clock validity', () => {
    for (const start of ['2025-02-29 10:00:00', '2024-02-29 24:00:00', 'garbage'])
      expect(ParsedTicketSchema.safeParse({ ...ticket, start }).success).toBe(false);
    expect(ParsedTicketSchema.safeParse({ ...ticket, start: '2024-02-29 23:59:59' }).success).toBe(true);
  });
  it('requires distinct ranked classifier options with a unique maximum', () => {
    const options = [
      { articleId: 'KB-009', probability: 0.6 },
      { articleId: 'none', probability: 0.2 },
      { articleId: 'KB-003', probability: 0.2 },
    ];
    expect(ClassifierOutcomeSchema.safeParse({ ...hint, top: options }).success).toBe(true);
    expect(ClassifierOutcomeSchema.safeParse({ ...hint, top: options.slice(1) }).success).toBe(false);
    expect(ClassifierOutcomeSchema.safeParse({ ...hint, top: [...options].reverse() }).success).toBe(false);
  });
  it('permits only verified and correctly credited choices', () => {
    for (const row of [classified, direct, judged, deferred]) expect(() => check(row)).not.toThrow();
    for (const row of [
      { ...direct, ticketId: 'wrong' },
      { ...direct, reasoning: 'bad' },
      { ...direct, trail: { matcher, verify } },
      {
        ...direct,
        trail: { matcher, verify: { ...verify, route: 'render', candidates: [], reasons: ['none'] } },
      },
      {
        ...judged,
        trail: {
          matcher,
          verify,
          judge: {
            ...judged.trail.judge,
            verdicts: [{ ...accepted, articleId: 'KB-001' }],
            accepted: 'KB-001',
          },
        },
      },
      { ...judged, trail: { matcher, verify: direct.trail.verify, judge: judged.trail.judge } },
      { ...classified, trail: { classifier: decided, matcher } },
      { ...classified, trail: { rules, classifier: decided } },
      { ...classified, articleId: 'KB-001' },
      { ...classified, evidence },
      { ...classified, status: 'matched', action: undefined },
      { ...deferred, trail: { classifier: { ...hint, top: [{ articleId: 'KB-999', probability: null }] } } },
    ])
      expect(() => check(row)).toThrow();
    expect(() => checkTicketResult(TicketResultSchema.parse(direct), parsedTicket, articles)).toThrow();
  });
  it('ties the wrapper status to the selected article as well as the parsed flag', () => {
    const other = articles.find((a) => a.id === 'KB-016')!;
    const decidedOther = {
      ...decided,
      articleId: other.id,
      top: [{ ...decided.top[0]!, articleId: other.id }, ...decided.top.slice(1)],
    };
    const child = {
      ...classified,
      articleId: other.id,
      articleTitle: other.title,
      resolutionSteps: other.resolution_steps,
      trail: { classifier: decidedOther },
    };
    expect(() => check(child)).not.toThrow();
    expect(() => check({ ...child, status: 'matched', action: undefined })).toThrow('Wrong wrapper status');
  });
  it('requires nearest to agree with the rejection and KB', () => {
    const nearest = { articleId: article.id, articleTitle: article.title, rejectedBecause: rejected.reason };
    const row = {
      ...base,
      status: 'no_match',
      decidedBy: 'matcher+judge',
      nearest,
      trail: { matcher, verify, judge: { verdicts: [rejected], accepted: null, unavailable: false } },
    };
    expect(() => check(row)).not.toThrow();
    expect(() => check({ ...row, nearest: { ...nearest, articleTitle: 'bad' } })).toThrow();
    expect(() => check({ ...row, nearest: { ...nearest, rejectedBecause: 'other' } })).toThrow();
    expect(() => check({ ...row, trail: judged.trail })).toThrow();
  });
  it('validates repair eligibility, dropped winners and empty proposals', () => {
    const exhausted = VerifyOutcomeSchema.parse({
      route: 'retry',
      reasons: ['no_verified_candidates', 'evidence_rejected'],
      candidates: [],
    });
    expect(() => checkVerifyOutcome(exhausted, matcher, 'auto', true)).not.toThrow();
    expect(() => checkVerifyOutcome({ ...exhausted, route: 'failed' }, matcher, 'off', false)).not.toThrow();
    expect(() => checkVerifyOutcome(exhausted, matcher, 'always', false)).toThrow();
    const second = { ...candidate, articleId: 'KB-010' };
    const dropped = VerifyOutcomeSchema.parse({
      route: 'failed',
      reasons: ['evidence_rejected'],
      candidates: [second],
    });
    const proposed = { ...matcher, candidates: [candidate, second] };
    expect(() => checkVerifyOutcome(dropped, proposed, 'off', false)).not.toThrow();
    expect(() => checkVerifyOutcome({ ...dropped, route: 'render' }, proposed, 'off', false)).toThrow();
    expect(() => checkVerifyOutcome(dropped, matcher, 'off', false)).toThrow();
    expect(() => checkVerifyOutcome({ ...verify, route: 'render' }, matcher, 'auto', false)).not.toThrow();
    const empty = VerifyOutcomeSchema.parse({ route: 'render', reasons: ['none'], candidates: [] });
    expect(() =>
      checkVerifyOutcome(empty, { ...matcher, answer: 'none', candidates: [] }, 'always', false),
    ).not.toThrow();
  });
});
