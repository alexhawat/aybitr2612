/**
 * Loads the knowledge base: endpoint first, snapshot as fallback.
 * Specification: docs/specs/02-load-and-parse.md
 */
import type { Article } from './schemas.js';
import { readFile } from 'node:fs/promises';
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
  for (const wait of [0, 1000, 2000]) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    let body: string;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) {
        await response.body?.cancel();
        if ([408, 429].includes(response.status) || response.status >= 500) continue;
        return;
      }
      body = await response.text();
    } catch {
      continue;
    }
    try {
      return ArticlesSchema.safeParse(JSON.parse(body)).data;
    } catch {
      return;
    }
  }
}

export async function loadArticles({ url, snapshotPath, offline }: LoadKbOptions): Promise<LoadedKb> {
  if (url && !offline) {
    const articles = await fetchArticles(url);
    if (articles) return { articles, source: 'endpoint' };
  }
  const articles = ArticlesSchema.parse(JSON.parse(await readFile(snapshotPath, 'utf8')));
  return { articles, source: 'snapshot' };
}
