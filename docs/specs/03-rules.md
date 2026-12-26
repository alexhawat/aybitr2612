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
| `categoryAreas` | string[], optional | Category areas the article is compatible with; see "Ticket category" below |
| `guard` | function, optional | Conditions on the parsed ticket: step names, flags, duration |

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
| One, with a category veto (see below) | | `hint`, reason `category_mismatch` |
| Several pointing at different articles | | `hint`, reason `conflict` |

- Rules never produce "no known article". An unknown error always goes on.
- `--no-rules` turns every `decided` into a `hint`, reason `rules_disabled`.

## Ticket category

Some tickets carry a category written by the ticket system's own categoriser; see [02](02-load-and-parse.md). Seven of the ten sample categories are the default best guess and say nothing. Three are informative.

The category is used as a **veto**, never as one of a rule's two signals:

- A rule may declare `categoryAreas`, the areas its article is compatible with.
- If the ticket's category is informative (`defaultCategory` is false) and its area is not in the rule's list, the rule does not decide. It gives a hint with reason `category_mismatch`.
- A default or missing category never blocks a rule.
- A rule that declares no areas ignores the category.

Rules that declare areas:

| Rule | Article | Compatible areas | Basis |
| --- | --- | --- | --- |
| R18 | KB-015 | `Source system` | INC-84115 shows the conflicting case: `Integration runtime > Unavailable` |
| R06 | KB-002 | `Source system` | INC-66838 carries `Source system > Unavailable (rule: source_unavailable)` |
| R07 | KB-022 | `Source system` | By analogy: a source system article; no sample category |
| R22 | KB-019 | `Source system` | By analogy; no sample category |
| R23 | KB-021 | `Source system` | By analogy; no sample category |
| R04 | KB-020 | `Integration runtime`, `Source system` | By analogy: the article's own category is "Integration runtime / drivers"; no sample category |

The other rules declare no areas. The samples show only four category values, so the names the ticket system uses for database, deployment, orchestration or Central failures are unknown. Guessing them would silently block correct matches.

## Rule table

Checked by script against the 34 tickets and `eval/golden.json`: 29 tickets are decided by exactly one rule, all with the expected article; 5 match no rule; none match two. The 5 are the four tickets labelled `no_match` and INC-61993 (KB-026), which is left to the models on purpose.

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
| R11 | KB-012 | `Found [1-9]\d*x NULL values in column: ` |
| R12 | KB-010 | `Transform job execution failed with error state: Terminated` and `Workload failed, see run output for details` |
| R13 | KB-016 | `see the Central MW child pipeline run for details` |
| R14 | KB-009 | None; see below |
| R15 | KB-005 | `Violation of PRIMARY KEY constraint 'PK_dm_` and `Cannot insert duplicate key in object 'dm\.` and `The duplicate key value is \((<HASH>\|[0-9A-Fa-f]{16,})\)` |
| R16 | KB-024 | None; see below |
| R17 | KB-014 | `Cannot connect to SQL Database` (case-insensitive) and `is not currently available\|Server provided routing information, but timeout already expired` |
| R18 | KB-015 | `(?:network-related(?: or instance-specific)?\|instance-specific) error occurred` |
| R19 | KB-004 | `A severe error occurred on the current command` and `(?:Sql error number: \|SqlErrorNumber=)0(?!\d)` |
| R20 | KB-006 | `Failure happened on 'Sink' side` and `(?:Sql error number: \|SqlErrorNumber=)2627(?!\d)` and `Violation of PRIMARY KEY constraint '(?!PK_dm_\|PK_adm_)` and `The duplicate key value is \((?!(?:<HASH>\|[0-9A-Fa-f]{16,})\))[^)]+\)` |
| R21 | KB-017 | `\bactivity tim(?:ed\|es) out\b` (case-insensitive), or `The service is unavailable` |
| R22 | KB-019 | `OutOfMemoryException` and `Oracle` |
| R23 | KB-021 | `Column '[^']+' not found in any table` |
| R24 | KB-023 | `conflicting put-operation from commit` and `reference\s*conflict` (case-insensitive) |

### Guard conditions

| Rule | Guard on the parsed ticket |
| --- | --- |
| R01 to R04, R06, R12, R15, R17, R19, R22, R24 | None; the error text carries two signals |
| R07 | A step matches `fetch\|reference`, and no step matches `central\|announce\|landing\|upload` (both case-insensitive) |
| R05 | Has step `create_table` |
| R08 | Has step `Upload entity to Central` |
| R09 | Has step `create_table` |
| R10 | `targetChain` is empty |
| R11 | Last step is `Validation failed`, and has step `Upload entity to Central` |
| R13 | Last step matches `^Fail - Central MW .*Load$` |
| R14 | `wrapperOnly` is true, last step is `Switch`, and a step matches `^ForEach\b` |
| R16 | Message present, `innermostError` empty, `wrapperOnly` false, duration from 596160 to 613440 seconds, last step is `Copy data to Raw layer`, and a step matches `\bFull\b` |
| R18 | The error contains `Failure happened on 'Source' side`, or a step matches `fetch\|Copy data to Raw layer\|copy_data_to_lake` (case-insensitive). Category veto: an informative category must be in the `Source system` area, so `Integration runtime > Unavailable` blocks the rule |
| R20 | Has step `Copy data from Data Lake to DWH` |
| R21 | Last step is `Send file and Announce` or `Wait for non-empty file`, and has step `Upload entity to Central` |
| R23 | Has step `Update ODS table` |

### What the two signals are, rule by rule

| Rule | Signals | Why the second one is needed |
| --- | --- | --- |
| R01 | Error 40197, inner code 1104 or 8645 | 40197 is a generic service error. Only these two inner codes mean a resource limit, which is what KB-003 covers |
| R02 | Error 2812, a procedure with `full_load` in its name | KB-007 is about the generated full-load procedure, not any missing procedure |
| R03 | Error 229, EXECUTE denied, schema `adm` | KB-008 is about the admin schema's watermark procedure |
| R04 | `DB2` or `IBM`, and either `SQL1109N` or "database manager failed to load ... DLL" | Either the code or the sentence identifies the failure; the vendor name confirms the driver |
| R05 | Folder exists under `.staging.`, in the `create_table` step | KB-001 is a leftover staging folder hit by CREATE TABLE. A folder collision elsewhere is a different problem |
| R06 | Flight SQL connector, Deadline Exceeded | A deadline error from another connector is not this source timeout |
| R07 | Endpoint invocation with 502 BadGateway, in a source fetch and not in a Central upload | A 502 also comes back from Central's announce call, which is KB-017. The error text is the same; only the place differs |
| R08 | 7200 second source timeout, during an upload to Central | KB-018 is the Central full upload. The same timeout on another copy has another cause |
| R09 | Date format error, in the `create_table` step | KB-011 is the staging view's strict date parse |
| R10 | The whole error is this one sentence, and there is no step chain | KB-025 applies only when there is no activity-level error at all |
| R11 | A NULL count of one or more, in the Central upload's validation step | KB-012 is Central upload validation, not any NULL report. A report of "0x NULL values" means there are none |
| R12 | Transform job terminated, "see run output" | Both phrases together identify the wrapper message KB-010 describes |
| R13 | Pointer to the child run, from the `Fail - Central MW ... Load` step | KB-016 is this deliberate fail-at-the-end activity |
| R14 | Pure wrapper, innermost step `Switch`, inside a `ForEach` | See below |
| R15 | Data mart constraint, data mart table, a single hash as the duplicate | KB-005 is a duplicate hash key. A readable or multi-part key is a different case |
| R16 | No error text, about seven days long, a full-load raw copy | See below |
| R17 | "Cannot connect to SQL Database", with one of KB-014's two inner messages | A bare "cannot connect" is not enough; the inner message identifies a short outage of the target database |
| R18 | A network-related or instance-specific error, on the source side of a fetch | KB-015 is the terminal's on-premises source being unreachable. The same driver message against the target database is a different case |
| R19 | "A severe error occurred", SQL error number 0 | KB-004 is the generic dropped connection with no inner code. A severe error with a real error number is something else |
| R20 | Sink side, error 2627, a key that is not `dm` or `adm`, a readable duplicate value, in the lake-to-warehouse copy | Three primary-key cases look alike: KB-005 (hash key in `dm`), KB-006 (this one), and the `adm.Watermark` case with no article |
| R21 | A timeout or "service is unavailable", in one of the two Central landing steps | "Activity timed out" alone could come from any activity; the two step names are the ones KB-017 lists |
| R22 | Out-of-memory exception, Oracle driver | An out-of-memory error elsewhere, such as the transform cluster, belongs to KB-010 |
| R23 | Column not found in any table, in the `Update ODS table` step | KB-021 is the ODS insert after a source schema change |
| R24 | "conflicting put-operation from commit", a reference conflict | The commit phrase is specific; the exception name confirms the catalog |

### Rules with no error text condition

Two rules cover failures whose signal is the absence of an error message.

- **R14 (KB-009).** The message is only the wrapper sentence, twice: `Activity failed because an inner activity failed; Inner activity name: Switch, Error: Activity failed because an inner activity failed`. The parser removes wrappers, records `Switch` as the last step and sets `wrapperOnly`. Nothing remains in `innermostError`, so the rule tests those parsed fields. INC-16328 has the same wrapper form around a real connection error; there `wrapperOnly` is false and the rule does not fire.
- **R16 (KB-024).** The message stops after the last step name. The signal is the combination: no error, a duration at the activity's seven-day limit (604800 seconds, with a margin of about 2.4 hours each side), the raw copy step, and a full load.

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

### R18 and INC-84115: why an offline runtime is not KB-015

INC-84115 is the near-miss for KB-015, and the expected result is `no_match`.

What the ticket says:

- Error: `UserErrorSelfHostedIntegrationRuntimeOffline`, "The self-hosted integration runtime '<IR_NAME>' is offline. Make sure the integration runtime is online and registered."
- Step: `Copy data to Raw layer`, in the full fetch of raw source data, on TEST.
- Duration: 41 seconds. It failed before any data moved.
- Category: `Integration runtime > Unavailable (rule: ir_offline)`.

Why KB-015 is close:

- It is the only article whose steps tell the engineer to check the runtime: its first step is "Confirm the self-hosted integration runtime is online."
- The failing step is a fetch from the source, as in KB-015.

Why it is not a match:

| | KB-015 | INC-84115 |
| --- | --- | --- |
| Error text | "A network-related or instance-specific error occurred" | "The self-hosted integration runtime is offline" |
| What is down | The network path from the runtime to the terminal: VPN, firewall, source restart | The runtime itself, on our side |
| Who fixes it | The terminal's IT; "not fixable from our side" | Us: start or re-register the runtime |
| Ticket category | Would be a `Source system` area | `Integration runtime > Unavailable` |

In KB-015 the runtime check is a precondition, not the subject. An engineer following KB-015 for this ticket would pass step 1 with the answer and then be sent to test the source host and contact the terminal's IT, for a problem on our own machine. One useful step and two misleading ones is a wrong resolution.

How the design handles it:

- **R18 does not fire**, for two independent reasons: the error text does not match, and the category veto blocks it. The veto matters for a ticket that has both an offline-runtime category and a network-related error in its text.
- **The matcher** should answer `none` and list KB-015 as its closest candidate.
- **The judge** should reject KB-015 on root cause.
- **The result** is `no_match` with KB-015 as the nearest article and the reason it was rejected; see [06](06-render-and-output.md).

This is a judgment call, not a certainty. A reviewer could argue for KB-015 because of its first step. The ticket system giving this failure its own category, with no article in that category, supports `no_match` and makes it a candidate for a new article.

The other two articles that mention the runtime are further away: KB-020 (a driver fails to load, `SQL1109N`) and KB-019 (out-of-memory on a long Oracle copy).

### R07 and R11: two fixes found by the second ticket set

The second ticket set was written without sight of these rules. Running the rules on it gave one wrong decision and exposed one latent weakness. Both are fixed here.

| Rule | Ticket | What happened | Fix |
| --- | --- | --- | --- |
| R07 (KB-022) | INC-37025 | A 502 Bad Gateway from Central's announce call (`Send file and Announce`), which is KB-017. R07 fired on the 502 text alone and decided KB-022 | R07 now needs a `fetch` or `reference` step, and no Central, announce, landing or upload step |
| R11 (KB-012) | INC-88871 | The message says "Found 0x NULL values" and then reports invalid values, which is KB-013. R11's expression accepted a count of zero; it did not fire only because the step names differed | The count must be one or more |

After the fix INC-37025 matches no rule and goes to the models. R21 (KB-017) does not catch it either, because its step names differ from the sample's; that is the safe direction.

These two tickets drove a rule change, so they no longer count as independent tests of R07 and R11.

### R21 and INC-65642: what the match does and does not say

INC-65642's whole error is `Activity timed out`, in the step `Wait for non-empty file` of an upload to Central. KB-017's symptoms name exactly this: the upload fails in "Wait for non-empty file" when "the wait activity times out". So the article is the right one.

What the ticket cannot tell is the root cause. KB-017's own third step says: if the wait timed out but the Central service is up, check that the export file was written, because an empty export points to a source-side problem. So there are two possible causes behind the same ticket:

| Cause | How to tell | Covered by |
| --- | --- | --- |
| Central landing service down or slow | Central's status channel shows an incident | KB-017, steps 1 and 2 |
| The export file was empty or never written | The service is up and the file is missing or empty | KB-017, step 3, which redirects to the source side |

Nothing in the ticket text separates the two, so no rule or model can. The result therefore matches KB-017 and carries a note that step 3 decides between the causes. The rule is kept narrow so that "Activity timed out" in any other step never matches.

The rule follows KB-017's symptoms: the failing step is `Send file and Announce` or `Wait for non-empty file`, and the error is a timeout ("Activity timed out", or "times out") or the announce call's "The service is unavailable". Either error counts in either step.

### Tickets no rule decides

| Ticket | Expected | Why |
| --- | --- | --- |
| INC-21889 | No match | Storage permission error; no article |
| INC-84115 | No match | Integration runtime offline; no article |
| INC-18108 | No match | Key vault secret expired; no article |
| INC-85642 | No match | Duplicate key in `adm.Watermark`; excluded from R15 and R20 on purpose |
| INC-61993 | KB-026 | A user report in free text; see "KB-026: not a rule" below |

Rules never say "no match", so the four `no_match` tickets always go to the models.

### Not rules, on purpose

- `2627` alone: it appears in three different cases.
- "Cannot connect" alone, without one of KB-014's inner messages.
- `inner activity failed` alone: it appears in INC-16328, which is KB-014.
- "Activity timed out" alone, without the Central upload step.

## Articles with no rule

Three of the 27 articles have no rule. Their tickets go to the models.

| Article | Title, shortened | Sample tickets | Why no rule |
| --- | --- | --- | --- |
| KB-013 | Central upload: value not in the allowed list | None | The real error text is unknown; the article gives only a label |
| KB-026 | Yard volume lower than the terminal reports | INC-61993 | A user report in free text; too weak for a deterministic rule, see below |
| KB-027 | Aggregated move counts are NULL | None | A user report with no error text, and no sample to take wording from |

### KB-026: not a rule

A rule for KB-026 was tried and removed. It matched "yard occupancy" or "yard volume", "TEU" and a data quality category in the ticket's title and description, and it did fire on INC-61993. It is too weak to decide on its own:

- **It matches words, not meaning.** KB-026 is about yard volume that is *lower* in the data warehouse than the terminal reports, across all blocks, with no pattern by block or container size. A word match cannot test the direction or the "no pattern" part. A report that the volume is too high, or wrong in one block only, would use the same words and be a different problem.
- **The text is written by a person.** There is no fixed wording. "Yard occupancy", "yard inventory", "containers in the yard", "TEU count" all describe the same thing. One sample ticket is not enough to list them.
- **A wrong match is costly here.** The fix is a full reload of the yard position entity.

This is a judgment about what a description means, which is what the later tiers are for:

- **Decision model (tier 2).** It can be asked directly. In the per-article form, the question for KB-026 is a yes/no: "Does the report say the yard volume or occupancy (TEU) in the data warehouse is lower than the terminal's own figures, across yard blocks?" A report with the volume too high should score low.
- **Matcher (tier 3).** It reads the description against KB-026's symptoms and must quote the evidence, for example "about 5000 TEUs are missing in the data warehouse".

Tests for the evaluation, not for the rule engine:

- INC-61993 is matched to KB-026 by a model.
- A synthetic report with the volume *higher* than the terminal's, or wrong in a single yard block, is not matched to KB-026.

## What full coverage of the samples means

The rules now decide every sample ticket that has an article except INC-61993. Two consequences:

- **The 34 tickets no longer test the models on matched tickets.** On this set the models only see the four `no_match` tickets and INC-61993. Their matching ability has to be measured with rules turned off (`--no-rules`) and on the held-out set.
- **The rules are fitted to these tickets.** Agreement with the labels on the same 34 tickets is expected, not evidence. The held-out set and `--audit` are what show whether a rule fires wrongly on new tickets.

### Known cost of the stricter rules

Step names such as `create_table` and `Upload entity to Central` come from the sample tickets. A new ticket whose pipeline names its steps differently will not match and will go to the models. That is the intended trade.

## Required tests

- Each rule fires on at least one positive fixture.
- Each rule stays silent when any one of its conditions is removed from the fixture. For example: R05 without the `create_table` step, R01 with inner code 40143, R08 outside a Central upload, R16 with a two-day duration.
- R14 does not fire when a child error is present (INC-16328).
- R17 fires on INC-16328 and on a fixture with `is not currently available`, and does not fire on "Cannot connect to SQL Database" alone.
- R18 fires on each of the three wordings with a fetch step, and does not fire without the source-side signal.
- R18 gives a hint with reason `category_mismatch` when a matching ticket carries `Integration runtime > Unavailable`, and decides when the category is `Source system > Unavailable`, the default, or absent.
- R18 does not fire on INC-84115.
- R07 fires on INC-61750, and does not fire on a 502 from a step chain that contains `Send file and Announce` or any Central upload step.
- R11 fires on "Found 9349x NULL values" and does not fire on "Found 0x NULL values".
- R06 decides INC-66838 (`Source system` category) and INC-86387 (no category).
- A fixture that triggers both R17 and R18 yields `hint` with reason `conflict`.
- R04 fires on INC-80239, on a `DB2` fixture with the "failed to load ... DLL" sentence and no code, and does not fire on `SQL1109N` without `DB2` or `IBM`.
- R19 fires on both shapes (`Sql error number: 0` and `SqlErrorNumber=0`), and does not fire on a severe error with error number 40197.
- R20 fires on INC-57931, and does not fire on INC-85642 (`PK_adm_`), INC-92657 (`PK_dm_`) or a hash value.
- R21 fires on INC-65642, on a timeout in `Send file and Announce`, on "times out" wording, and on "The service is unavailable" in either step. It does not fire on "Activity timed out" in any other step.
- R22, R23 and R24 each fire on a fixture built from their article, and stay silent with one signal removed.
- R15 fires on `(<HASH>)` and on a hexadecimal value, and does not fire on INC-85642's two-part readable key.
- Two rules pointing at different articles yield `hint` with reason `conflict`.
- A changed `last_updated` yields `hint` with reason `article_changed`.
- Against `eval/golden.json`: no rule decides a ticket whose expected article differs or whose status is `no_match`, and exactly 29 tickets are decided. This test fails the build.
