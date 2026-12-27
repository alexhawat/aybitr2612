import { expect, it } from 'vitest';
import { parseResolveArgs } from '../src/lib/config.js';
import { loadDataset } from '../src/lib/eval/datasets.js';
import { isExact } from '../src/lib/scoring.js';
import { resolveTickets } from '../src/mastra/workflows/resolve-tickets.js';

// These known causes require a model. Unknown causes must also defer at tier 1.
const suites = [
  { set: 'dev', total: 34, decisions: 29, modelOnly: ['INC-61993'] },
  {
    set: 'challenge',
    total: 50,
    decisions: 34,
    modelOnly: [
      'INC-44368',
      'INC-41195',
      'INC-75732',
      'INC-88871',
      'INC-16261',
      'INC-47216',
      'INC-49314',
      'INC-47532',
    ],
  },
] as const;

it.each(suites)(
  'keeps every reviewed $set decision and deferral with only tier 1 enabled',
  async ({ set, total, decisions, modelOnly }) => {
    const { ticketsFile, labels } = await loadDataset(set);
    const config = parseResolveArgs([ticketsFile, '--offline-kb', '--tiers', '1'], {});
    const { output } = await resolveTickets(ticketsFile, config);
    expect(output.results).toHaveLength(total);
    expect(output.summary.modelCalls).toBe(0);
    expect(output.summary.byDecider.rule).toBe(decisions);
    const deferredKnown: string[] = [];
    for (const [i, label] of labels.entries()) {
      const row = output.results[i]!;
      expect(row.ticketId).toBe(label.ticket_id);
      if (label.expected_status === 'no_match') {
        expect(row.status, row.ticketId).toBe('deferred');
      } else if (row.status === 'deferred') {
        deferredKnown.push(row.ticketId);
      } else {
        expect(isExact(row, label), row.ticketId).toBe(true);
        expect(row).toMatchObject({
          reasoning: expect.stringMatching(/\S/),
          matchedConditions: expect.arrayContaining([
            expect.objectContaining({ evidence: expect.stringMatching(/\S/) }),
          ]),
        });
      }
    }
    expect(deferredKnown.sort()).toEqual([...modelOnly].sort());
  },
);
