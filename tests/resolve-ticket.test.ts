import { expect, it, vi } from 'vitest';
import { parseResolveArgs } from '../src/lib/config.js';
import { loadTickets } from '../src/lib/tickets.js';
import type { ClassifierOutcome } from '../src/lib/schemas.js';
import articles from '../data/kb-articles.json';
import { routeTicket, createTicketWorkflow } from '../src/mastra/workflows/resolve-ticket.js';

const kb = { articles, source: 'snapshot' } as const;
const row = { position: 3, raw: { ticket_info: 'Ticket T-3\nMessage:\nMissing resource detected' } };
const config = (plan: string) =>
  parseResolveArgs(['tickets.json', '--tiers', plan], { OPENAI_API_KEY: 'mock' });
const none = { output: { answer: 'none', confidence: 1, candidates: [], summary: 'Unknown failure.' } };
const decision = {
  kind: 'decided',
  provider: 'openai',
  modelId: 'gpt-6-luna',
  articleId: 'KB-001',
  top: [{ articleId: 'KB-001', probability: 1 }],
} as const;
const hint: ClassifierOutcome = {
  kind: 'hint',
  provider: 'openai',
  modelId: 'gpt-6-luna',
  top: [{ articleId: 'none', probability: null }],
  reason: 'No scores',
};

for (const plan of ['1', '2', '3', '1,2', '1,3', '2,3', '1,2,3']) {
  it('visits only selected tiers in order for ' + plan + '', async () => {
    const calls: number[] = [];
    const rules = vi.fn(() => {
      calls.push(1);
      return { kind: 'none' } as const;
    });
    const classifier = vi.fn(async () => {
      calls.push(2);
      return hint;
    });
    const match = vi.fn().mockImplementation(async () => {
      calls.push(3);
      return none;
    });
    const judge = vi.fn();
    const { result, position, measurement } = await routeTicket(row, kb, config(plan), {
      rules,
      classifier,
      match,
      judge,
    });
    expect(calls.join(',')).toBe(plan);
    expect(position).toBe(3);
    expect(result).toMatchObject({
      ticketId: 'T-3',
      status: plan.includes('3') ? 'no_match' : 'deferred',
      flags: { kbFromSnapshot: true },
    });
    expect(measurement).toMatchObject({ position: 3, ticketId: 'T-3' });
    if (plan === '3') expect(match.mock.calls[0]![0]).not.toHaveProperty('advice');
    if (!plan.includes('1')) {
      expect(result.trail).not.toHaveProperty('rules');
      expect(measurement.stageMs).not.toHaveProperty('rules');
    }
    if (!plan.includes('2')) expect(result.trail).not.toHaveProperty('classifier');
    expect(judge).not.toHaveBeenCalled();
  });
}
it('stops at a rule decision before either model and handles unavailable chat credentials', async () => {
  const classifier = vi.fn(),
    match = vi.fn();
  const matched = await routeTicket(
    { ...row, raw: { ticket_info: 'Sql error number: 40197 Error code 1104' } },
    kb,
    config('1,2,3'),
    { classifier, match },
  );
  expect(matched.result).toMatchObject({ status: 'matched', articleId: 'KB-003', decidedBy: 'rule' });
  expect(matched.measurement.calls).toEqual([]);
  const missing = await routeTicket(row, kb, parseResolveArgs(['tickets.json'], {}), { match });
  expect(missing.result).toMatchObject({
    status: 'failed',
    action: expect.stringMatching(/API key.*sign in locally/),
  });
  expect(missing.result.trail).not.toHaveProperty('classifier');
  expect(classifier).not.toHaveBeenCalled();
  expect(match).not.toHaveBeenCalled();
});
it('ends at tier two with a decision, deferred hint or failed call, keeping completed entries', async () => {
  const match = vi.fn(),
    judge = vi.fn();
  for (const plan of ['2', '1,2']) {
    const cases: [ClassifierOutcome, string][] = [
      [{ ...decision, top: [...decision.top] }, 'matched'],
      [hint, 'deferred'],
      [{ kind: 'error', reason: 'Timeout' }, 'failed'],
    ];
    for (const [classifier, status] of cases) {
      const response = await routeTicket(row, kb, config(plan), {
        classifier: async () => classifier,
        match,
        judge,
      });
      expect(response.result).toMatchObject({ status, trail: { classifier } });
      if (status === 'matched')
        expect(response.result).toMatchObject({ decidedBy: 'classifier', articleId: 'KB-001' });
    }
  }
  expect(match).not.toHaveBeenCalled();
  expect(judge).not.toHaveBeenCalled();
});
it('handles all development rows with only rules and no credentials', async () => {
  const rows = await loadTickets('data/tickets.json');
  const plan = parseResolveArgs(['data/tickets.json', '--tiers', '1'], {});
  const outputs = await Promise.all(rows.map((r) => routeTicket(r, kb, plan)));
  expect(outputs.filter((o) => 'decidedBy' in o.result && o.result.decidedBy === 'rule')).toHaveLength(29);
  expect(outputs.filter((o) => o.result.status === 'deferred')).toHaveLength(5);
  expect(outputs.flatMap((o) => o.measurement.calls)).toEqual([]);
});
it('isolates exceptions and invalid rows at their input position without exposing raw errors', async () => {
  const rules = vi.fn(() => {
    throw Error('Bearer planted-key');
  });
  const response = await routeTicket(row, kb, config('1'), { rules });
  expect(response).toMatchObject({ position: 3, result: { ticketId: 'T-3', status: 'failed' } });
  expect(JSON.stringify(response)).not.toContain('planted-key');
  const invalid = await routeTicket({ position: 5, error: 'Expected a ticket' }, kb, config('1'), {
    rules,
  });
  expect(invalid).toMatchObject({
    position: 5,
    result: { ticketId: 'ticket-5', status: 'failed', trail: {}, error: 'Missing ticket_info' },
  });
  expect(rules).toHaveBeenCalledTimes(1);
});
it('passes eligible hints forward and counts logical calls and retries', async () => {
  const rules = vi.fn(() => ({
    kind: 'hint' as const,
    hits: [{ articleId: 'KB-001', ruleId: 'R01', reasons: ['rules_disabled' as const] }],
  }));
  const classifier = vi.fn().mockImplementation(async (_ticket, _articles, _provider, opts) => {
    expect(opts.ruleVotes).toEqual(['KB-001']);
    opts.onCall({
      attempts: 2,
      elapsedMs: 3,
      inputTokens: null,
      outputTokens: null,
      finalUsage: { inputTokens: 3, outputTokens: 1 },
    });
    return hint;
  });
  const match = vi
    .fn()
    .mockResolvedValue({ ...none, modelId: 'gpt-6-luna', usage: { inputTokens: 4, outputTokens: 2 } });
  const { result, measurement } = await routeTicket(row, kb, config('1,2,3'), { rules, classifier, match });
  expect(match.mock.calls[0]![0].advice).toEqual({ rules: ['KB-001'], classifier: 'none' });
  expect(result.trail).toMatchObject({ classifier: hint, verify: { route: 'render' } });
  expect(measurement.calls).toMatchObject([
    { stage: 'classifier', attempts: 2, inputTokens: null },
    { stage: 'matcher', attempts: 1, inputTokens: 4, outputTokens: 2, effort: 'low' },
  ]);
  expect(measurement.stageMs).toMatchObject({
    rules: expect.any(Number),
    classifier: expect.any(Number),
    matcher: expect.any(Number),
    verify: expect.any(Number),
  });
});
it('executes a single exclusive branch per Mastra run', async () => {
  const match = vi.fn().mockResolvedValue(none);
  const wf = createTicketWorkflow({ match });
  for (const input of [row, { position: 9, error: 'Bad row' }]) {
    const run = await wf.createRun();
    const response = await run.start({ inputData: { row: input, kb, config: config('3') } });
    expect(response).toMatchObject({
      status: 'success',
      result: { position: input.position, result: { status: 'raw' in input ? 'no_match' : 'failed' } },
    });
  }
  expect(match).toHaveBeenCalledTimes(1);
});
it('continues past classifier errors, applies matcher threshold overrides and separates judge usage', async () => {
  const classifier = vi.fn().mockRejectedValue(new Error('Bearer planted-key'));
  const match = vi.fn().mockResolvedValue({
    output: {
      answer: 'KB-001',
      confidence: 0.91,
      candidates: [
        { articleId: 'KB-001', evidence: 'Missing resource detected', reasoning: 'Missing file.' },
      ],
      summary: 'Failed.',
    },
    usage: { inputTokens: 10, inputTokenDetails: { cacheReadTokens: 3 }, outputTokens: 5 },
  });
  const judge = vi.fn().mockResolvedValue({
    output: { explains: true, reason: 'Missing file.' },
    usage: { inputTokens: 3, outputTokens: 1 },
  });
  const judged = parseResolveArgs(['tickets.json', '--tiers', '2,3', '--judge', 'auto'], {
    OPENAI_API_KEY: 'mock',
    ANTHROPIC_API_KEY: 'mock',
  });
  const response = await routeTicket(row, kb, judged, {
    classifier,
    match,
    judge,
    matcherThreshold: 0.95,
  });
  expect(response.result).toMatchObject({
    status: 'matched',
    decidedBy: 'matcher+judge',
    trail: { classifier: { kind: 'error' }, verify: { reasons: ['low_confidence'] } },
  });
  expect(JSON.stringify(response)).not.toContain('planted-key');
  expect(response.measurement.calls).toMatchObject([
    { stage: 'matcher', charges: [{ cachedInputTokens: 3 }] },
    { stage: 'judge', inputTokens: 3 },
  ]);
});

it('rejects a programmatic self-judge before calling either model', async () => {
  const plan = config('3');
  const match = vi.fn();
  await expect(
    routeTicket(row, kb, { ...plan, judgePolicy: 'auto', judgeModel: plan.matcherModel }, { match }),
  ).rejects.toThrow(/different models/);
  expect(match).not.toHaveBeenCalled();
});
