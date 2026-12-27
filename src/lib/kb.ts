/**
 * Loads the knowledge base: endpoint first, snapshot as fallback.
 * Specification: docs/specs/02-load-and-parse.md
 */
import type { Article } from './schemas.js';
import { readFile } from 'node:fs/promises';
import { withRetries } from './retry.js';
import { ArticlesSchema } from './schemas.js';

export interface LoadedKb {
  articles: Article[];
  source: 'endpoint' | 'snapshot';
}

export interface LoadKbOptions {
  url?: string;
  snapshotPath: string;
  offline: boolean;
}

async function fetchArticles(url: string): Promise<Article[] | undefined> {
  const result = await withRetries(
    async (signal) => {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        await response.body?.cancel();
        throw Object.assign(new Error('KB request failed'), { status: response.status });
      }
      return response.json();
    },
    { timeoutMs: 10_000 },
  );
  return result.ok ? ArticlesSchema.safeParse(result.value).data : undefined;
}

export async function loadArticles({ url, snapshotPath, offline }: LoadKbOptions): Promise<LoadedKb> {
  if (url && !offline) {
    const articles = await fetchArticles(url);
    if (articles) return { articles, source: 'endpoint' };
  }
  const articles = ArticlesSchema.parse(JSON.parse(await readFile(snapshotPath, 'utf8')));
  return { articles, source: 'snapshot' };
}
