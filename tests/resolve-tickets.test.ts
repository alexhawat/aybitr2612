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
const modulePath = '../src/mastra/workflows/resolve-tickets.js';
const { resolveTickets } = await import(modulePath);

it.fails('registers both workflows on the same Mastra instance [green after W3]', () => {
  expect(mastra.getWorkflow('resolve-tickets').id).toBe('resolve-tickets');
  expect(mastra.getWorkflow('resolve-ticket').id).toBe('resolve-ticket');
});

it.fails(
  'bounds concurrent work and orders results and measurements despite shuffled completion [green after W3]',
  async () => {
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
    expect(output.results.map((r: { ticketId: string }) => r.ticketId)).toEqual(ids);
    expect(metrics.rows.map((r: { ticketId: string }) => r.ticketId)).toEqual(ids);
    expect(output.summary.modelCalls).toBe(8);
    expect(metrics.totals.primary.attempts).toBe(8);
    expect(output.run.models).toEqual({ classifier: 'openai/gpt-6-luna', matcher: null, judge: null });
  },
);

it.fails(
  'isolates an invalid middle row and preserves snapshot flags and duplicate positions [green after W3]',
  async () => {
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
  },
);

it.fails(
  'returns a valid empty batch with endpoint metadata and no charged calls [green after W3]',
  async () => {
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
  },
);

it.fails(
  'rejects file errors before loading the KB and maps a bad snapshot to InputError [green after W3]',
  async () => {
    const loadArticles = vi.fn(async () => {
      throw new Error('sensitive snapshot details');
    });
    const loadTickets = async () => {
      throw new InputError('Invalid input');
    };
    await expect(resolveTickets(path, rules, { loadArticles, loadTickets })).rejects.toBeInstanceOf(
      InputError,
    );
    expect(loadArticles).not.toHaveBeenCalled();
    await expect(
      resolveTickets(path, rules, { loadArticles, loadTickets: async () => [row(1)] }),
    ).rejects.toBeInstanceOf(InputError);
    expect(loadArticles).toHaveBeenCalledTimes(1);
  },
);
