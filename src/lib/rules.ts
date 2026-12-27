/**
 * Tier 1 rule data. Adding a failure type is one entry plus one test case.
 * Specification: docs/specs/03-rules.md
 */
import { checks, centralStep, fullLoad, Source, Sink, SourceLeaf, CentralLanding } from './rule-guards.js';
import type { ParsedTicket, RuleCondition } from './schemas.js';

export interface Rule {
  id: string;
  reasoning?: string;
  /** One label per required expression, in declaration order. */
  conditionNames?: readonly string[];
  articleId: string;
  /** The article's last_updated when the rule was written. */
  articleLastUpdated: string;
  /** Every expression must match in innermostError. May be empty for guard-only rules. */
  all: readonly RegExp[];
  /**
   * Category areas the article is compatible with. When the ticket carries an
   * informative category in another area, the rule gives a hint instead.
   */
  categoryAreas?: readonly string[];
  /** Conditions on the parsed ticket: step names, flags, duration. */
  guard?: (ticket: ParsedTicket) => boolean | RuleCondition[];
}

/** Article revisions are reviewed pins. An endpoint change requires a fresh review. */
export const RULES: readonly (Rule & Required<Pick<Rule, 'reasoning' | 'conditionNames'>>)[] = [
  {
    id: 'R01',
    reasoning: 'SQL 40197 with a resource error points to a capacity limit on the target database.',
    conditionNames: ['SQL error', 'Resource error'],
    articleId: 'KB-003',
    articleLastUpdated: '2026-10-22',
    all: [/Sql error number: 40197\b/, /Error code (1104|8645)\b/],
  },
  {
    id: 'R02',
    reasoning: 'SQL 2812 names a missing default full-load procedure for a dimension table.',
    conditionNames: ['SQL error', 'Missing full-load procedure'],
    articleId: 'KB-007',
    articleLastUpdated: '2026-08-20',
    all: [
      /\b(?:Sql error number: |SqlErrorNumber=)2812\b/,
      /Could not find stored procedure 'dm\.udp_default_full_load_[^'.]+_DIM_table'/,
    ],
  },
  {
    id: 'R03',
    reasoning: 'SQL 229 denies execution of the watermark procedure in the adm schema.',
    conditionNames: ['SQL error', 'Denied watermark permission'],
    articleId: 'KB-008',
    articleLastUpdated: '2026-10-15',
    all: [
      /Sql error number: 229\b/,
      /The EXECUTE permission was denied on the object 'udp_InsertWatermark', database '[^']+', schema 'adm'/,
    ],
  },
  {
    id: 'R04',
    reasoning: 'The DB2 diagnostic identifies a driver loading failure on the integration runtime.',
    conditionNames: ['Database driver', 'Driver load failure'],
    articleId: 'KB-020',
    articleLastUpdated: '2026-09-29',
    all: [/\b(?:DB2|IBM)\b/, /SQL1109N|database manager failed to load (?:\S+ ){0,4}DLL/],
    categoryAreas: ['Source system', 'Integration runtime'],
  },
  {
    id: 'R05',
    reasoning: 'The create_table step found an existing staging folder at the destination path.',
    conditionNames: ['Existing staging folder'],
    articleId: 'KB-001',
    articleLastUpdated: '2026-11-14',
    all: [/Folder already exists at path: \S*\.staging\./],
    guard: (t) => checks(['Table creation step', t.targetChain.find((s) => s === 'create_table')]),
  },
  {
    id: 'R06',
    reasoning: 'Flight SQL returned a deadline error while waiting for the source query.',
    conditionNames: ['Query interface', 'Timeout'],
    articleId: 'KB-002',
    articleLastUpdated: '2026-11-23',
    all: [/\[Flight SQL\]/, /Flight returned timeout error, with message: Deadline Exceeded/],
    categoryAreas: ['Source system'],
  },
  {
    id: 'R07',
    reasoning:
      'The reference fetch received HTTP 502 from its source endpoint outside the Central delivery flow.',
    conditionNames: ['Gateway response'],
    articleId: 'KB-022',
    articleLastUpdated: '2026-10-05',
    all: [/Invoking endpoint failed with HttpStatusCode - '502 : BadGateway'/],
    guard: (t) =>
      checks(
        ['Fetch or reference step', t.targetChain.find((s) => /fetch|reference/i.test(s))],
        ['No Central delivery step', !t.targetChain.some((s) => /central|announce|landing|upload/i.test(s))],
      ),
    categoryAreas: ['Source system'],
  },
  {
    id: 'R08',
    reasoning: 'The Central full upload reached the 7,200-second limit while querying its source.',
    conditionNames: ['Source query timeout'],
    articleId: 'KB-018',
    articleLastUpdated: '2026-09-24',
    all: [/Query source database timeout after '7200' seconds/],
    guard: (t) =>
      checks(
        ...fullLoad(t),
        ['No sink-side failure', !Sink(t)],
        ['Central load', centralStep(t)],
        [
          'Full upload',
          t.targetChain.includes('Upload entity to Central')
            ? 'Upload entity to Central'
            : t.targetChain.find((step) => /^Upload .+ Full$/.test(step)),
        ],
      ),
  },
  {
    id: 'R09',
    reasoning: 'Date conversion failed during staging table creation, pointing to an input format problem.',
    conditionNames: ['Date conversion failure'],
    articleId: 'KB-011',
    articleLastUpdated: '2026-10-28',
    all: [/Input text cannot be formatted to date/],
    guard: (t) => checks(['Table creation step', t.targetChain.find((s) => s === 'create_table')]),
  },
  {
    id: 'R10',
    reasoning:
      'The request returned only a generic internal server error without a failing target to investigate.',
    conditionNames: ['Complete error message'],
    articleId: 'KB-025',
    articleLastUpdated: '2026-09-16',
    all: [/^InternalServerError executing request$/],
    guard: (t) => checks(['No enclosing target activity', t.targetChain.length === 0]),
  },
  {
    id: 'R11',
    reasoning: 'Central validation rejected rows with missing values in a key column.',
    conditionNames: ['NULL count and key column'],
    articleId: 'KB-012',
    articleLastUpdated: '2026-09-12',
    all: [
      /Found [1-9]\d*x NULL values in column: (?:<KEY_COLUMN(?:_\d+)?>|<[A-Za-z0-9_]+_(?:KEY|ID|REF)>|[A-Za-z0-9_]+_(?:KEY|ID|REF))(?=$|[,.\s])/,
    ],
    guard: (t) => {
      const last = t.targetChain.at(-1);
      return checks(
        ['Central load', centralStep(t)],
        ['Validation step', (last === 'Validation failed' || last === 'Reject invalid rows') && last],
      );
    },
  },
  {
    id: 'R12',
    reasoning: 'The transform workload terminated and directs the operator to its run output.',
    conditionNames: ['Transform state', 'Workload diagnostic'],
    articleId: 'KB-010',
    articleLastUpdated: '2026-11-26',
    all: [
      /Transform job execution failed with error state: Terminated/,
      /Workload failed, see run output for details/,
    ],
  },
  {
    id: 'R13',
    reasoning: 'The Central MW parent reports a failed load and points to the child run for details.',
    conditionNames: ['Child run reference'],
    articleId: 'KB-016',
    articleLastUpdated: '2026-10-21',
    all: [
      /\bsee (?:the )?(?:Central MW )?child pipeline run(?: (?:<UUID>|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}))? for details\b/i,
    ],
    guard: (t) => {
      const last = t.targetChain.at(-1);
      return checks(['Parent failure step', /^Fail - Central MW .*Load$/.test(last ?? '') && last]);
    },
  },
  {
    id: 'R14',
    reasoning:
      'The ForEach and Switch activities report only an inner failure. The child error is needed to identify the cause.',
    conditionNames: [],
    articleId: 'KB-009',
    articleLastUpdated: '2026-11-03',
    all: [],
    guard: (t) => {
      const last = t.targetChain.at(-1);
      return checks(
        ['Loop activity', t.targetChain.find((s) => /^ForEach\b/.test(s))],
        ['Failing switch', /^Switch\b/.test(last ?? '') && last],
        ['Only a wrapper error', t.flags.wrapperOnly && 'Activity failed because an inner activity failed'],
      );
    },
  },
  {
    id: 'R15',
    reasoning: 'A dimension or fact insert collided on a single hash key in the data mart.',
    conditionNames: ['Mart primary key', 'Duplicate destination', 'Single hash key'],
    articleId: 'KB-005',
    articleLastUpdated: '2026-10-05',
    all: [
      /Violation of PRIMARY KEY constraint 'PK_dm_/,
      /Cannot insert duplicate key in object 'dm\.[^']+[ _](?:DIM|FACT)'/,
      /The duplicate key value is \((<HASH>|[0-9A-Fa-f]{16,})\)/,
    ],
  },
  {
    id: 'R16',
    reasoning: 'A full copy to the Raw layer ran for about seven days and ended without a specific error.',
    conditionNames: [],
    articleId: 'KB-024',
    articleLastUpdated: '2026-09-18',
    all: [],
    guard: (t) =>
      checks(
        ...fullLoad(t),
        ['Failing copy step', t.targetChain.at(-1) === 'Copy data to Raw layer' && 'Copy data to Raw layer'],
        ['No inner error', t.flags.emptyError],
        ['No wrapper error', !t.flags.wrapperOnly],
        [
          'Duration between 596160 and 613440 seconds',
          t.durationSeconds !== null &&
            t.durationSeconds >= 596160 &&
            t.durationSeconds <= 613440 &&
            String(t.durationSeconds),
        ],
      ),
  },
  {
    id: 'R17',
    reasoning:
      'The SQL connection failed in a target database operation with an availability or routing error.',
    conditionNames: ['SQL connection failure', 'Availability or routing diagnostic'],
    articleId: 'KB-014',
    articleLastUpdated: '2026-11-21',
    all: [
      /Cannot connect to SQL Database/i,
      /is not currently available|Server provided routing information, but timeout already expired/,
    ],
    guard: (t) => {
      const last = t.targetChain.at(-1) ?? '';
      return checks(
        ['No source-side failure', !Source(t)],
        ['No source in the failing step', !/\bsource\b/i.test(last)],
        ['No source database diagnostic', !/Source database:/i.test(t.innermostError)],
        [
          'Target operation',
          Sink(t) || (/^(?:Truncate Staging Table|Log Pipeline Start|Get Watermark)$/i.test(last) && last),
        ],
      );
    },
  },
  {
    id: 'R18',
    reasoning: 'The network or instance error is tied to the source connection.',
    conditionNames: ['Network diagnostic'],
    articleId: 'KB-015',
    articleLastUpdated: '2026-12-05',
    all: [/(?:network-related(?: or instance-specific)?|instance-specific) error occurred/],
    guard: (t) =>
      checks(
        ['No sink-side failure', !Sink(t)],
        ['Source failure or source step', Source(t) || (SourceLeaf(t) && t.targetChain.at(-1))],
      ),
    categoryAreas: ['Source system'],
  },
  {
    id: 'R19',
    reasoning: 'A severe SQL command failure reports error zero without a more specific nonzero code.',
    conditionNames: ['Severity', 'SQL error'],
    articleId: 'KB-004',
    articleLastUpdated: '2026-11-02',
    all: [/A severe error occurred on the current command/, /(?:Sql error number: |SqlErrorNumber=)0(?!\d)/],
    guard: (t) =>
      checks([
        'No nonzero SQL or error code',
        !/(?:Sql error number: |SqlErrorNumber=|Error code )[1-9]\d*/.test(t.innermostError),
      ]),
  },
  {
    id: 'R20',
    reasoning:
      'SQL 2627 on the sink during a data lake copy identifies a duplicate business key in staging. The duplicate value contains both a terminal and a business key.',
    conditionNames: [
      'Failure side',
      'SQL error',
      'Primary key constraint',
      'Duplicate destination',
      'Composite business key',
    ],
    articleId: 'KB-006',
    articleLastUpdated: '2026-10-01',
    all: [
      /Failure happened on 'Sink' side/,
      /(?:Sql error number: |SqlErrorNumber=)2627(?!\d)/,
      /Violation of PRIMARY KEY constraint 'PK_(?:stg_|staging_|<SCHEMA>_<ENTITY>')/,
      /Cannot insert duplicate key in object '(?:(?:stg|staging)\.[^']+|<SCHEMA>\.<ENTITY>)'/,
      /The duplicate key value is \((?:<TERMINAL>|[A-Za-z0-9_-]+), (?:<(?!HASH>)[A-Z][A-Z0-9_]*>|[A-Za-z0-9_-]+)\)/,
    ],
    guard: (t) => {
      const text = t.innermostError;
      const masked = text.includes("Cannot insert duplicate key in object '<SCHEMA>.<ENTITY>'");
      return checks(
        [
          'Lake copy activity',
          t.targetChain.find((step) => /^Copy (?:data from )?Data Lake to (?:DWH|staging)$/i.test(step)),
        ],
        ['No source-side failure', !Source(t)],
        ...(masked
          ? ([
              [
                'Masked primary key',
                text.includes("Violation of PRIMARY KEY constraint 'PK_<SCHEMA>_<ENTITY>'") &&
                  'PK_<SCHEMA>_<ENTITY>',
              ],
              [
                'Masked key pair',
                text.includes('The duplicate key value is (<TERMINAL>, <BUSINESS_KEY>)') &&
                  '(<TERMINAL>, <BUSINESS_KEY>)',
              ],
            ] as const)
          : []),
      );
    },
  },
  {
    id: 'R21',
    reasoning: 'A Central delivery step timed out or reported an unavailable landing service.',
    conditionNames: ['Landing service diagnostic'],
    articleId: 'KB-017',
    articleLastUpdated: '2026-11-08',
    all: [/\bactivity tim(?:ed|es) out\b|The service is unavailable/i],
    guard: CentralLanding,
  },
  {
    id: 'R22',
    reasoning: 'The Oracle source driver ran out of memory during a full copy.',
    conditionNames: ['Memory failure', 'Oracle driver'],
    articleId: 'KB-019',
    articleLastUpdated: '2026-09-29',
    all: [/System\.OutOfMemoryException/, /Oracle\.ManagedDataAccess/],
    guard: (t) =>
      checks(['Source failure', Source(t)], ['No sink-side failure', !Sink(t)], ...fullLoad(t), [
        'Copy activity',
        t.targetChain.find((s) => /copy/i.test(s)),
      ]),
    categoryAreas: ['Source system'],
  },
  {
    id: 'R23',
    reasoning: 'An ODS update references a missing column, consistent with a source schema change.',
    conditionNames: ['Missing column'],
    articleId: 'KB-021',
    articleLastUpdated: '2026-10-05',
    all: [/Column '[^']+' not found in any table/],
    guard: (t) =>
      checks([
        'ODS update step',
        t.targetChain.find((step) => step === 'Update ODS table' || step === 'Apply changes to ODS'),
      ]),
    categoryAreas: ['Source system'],
  },
  {
    id: 'R24',
    reasoning: 'The metadata write encountered a competing catalog commit on the same reference.',
    conditionNames: ['Commit operation', 'Reference conflict'],
    articleId: 'KB-023',
    articleLastUpdated: '2026-09-25',
    all: [/conflicting put-operation from commit/, /reference\s*conflict/i],
  },
];
