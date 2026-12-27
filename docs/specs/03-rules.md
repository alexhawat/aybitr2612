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

Each built-in rule also defines a short `reasoning` string and one condition name per expression. Retain the first match of each expression as a separate quote, preserving the original line endings. Guards return the checks that passed, including literal activity names and applicable error markers. Checks for absent signals have a label only. Record an informative category when it passes an applicable category check. Use only the deciding rule’s conditions, never blocked hits. The explanation is deterministic and requires no provider call.

## What tier 1 looks at

Tier 1 never reads the whole ticket as free text. It reads four things the parser ([02](02-load-and-parse.md)) has already pulled out:

| Parsed field | What it is | Example |
|---|---|---|
| `innermostError` | The text left after the last `Operation on target … failed:` wrapper is removed. This is the real error, not the wrappers around it. | `Sql error number: 2812. Could not find stored procedure 'dm.udp_default_full_load_…_DIM_table'` |
| `targetChain` | The step names from those wrappers, outermost first. The last entry is the step that actually failed. | `Raw Vault Full` → `create_table` |
| `flags` | `wrapperOnly`: the ticket holds only "an inner activity failed" and no real error. `emptyError`: there is no error text at all. `defaultCategory`: the category says nothing useful. | |
| `durationSeconds`, `categoryArea` | The run time, and the area in front of ` > ` in the category. | `604800`, `Source system` |

A rule fires only when **both** of these hold:

1. **Error text.** Every regular expression of the rule finds a match somewhere in `innermostError`. They are all required; there is no "any of".
2. **Extra conditions.** The rule's conditions on steps, flags or duration all hold. Two rules (R14, R16) have no expression at all and rest on these conditions alone, because their tickets carry no usable error text.

One fired rule is not yet a decision. The [evaluation steps](#evaluation) above still check that the article exists and is unchanged, that the category does not contradict it, and that no other rule fired for a different article. Any of those turns the decision into a hint for the next tier.

### Example

An illustrative ticket has the wrappers `Operation on target Raw Vault Full failed: Operation on target create_table failed:` followed by `Folder already exists at path: lake.staging.yard_moves`.

- `innermostError` is `Folder already exists at path: lake.staging.yard_moves`.
- `targetChain` is `Raw Vault Full`, `create_table`.
- R05's expression `Folder already exists at path: \S*\.staging\.` matches, and its condition "a step named `create_table`" holds, so R05 fires for KB-001.
- The same message under a step other than `create_table` does not fire R05, and goes to the next tier.

## Rule table

How to read it:

- **Looks for** says in plain words what the error must contain. **Regular expressions** is the exact pattern for each of those points, in the same order. Every listed expression is required.
- Expressions are JavaScript regular expressions, searched in `innermostError`, case-sensitive unless marked `(i)`. A `\|` is the regex "or", escaped for the table. "None" means the rule has no expression.
- **Extra conditions** are checked on the parsed ticket, not with the expressions. A missing field fails the condition.

Shorthand used in the conditions:

| Word | Meaning |
|---|---|
| has step `X` | `targetChain` contains an entry exactly equal to `X` |
| last step | the final entry of `targetChain` |
| **Full** | a step matches `\bFull\b` (i) and no step matches `\b(?:Incremental\|Delta)\b` (i) |
| **Source** / **Sink** | the error contains `Failure happened on 'Source' side` / `Failure happened on 'Sink' side` |
| **Source leaf** | Last step only, case-insensitive. Accept `Read source schema`, `Lookup source columns`, `Lookup source`, `Lookup … on source`, `Copy data to Raw layer`, `copy_data_to_lake` or `Fetch`. Named fetches must have a source operand (`source`, `source table`, `<SOURCE_TABLE>` or `Raw <SOURCE_TABLE>`) with optional `Full`, `Incremental` or `Delta`. |
| **Central** | has step `Upload entity to Central` |
| **Central MW load** | has step `Central MW Daily Load`, `Central MW Full Load`, `Central MW Incremental Load` or `Central MW Delta Load` |

| Rule | Article | About | Looks for | Regular expressions (all required) | Extra conditions |
|---|---|---|---|---|---|
| R01 | KB-003 | target database resource limit | SQL error 40197 together with inner code 1104 or 8645 | `Sql error number: 40197\b`<br>`Error code (1104\|8645)\b` | None. Other inner codes do not qualify. |
| R02 | KB-007 | default full-load procedure missing | SQL error 2812 in either numeric format and a missing generated mart dimension procedure | `\b(?:Sql error number: \|SqlErrorNumber=)2812\b`<br>`Could not find stored procedure 'dm\.udp_default_full_load_[^'.]+_DIM_table'` | None. A custom procedure name does not match. |
| R03 | KB-008 | EXECUTE denied on the watermark procedure | SQL error 229 and the denied object `udp_InsertWatermark` in schema `adm` | `Sql error number: 229\b`<br>`The EXECUTE permission was denied on the object 'udp_InsertWatermark', database '[^']+', schema 'adm'` | None. Another procedure does not match. |
| R04 | KB-020 | DB2 driver fails to load | The vendor name (DB2 or IBM) and the driver failure (SQL1109N or "failed to load … DLL") | `\b(?:DB2\|IBM)\b`<br>`SQL1109N\|database manager failed to load (?:\S+ ){0,4}DLL` | Category area, if informative, is `Source system` or `Integration runtime`. |
| R05 | KB-001 | staging folder already exists | "Folder already exists" on a staging path | `Folder already exists at path: \S*\.staging\.` | Has step `create_table`. |
| R06 | KB-002 | source query timeout | The Flight SQL connector and its deadline message | `\[Flight SQL\]`<br>`Flight returned timeout error, with message: Deadline Exceeded` | Category area, if informative, is `Source system`. |
| R07 | KB-022 | source API returns 502 | The 502 Bad Gateway endpoint message | `Invoking endpoint failed with HttpStatusCode - '502 : BadGateway'` | A step matches `fetch\|reference` (i) and no step matches `central\|announce\|landing\|upload` (i). Category area, if informative, is `Source system`. |
| R08 | KB-018 | Central full upload times out | The 7200-second source query timeout | `Query source database timeout after '7200' seconds` | Require Full and exclude Sink. Require Central or a Central MW load with a step matching `^Upload .+ Full$`. |
| R09 | KB-011 | date cannot be parsed | The date formatting message | `Input text cannot be formatted to date` | Has step `create_table`. |
| R10 | KB-025 | bare internal server error | The error is exactly this one sentence and nothing else | `^InternalServerError executing request$` | `targetChain` is empty (no wrappers at all). |
| R11 | KB-012 | NULL values in key columns | A count of one or more NULL values in a column whose name is a key | `Found [1-9]\d*x NULL values in column: (?:<KEY_COLUMN(?:_\d+)?>\|<[A-Za-z0-9_]+_(?:KEY\|ID\|REF)>\|[A-Za-z0-9_]+_(?:KEY\|ID\|REF))(?=$\|[,.\s])` | Central or Central MW load. Last step is `Validation failed` or `Reject invalid rows`. Require a positive count and a key placeholder or a column ending in `_KEY`, `_ID` or `_REF`. |
| R12 | KB-010 | transform job terminated | The terminated state and the "workload failed" sentence | `Transform job execution failed with error state: Terminated`<br>`Workload failed, see run output for details` | None. |
| R13 | KB-016 | Central MW child pipeline failed | A child pipeline run pointer with optional Central MW wording and optional UUID | `\bsee (?:the )?(?:Central MW )?child pipeline run(?: (?:<UUID>\|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}))? for details\b` (i) | The last step matches `^Fail - Central MW .*Load$`. |
| R14 | KB-009 | generic inner activity failed | No error text: the ticket is only wrappers | None | `flags.wrapperOnly`, the last step matches `^Switch\b`, and an ancestor matches `^ForEach\b`. |
| R15 | KB-005 | duplicate hash key in a mart | A primary key violation on a `dm` dimension or fact table, with a single hash as the duplicate value | `Violation of PRIMARY KEY constraint 'PK_dm_`<br>`Cannot insert duplicate key in object 'dm\.[^']+[ _](?:DIM\|FACT)'`<br>`The duplicate key value is \((<HASH>\|[0-9A-Fa-f]{16,})\)` | None. |
| R16 | KB-024 | full copy hangs for days | No error text, and a run of about seven days | None | Full, the last step is `Copy data to Raw layer`, `flags.emptyError`, not `flags.wrapperOnly`, and `596160 ≤ durationSeconds ≤ 613440` (6.9 to 7.1 days). |
| R17 | KB-014 | cannot connect to the target database | "Cannot connect to SQL Database" with one of the two availability messages | `Cannot connect to SQL Database` (i)<br>`is not currently available\|Server provided routing information, but timeout already expired` | The failure is on the target side: not Source, the last step does not match `\bsource\b` (i), the error does not name a `Source database:` (i), and either Sink or the last step matches `^(?:Truncate Staging Table\|Log Pipeline Start\|Get Watermark)$` (i). |
| R18 | KB-015 | cannot reach the on-premises source | The "network-related or instance-specific error occurred" sentence, in any of its three wordings | `(?:network-related(?: or instance-specific)?\|instance-specific) error occurred` | Reject Sink even when Source is present. Require Source or a Source leaf. Category area, if informative, is `Source system`. |
| R19 | KB-004 | severe error on the current command | The "severe error" sentence with SQL error number 0 | `A severe error occurred on the current command`<br>`(?:Sql error number: \|SqlErrorNumber=)0(?!\d)` | The error names no other positive number: nothing matches `(?:Sql error number: \|SqlErrorNumber=\|Error code )[1-9]\d*`. |
| R20 | KB-006 | duplicate business key in staging | A Sink-side SQL error 2627 on a staging table, with a two-part business key as the duplicate value | `Failure happened on 'Sink' side`<br>`(?:Sql error number: \|SqlErrorNumber=)2627(?!\d)`<br>`Violation of PRIMARY KEY constraint 'PK_(?:stg_\|staging_\|<SCHEMA>_<ENTITY>')`<br>`Cannot insert duplicate key in object '(?:(?:stg\|staging)\.[^']+\|<SCHEMA>\.<ENTITY>)'`<br>`The duplicate key value is \((?:<TERMINAL>\|[A-Za-z0-9_-]+), (?:<(?!HASH>)[A-Z][A-Z0-9_]*>\|[A-Za-z0-9_-]+)\)` | Has a step matching `^Copy (?:data from )?Data Lake to (?:DWH\|staging)$` (i), and not Source. The second key may be an uppercase placeholder such as `<VISIT_ID>`, excluding `<HASH>`. The anonymised object `<SCHEMA>.<ENTITY>` counts only together with `PK_<SCHEMA>_<ENTITY>` and `(<TERMINAL>, <BUSINESS_KEY>)`. |
| R21 | KB-017 | Central landing endpoint unavailable | An activity timeout or "The service is unavailable" | `\bactivity tim(?:ed\|es) out\b\|The service is unavailable` (i) | Central or Central MW load. The last step is `Send file and Announce`, `Wait for non-empty file` or `POST announcement` directly below `Send file and Announce`. A wait timeout needs the diagnostic note in [06](06-render-and-output.md). |
| R22 | KB-019 | out of memory copying from Oracle | The .NET out-of-memory exception and the Oracle driver | `System\.OutOfMemoryException`<br>`Oracle\.ManagedDataAccess` | Source and not Sink, Full, and a step matches `copy` (i). Category area, if informative, is `Source system`. |
| R23 | KB-021 | column not found after a schema change | A named column "not found in any table" | `Column '[^']+' not found in any table` | Has step `Update ODS table` or `Apply changes to ODS`, including ancestors. Category area, if informative, is `Source system`. |
| R24 | KB-023 | catalog commit conflict | The conflicting put-operation and a reference conflict | `conflicting put-operation from commit`<br>`reference\s*conflict` (i) | None. |

"Category area, if informative" means the check applies only when `flags.defaultCategory` is false. A ticket with a default or missing category is not blocked by it. A contradicting category does not remove the hit; it turns the decision into a hint (`category_mismatch`).

KB-013, KB-026 and KB-027 have no deterministic rule. Code-list wording varies, and the two user reports depend on meaning and scope.

The reasoning behind each rule, the articles without one, and the tickets that shaped the hard cases (INC-84115, INC-65642, INC-37025) are in the [rules appendix](../APPENDIX-RULES.md).

Adding an article never creates a rule or disables tier 1. Existing rules still decide eligible tickets. A new ID is available to the classifier and matcher immediately after loading. It needs a separately reviewed rule before tier 1 can select it.

## Required tests

- Load the [local example](../../examples/kb-028.json) alongside the snapshot. With only its offline heartbeat symptom and no wrapper, expect zero hits. Verify tier 2 runs next for `1,2,3`, tier 3 for `1,3`, and `1` alone defers. In the same batch, verify an unchanged R01 positive still decides KB-003 without model calls.

- For each row, test a positive fixture, each alternative and independent removal of each required signal. Include synthetic positives for R18, R22, R23 and R24. Test both inclusive R16 bounds and the adjacent seconds.
- With the pinned snapshot and [dev labels](../../eval/golden.json), compare each decision’s ticket ID, status and article against its label. Assert the primary rule ID from the table for each expected article. No wrong decision is allowed. Separately lock the expected decision set to all 34 original IDs except INC-21889, INC-84115, INC-18108, INC-85642 and INC-61993. The first four are unknown failures and the last is a positive KB-026 case. Review any change in membership even if the total remains 29.
- Run the offline resolver with only tier 1 enabled on both reviewed sets. Development requires 29 correct decisions and 5 deferrals. [Set 2](../../eval/golden-set2.json) requires 34 correct decisions and 16 deferrals. The [regression test](../../tests/rules-reviewed.test.ts) pins all known-article deferrals by ID. Every `no_match` case must defer. Require zero model calls and zero failures.
- R14 selects the three development KB-009 wrappers and both Set 2 wrappers, including the named Switch in INC-49426. INC-16328 has a real SQL error inside its wrapper and selects R17. A Source-side variant of that SQL error must defer. INC-38140 and INC-26226 remain named failures.
- R02 defers for a custom `full_load` procedure. R03 defers for `adm.udp_ArchiveLog`. R08 defers for a 7200-second incremental Central query. R11 defers for a positive NULL count on `CommentText` and a zero count on a key. Test the latter under matching step names as well as INC-88871. R07 must not fire for the Central announce 502 in INC-37025. R21 alone decides KB-017.
- INC-84115 reports an offline runtime, whereas KB-015 assumes a running runtime with a broken network path. It yields no hit. A matching R18 network error with an informative integration-runtime category yields a vetoed hint. Default and absent categories allow a decision. A Sink-side network error must never trigger R18. A Fetch ancestor with a failing `Log Pipeline Start` step and no Source marker must also yield no R18 hit. Cover INC-88374, INC-52132 and INC-94959 as positives.
- R20 accepts INC-57931 and defers on `audit.FileRun`, `adm.Watermark` and single hashes under the same copy step. R22 defers for a Sink-side Oracle memory exception. R19 defers for a specific nonzero SQL error.
- Test agreeing hits in reverse order, conflicting IDs, missing articles, simultaneous version change, veto and conflict, and every rule mode. In off mode show that a would-be conflict affects neither classifier nor matcher input nor verification. Every decision’s evidence must be a nonblank literal ticket span.

## Reviewed Set 2 negatives

The [eight confirmed no-match cases](../NEGATIVE_REGRESSIONS_SET2.md) must produce `{ "kind": "none" }` in both `decide` and `hint` modes. Check case membership against [reviewed labels](../../eval/golden-set2.json). A deferred ticket alone cannot prove that the engine produced no hint, veto or conflict.
