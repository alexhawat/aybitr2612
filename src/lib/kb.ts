/**
 * Loads the knowledge base: endpoint first, snapshot as fallback.
 * Specification: docs/specs/02-load-and-parse.md
 */
import type { Article } from './schemas.js';
import { NotImplementedError } from './not-implemented.js';

export interface LoadedKb {
  articles: Article[];
  source: 'endpoint' | 'snapshot';
}

export interface LoadKbOptions {
  url?: string;
  snapshotPath: string;
  offline: boolean;
}

export async function loadArticles(_options: LoadKbOptions): Promise<LoadedKb> {
  throw new NotImplementedError('loadArticles', 'stage 2');
}
