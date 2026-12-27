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

type Attempt = { articles: Article[] | undefined } | 'retry';

/** One request. A transient failure asks for a retry; anything else is final. */
async function fetchOnce(url: string): Promise<Attempt> {
  let body: string;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) {
      await response.body?.cancel();
      const transient = [408, 429].includes(response.status) || response.status >= 500;
      return transient ? 'retry' : { articles: undefined };
    }
    body = await response.text();
  } catch {
    return 'retry';
  }
  try {
    return { articles: ArticlesSchema.safeParse(JSON.parse(body)).data };
  } catch {
    return { articles: undefined };
  }
}

async function fetchArticles(url: string): Promise<Article[] | undefined> {
  for (const wait of [0, 1000, 2000]) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    const attempt = await fetchOnce(url);
    if (attempt !== 'retry') return attempt.articles;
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
