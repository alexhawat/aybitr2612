import type { RunConfig } from './config.js';
import type { LoadedKb } from './kb.js';
import type { Audit } from './measurements.js';
import type { TicketResult } from './schemas.js';
import type { TicketRow } from './tickets.js';
import { parseTicket } from './parse.js';
import { runTier3, type Tier3Deps } from './tier3.js';
export interface AuditInput {
  row: TicketRow;
  kb: LoadedKb;
  config: RunConfig;
  result: TicketResult;
}

/** The independent comparison sees only the original ticket and loaded KB. */
export async function auditDecision(
  { row, kb, config, result }: AuditInput,
  deps: Tier3Deps,
): Promise<Audit | undefined> {
  if (!config.audit || !('raw' in row) || !('articleId' in result)) return;
  const { decidedBy, articleId } = result;
  if (decidedBy !== 'rule' && decidedBy !== 'classifier') return;
  const decision = { decidedBy, articleId } as const;
  try {
    const { answer, failure } = await runTier3(
      parseTicket(row.raw, row.position),
      kb.articles,
      undefined,
      { matcherModel: config.matcherModel, judgePolicy: 'off' },
      deps,
    );
    if (failure) return { ...decision, error: failure.error };
    const matcherAnswer = answer.articleId ?? 'none';
    return { ...decision, matcherAnswer, agrees: matcherAnswer === articleId };
  } catch {
    return { ...decision, error: 'Unavailable' };
  }
}
