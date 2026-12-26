# 03 Rules (tier 1)

A rule may select a current article without a model call. Require at least two independent signals from the error, step chain or ticket fields. A category can veto a decision but never supplies a signal. A miss or hint continues to the next enabled tier or defers under [06](06-render-and-output.md). Only [05](05-matcher-verify-judge.md) can conclude that no article fits.

## Evaluation

Use the parsed ticket from [02](02-load-and-parse.md) and the validated KB for this run. Each entry in `src/lib/rules.ts` has a unique `id`, an `articleId`, a pinned `articleLastUpdated` from the reviewed snapshot, an `all` array of expressions, and optional `guard` and `categoryAreas`. Never derive the pin from the live response.

1. In `--rules off` (alias `--no-rules`), skip evaluation entirely. Omit `trail.rules` and supply no hints or vetoes. Otherwise evaluate every rule. A hit requires every expression in `all` to match `innermostError` and its guard to pass. Zero hits yields `{ kind: "none" }`.
2. Record all hits in ascending numeric rule order, including blocked hits. For each, collect **all** applicable reasons in this order.
   - `article_missing` if the ID is absent, otherwise `article_changed` if its `last_updated` differs from the pin.
   - `category_mismatch` if `flags.defaultCategory` is false and the rule declares areas that exclude `categoryArea`. R06, R07, R18, R22 and R23 allow `Source system`. R04 allows `Source system` and `Integration runtime`. Other rules ignore category.
   - `conflict` on every hit if the hits name more than one distinct article ID.
   - `rules_disabled` in `--rules hint`, which disables automatic rule decisions while preserving advice.
3. For a nonempty hit list in `--rules decide`, decide only when all hits name one article and every reasons list is empty. The first hit supplies `ruleId` and evidence. Otherwise return `hint` with the full hit list. Downstream votes are the distinct article IDs still in the KB, including stale or vetoed suggestions. Missing IDs stay in diagnostics only. See [01](01-data-contracts.md) for the shapes.

For evidence, take the earliest match of each required expression, then return the contiguous original `rawText` span from the earliest start through the latest end. Preserve original whitespace and line endings via source offsets. For R14 quote the terminal wrapper sentence. For R16 quote the original duration line. Every decision has nonblank evidence.

## Rule table

Each code span in the expression column is one required JavaScript regular expression. An em dash means an empty array. Patterns are case-sensitive unless marked `i`. In guards, a named step is an exact entry in `targetChain`, “last” means its final entry, and step patterns search individual entries. Absent required fields fail the guard.

- **Full** requires a step matching `\bFull\b` (i) and no step matching `\b(?:Incremental|Delta)\b` (i).
- **Source** and **Sink** refer to the exact strings `Failure happened on 'Source' side` and `Failure happened on 'Sink' side` in the error. **Fetch** means a step matching `fetch|Copy data to Raw layer|copy_data_to_lake` (i).
- **Central** requires the step `Upload entity to Central`.

| Rule | Article | Error expressions | Additional guard or scope |
|---|---|---|---|
| R01 | KB-003 | `Sql error number: 40197\b` and `Error code (1104\|8645)\b` | Only these storage and memory codes qualify. |
| R02 | KB-007 | `Sql error number: 2812\b` and `Could not find stored procedure 'dm\.udp_default_full_load_[^'.]+_DIM_table'` | Generated mart dimension procedures only. |
| R03 | KB-008 | `Sql error number: 229\b` and `The EXECUTE permission was denied on the object 'udp_InsertWatermark', database '[^']+', schema 'adm'` | Scope the grant to the admin watermark procedure. |
| R04 | KB-020 | `\b(?:DB2\|IBM)\b` and `SQL1109N\|database manager failed to load (?:\S+ ){0,4}DLL` | Vendor plus driver failure. |
| R05 | KB-001 | `Folder already exists at path: \S*\.staging\.` | Has `create_table`. |
| R06 | KB-002 | `\[Flight SQL\]` and `Flight returned timeout error, with message: Deadline Exceeded` | Flight connector only. |
| R07 | KB-022 | `Invoking endpoint failed with HttpStatusCode - '502 : BadGateway'` | A step matches `fetch\|reference` (i) and none matches `central\|announce\|landing\|upload` (i). |
| R08 | KB-018 | `Query source database timeout after '7200' seconds` | Central and Full, no Sink. |
| R09 | KB-011 | `Input text cannot be formatted to date` | Has `create_table`. |
| R10 | KB-025 | `^InternalServerError executing request$` | Empty chain. |
| R11 | KB-012 | `Found [1-9]\d*x NULL values in column: (?:<KEY_COLUMN(?:_\d+)?>\|<[A-Za-z0-9_]+_KEY>\|[A-Za-z0-9_]+_KEY)(?=$\|[,.\s])` | Central and last `Validation failed`. Defer unknown fields. |
| R12 | KB-010 | `Transform job execution failed with error state: Terminated` and `Workload failed, see run output for details` | Named compute failure. |
| R13 | KB-016 | `see the Central MW child pipeline run for details` | Last matches `^Fail - Central MW .*Load$`. |
| R14 | KB-009 | — | `flags.wrapperOnly`, last `Switch`, and a step matches `^ForEach\b`. |
| R15 | KB-005 | `Violation of PRIMARY KEY constraint 'PK_dm_` and `Cannot insert duplicate key in object 'dm\.[^']+[ _](?:DIM\|FACT)'` and `The duplicate key value is \((<HASH>\|[0-9A-Fa-f]{16,})\)` | One mart hash. |
| R16 | KB-024 | — | Full, last `Copy data to Raw layer`, `flags.emptyError`, no `flags.wrapperOnly`, and `596160 ≤ durationSeconds ≤ 613440`. |
| R17 | KB-014 | `Cannot connect to SQL Database` (i) and `is not currently available\|Server provided routing information, but timeout already expired` | No Source. Require Sink or last step matching `^(?:Truncate Staging Table\|Log Pipeline Start\|Get Watermark)$` (i). Exclude a last step matching `\bsource\b` (i) or an error explicitly naming a `Source database:` (i). |
| R18 | KB-015 | `(?:network-related(?: or instance-specific)?\|instance-specific) error occurred` | Source or Fetch, always exclude Sink. |
| R19 | KB-004 | `A severe error occurred on the current command` and `(?:Sql error number: \|SqlErrorNumber=)0(?!\d)` | Exclude any additional positive SQL error number or inner `Error code [1-9]\d*`. |
| R20 | KB-006 | `Failure happened on 'Sink' side` and `(?:Sql error number: \|SqlErrorNumber=)2627(?!\d)` and `Violation of PRIMARY KEY constraint 'PK_(?:stg_\|staging_\|<SCHEMA>_<ENTITY>')` and `Cannot insert duplicate key in object '(?:(?:stg\|staging)\.[^']+\|<SCHEMA>\.<ENTITY>)'` and `The duplicate key value is \((?:<TERMINAL>\|[A-Za-z0-9_-]+), (?:<BUSINESS_KEY>\|[A-Za-z0-9_-]+)\)` | Has `Copy data from Data Lake to DWH`, no Source. Allow the anonymised object only with `PK_<SCHEMA>_<ENTITY>` and `(<TERMINAL>, <BUSINESS_KEY>)`. |
| R21 | KB-017 | `\bactivity tim(?:ed\|es) out\b\|The service is unavailable` (i) | Central, with last step either `Send file and Announce` or `Wait for non-empty file`. A wait timeout needs the diagnostic note in [06](06-render-and-output.md). |
| R22 | KB-019 | `System\.OutOfMemoryException` and `Oracle\.ManagedDataAccess` | Source, no Sink, Full, and a step matching `copy` (i). |
| R23 | KB-021 | `Column '[^']+' not found in any table` | Has `Update ODS table`. |
| R24 | KB-023 | `conflicting put-operation from commit` and `reference\s*conflict` (i) | Catalog conflict only. |

KB-013, KB-026 and KB-027 have no deterministic rule. Code-list wording varies, and the two user reports depend on meaning and scope.

The reasoning behind each rule, the articles without one, and the tickets that shaped the hard cases (INC-84115, INC-65642, INC-37025) are in the [rules appendix](../APPENDIX-RULES.md).

Adding an article never creates a rule or disables tier 1. Existing rules still decide eligible tickets. A new ID is available to the classifier and matcher immediately after loading. It needs a separately reviewed rule before tier 1 can select it.

## Required tests

- Load the [local example](../../examples/kb-028.json) alongside the snapshot. With only its offline heartbeat symptom and no wrapper, expect zero hits. Verify tier 2 runs next for `1,2,3`, tier 3 for `1,3`, and `1` alone defers. In the same batch, verify an unchanged R01 positive still decides KB-003 without model calls.

- For each row, test a positive fixture, each alternative and independent removal of each required signal. Include synthetic positives for R18, R22, R23 and R24. Test both inclusive R16 bounds and the adjacent seconds.
- With the pinned snapshot and [dev labels](../../eval/golden.json), compare each decision’s ticket ID, status and article against its label. Assert the primary rule ID from the table for each expected article. No wrong decision is allowed. Separately lock the expected decision set to all 34 original IDs except INC-21889, INC-84115, INC-18108, INC-85642 and INC-61993. The first four are unknown failures and the last is a positive KB-026 case. Review any change in membership even if the total remains 29.
- R14 selects the three reviewed KB-009 wrappers. INC-16328 has a real SQL error inside its wrapper and selects R17. A Source-side variant of that SQL error must defer. INC-38140 and INC-26226 remain named failures.
- R02 defers for a custom `full_load` procedure. R03 defers for `adm.udp_ArchiveLog`. R08 defers for a 7200-second incremental Central query. R11 defers for a positive NULL count on `CommentText` and a zero count on a key. Test the latter under matching step names as well as INC-88871. R07 defers for the Central announce 502 in INC-37025.
- INC-84115 reports an offline runtime, whereas KB-015 assumes a running runtime with a broken network path. It yields no hit. A matching R18 network error with an informative integration-runtime category yields a vetoed hint. Default and absent categories allow a decision. A Sink-side network error under a Fetch parent must defer.
- R20 accepts INC-57931 and defers on `audit.FileRun`, `adm.Watermark` and single hashes under the same copy step. R22 defers for a Sink-side Oracle memory exception. R19 defers for a specific nonzero SQL error.
- Test agreeing hits in reverse order, conflicting IDs, missing articles, simultaneous version change, veto and conflict, and every rule mode. In off mode show that a would-be conflict affects neither classifier nor matcher input nor verification. Every decision’s evidence must be a nonblank literal ticket span.
