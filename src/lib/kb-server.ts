import { createServer } from 'node:http';
import { ArticleSchema, type Article } from './schemas.js';

export const articlesPath = '/api/v1/articles';

/** Each server owns a temporary copy of the validated seed. */
export function createKbServer(seed: readonly Article[]) {
  const articles = new Map(seed.map((article) => [article.id, article]));
  return createServer(async (req, res) => {
    function send(status: number, value: unknown) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(value));
    }

    if (req.url?.split('?')[0] !== articlesPath) return send(404, { error: 'Unknown path' });
    if (req.method === 'GET') return send(200, [...articles.values()]);
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return send(405, { error: 'Use GET or POST' });
    }
    if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return send(415, { error: 'Expected application/json' });
    }

    const chunks: Buffer[] = [];
    let size = 0;
    let input: unknown;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 65536) return send(413, { error: 'Article exceeds 64 KiB' });
        chunks.push(chunk);
      }
      input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return send(400, { error: 'Invalid JSON' });
    }
    const result = ArticleSchema.safeParse(input);
    if (!result.success) return send(422, { error: 'Invalid article', issues: result.error.issues });
    const article = result.data;
    if (articles.has(article.id)) return send(409, { error: 'Duplicate article ID' });
    articles.set(article.id, article);
    send(201, article);
  });
}
