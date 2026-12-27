import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { afterEach, expect, it, vi } from 'vitest';
import article from '../examples/kb-028.json';
import { loadArticles } from '../src/lib/kb.js';
import { articlesPath, createKbServer } from '../src/lib/kb-server.js';
import { makeMatcherOutputSchema } from '../src/lib/schemas.js';
import { buildArticleQuestion } from '../src/mastra/classifiers/article-classifier.js';

const snapshotPath = 'data/kb-articles.json';
const seed = await loadArticles({ snapshotPath, offline: true });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function start() {
  const server = createKbServer(seed.articles).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing test port');
  const url = `http://127.0.0.1:${address.port}${articlesPath}`;
  const post = (body: string) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
  return { server, url, post };
}

it('offers a newly posted, ruleless article to both model tiers on the next load', async ({
  onTestFinished,
}) => {
  const { server, url, post } = await start();
  onTestFinished(() => {
    server.close();
  });
  const load = () => loadArticles({ url, snapshotPath, offline: false });
  const before = await load();
  expect(before).toEqual({ ...seed, source: 'endpoint' });
  const response = await post(JSON.stringify(article));
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual(article);
  const after = await load();
  expect(after.articles).toEqual([...before.articles, article]);
  expect(await loadArticles({ url, snapshotPath, offline: true })).toEqual(seed);

  // The rule engine is still a stub. Check the reviewed targets directly.
  const spec = await readFile('docs/specs/03-rules.md', 'utf8');
  const targets = [...spec.matchAll(/^\| R\d+ \| (\S+) \|/gm)].map((m) => m[1]);
  expect(targets).toContain('KB-003');
  expect(targets).not.toContain(article.id);
  expect(buildArticleQuestion(after.articles).criteria[article.id]).toContain(article.title);
  const output = {
    answer: article.id,
    confidence: 0.95,
    summary: article.title,
    candidates: [{ articleId: article.id, evidence: article.title, reasoning: article.symptoms }],
  };
  const accepts = (kb: typeof seed) =>
    makeMatcherOutputSchema(kb.articles.map((a) => a.id)).safeParse(output).success;
  expect(accepts(before)).toBe(false);
  expect(accepts(after)).toBe(true);
});

it('rejects invalid writes without changing the catalog', async ({ onTestFinished }) => {
  const { server, url, post } = await start();
  onTestFinished(() => {
    server.close();
  });
  expect((await post('{')).status).toBe(400);
  expect((await post('x'.repeat(65537))).status).toBe(413);
  expect((await post(JSON.stringify(seed.articles[0]))).status).toBe(409);
  for (const fields of [
    { id: 'none' },
    { id: ' foo' },
    { last_updated: '2025-02-29' },
    { title: '' },
    { resolution_steps: ['  '] },
  ]) {
    expect((await post(JSON.stringify({ ...article, ...fields }))).status).toBe(422);
  }
  expect(await (await fetch(url)).json()).toEqual(seed.articles);
});

it('retries transient errors twice then falls back on invalid endpoint data', async () => {
  vi.useFakeTimers();
  const request = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('connection failed'))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json([article, article]));
  vi.stubGlobal('fetch', request);
  const result = loadArticles({ snapshotPath, offline: false, url: 'http://localhost' });
  await vi.advanceTimersByTimeAsync(2999);
  expect(request).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(await result).toEqual(seed);
  expect(request).toHaveBeenCalledTimes(3);
});

const endpoint = { snapshotPath, offline: false, url: 'https://example.invalid/articles' };

it('bypasses the endpoint when offline or unset and rejects unusable snapshots', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  expect(await loadArticles({ ...endpoint, offline: true })).toEqual(seed);
  expect(await loadArticles({ snapshotPath, offline: false })).toEqual(seed);
  for (const path of ['data/tickets.json', 'data/missing-snapshot.json']) {
    await expect(loadArticles({ snapshotPath: path, offline: true })).rejects.toThrow();
  }
  expect(request).not.toHaveBeenCalled();
});

it('cancels the full request including a stalled body at 10 seconds, then uses only the fresh response', async () => {
  vi.useFakeTimers();
  const request = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: () => new Promise(() => {}) })
    .mockResolvedValueOnce(Response.json([article]));
  vi.stubGlobal('fetch', request);
  const pending = loadArticles(endpoint);
  await vi.advanceTimersByTimeAsync(9999);
  const signal = request.mock.calls[0]![1].signal as AbortSignal;
  expect(signal.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(signal.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(1000);
  expect(await pending).toEqual({ source: 'endpoint', articles: [article] });
  expect(request).toHaveBeenCalledTimes(2);
});

it('falls back immediately on malformed JSON and permanent HTTP errors', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response('{'))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal('fetch', request);
  expect(await loadArticles(endpoint)).toEqual(seed);
  expect(await loadArticles(endpoint)).toEqual(seed);
  expect(request).toHaveBeenCalledTimes(2);
});
