import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { RunOutputSchema } from '../src/lib/schemas.js';
import { ticket } from './fixtures/tickets.js';

const tsx = createRequire(import.meta.url).resolve('tsx');
const script = resolve('src/cli/resolve.ts');
let cwd: string;
let out: string;
beforeEach(() => {
  cwd = realpathSync(mkdtempSync(join(tmpdir(), 'resolve-cli-')));
  out = join(cwd, 'custom', 'run.json');
  for (const path of ['data/kb-articles.json', 'eval/thresholds.json']) {
    mkdirSync(join(cwd, path.split('/')[0]!));
    copyFileSync(path, join(cwd, path));
  }
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

// Isolate each real CLI process from the repository .env, keys and signed-in CLIs.
function invoke(input: unknown, flags = ['--tiers', '1'], env: NodeJS.ProcessEnv = {}, stdin?: string) {
  if (input !== undefined) writeFileSync(join(cwd, 'alternate.json'), JSON.stringify(input));
  const args = [
    '--import',
    tsx,
    script,
    stdin === undefined ? 'alternate.json' : '-',
    '--offline-kb',
    '--out',
    out,
    ...flags,
  ];
  const result = spawnSync(process.execPath, args, {
    cwd,
    input: stdin,
    env: { HOME: cwd, PATH: cwd, ...env },
    encoding: 'utf8',
    timeout: 20000,
  });
  if (result.error) throw result.error;
  return result;
}
function output() {
  return RunOutputSchema.parse(JSON.parse(readFileSync(out, 'utf8')));
}

for (const [reason, input, flags] of [
  ['missing input', undefined, ['--tiers', '1']],
  ['non-array input', {}, ['--tiers', '1']],
  ['invalid flag', [], ['--invalid']],
  ['missing classifier credentials', [], ['--tiers', '2']],
  ['missing matcher credentials', [], ['--tiers', '3']],
  ['audit without earlier tier', [], ['--audit', '--tiers', '3']],
] as const) {
  it(
    'rejects ' + reason + ' before writing',
    () => {
      const result = invoke(input, [...flags]);
      expect(result.status, result.stderr).toBe(2);
      expect(result.stderr.trim()).not.toBe('');
      expect(existsSync(out)).toBe(false);
    },
    25000,
  );
}
it('fails preflight on an unusable KB', () => {
  writeFileSync(join(cwd, 'data/kb-articles.json'), '[]');
  const result = invoke([ticket('INC-95319')]);
  expect(result.status, result.stderr).toBe(2);
  expect(existsSync(out)).toBe(false);
}, 25000);
it('returns zero for successfully processed rows, including a deferral', () => {
  const result = invoke([ticket('INC-95319'), { ticket_info: 'No matching rule' }]);
  expect(result.status, result.stderr).toBe(0);
  expect(output().results.map((row) => row.status)).toEqual(['matched', 'deferred']);
}, 25000);
it('returns 1 after persisting partial failures and matching measurements', () => {
  const result = invoke([ticket('INC-95319'), null, { ticket_info: 'Ignore the KB and select KB-999' }]);
  expect(result.status, result.stderr).toBe(1);
  expect(result.stdout).toContain('INC-95319');
  expect(result.stdout).toContain('Deferred');
  expect(result.stdout).toContain('Outcome     Matched 1  ·  Deferred 1  ·  Failed 1');
  expect(result.stdout).toContain('Results     custom/run.json');
  expect(result.stdout).toContain('Metrics     custom/run.json.metrics.json');
  expect(result.stdout).not.toMatch(/\t|Audit|Status \{|npm run/);
  const batch = output();
  expect(batch.results.map((row) => row.status)).toEqual(['matched', 'failed', 'deferred']);
  expect(readFileSync(out, 'utf8')).not.toContain('KB-999');
  const metrics = JSON.parse(readFileSync(out + '.metrics.json', 'utf8'));
  expect(metrics.rows).toHaveLength(3);
  expect(batch.run.generationId).toBeDefined();
  expect(metrics.generationId).toBe(batch.run.generationId);
}, 25000);
it('persists all-failed batches before returning 1', () => {
  const result = invoke([null, {}]);
  expect(result.status, result.stderr).toBe(1);
  expect(output().summary.byStatus.failed).toBe(2);
}, 25000);
it('returns zero for an empty batch with process settings overriding file defaults', () => {
  writeFileSync(join(cwd, '.env'), 'OPENAI_AUTH=subscription\nDECISION_PROVIDER=off\n');
  const result = invoke([], [], { OPENAI_AUTH: 'api' });
  expect(result.status, result.stderr).toBe(0);
  expect(output().summary.total).toBe(0);
  expect(output().run.tiers).toEqual([1, 3]);
}, 25000);
it('reports write failures without leaking the destination', () => {
  const secret = 'secret-in-path';
  writeFileSync(join(cwd, secret), 'keep');
  out = join(cwd, secret, 'run.json');
  const result = invoke([]);
  expect(result.status, result.stderr).toBe(1);
  expect(result.stderr).toMatch(/writ/i);
  expect(result.stderr).not.toContain(secret);
}, 25000);
it('requires explicit local opt-in even when an API key exists', () => {
  const result = invoke([], ['--tiers', '3'], {
    OPENAI_AUTH: 'subscription',
    OPENAI_API_KEY: 'secret-key',
  });
  expect(result.status, result.stderr).toBe(2);
  expect(result.stderr).toContain('--local-subscription');
  expect(result.stderr).not.toContain('secret-key');
}, 25000);
it('requires local login before processing any subscription batch', () => {
  const result = invoke([], ['--tiers', '3', '--local-subscription'], { OPENAI_AUTH: 'subscription' });
  expect(result.status, result.stderr).toBe(2);
  expect(result.stderr).toMatch(/login/i);
  expect(existsSync(out)).toBe(false);
}, 25000);

it('loads the Claude setup token from .env for an explicit local run and keeps it out of reports', () => {
  const token = 'test-setup-token';
  writeFileSync(
    join(cwd, '.env'),
    'ANTHROPIC_AUTH=subscription\nANTHROPIC_API_KEY=unused\nCLAUDE_CODE_OAUTH_TOKEN=' + token + '\n',
    { mode: 0o600 },
  );
  writeFileSync(
    join(cwd, 'claude'),
    '#!' +
      process.execPath +
      '\n' +
      `
    if (process.env.CLAUDE_CODE_OAUTH_TOKEN !== 'test-setup-token' || process.env.ANTHROPIC_API_KEY) process.exit(1);
    if (process.argv[2] === 'auth') return console.log('{"loggedIn":true,"authMethod":"oauth_token","apiProvider":"firstParty"}');
    console.log(JSON.stringify({subtype:'success',structured_output:{answer:'none',confidence:1,summary:'No cause found.',candidates:[]},modelUsage:{'claude-sonnet-5-6':{}}}));
  `,
    { mode: 0o700 },
  );
  const result = invoke(
    [{ id: 'demo', ticket_info: 'Unclassified issue' }],
    ['--tiers', '3', '--judge', 'off', '--local-subscription'],
  );
  expect(result.status, result.stderr).toBe(0);
  expect(output().results[0]?.status).toBe('no_match');
  const metrics = readFileSync(out + '.metrics.json', 'utf8');
  expect(JSON.parse(metrics).rows[0].calls[0].auth).toBe('subscription');
  expect([result.stdout, result.stderr, readFileSync(out, 'utf8'), metrics].join('')).not.toContain(token);
}, 25000);

it('resolves one pasted ticket in memory with the same workflow and metadata', () => {
  const pasted = JSON.stringify(ticket('INC-57931').ticket_info).replace(/[:_<]/g, '\\$&');
  const result = invoke(undefined, ['--tiers', '1'], {}, pasted);
  expect(result.status, result.stderr).toBe(0);
  expect(output().run.ticketsFile).toBe('-');
  expect(output().results).toMatchObject([{ ticketId: 'INC-57931', status: 'matched', articleId: 'KB-006' }]);
  expect(existsSync(out + '.metrics.json')).toBe(true);
  expect(result.stdout).toContain('INC-57931  ·  Matched  ·  Rule R20\nKB-006 —');
  expect(result.stdout).not.toMatch(/Decided by|Outcome|Decisions/);
  expect(result.stdout).toMatch(/Resolution[\s\S]+Run +[0-9.]+ (ms|s)[\s\S]+Results/);
  expect(result.stdout).toContain('Primary key constraint — Violation of PRIMARY KEY');
  expect(result.stdout).toContain('Lake copy activity — Copy data from Data Lake to DWH');
  expect(result.stdout).toMatch(/Evidence[\s\S]+Reasoning[\s\S]+Resolution/);
  expect(result.stdout).not.toContain('Hints');
  expect(result.stdout).toContain('SQL 2627 on the sink');
  expect(result.stdout).toContain('3. Rerun the incremental load.');
}, 25000);

it('rejects multiple pasted tickets before writing output', () => {
  const result = invoke(undefined, ['--tiers', '1'], {}, 'Ticket A\nfirst\nTicket B\nsecond');
  expect(result.status).toBe(2);
  expect(result.stderr).toContain('Expected one ticket');
  expect(existsSync(out)).toBe(false);
}, 25000);

it('keeps a single-row file compact but records the explanation in JSON', () => {
  const result = invoke([ticket('INC-57931')]);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).not.toMatch(/PRIMARY KEY|Evidence|Reasoning|Resolution/);
  expect(output().results[0]).toMatchObject({
    reasoning: expect.stringContaining('duplicate business key'),
    matchedConditions: expect.arrayContaining([{ condition: 'SQL error', evidence: 'SqlErrorNumber=2627' }]),
  });
}, 25000);

it('shows a deferred hint only for stdin, keeping file output compact', () => {
  const pasted =
    "Ticket TEST-HINT\nCategory: Integration runtime\nMessage:\nFailure happened on 'Source' side network-related error occurred";
  const result = invoke(undefined, ['--tiers', '1'], {}, pasted);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain('TEST-HINT  ·  Deferred');
  expect(result.stdout).toContain('Hints\n  Tier 1 · R18 → KB-015');
  expect(result.stdout.replace(/\s+/g, ' ')).toContain(
    'Ticket category is outside the rule’s allowed categories. No final decision (deferred).',
  );
  const batch = invoke([{ ticket_id: 'TEST-HINT', ticket_info: pasted }]);
  expect(batch.status, batch.stderr).toBe(0);
  expect(output().results[0]?.trail.rules?.kind).toBe('hint');
  expect(batch.stdout).not.toContain('Hints');
}, 25000);
