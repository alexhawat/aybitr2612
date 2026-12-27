import { resolveTickets } from '../src/mastra/workflows/resolve-tickets.js';
import { expect, it, vi } from 'vitest';
import articles from '../data/kb-articles.json';
import { parseResolveArgs } from '../src/lib/config.js';
import { InputError, type TicketRow } from '../src/lib/tickets.js';
import type { classifyTicket } from '../src/mastra/classifiers/article-classifier.js';
import { mastra } from '../src/mastra/index.js';

const path = 'batch.json';
const rules = parseResolveArgs([path, '--tiers', '1', '--offline-kb'], {});
const snapshot = { articles, source: 'snapshot' as const };
const row = (position: number, id = 'ID-' + position) => ({
  position,
  raw: { ticket_info: 'Ticket ' + id + '\nSynthetic failure' },
});

it('registers both workflows on the same Mastra instance', () => {
  expect(mastra.getWorkflow('resolve-tickets').id).toBe('resolve-tickets');
  expect(mastra.getWorkflow('resolve-ticket').id).toBe('resolve-ticket');
});

it('bounds concurrent work and orders results and measurements despite shuffled completion', async () => {
  const config = parseResolveArgs([path, '--tiers', '2', '--concurrency', '4'], { OPENAI_API_KEY: 'mock' });
  const rows = Array.from({ length: 8 }, (_, i) => row(i + 1));
  const finished: string[] = [];
  let active = 0,
    peak = 0;
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const classifier: typeof classifyTicket = async (ticket, _kb, _model, options) => {
    active++;
    peak = Math.max(peak, active);
    if (ticket.id === 'ID-1') await wait;
    else if (active === 4) release();
    else await new Promise((resolve) => setTimeout(resolve, 15));
    finished.push(ticket.id);
    active--;
    options?.onCall?.({ attempts: 1, inputTokens: 5, outputTokens: 1, elapsedMs: 1 });
    return {
      kind: 'hint',
      provider: 'openai',
      modelId: 'gpt-6-luna',
      top: [{ articleId: 'none', probability: null }],
      reason: 'No fit',
    };
  };
  const loadArticles = vi.fn(async () => snapshot);
  const loadTickets = vi.fn(async () => rows);
  const { output, metrics } = await resolveTickets(path, config, { classifier, loadArticles, loadTickets });
  expect(loadArticles).toHaveBeenCalledTimes(1);
  expect(loadTickets).toHaveBeenCalledExactlyOnceWith(path);
  expect(peak).toBe(4);
  expect(finished[0]).not.toBe('ID-1');
  const ids = rows.map(({ position }) => 'ID-' + position);
  expect(output.results.map((r) => r.ticketId)).toEqual(ids);
  expect(metrics.rows.map((r) => r.ticketId)).toEqual(ids);
  expect(output.summary.modelCalls).toBe(8);
  expect(metrics.totals.primary.attempts).toBe(8);
  expect(output.run.models).toEqual({ classifier: 'openai/gpt-6-luna', matcher: null, judge: null });
});

it('isolates an invalid middle row and preserves snapshot flags and duplicate positions', async () => {
  const rows: TicketRow[] = [row(1, 'ticket-2'), { position: 2, error: 'Invalid ticket' }, row(3)];
  const loadArticles = vi.fn(async () => snapshot);
  const { output, metrics } = await resolveTickets(path, rules, {
    loadTickets: async () => rows,
    loadArticles,
  });
  expect(loadArticles).toHaveBeenCalledTimes(1);
  expect(loadArticles).toHaveBeenCalledWith(
    expect.objectContaining({ offline: true, snapshotPath: 'data/kb-articles.json' }),
  );
  expect(output.results).toMatchObject([
    { ticketId: 'ticket-2', status: 'deferred', flags: { kbFromSnapshot: true } },
    { ticketId: 'ticket-2', status: 'failed', flags: { kbFromSnapshot: true } },
    { ticketId: 'ID-3', status: 'deferred', flags: { kbFromSnapshot: true } },
  ]);
  expect(output.summary.duplicateIds).toEqual([{ ticketId: 'ticket-2', positions: [1, 2] }]);
  expect(metrics.rows).toHaveLength(3);
  expect(metrics.startedAt).toBe(output.run.startedAt);
  expect(metrics.auditMs).toBe(0);
});

it('returns a valid empty batch with endpoint metadata and no charged calls', async () => {
  const config = parseResolveArgs([path, '--tiers', '1'], { KB_URL: 'https://example.invalid/kb' });
  const loadArticles = vi.fn(async () => ({ articles, source: 'endpoint' as const }));
  const { output, metrics } = await resolveTickets(path, config, {
    loadTickets: async () => [],
    loadArticles,
  });
  expect(loadArticles).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ url: config.kbUrl, offline: false }),
  );
  expect(output.run).toMatchObject({ kbSource: 'endpoint', kbArticleCount: articles.length });
  expect(output.results).toEqual([]);
  expect(output.summary.total).toBe(0);
  expect(metrics.rows).toEqual([]);
  expect(metrics.totals.primary.costUsd).toBe(0);
});

it('rejects file errors before loading the KB and maps a bad snapshot to InputError', async () => {
  const loadArticles = vi.fn(async () => {
    throw new Error('sensitive snapshot details');
  });
  const loadTickets = async () => {
    throw new InputError('Invalid input');
  };
  await expect(resolveTickets(path, rules, { loadArticles, loadTickets })).rejects.toBeInstanceOf(InputError);
  expect(loadArticles).not.toHaveBeenCalled();
  await expect(
    resolveTickets(path, rules, { loadArticles, loadTickets: async () => [row(1)] }),
  ).rejects.toBeInstanceOf(InputError);
  expect(loadArticles).toHaveBeenCalledTimes(1);
});

it('waits for all primary decisions and bounds independent audits, isolating audit exceptions', async () => {
  const config = parseResolveArgs([path, '--tiers', '2,3', '--audit', '--concurrency', '2'], {
    OPENAI_API_KEY: 'mock',
  });
  const rows = Array.from({ length: 5 }, (_, i) => row(i + 1));
  let primary = 0,
    active = 0,
    peak = 0;
  const seen: number[] = [];
  const { output, metrics } = await resolveTickets(path, config, {
    loadTickets: async () => rows,
    loadArticles: async () => snapshot,
    classifier: async () => {
      primary++;
      return {
        kind: 'decided',
        provider: 'openai',
        modelId: 'gpt-6-luna',
        articleId: 'KB-001',
        top: [{ articleId: 'KB-001', probability: 1 }],
      };
    },
    audit: async ({ result, row }) => {
      seen.push(primary);
      result.summary = 'mutated';
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      if (row.position === 3) throw new Error('secret-in-audit');
      return { decidedBy: 'classifier', articleId: 'KB-001', matcherAnswer: 'KB-001', agrees: true };
    },
  });
  expect(peak).toBe(2);
  expect(seen).toEqual([5, 5, 5, 5, 5]);
  expect(output.summary.byDecider.classifier).toBe(5);
  expect(JSON.stringify({ output, metrics })).not.toMatch(/mutated|secret-in-audit/);
  expect(metrics.auditSummary).toMatchObject({ compared: 4, errors: 1 });
});
