/** Resolve a JSON file or a single ticket from standard input. See spec 07 for exit codes. */
import { relative } from 'node:path';
import { text } from 'node:stream/consumers';
import { pastedTicket } from '../lib/pasted-ticket.js';
import { ConfigError, parseResolveArgs } from '../lib/config.js';
import { formatSummaryTable, writeResults } from '../lib/results.js';
import { formatTicketDetails, terminalText } from '../lib/ticket-details.js';
import { InputError } from '../lib/tickets.js';
import { loadEnvironment, preflightSubscriptions } from './preflight.js';

async function main(argv: string[]) {
  const config = parseResolveArgs(argv, loadEnvironment());
  const rows = config.ticketsFile === '-' ? [pastedTicket(await text(process.stdin))] : undefined;
  await preflightSubscriptions(config);
  const { resolveTickets } = await import('../mastra/workflows/resolve-tickets.js');
  const { output, metrics } = await resolveTickets(
    config.ticketsFile,
    config,
    rows ? { loadTickets: async () => rows } : {},
  );
  try {
    await writeResults(config.out, output, metrics);
  } catch {
    console.error('Unable to write the results or measurements');
    return 1;
  }
  console.log(formatSummaryTable(output, metrics));
  if (rows) console.log('\n' + formatTicketDetails(output.results[0]!));
  const path = relative(process.cwd(), config.out);
  const saved = terminalText(path.startsWith('..') ? config.out : path);
  console.log('\nResults     ' + saved + '\nMetrics     ' + saved + '.metrics.json');
  return output.summary.byStatus.failed > 0 ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  const invalid = error instanceof ConfigError || error instanceof InputError;
  console.error(invalid ? error.message : 'Unexpected error resolving tickets');
  process.exitCode = invalid ? 2 : 1;
}
