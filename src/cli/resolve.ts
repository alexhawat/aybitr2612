/** npm run resolve -- <tickets.json> [flags]. See spec 07 for exit codes. */
import { ConfigError, parseResolveArgs } from '../lib/config.js';
import { formatSummaryTable, writeResults } from '../lib/results.js';
import { InputError } from '../lib/tickets.js';
import { loadEnvironment, preflightSubscriptions } from './preflight.js';

async function main(argv: string[]) {
  const config = parseResolveArgs(argv, loadEnvironment());
  await preflightSubscriptions(config);
  const { resolveTickets } = await import('../mastra/workflows/resolve-tickets.js');
  const { output, metrics } = await resolveTickets(config.ticketsFile, config);
  try {
    await writeResults(config.out, output, metrics);
  } catch {
    console.error('Unable to write the results or measurements');
    return 1;
  }
  console.log(formatSummaryTable(output, metrics));
  const { total, byStatus } = output.summary;
  return total > 0 && byStatus.failed === total ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  const invalid = error instanceof ConfigError || error instanceof InputError;
  console.error(invalid ? error.message : 'Unexpected error resolving tickets');
  process.exitCode = invalid ? 2 : 1;
}
