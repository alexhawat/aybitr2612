import { createServer, type IncomingMessage } from 'node:http';
import { ArticleSchema, type Article } from './schemas.js';

export const articlesPath = '/api/v1/articles';

type Reply = { status: number; value: unknown };

/** Reads a JSON request body, or returns the error reply to send. */
async function readJsonBody(req: IncomingMessage): Promise<{ input: unknown } | Reply> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 65536) return { status: 413, value: { error: 'Article exceeds 64 KiB' } };
      chunks.push(chunk);
    }
    return { input: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    return { status: 400, value: { error: 'Invalid JSON' } };
  }
}

/** Validates and stores one posted article. */
async function addArticle(req: IncomingMessage, articles: Map<string, Article>): Promise<Reply> {
  if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    return { status: 415, value: { error: 'Expected application/json' } };
  }
  const body = await readJsonBody(req);
  if ('status' in body) return body;
  const result = ArticleSchema.safeParse(body.input);
  if (!result.success)
    return { status: 422, value: { error: 'Invalid article', issues: result.error.issues } };
  const article = result.data;
  if (articles.has(article.id)) return { status: 409, value: { error: 'Duplicate article ID' } };
  articles.set(article.id, article);
  return { status: 201, value: article };
}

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
    const reply = await addArticle(req, articles);
    send(reply.status, reply.value);
  });
}
