import type { RunConfig } from './config.js';
import type { LoadedKb } from './kb.js';
import type { Audit } from './measurements.js';
import type { TicketResult } from './schemas.js';
import type { TicketRow } from './tickets.js';
import type { Tier3Deps } from './tier3.js';
export interface AuditInput {
  row: TicketRow;
  kb: LoadedKb;
  config: RunConfig;
  result: TicketResult;
}
export async function auditDecision(_input: AuditInput, _deps: Tier3Deps): Promise<Audit | undefined> {
  throw new Error('Pending audit implementation');
}
