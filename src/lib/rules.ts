/**
 * Tier 1 rule data. Adding a failure type is one entry plus one test case.
 * Specification: docs/specs/03-rules.md
 */
import { Central, Full, Sink } from './rule-guards.js';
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
      /Sql error number: 2812\b/,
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
    guard: (t) => Central(t) && Full(t) && !Sink(t),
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
      /Found [1-9]\d*x NULL values in column: (?:<KEY_COLUMN(?:_\d+)?>|<[A-Za-z0-9_]+_KEY>|[A-Za-z0-9_]+_KEY)(?=$|[,.\s])/,
    ],
    guard: (t) => Central(t) && t.targetChain.at(-1) === 'Validation failed',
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
];
