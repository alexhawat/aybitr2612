/**
 * Tier 1 rule data. Adding a failure type is one entry plus one test case.
 * Specification: docs/specs/03-rules.md
 */
import { Central, CentralLanding, CentralMWLoad, Full, Sink, Source, SourceLeaf } from './rule-guards.js';
import type { ParsedTicket } from './schemas.js';

export interface Rule {
  id: string;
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
  guard?: (ticket: ParsedTicket) => boolean;
}

/** Article revisions are reviewed pins. An endpoint change requires a fresh review. */
export const RULES: readonly Rule[] = [
  {
    id: 'R01',
    articleId: 'KB-003',
    articleLastUpdated: '2026-10-22',
    all: [/Sql error number: 40197\b/, /Error code (1104|8645)\b/],
  },
  {
    id: 'R02',
    articleId: 'KB-007',
    articleLastUpdated: '2026-08-20',
    all: [
      /\b(?:Sql error number: |SqlErrorNumber=)2812\b/,
      /Could not find stored procedure 'dm\.udp_default_full_load_[^'.]+_DIM_table'/,
    ],
  },
  {
    id: 'R03',
    articleId: 'KB-008',
    articleLastUpdated: '2026-10-15',
    all: [
      /Sql error number: 229\b/,
      /The EXECUTE permission was denied on the object 'udp_InsertWatermark', database '[^']+', schema 'adm'/,
    ],
  },
  {
    id: 'R04',
    articleId: 'KB-020',
    articleLastUpdated: '2026-09-29',
    all: [/\b(?:DB2|IBM)\b/, /SQL1109N|database manager failed to load (?:\S+ ){0,4}DLL/],
    categoryAreas: ['Source system', 'Integration runtime'],
  },
  {
    id: 'R05',
    articleId: 'KB-001',
    articleLastUpdated: '2026-11-14',
    all: [/Folder already exists at path: \S*\.staging\./],
    guard: (t) => t.targetChain.includes('create_table'),
  },
  {
    id: 'R06',
    articleId: 'KB-002',
    articleLastUpdated: '2026-11-23',
    all: [/\[Flight SQL\]/, /Flight returned timeout error, with message: Deadline Exceeded/],
    categoryAreas: ['Source system'],
  },
  {
    id: 'R07',
    articleId: 'KB-022',
    articleLastUpdated: '2026-10-05',
    all: [/Invoking endpoint failed with HttpStatusCode - '502 : BadGateway'/],
    guard: (t) =>
      t.targetChain.some((s) => /fetch|reference/i.test(s)) &&
      !t.targetChain.some((s) => /central|announce|landing|upload/i.test(s)),
    categoryAreas: ['Source system'],
  },
  {
    id: 'R08',
    articleId: 'KB-018',
    articleLastUpdated: '2026-09-24',
    all: [/Query source database timeout after '7200' seconds/],
    guard: (t) =>
      Full(t) &&
      !Sink(t) &&
      (Central(t) || (CentralMWLoad(t) && t.targetChain.some((step) => /^Upload .+ Full$/.test(step)))),
  },
  {
    id: 'R09',
    articleId: 'KB-011',
    articleLastUpdated: '2026-10-28',
    all: [/Input text cannot be formatted to date/],
    guard: (t) => t.targetChain.includes('create_table'),
  },
  {
    id: 'R10',
    articleId: 'KB-025',
    articleLastUpdated: '2026-09-16',
    all: [/^InternalServerError executing request$/],
    guard: (t) => t.targetChain.length === 0,
  },
  {
    id: 'R11',
    articleId: 'KB-012',
    articleLastUpdated: '2026-09-12',
    all: [
      /Found [1-9]\d*x NULL values in column: (?:<KEY_COLUMN(?:_\d+)?>|<[A-Za-z0-9_]+_(?:KEY|ID|REF)>|[A-Za-z0-9_]+_(?:KEY|ID|REF))(?=$|[,.\s])/,
    ],
    guard: (t) => {
      const last = t.targetChain.at(-1);
      return (
        (Central(t) || CentralMWLoad(t)) && (last === 'Validation failed' || last === 'Reject invalid rows')
      );
    },
  },
  {
    id: 'R12',
    articleId: 'KB-010',
    articleLastUpdated: '2026-11-26',
    all: [
      /Transform job execution failed with error state: Terminated/,
      /Workload failed, see run output for details/,
    ],
  },
  {
    id: 'R13',
    articleId: 'KB-016',
    articleLastUpdated: '2026-10-21',
    all: [
      /\bsee (?:the )?(?:Central MW )?child pipeline run(?: (?:<UUID>|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}))? for details\b/i,
    ],
    guard: (t) => /^Fail - Central MW .*Load$/.test(t.targetChain.at(-1) ?? ''),
  },
  {
    id: 'R14',
    articleId: 'KB-009',
    articleLastUpdated: '2026-11-03',
    all: [],
    guard: (t) =>
      t.flags.wrapperOnly &&
      /^Switch\b/.test(t.targetChain.at(-1) ?? '') &&
      t.targetChain.some((s) => /^ForEach\b/.test(s)),
  },
  {
    id: 'R15',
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
    articleId: 'KB-024',
    articleLastUpdated: '2026-09-18',
    all: [],
    guard: (t) =>
      Full(t) &&
      t.targetChain.at(-1) === 'Copy data to Raw layer' &&
      t.flags.emptyError &&
      !t.flags.wrapperOnly &&
      t.durationSeconds !== null &&
      t.durationSeconds >= 596160 &&
      t.durationSeconds <= 613440,
  },
  {
    id: 'R17',
    articleId: 'KB-014',
    articleLastUpdated: '2026-11-21',
    all: [
      /Cannot connect to SQL Database/i,
      /is not currently available|Server provided routing information, but timeout already expired/,
    ],
    guard: (t) => {
      const last = t.targetChain.at(-1) ?? '';
      return (
        !Source(t) &&
        !/\bsource\b/i.test(last) &&
        !/Source database:/i.test(t.innermostError) &&
        (Sink(t) || /^(?:Truncate Staging Table|Log Pipeline Start|Get Watermark)$/i.test(last))
      );
    },
  },
  {
    id: 'R18',
    articleId: 'KB-015',
    articleLastUpdated: '2026-12-05',
    all: [/(?:network-related(?: or instance-specific)?|instance-specific) error occurred/],
    guard: (t) => !Sink(t) && (Source(t) || SourceLeaf(t)),
    categoryAreas: ['Source system'],
  },
  {
    id: 'R19',
    articleId: 'KB-004',
    articleLastUpdated: '2026-11-02',
    all: [/A severe error occurred on the current command/, /(?:Sql error number: |SqlErrorNumber=)0(?!\d)/],
    guard: (t) => !/(?:Sql error number: |SqlErrorNumber=|Error code )[1-9]\d*/.test(t.innermostError),
  },
  {
    id: 'R20',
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
      const lakeCopy = t.targetChain.some((step) =>
        /^Copy (?:data from )?Data Lake to (?:DWH|staging)$/i.test(step),
      );
      if (Source(t) || !lakeCopy) return false;
      const text = t.innermostError;
      return (
        !text.includes("Cannot insert duplicate key in object '<SCHEMA>.<ENTITY>'") ||
        (text.includes("Violation of PRIMARY KEY constraint 'PK_<SCHEMA>_<ENTITY>'") &&
          text.includes('The duplicate key value is (<TERMINAL>, <BUSINESS_KEY>)'))
      );
    },
  },
  {
    id: 'R21',
    articleId: 'KB-017',
    articleLastUpdated: '2026-11-08',
    all: [/\bactivity tim(?:ed|es) out\b|The service is unavailable/i],
    guard: CentralLanding,
  },
  {
    id: 'R22',
    articleId: 'KB-019',
    articleLastUpdated: '2026-09-29',
    all: [/System\.OutOfMemoryException/, /Oracle\.ManagedDataAccess/],
    guard: (t) => Source(t) && !Sink(t) && Full(t) && t.targetChain.some((s) => /copy/i.test(s)),
    categoryAreas: ['Source system'],
  },
  {
    id: 'R23',
    articleId: 'KB-021',
    articleLastUpdated: '2026-10-05',
    all: [/Column '[^']+' not found in any table/],
    guard: (t) =>
      t.targetChain.some((step) => step === 'Update ODS table' || step === 'Apply changes to ODS'),
    categoryAreas: ['Source system'],
  },
  {
    id: 'R24',
    articleId: 'KB-023',
    articleLastUpdated: '2026-09-25',
    all: [/conflicting put-operation from commit/, /reference\s*conflict/i],
  },
];
