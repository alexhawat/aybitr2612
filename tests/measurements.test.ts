import { expect, it } from 'vitest';
const moduleUnderTest = () => import('../src/lib/' + 'measurements.js');
const pricing = {
  version: 'v1',
  rates: [
    { provider: 'openai', modelId: 'm', effectiveDate: '2026-01-01', input: 4, output: 12, cachedInput: 1 },
  ],
};
const request = {
  purpose: 'primary',
  stage: 'matcher',
  provider: 'openai',
  modelId: 'm',
  auth: 'api',
  confirmedModelId: 'm',
  elapsedMs: 30,
} as const;
const usage = { inputTokens: 12, outputTokens: 4, cachedInputTokens: 2 };
const row = { position: 1, ticketId: 'T', primaryMs: 40, stageMs: { rules: 1, matcher: 30 } };
const batch = {
  startedAt: '2026-12-25T10:00:00Z',
  ticketsFile: 'tickets',
  elapsedMs: 80,
  auditMs: 20,
  primaryElapsedMs: 60,
  pricing,
};
it.fails(
  'prices attempts independently, records low effort and separates audit usage [green after W3]',
  async () => {
    const { measureCall, buildMeasurements } = await moduleUnderTest();
    const primary = measureCall(request, [usage, { ...usage, costUsd: 0.01 }], pricing);
    expect(primary).toMatchObject({
      attempts: 2,
      inputTokens: 24,
      outputTokens: 8,
      effort: 'low',
      confirmedModelId: 'm',
    });
    expect(primary.costUsd).toBeCloseTo(0.01009, 8);
    const audit = measureCall({ ...request, purpose: 'audit', auth: 'subscription' }, [usage], pricing);
    expect(audit.costUsd).toBeNull();
    const metrics = buildMeasurements({ ...batch, rows: [{ ...row, calls: [primary, audit] }] });
    expect(metrics.totals.primary).toMatchObject({
      calls: 1,
      attempts: 2,
      costUsd: primary.costUsd,
      byStage: { matcher: { inputTokens: 24 } },
    });
    expect(metrics.totals.audit).toMatchObject({
      calls: 1,
      attempts: 1,
      costUsd: null,
      byAuth: { subscription: { costUsd: null } },
    });
    expect(metrics.rows[0]).toMatchObject({ ...row, costUsd: { primary: primary.costUsd, audit: null } });
    expect(metrics.pricing).toEqual(pricing);
  },
);
it.fails(
  'keeps known subtotals without inferring missing prices, durations or token counts [green after W3]',
  async () => {
    const { measureCall, buildMeasurements } = await moduleUnderTest();
    const call = measureCall({ ...request, stage: 'classifier' }, [
      { inputTokens: null, outputTokens: null },
      { ...usage, costUsd: 1 },
    ]);
    expect(call).toMatchObject({ inputTokens: null, outputTokens: null, knownCostUsd: 1, costUsd: null });
    expect(call).not.toHaveProperty('effort');
    const model = measureCall({ ...request, modelId: 'unknown' }, [usage], pricing);
    expect(model.costUsd).toBeNull();
    const metrics = buildMeasurements({
      ...batch,
      rows: [
        { ...row, calls: [call] },
        { ...row, position: 2, calls: [model] },
      ],
    });
    expect(metrics.primaryElapsedMs).toBe(60);
    expect(metrics.totals.primary).toMatchObject({ knownCostUsd: 1, costUsd: null, attempts: 3, calls: 2 });
    expect(() => measureCall(request, [], pricing)).toThrow();
  },
);
it.fails(
  'counts disagreement independently of missing keys and unavailable responses [green after W3]',
  async () => {
    const { buildMeasurements } = await moduleUnderTest();
    const source = { decidedBy: 'rule', articleId: 'KB-009' } as const;
    const rows = [
      { ...source, matcherAnswer: 'none', agrees: false },
      { ...source, matcherAnswer: 'KB-009', agrees: true },
      { ...source, error: 'Timeout' },
      { ...source, error: 'Missing credentials' },
    ].map((audit, i) => ({ ...row, calls: [], position: i + 1, audit }));
    const metrics = buildMeasurements({ ...batch, rows });
    expect(metrics.auditSummary).toEqual({ compared: 2, disagreements: 1, errors: 2, disagreementRate: 0.5 });
    expect(metrics.totals.audit.calls).toBe(0);
    expect(metrics.totals.primary.calls).toBe(0);
  },
);
