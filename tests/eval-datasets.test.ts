import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import articles from '../data/kb-articles.json';
import { InputError } from '../src/lib/tickets.js';

const subject = '../src/lib/eval/datasets.js';
const tickets = [
  { ticket_info: 'Ticket A\nSynthetic', expected_status: 'matched', notes: 'private note' },
  { ticket_info: 'Synthetic', id: ' B ' },
];
const label = {
  ticket_id: 'A',
  expected_status: 'matched',
  expected_article_ids: ['KB-001'],
  reviewed_by: 'QA',
  reviewed_at: '2026-01-02T00:00:00Z',
  notes: 'private note',
};
const other = { ...label, ticket_id: 'B' };
function fixture(inputs: unknown = tickets, labels: unknown = [other, label], kb: unknown = articles) {
  const files = new Map([
    ['data/tickets-set2.json', inputs],
    ['eval/golden-set2.json', labels],
    ['data/kb-articles.json', kb],
  ]);
  return vi.fn(async (path: string) => {
    if (!files.has(path)) throw new Error('Unrequested file');
    return Buffer.from(JSON.stringify(files.get(path)));
  });
}

it.fails('loads the reviewed dev snapshot with exact file digests [green after W2]', async () => {
  const { loadDataset } = await import(subject);
  const dev = await loadDataset('dev');
  expect(dev.rows).toHaveLength(34);
  expect(dev.labels).toHaveLength(34);
  expect(dev.kb.source).toBe('snapshot');
  for (const [key, path] of [
    ['kb', 'data/kb-articles.json'],
    ['tickets', 'data/tickets.json'],
    ['labels', 'eval/golden.json'],
  ] as const) {
    expect(dev.hashes[key]).toBe(
      createHash('sha256')
        .update(await readFile(path))
        .digest('hex'),
    );
  }
});

it.fails(
  'joins shuffled labels in input order and keeps review fields out of workflow rows [green after W2]',
  async () => {
    const { loadDataset } = await import(subject);
    const set = await loadDataset('challenge', fixture());
    expect(set.labels).toEqual([label, other]);
    expect(set.rows).toEqual([
      { position: 1, raw: { ticket_info: 'Ticket A\nSynthetic' } },
      { position: 2, raw: tickets[1] },
    ]);
    expect(JSON.stringify(set.rows)).not.toContain('private note');
  },
);

it.fails('names unavailable sets without using dev or unreviewed proposals [green after W2]', async () => {
  const { loadDataset } = await import(subject);
  const read = vi.fn(async (path: string) => {
    if (path === 'eval/golden-set2.json') throw new Error('Not found');
    return fixture()(path);
  });
  await expect(loadDataset('challenge', read)).rejects.toThrow(/challenge/);
  expect(read.mock.calls.map(([p]) => p)).not.toContain('eval/golden.json');
  expect(read.mock.calls.map(([p]) => p).some((p) => p.includes('proposed'))).toBe(false);
});

it.fails(
  'rejects empty or invalid inputs, missing reviews, duplicate, extra and unknown IDs [green after W2]',
  async () => {
    const { loadDataset } = await import(subject);
    for (const read of [
      fixture([], []),
      fixture([null, tickets[1]]),
      fixture([tickets[0], tickets[0]]),
      fixture(undefined, [label]),
      fixture(undefined, [label, label]),
      fixture(undefined, [label, other, { ...other, ticket_id: 'extra' }]),
      fixture(undefined, [label, { ...other, ticket_id: 'wrong' }]),
      ...[
        { reviewed_at: undefined },
        { reviewed_by: ' ' },
        { expected_article_ids: ['KB-001', 'KB-001'] },
        { expected_article_ids: ['KB-999'] },
        { expected_article_ids: [] },
        { expected_status: 'no_match' },
      ].map((change) => fixture(undefined, [label, { ...other, ...change }])),
      fixture(undefined, undefined, []),
    ]) {
      await expect(loadDataset('challenge', read)).rejects.toBeInstanceOf(InputError);
    }
  },
);
