# 03 Rules (tier 1)

Exact-pattern rules that map a ticket straight to an article with no model call.

## Principle: every rule needs at least two independent signals

A rule is conservative on purpose. One piece of text is never enough; each rule combines at least two of:

- a specific error text or error code,
- a second text that narrows it to the article's root cause,
- the pipeline step where it failed,
- a property of the parsed ticket, such as its duration.

A rule that is too strict only costs a model call, because the ticket goes on to the later tiers. A rule that is too loose gives a wrong answer with full confidence. So when in doubt, a condition is added.

## Rule format

Rules are data in `src/lib/rules.ts`.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `R01` and up |
| `articleId` | string | |
| `articleLastUpdated` | string | The article's `last_updated` when the rule was written |
| `all` | regular expression[] | Every expression must match in `innermostError`. May be empty |
| `guard` | function, optional | Conditions on the parsed ticket: step names, flags, duration, and for user reports the title, description and category |

- Expressions are case-sensitive unless the table says otherwise.
- Step conditions test `targetChain`, the list of step names the parser takes from the wrapper prefixes. "Has step X" means X is one of the entries, exactly. "Last step" is the final entry.
- Adding a failure type is one entry plus one test case.

## Evaluation

1. Evaluate every rule against the parsed ticket.
2. For each rule that fires, check its article: it must exist in the fetched set with the recorded `last_updated`.
3. Outcome:

| Rules that fire | Article check | Outcome |
| --- | --- | --- |
| None | | `none` |
| One, or several pointing at the same article | Passes | `decided` |
| One, or several pointing at the same article | Fails | `hint`, reason `article_changed` or `article_missing` |
| Several pointing at different articles | | `hint`, reason `conflict` |

- Rules never produce "no known article". An unknown error always goes on.
- `--no-rules` turns every `decided` into a `hint`, reason `rules_disabled`.

## Rule table

Checked by script against the 34 tickets and `eval/expected.json`: 30 tickets are decided by exactly one rule, all with the expected article; 4 match no rule; none match two. The 4 are the tickets labelled `no_match`.

Four rules (R18, R22, R23, R24) match no sample ticket. They are written from the article text and are checked only for not firing on the 34 tickets.

### Error text conditions

Every expression in a row must match in `innermostError`.

| Rule | Article | Expressions |
| --- | --- | --- |
| R01 | KB-003 | `Sql error number: 40197\b` and `Error code (1104\|8645)\b` |
| R02 | KB-007 | `Sql error number: 2812\b` and `Could not find stored procedure '[^']*full_load[^']*'` |
| R03 | KB-008 | `Sql error number: 229\b` and `The EXECUTE permission was denied on the object '[^']+'` and `schema 'adm'` |
| R04 | KB-020 | `\b(?:DB2\|IBM)\b` and `SQL1109N\|database manager failed to load (?:\S+ ){0,4}DLL` |
| R05 | KB-001 | `Folder already exists at path: \S*\.staging\.` |
| R06 | KB-002 | `\[Flight SQL\]` and `Flight returned timeout error, with message: Deadline Exceeded` |
| R07 | KB-022 | `Invoking endpoint failed with HttpStatusCode - '502 : BadGateway'` |
| R08 | KB-018 | `Query source database timeout after '7200' seconds` |
| R09 | KB-011 | `Input text cannot be formatted to date` |
| R10 | KB-025 | `^InternalServerError executing request$` |
| R11 | KB-012 | `Found \d+x NULL values in column: ` |
| R12 | KB-010 | `Transform job execution failed with error state: Terminated` and `Workload failed, see run output for details` |
| R13 | KB-016 | `see the Central MW child pipeline run for details` |
| R14 | KB-009 | None; see below |
| R15 | KB-005 | `Violation of PRIMARY KEY constraint 'PK_dm_` and `Cannot insert duplicate key in object 'dm\.` and `The duplicate key value is \((<HASH>\|[0-9A-Fa-f]{16,})\)` |
| R16 | KB-024 | None; see below |
| R17 | KB-014 | `Cannot connect to SQL Database` (case-insensitive) and `is not currently available\|Server provided routing information, but timeout already expired` |
| R18 | KB-015 | `(?:network-related(?: or instance-specific)?\|instance-specific) error occurred` |
| R19 | KB-004 | `A severe error occurred on the current command` and `(?:Sql error number: \|SqlErrorNumber=)0(?!\d)` |
| R20 | KB-006 | `Failure happened on 'Sink' side` and `(?:Sql error number: \|SqlErrorNumber=)2627(?!\d)` and `Violation of PRIMARY KEY constraint '(?!PK_dm_\|PK_adm_)` and `The duplicate key value is \((?!(?:<HASH>\|[0-9A-Fa-f]{16,})\))[^)]+\)` |
| R21 | KB-017 | `^Activity timed out$`, or `The service is unavailable`; each with its own step, see the guard |
| R22 | KB-019 | `OutOfMemoryException` and `Oracle` |
| R23 | KB-021 | `Column '[^']+' not found in any table` |
| R24 | KB-023 | `conflicting put-operation from commit` and `reference\s*conflict` (case-insensitive) |
| R25 | KB-026 | None; see below |

### Guard conditions

| Rule | Guard on the parsed ticket |
| --- | --- |
| R01 to R04, R06, R07, R12, R15, R17, R19, R22, R24 | None; the error text carries two signals |
| R05 | Has step `create_table` |
| R08 | Has step `Upload entity to Central` |
| R09 | Has step `create_table` |
| R10 | `targetChain` is empty |
| R11 | Last step is `Validation failed`, and has step `Upload entity to Central` |
| R13 | Last step matches `^Fail - Central MW .*Load$` |
| R14 | `wrapperOnly` is true, last step is `Switch`, and a step matches `^ForEach\b` |
| R16 | Message present, `innermostError` empty, `wrapperOnly` false, duration from 596160 to 613440 seconds, last step is `Copy data to Raw layer`, and a step matches `\bFull\b` |
| R18 | The error contains `Failure happened on 'Source' side`, or a step matches `fetch\|Copy data to Raw layer\|copy_data_to_lake` (case-insensitive) |
| R20 | Has step `Copy data from Data Lake to DWH` |
| R21 | Has step `Upload entity to Central`, and either the error is `Activity timed out` with last step `Wait for non-empty file`, or the error has `The service is unavailable` with last step `Send file and Announce` |
| R23 | Has step `Update ODS table` |
| R25 | No message, a description is present, and in the title plus description: `\byard\s+(?:occupancy\|volume)\b` (case-insensitive) and `\bTEUs?\b`; and either the category matches `data quality` or the text matches `reconcil` (both case-insensitive) |

### What the two signals are, rule by rule

| Rule | Signals | Why the second one is needed |
| --- | --- | --- |
| R01 | Error 40197, inner code 1104 or 8645 | 40197 is a generic service error. Only these two inner codes mean a resource limit, which is what KB-003 covers |
| R02 | Error 2812, a procedure with `full_load` in its name | KB-007 is about the generated full-load procedure, not any missing procedure |
| R03 | Error 229, EXECUTE denied, schema `adm` | KB-008 is about the admin schema's watermark procedure |
| R04 | `DB2` or `IBM`, and either `SQL1109N` or "database manager failed to load ... DLL" | Either the code or the sentence identifies the failure; the vendor name confirms the driver |
| R05 | Folder exists under `.staging.`, in the `create_table` step | KB-001 is a leftover staging folder hit by CREATE TABLE. A folder collision elsewhere is a different problem |
| R06 | Flight SQL connector, Deadline Exceeded | A deadline error from another connector is not this source timeout |
| R07 | Endpoint invocation, 502 BadGateway | A bare `502` could appear in any text |
| R08 | 7200 second source timeout, during an upload to Central | KB-018 is the Central full upload. The same timeout on another copy has another cause |
| R09 | Date format error, in the `create_table` step | KB-011 is the staging view's strict date parse |
| R10 | The whole error is this one sentence, and there is no step chain | KB-025 applies only when there is no activity-level error at all |
| R11 | NULL counts per column, in the Central upload's validation step | KB-012 is Central upload validation, not any NULL report |
| R12 | Transform job terminated, "see run output" | Both phrases together identify the wrapper message KB-010 describes |
| R13 | Pointer to the child run, from the `Fail - Central MW ... Load` step | KB-016 is this deliberate fail-at-the-end activity |
| R14 | Pure wrapper, innermost step `Switch`, inside a `ForEach` | See below |
| R15 | Data mart constraint, data mart table, a single hash as the duplicate | KB-005 is a duplicate hash key. A readable or multi-part key is a different case |
| R16 | No error text, about seven days long, a full-load raw copy | See below |
| R17 | "Cannot connect to SQL Database", with one of KB-014's two inner messages | A bare "cannot connect" is not enough; the inner message identifies a short outage of the target database |
| R18 | A network-related or instance-specific error, on the source side of a fetch | KB-015 is the terminal's on-premises source being unreachable. The same driver message against the target database is a different case |
| R19 | "A severe error occurred", SQL error number 0 | KB-004 is the generic dropped connection with no inner code. A severe error with a real error number is something else |
| R20 | Sink side, error 2627, a key that is not `dm` or `adm`, a readable duplicate value, in the lake-to-warehouse copy | Three primary-key cases look alike: KB-005 (hash key in `dm`), KB-006 (this one), and the `adm.Watermark` case with no article |
| R21 | Timed out waiting for the file, or the announce call unavailable; each in its own Central upload step | "Activity timed out" alone could come from any activity |
| R22 | Out-of-memory exception, Oracle driver | An out-of-memory error elsewhere, such as the transform cluster, belongs to KB-010 |
| R23 | Column not found in any table, in the `Update ODS table` step | KB-021 is the ODS insert after a source schema change |
| R24 | "conflicting put-operation from commit", a reference conflict | The commit phrase is specific; the exception name confirms the catalog |
| R25 | No error message, yard occupancy or volume, TEU, a data quality ticket | See below |

### Rules with no error text condition

Three articles describe failures whose signal is not an error message.

- **R14 (KB-009).** The message is only the wrapper sentence, twice: `Activity failed because an inner activity failed; Inner activity name: Switch, Error: Activity failed because an inner activity failed`. The parser removes wrappers, records `Switch` as the last step and sets `wrapperOnly`. Nothing remains in `innermostError`, so the rule tests those parsed fields. INC-16328 has the same wrapper form around a real connection error; there `wrapperOnly` is false and the rule does not fire.
- **R16 (KB-024).** The message stops after the last step name. The signal is the combination: no error, a duration at the activity's seven-day limit (604800 seconds, with a margin of about 2.4 hours each side), the raw copy step, and a full load.
- **R25 (KB-026).** A user report, not a pipeline failure: there is no message, only a description. The rule reads the title and description. INC-61993 says "misalignment in the yard occupancy data", "about 5000 TEUs are missing", with `Category: Data quality` and the title "Yard volume wrong data".

R25 is the weakest rule in the table. It matches words in free text a person wrote, so a differently worded report will not match, and a report about another yard problem that happens to use the same words would. KB-026 is specifically about volume that is too low across all blocks; the rule does not test the direction.

### R17 and R18: the two connection articles

- **R17 (KB-014).** Both inner messages are quoted in KB-014's symptoms. INC-16328 carries the second one, so the match is exact and it cannot be KB-015, whose error is a different driver message.
- **R18 (KB-015).** The expression accepts all three wordings:

| Text | Matches |
| --- | --- |
| `A network-related or instance-specific error occurred` | Yes |
| `A network-related error occurred` | Yes |
| `instance-specific error occurred` | Yes |
| `A severe error occurred on the current command` | No |

No sample ticket is labelled KB-015. R18's guard (source side, or a fetch step) is an assumption about how such a ticket looks and must be confirmed on a real one.

If R17 and R18 both fire on one ticket, they name different articles, so neither decides and the ticket goes on with both as hints.

### R21 and INC-65642: what the match does and does not say

INC-65642's whole error is `Activity timed out`, in the step `Wait for non-empty file` of an upload to Central. KB-017's symptoms name exactly this: the upload fails in "Wait for non-empty file" when "the wait activity times out". So the article is the right one.

What the ticket cannot tell is the root cause. KB-017's own third step says: if the wait timed out but the Central service is up, check that the export file was written, because an empty export points to a source-side problem. So there are two possible causes behind the same ticket:

| Cause | How to tell | Covered by |
| --- | --- | --- |
| Central landing service down or slow | Central's status channel shows an incident | KB-017, steps 1 and 2 |
| The export file was empty or never written | The service is up and the file is missing or empty | KB-017, step 3, which redirects to the source side |

Nothing in the ticket text separates the two, so no rule or model can. The result therefore matches KB-017 and carries a note that step 3 decides between the causes. The rule is kept narrow so that "Activity timed out" in any other step never matches.

### Tickets no rule decides

| Ticket | Expected | Why |
| --- | --- | --- |
| INC-21889 | No match | Storage permission error; no article |
| INC-84115 | No match | Integration runtime offline; no article |
| INC-18108 | No match | Key vault secret expired; no article |
| INC-85642 | No match | Duplicate key in `adm.Watermark`; excluded from R15 and R20 on purpose |

Rules never say "no match", so these four always go to the models.

### Not rules, on purpose

- `2627` alone: it appears in three different cases.
- "Cannot connect" alone, without one of KB-014's inner messages.
- `inner activity failed` alone: it appears in INC-16328, which is KB-014.
- "Activity timed out" alone, without the Central upload step.

## Articles with no rule

Two of the 27 articles have no rule. Their tickets go to the models.

| Article | Title, shortened | Sample tickets | Why no rule |
| --- | --- | --- | --- |
| KB-013 | Central upload: value not in the allowed list | None | The real error text is unknown; the article gives only a label |
| KB-027 | Aggregated move counts are NULL | None | A user report with no error text, and no sample to take wording from |

## What full coverage of the samples means

The rules now decide every sample ticket that has an article. Two consequences:

- **The 34 tickets no longer test the models on matched tickets.** On this set the models only see the four `no_match` tickets. Their matching ability has to be measured with rules turned off (`--no-rules`) and on the held-out set.
- **The rules are fitted to these tickets.** Agreement with the labels on the same 34 tickets is expected, not evidence. The held-out set and `--audit` are what show whether a rule fires wrongly on new tickets.

### Known cost of the stricter rules

Step names such as `create_table` and `Upload entity to Central` come from the sample tickets. A new ticket whose pipeline names its steps differently will not match and will go to the models. That is the intended trade.

## Required tests

- Each rule fires on at least one positive fixture.
- Each rule stays silent when any one of its conditions is removed from the fixture. For example: R05 without the `create_table` step, R01 with inner code 40143, R08 outside a Central upload, R16 with a two-day duration.
- R14 does not fire when a child error is present (INC-16328).
- R17 fires on INC-16328 and on a fixture with `is not currently available`, and does not fire on "Cannot connect to SQL Database" alone.
- R18 fires on each of the three wordings with a fetch step, and does not fire without the source-side signal.
- A fixture that triggers both R17 and R18 yields `hint` with reason `conflict`.
- R04 fires on INC-80239, on a `DB2` fixture with the "failed to load ... DLL" sentence and no code, and does not fire on `SQL1109N` without `DB2` or `IBM`.
- R19 fires on both shapes (`Sql error number: 0` and `SqlErrorNumber=0`), and does not fire on a severe error with error number 40197.
- R20 fires on INC-57931, and does not fire on INC-85642 (`PK_adm_`), INC-92657 (`PK_dm_`) or a hash value.
- R21 fires on INC-65642 and on the announce variant, and does not fire on "Activity timed out" in another step.
- R22, R23 and R24 each fire on a fixture built from their article, and stay silent with one signal removed.
- R25 fires on INC-61993, and does not fire when a message is present, when `TEU` is absent, or when neither the category nor the text marks a data quality report.
- R15 fires on `(<HASH>)` and on a hexadecimal value, and does not fire on INC-85642's two-part readable key.
- Two rules pointing at different articles yield `hint` with reason `conflict`.
- A changed `last_updated` yields `hint` with reason `article_changed`.
- Against `eval/expected.json`: no rule decides a ticket whose expected article differs or whose status is `no_match`, and exactly 30 tickets are decided. This test fails the build.
