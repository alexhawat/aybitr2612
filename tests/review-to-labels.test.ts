import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import proposals from '../eval/expected.json';
import articles from '../data/kb-articles.json';

const subject = '../scripts/review-to-labels.js';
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

it.fails('reconstructs the reviewed dev golden file byte for byte [green after W2]', async () => {
  const { reviewToLabels } = await import(subject);
  const raw = await readFile('hitl/aybi-ground-truth-review.raw.jsonl', 'utf8');
  const expected = await readFile('eval/golden.json', 'utf8');
  expect(JSON.stringify(reviewToLabels(proposals, raw, articles), null, 2) + '\n').toBe(expected);
});

it.fails(
  'preserves corrected proposal provenance and review order independently of response order [green after W2]',
  async () => {
    const { reviewToLabels } = await import(subject);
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
  },
);

it.fails(
  'rejects missing, duplicate, malformed and extra responses or proposals [green after W2]',
  async () => {
    const { reviewToLabels } = await import(subject);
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
  },
);

it.fails(
  'rejects unanswered, flagged or unattributed entries and invalid KB choices [green after W2]',
  async () => {
    const { reviewToLabels } = await import(subject);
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
  },
);
