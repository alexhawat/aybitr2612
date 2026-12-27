import { expect, it } from 'vitest';
import kb from '../data/kb-articles.json';
import { parseTicket } from '../src/lib/parse.js';
import { evaluateRules } from '../src/lib/rule-engine.js';
import { RULES } from '../src/lib/rules.js';

const central = 'Upload entity to Central';
const validation = 'Validation failed';
const copy = 'Copy data to Raw layer';
const source = "Failure happened on 'Source' side";
const sink = "Failure happened on 'Sink' side";
const wrapper = 'Activity failed because an inner activity failed';
const full = 'Full load';
const duplicate = "Violation of PRIMARY KEY constraint 'PK_";
const object = "Cannot insert duplicate key in object '";
const key = 'The duplicate key value is ';
const sql = 'Sql error number: ';
const mart = [duplicate + "dm_sales'", object + "dm.sales_DIM'", key + '(<HASH>)'];
const staging = [
  sink,
  'SqlErrorNumber=2627',
  duplicate + "stg_sales'",
  object + "stg.sales'",
  key + '(T, 123)',
];
const dwh = 'Copy data from Data Lake to DWH';
const timeout = "Query source database timeout after '7200' seconds";
const announce = "Invoking endpoint failed with HttpStatusCode - '502 : BadGateway'";
const column = 'Found 15x NULL values in column: ';
const connection = 'Cannot connect to SQL Database';
const unavailable = 'is not currently available';
const network = 'network-related error occurred';
const severe = 'A severe error occurred on the current command';
const child = 'see the Central MW child pipeline run for details';
const oracle = ['System.OutOfMemoryException', 'Oracle.ManagedDataAccess', source];

type Fixture = { signals: string[]; steps?: string[]; duration?: number };
function check(id: string, { signals, steps = [], duration }: Fixture, positive = true) {
  const rule = RULES.find((r) => r.id === id);
  expect(rule, id).toBeDefined();
  const line = duration === undefined ? '' : '  Duration: ' + duration + '  \r\n';
  const chain = steps.map((s) => 'Operation on target ' + s + ' failed: ').join('');
  const text = line + 'Message:\r\n' + chain + signals.join(' ');
  const ticket = parseTicket({ ticket_info: text }, 1);
  const result = evaluateRules(ticket, [rule!], kb, 'decide');
  if (!positive) {
    expect(result, text).toEqual({ kind: 'none' });
    return;
  }
  expect(result, text).toMatchObject({ kind: 'decided', ruleId: id });
  if (result?.kind === 'decided') {
    expect(rule!.conditionNames).toHaveLength(rule!.all.length);
    expect(result.explanation?.reasoning).toBe(rule!.reasoning);
    const checks = result.explanation!.matchedConditions;
    expect(checks.length).toBeGreaterThanOrEqual(2);
    expect(checks.slice(0, rule!.all.length).map((c) => c.condition)).toEqual(rule!.conditionNames);
    for (const c of checks) if (c.evidence) expect(text).toContain(c.evidence);
    expect(result.evidence.trim()).not.toBe('');
    expect(text).toContain(result.evidence);
    if (id === 'R14') expect(result.evidence).toBe(wrapper);
    if (id === 'R16') expect(result.evidence).toBe(line.slice(0, -2));
  }
}

// Each signal and each step in a minimal positive must be independently necessary.
function minimal(id: string, signals: string[], steps: string[] = [], duration?: number) {
  const example = { signals, steps, duration };
  check(id, example);
  for (const index of signals.keys())
    check(id, { ...example, signals: signals.filter((_, i) => i !== index) }, false);
  for (const index of steps.keys())
    check(id, { ...example, steps: steps.filter((_, i) => i !== index) }, false);
  if (duration !== undefined) check(id, { signals, steps }, false);
}

it('R01 requires the outer number and a supported resource code', () => {
  for (const code of [1104, 8645]) minimal('R01', [sql + '40197', 'Error code ' + code]);
  check('R01', { signals: [sql + '40197', 'Error code 11040'] }, false);
});
it('R02 restricts generated mart dimensions', () => {
  const message = "Could not find stored procedure 'dm.";
  minimal('R02', [sql + '2812', message + "udp_default_full_load_Sales_DIM_table'"]);
  check('R02', { signals: [sql + '2812', message + "custom_full_load_Sales_DIM_table'"] }, false);
});
it('R03 restricts the admin procedure', () => {
  const denied =
    "The EXECUTE permission was denied on the object 'udp_InsertWatermark', database 'db', schema 'adm'";
  minimal('R03', [sql + '229', denied]);
  check('R03', { signals: [sql + '229', denied.replace('udp_InsertWatermark', 'udp_ArchiveLog')] }, false);
});
it('R04 requires a vendor and a bounded DLL error or SQL1109N', () => {
  for (const vendor of ['IBM', 'DB2'])
    for (const detail of [
      'SQL1109N',
      'database manager failed to load DLL',
      'database manager failed to load a b c d DLL',
    ])
      minimal('R04', [vendor, detail]);
  check('R04', { signals: ['DB2', 'database manager failed to load a b c d e DLL'] }, false);
});
it('R05 requires a staging collision while creating a table', () => {
  minimal('R05', ['Folder already exists at path: a.staging.b'], ['create_table']);
});
it('R06 scopes deadlines to Flight SQL', () => {
  minimal('R06', ['[Flight SQL]', 'Flight returned timeout error, with message: Deadline Exceeded']);
});
it('R07 excludes upload and announce paths', () => {
  for (const step of ['fetch_raw', 'Reference']) minimal('R07', [announce], [step]);
  for (const step of ['Central', 'Announce', 'Landing', 'Upload'])
    check('R07', { signals: [announce], steps: ['fetch', step] }, false);
});
it('R08 requires full Central source timeout', () => {
  minimal('R08', [timeout], [central, full]);
  for (const step of ['Delta', 'Incremental'])
    check('R08', { signals: [timeout], steps: [central, full, step] }, false);
  check('R08', { signals: [timeout, sink], steps: [central, full] }, false);
});
it('R09 restricts date formatting to create_table', () => {
  minimal('R09', ['Input text cannot be formatted to date'], ['create_table']);
});
it('R10 requires an isolated platform failure', () => {
  const error = 'InternalServerError executing request';
  minimal('R10', [error]);
  check('R10', { signals: [error], steps: ['Other'] }, false);
  check('R10', { signals: [error, 'more'] }, false);
});
it('R11 requires a positive key count and Central validation', () => {
  const steps = [central, validation];
  for (const v of ['<KEY_COLUMN>', '<KEY_COLUMN_1>,', '<USER_KEY>.', 'USER_KEY more'])
    minimal('R11', [column + v], steps);
  for (const v of [column + 'CommentText', column.replace('15x', '0x') + 'USER_KEY', column + 'X_KEY2'])
    check('R11', { signals: [v], steps }, false);
  check('R11', { signals: [column + 'USER_KEY'], steps: [validation, central] }, false);
});
it('R12 requires both parts of the named compute failure', () => {
  minimal('R12', [
    'Transform job execution failed with error state: Terminated',
    'Workload failed, see run output for details',
  ]);
});
it('R13 requires the final Central child failure', () => {
  const fail = 'Fail - Central MW Daily Load';
  minimal('R13', [child], [fail]);
  check('R13', { signals: [child], steps: [fail, 'Other'] }, false);
});
it('R14 requires a pure wrapper ending at Switch below ForEach', () => {
  minimal('R14', [wrapper], ['ForEach dataset', 'Switch']);
  check('R14', { signals: [wrapper], steps: ['Switch', 'ForEach dataset'] }, false);
});
it('R15 accepts only a single mart hash', () => {
  minimal('R15', mart);
  minimal('R15', [mart[0]!, object + "dm.sales FACT'", key + '(0123456789ABCDEF)']);
  check('R15', { signals: [...mart.slice(0, 2), key + '(123,456)'] }, false);
});
it('R16 pins inclusive duration bounds and rules out pure wrappers', () => {
  const steps = [full, copy];
  for (const time of [596160, 613440]) minimal('R16', [], steps, time);
  for (const duration of [596159, 613441]) check('R16', { steps, signals: [], duration }, false);
  for (const value of [wrapper, 'failure'])
    check('R16', { steps, signals: [value], duration: 600000 }, false);
  check('R16', { steps: [copy, full], signals: [], duration: 600000 }, false);
});
it('R17 scopes database availability to the target', () => {
  for (const step of ['Truncate Staging Table', 'log pipeline start', 'Get Watermark'])
    minimal('R17', [connection, unavailable], [step]);
  minimal('R17', [
    connection.toLowerCase(),
    'Server provided routing information, but timeout already expired',
    sink,
  ]);
  for (const reason of [source, 'Source database:'])
    check('R17', { signals: [connection, unavailable, sink, reason] }, false);
  check('R17', { signals: [connection, unavailable, sink], steps: ['Copy Source'] }, false);
});
it('R18 requires a source marker or a source-specific leaf and always excludes Sink', () => {
  for (const step of [
    'fetch',
    'Fetch source table',
    'Fetch Raw <SOURCE_TABLE> Incremental',
    'Read source schema',
    'Lookup last change on source',
    'Lookup source columns',
    copy,
    'copy_data_to_lake',
  ]) {
    minimal('R18', [network], [step]);
    check('R18', { signals: [network, sink], steps: [step] }, false);
  }
  for (const error of [
    network,
    'network-related or instance-specific error occurred',
    'instance-specific error occurred',
  ])
    minimal('R18', [error, source]);
  check('R18', { signals: [network, source, sink] }, false);
  for (const leaf of ['Lookup target schema', 'Fetch target table', 'Fetch internal state', 'Prefetch']) {
    check('R18', { signals: [network], steps: ['Fetch source table', leaf] }, false);
  }
});
it('R19 requires a lone zero SQL number', () => {
  for (const code of [sql + '0', 'SqlErrorNumber=0']) minimal('R19', [severe, code]);
  for (const code of [sql + '42', 'SqlErrorNumber=9', 'Error code 1104'])
    check('R19', { signals: [severe, sql + '0', code] }, false);
  check('R19', { signals: [severe, sql + '23'] }, false);
});
it('R20 restricts multi-part keys to sink staging copies', () => {
  minimal('R20', staging, [dwh]);
  minimal(
    'R20',
    [sink, sql + '2627', duplicate + "staging_X'", object + "staging.X'", key + '(T-1, K_2)'],
    [dwh],
  );
  const hidden = [
    sink,
    sql + '2627',
    duplicate + "<SCHEMA>_<ENTITY>'",
    object + "<SCHEMA>.<ENTITY>'",
    key + '(<TERMINAL>, <BUSINESS_KEY>)',
  ];
  minimal('R20', hidden, [dwh]);
  for (const table of ['audit.FileRun', 'adm.Watermark'])
    check('R20', { steps: [dwh], signals: staging.map((v) => v.replace('stg.sales', table)) }, false);
  for (const signals of [
    [...staging, source],
    [...staging.slice(0, 4), key + '(<HASH>)'],
    hidden.map((v) => v.replace('<TERMINAL>', 'T')),
    hidden.map((v) => v.replace('PK_<SCHEMA>_<ENTITY>', 'PK_stg_sales')),
  ])
    check('R20', { signals, steps: [dwh] }, false);
});
it('R21 requires a Central landing step and a timeout or outage', () => {
  for (const step of ['Send file and Announce', 'Wait for non-empty file'])
    for (const message of ['Activity timed out', 'activity times out', 'The service is unavailable'])
      minimal('R21', [message], [central, step]);
});
it('R22 requires Oracle memory exhaustion on a full source copy', () => {
  minimal('R22', oracle, [full, 'Copy']);
  check('R22', { signals: [...oracle, sink], steps: [full, 'Copy'] }, false);
});
it('R23 requires an ODS update and a missing column', () => {
  minimal('R23', ["Column 'x' not found in any table"], ['Update ODS table']);
});
it('R24 requires both catalog conflict signals', () => {
  for (const signal of ['ReferenceConflict', 'reference conflict'])
    minimal('R24', ['conflicting put-operation from commit', signal]);
});

it('R02 accepts SqlClient 2812 only with the generated dimension procedure', () => {
  const proc = "Could not find stored procedure 'dm.udp_default_full_load_<ENTITY>_DIM_table'";
  minimal('R02', ['SqlErrorNumber=2812', proc]);
  check('R02', { signals: ['SqlErrorNumber=28120', proc] }, false);
  check('R02', { signals: ['SqlErrorNumber=2812', proc.replace('udp_default', 'custom')] }, false);
});

it('R08 keeps the Central full upload, source timeout and sink exclusions', () => {
  const steps = ['Central MW Full Load', 'Upload visit history Full'];
  minimal('R08', [timeout], steps);
  for (const other of ['Delta', 'Incremental'])
    check('R08', { signals: [timeout], steps: [...steps, other] }, false);
  check('R08', { signals: [timeout, sink], steps }, false);
  check('R08', { signals: [timeout.replace('7200', '7201')], steps }, false);
  check('R08', { signals: ["Activity timed out after '7200' seconds"], steps }, false);
});

it('R11 recognizes Central validation keys only with positive NULL counts', () => {
  const steps = ['Central MW Daily Load', 'Reject invalid rows'];
  for (const key of ['VISIT_ID', 'VISIT_REF', '<AREA_KEY>', '<VISIT_ID>', '<VISIT_REF>']) {
    minimal('R11', [column + key], steps);
    check('R11', { signals: [column.replace('15x', '0x') + key], steps }, false);
    check('R11', { signals: [column + key], steps: ['Data Lake Daily', 'Reject invalid rows'] }, false);
  }
  for (const key of ['COMMENT_TEXT', '<COMMENT_TEXT>', 'VISIT_ID_EXTRA', 'VISIT_REF2', '<VISIT_ID'])
    check('R11', { signals: [column + key], steps }, false);
});

it('R13 scopes child pointers with run IDs to a terminal Central failure', () => {
  const fail = 'Fail - Central MW Full Load';
  const pointer = 'See child pipeline run <UUID> for details';
  for (const id of ['<UUID>', '12345678-9abc-4def-8012-3456789abcde'])
    minimal('R13', [pointer.replace('<UUID>', id)], [fail]);
  minimal('R13', [child.toUpperCase()], [fail]);
  check('R13', { signals: [pointer], steps: [fail, 'Other'] }, false);
  check('R13', { signals: [pointer.replace('<UUID>', 'unknown')], steps: [fail] }, false);
});

it('R14 allows a named Switch with no underlying error under ForEach', () => {
  const steps = ['ForEach source table', 'Switch source type'];
  minimal('R14', [wrapper], steps);
  check('R14', { signals: [wrapper] }, false);
  check('R14', { signals: [wrapper, network], steps }, false);
  check('R14', { signals: [wrapper], steps: ['ForEach dataset', 'Switchboard'] }, false);
});

it('R20 recognizes staging copy variants and keeps the key and scope checks', () => {
  const signals = [...staging.slice(0, 4), key + '(<TERMINAL>, <VISIT_ID>)'];
  const steps = ['Copy Data Lake to staging'];
  minimal('R20', signals, steps);
  check('R20', { signals, steps: ['Copy staging to Data Lake'] }, false);
  check('R20', { signals: [...signals, source], steps }, false);
  for (const table of ['adm.Watermark', 'audit.FileRun', 'dm.sales_FACT'])
    check('R20', { signals: signals.map((s) => s.replace('stg.sales', table)), steps }, false);
  for (const value of ['(<HASH>)', '(<TERMINAL>, <HASH>)', '(<TERMINAL>, <lowercase>)'])
    check('R20', { signals: [...staging.slice(0, 4), key + value], steps }, false);
  const anonymized = signals.map((s) =>
    s.replace('PK_stg_sales', 'PK_<SCHEMA>_<ENTITY>').replace('stg.sales', '<SCHEMA>.<ENTITY>'),
  );
  check('R20', { signals: anonymized, steps }, false);
});

it('R21 allows POST announcement only immediately below the named Central operation', () => {
  const steps = ['Central MW Daily Load', 'Send file and Announce', 'POST announcement'];
  const signals = ['The service is unavailable'];
  minimal('R21', signals, steps.slice(0, 2));
  check('R21', { signals, steps });
  check('R21', { signals, steps: steps.slice(1) }, false);
  check('R21', { signals, steps: [central, 'POST announcement'] }, false);
  check('R21', { signals, steps: [central, 'Send file and Announce', 'Audit', 'POST announcement'] }, false);
  check('R21', { signals, steps: [central, 'Send file and Announce', 'Log outage'] }, false);
  check('R21', { signals: ['Activity timed out'], steps: [central, 'Wait for approval file'] }, false);
});

it('R23 requires an ODS update in the chain, including nested query failures', () => {
  const signals = ["Column 'old_visit_ref' not found in any table"];
  minimal('R23', signals, ['Apply changes to ODS']);
  check('R23', { signals, steps: ['Apply changes to ODS', 'Query status', 'Fail1'] });
  check('R23', { signals, steps: ['Apply changes to staging', 'Fail1'] }, false);
  check('R23', { signals: ['Column not found'], steps: ['Apply changes to ODS'] }, false);
});
