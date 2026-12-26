import { loadArticles } from '../lib/kb.js';
import { articlesPath, createKbServer } from '../lib/kb-server.js';

const port = Number(process.env.KB_PORT ?? 4319);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('KB_PORT must be an integer between 1 and 65535');
}
const { articles } = await loadArticles({ snapshotPath: 'data/kb-articles.json', offline: true });
createKbServer(articles).listen(port, '127.0.0.1', () => {
  console.log(`Serving ${articles.length} articles in memory at http://127.0.0.1:${port}${articlesPath}`);
});
