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
| `guard` | function, optional | Conditions on the parsed ticket: step names, flags, duration |

- Expressions are case-sensitive.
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

Checked by script against the 34 tickets and `eval/expected.json`: 24 tickets are decided by exactly one rule, all with the expected article; 10 match no rule; none match two.

### Error text conditions

Every expression in a row must match in `innermostError`.

| Rule | Article | Expressions |
| --- | --- | --- |
| R01 | KB-003 | `Sql error number: 40197\b` and `Error code (1104\|8645)\b` |
| R02 | KB-007 | `Sql error number: 2812\b` and `Could not find stored procedure '[^']*full_load[^']*'` |
| R03 | KB-008 | `Sql error number: 229\b` and `The EXECUTE permission was denied on the object '[^']+'` and `schema 'adm'` |
| R04 | KB-020 | `\[IBM\]\[CLI Driver\] SQL1109N\b` |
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

### Guard conditions

| Rule | Guard on the parsed ticket |
| --- | --- |
| R01 to R04, R06, R07, R12, R15 | None; the error text carries two signals |
| R05 | Has step `create_table` |
| R08 | Has step `Upload entity to Central` |
| R09 | Has step `create_table` |
| R10 | `targetChain` is empty |
| R11 | Last step is `Validation failed`, and has step `Upload entity to Central` |
| R13 | Last step matches `^Fail - Central MW .*Load$` |
| R14 | `wrapperOnly` is true, last step is `Switch`, and a step matches `^ForEach\b` |
| R16 | Message present, `innermostError` empty, `wrapperOnly` false, duration from 596160 to 613440 seconds, last step is `Copy data to Raw layer`, and a step matches `\bFull\b` |

### What the two signals are, rule by rule

| Rule | Signals | Why the second one is needed |
| --- | --- | --- |
| R01 | Error 40197, inner code 1104 or 8645 | 40197 is a generic service error. Only these two inner codes mean a resource limit, which is what KB-003 covers |
| R02 | Error 2812, a procedure with `full_load` in its name | KB-007 is about the generated full-load procedure, not any missing procedure |
| R03 | Error 229, EXECUTE denied, schema `adm` | KB-008 is about the admin schema's watermark procedure |
| R04 | IBM CLI driver, SQL1109N | The code alone is specific; the driver prefix confirms the source |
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

### Why R14 and R16 have no error text condition

Both articles describe failures whose signal is the absence of a real error, so there is no text to match.

- **R14 (KB-009).** The message is only the wrapper sentence, twice: `Activity failed because an inner activity failed; Inner activity name: Switch, Error: Activity failed because an inner activity failed`. The parser removes wrappers, records `Switch` as the last step and sets `wrapperOnly`. Nothing remains in `innermostError`, so the rule tests those parsed fields. INC-16328 has the same wrapper form around a real connection error; there `wrapperOnly` is false and the rule does not fire.
- **R16 (KB-024).** The message stops after the last step name. The signal is the combination: no error, a duration at the activity's seven-day limit (604800 seconds, with a margin of about 2.4 hours each side), the raw copy step, and a full load.

### Tickets no rule decides

| Ticket | Expected | Why it is left to the later tiers |
| --- | --- | --- |
| INC-16328 | KB-014 | Connection errors can also mean KB-015 |
| INC-57931 | KB-006 | Primary-key lookalike with a readable business key; message truncated |
| INC-21265, INC-19156 | KB-004 | "Severe error" appears in different shapes on different steps |
| INC-65642 | KB-017 | The error is only "Activity timed out"; the signal is the step name |
| INC-61993 | KB-026 | No error message, only a user description |
| INC-21889, INC-84115, INC-18108, INC-85642 | No match | Not covered by any article |

### Not rules, on purpose

- `2627` alone: it appears in staging duplicates (KB-006) and in tickets with no article.
- "Cannot connect" messages: they can mean KB-014 or KB-015.
- `inner activity failed` alone: it appears in INC-16328, which is KB-014.

### Known cost of the stricter rules

Step names such as `create_table` and `Upload entity to Central` come from the sample tickets. A new ticket whose pipeline names its steps differently will not match and will go to the models. That is the intended trade.

## Required tests

- Each rule fires on at least one positive fixture.
- Each rule stays silent when any one of its conditions is removed from the fixture. For example: R05 without the `create_table` step, R01 with inner code 40143, R08 outside a Central upload, R16 with a two-day duration.
- R14 does not fire when a child error is present (INC-16328).
- R15 fires on `(<HASH>)` and on a hexadecimal value, and does not fire on INC-85642's two-part readable key.
- Two rules pointing at different articles yield `hint` with reason `conflict`.
- A changed `last_updated` yields `hint` with reason `article_changed`.
- Against `eval/expected.json`: no rule decides a ticket whose expected article differs or whose status is `no_match`, and exactly 24 tickets are decided. This test fails the build.
