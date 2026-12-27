import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import set2 from '../eval/golden-set2-proposed.json';
import proposals from '../eval/expected.json';
import articles from '../data/kb-articles.json';
import amendments from '../eval/label-amendments.json';
import { applyAmendments, reviewToLabels } from '../scripts/review-to-labels.js';

const proposed = {
  ticket_id: 'CASE-1',
  expected_status: 'matched',
  expected_article_ids: ['KB-002'],
  evidence: 'Diagnostic text',
  notes: 'Proposed reason',
};
const response = {
  source_id: 'aybi-set2-review',
  workflow_id: 'aybi-ticket-label',
  workflow_version: 1,
  item_revision: 1,
  external_id: proposed.ticket_id,
  user_id: 'Synthetic reviewer',
  status: 'answered',
  submitted_at: '2026-01-02T03:04:05.001Z',
  flagged: false,
  answers: { expected_status: 'no_match', expected_article_ids: [], notes: 'Different cause' },
};
const lines = (...items: unknown[]) => items.map((item) => JSON.stringify(item)).join('\r\n') + '\r\n';

it('reconstructs the reviewed dev golden file byte for byte', async () => {
  const raw = await readFile('hitl/aybi-ground-truth-review.raw.jsonl', 'utf8');
  const expected = await readFile('eval/golden.json', 'utf8');
  const labels = applyAmendments(reviewToLabels(proposals, raw, articles), amendments, 'dev');
  expect(JSON.stringify(labels, null, 2) + '\n').toBe(expected);
});

it('preserves corrected proposal provenance and proposal order independently of response order', () => {
  const second = { ...proposed, ticket_id: 'CASE-2' };
  const approved = {
    ...response,
    external_id: second.ticket_id,
    answers: { expected_status: 'matched', expected_article_ids: ['KB-002'], notes: 'Rewritten notes' },
  };
  const actual = reviewToLabels([proposed, second], lines(approved, response), articles);
  expect(actual).toEqual([
    {
      ticket_id: 'CASE-1',
      ...response.answers,
      evidence: proposed.evidence,
      reviewed_by: response.user_id,
      reviewed_at: response.submitted_at,
      changed_in_review: true,
      proposed_status: proposed.expected_status,
      proposed_article_ids: proposed.expected_article_ids,
    },
    {
      ticket_id: 'CASE-2',
      ...approved.answers,
      evidence: second.evidence,
      reviewed_by: approved.user_id,
      reviewed_at: approved.submitted_at,
      changed_in_review: false,
    },
  ]);
});

it('rejects missing, duplicate, malformed and extra responses or proposals', () => {
  for (const raw of [
    '',
    lines(response, response),
    lines({ ...response, external_id: 'unexpected' }),
    lines(response, { ...response, external_id: 'unexpected' }),
    lines(response) + '{',
  ]) {
    expect(() => reviewToLabels([proposed], raw, articles)).toThrow();
  }
  expect(() => reviewToLabels([proposed, proposed], lines(response), articles)).toThrow();
  expect(() => reviewToLabels([], '', articles)).toThrow();
});

it('rejects unanswered, flagged or unattributed entries and invalid KB choices', () => {
  const choices = (ids: string[]) => ({
    answers: { expected_status: 'matched', expected_article_ids: ids },
  });
  for (const patch of [
    { status: 'skipped' },
    { flagged: true },
    { user_id: ' ' },
    { submitted_at: 'invalid' },
    { answers: undefined },
    { answers: { expected_status: 'no_match', expected_article_ids: ['KB-002'] } },
    { answers: { expected_status: 'failed' } },
    choices([]),
    choices(['KB-999']),
    choices(['KB-001', 'KB-001']),
  ]) {
    expect(() => reviewToLabels([proposed], lines({ ...response, ...patch }), articles)).toThrow();
  }
});

it('accepts native and offline Set 2 exports separately with identical answers', () => {
  const fixtures = Array.from({ length: 50 }, (_, i) => ({ ...proposed, ticket_id: 'CASE-' + i }));
  const offline = fixtures.map(({ ticket_id }) => ({ ...response, external_id: ticket_id }));
  const native = offline.map((row) => ({ ...row, workflow_id: 'aybi-set2-ticket-label' }));
  const labels = reviewToLabels(fixtures, lines(...native), articles);
  expect(labels).toHaveLength(50);
  expect(labels).toEqual(reviewToLabels(fixtures, lines(...offline), articles));
  for (const invalid of [
    native.slice(1),
    [...native, native[0]],
    [offline[0], ...native.slice(1)],
    [{ ...native[0], flagged: true }, ...native.slice(1)],
    [{ ...native[0], workflow_version: 2 }, ...native.slice(1)],
    [{ ...offline[0], source_id: 'aybi-ground-truth-review' }, ...offline.slice(1)],
  ]) {
    expect(() => reviewToLabels(fixtures, lines(...invalid), articles)).toThrow();
  }
});

it('rejects a Set 2 workflow for the original source and swapped source IDs', () => {
  const original = 'aybi-ground-truth-review';
  for (const [ticket_id, source_id, workflow_id] of [
    ['INC-52445', original, 'aybi-set2-ticket-label'],
    ['INC-52445', 'aybi-set2-review', 'aybi-ticket-label'],
    ['INC-52445', 'aybi-set2-review', 'aybi-set2-ticket-label'],
    ['INC-44368', original, 'aybi-ticket-label'],
  ]) {
    const row = { ...response, external_id: ticket_id, source_id, workflow_id };
    expect(() => reviewToLabels([{ ...proposed, ticket_id }], lines(row), articles)).toThrow();
  }
});

it('pins the 50 challenge decisions, with recorded amendments, without private review metadata', async () => {
  const labels = JSON.parse(await readFile('eval/golden-set2.json', 'utf8'));
  expect(labels).toHaveLength(50);
  const reviewed = set2.map(({ ticket_id, expected_status, expected_article_ids, evidence, notes }) => ({
    ticket_id,
    expected_status,
    expected_article_ids,
    evidence,
    notes,
    reviewed_by: 'human reviewer',
    reviewed_at: '2026-12-27',
    changed_in_review: false,
  }));
  expect(labels).toEqual(applyAmendments(reviewed, amendments, 'challenge'));
});

it('amends only between the two article-selecting statuses and only a matching review', () => {
  const label = { ticket_id: 'CASE-1', expected_status: 'matched', expected_article_ids: ['KB-016'] };
  const entry = {
    set: 'dev',
    ticket_id: 'CASE-1',
    from: 'matched',
    to: 'needs_child_error',
    decided_by: 'owner',
    decided_at: '2026-01-02',
    reason: 'Policy',
  };
  expect(applyAmendments([label], [entry], 'dev')).toEqual([
    {
      ...label,
      expected_status: 'needs_child_error',
      amended_from: 'matched',
      amended_by: 'owner',
      amended_at: '2026-01-02',
      amended_reason: 'Policy',
    },
  ]);
  expect(applyAmendments([label], [entry], 'challenge')).toEqual([label]);
  for (const bad of [
    { ...entry, from: 'needs_child_error', to: 'matched' },
    { ...entry, to: 'matched' },
    { ...entry, to: 'no_match' },
    { ...entry, ticket_id: 'CASE-2' },
  ])
    expect(() => applyAmendments([label], [bad], 'dev')).toThrow();
});

it('lists exactly the two approved KB-016 amendments', () => {
  expect(amendments.map(({ set, ticket_id, from, to }) => [set, ticket_id, from, to])).toEqual([
    ['dev', 'INC-38140', 'matched', 'needs_child_error'],
    ['challenge', 'INC-99832', 'matched', 'needs_child_error'],
  ]);
});
