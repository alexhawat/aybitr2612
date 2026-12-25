# 03 Rules (tier 1)

Exact-pattern rules that map a ticket straight to an article with no model call.

## Rule format

Rules are data in `src/lib/rules.ts`.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `R01` and up |
| `articleId` | string | |
| `articleLastUpdated` | string | The article's `last_updated` when the rule was written |
| `all` | pattern[] | Every pattern must match in `innermostError` |
| `guard` | function, optional | Extra condition on the parsed ticket, for example the last `targetChain` entry |

- Patterns are literal strings or regular expressions, matched case-sensitively.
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
- `--no-rules` turns every `decided` into a `hint`.

## Rule table

Checked by script against the 34 tickets and `eval/expected.json`: 24 tickets are decided by exactly one rule, all with the expected article; 10 match no rule; none match two.

Patterns are matched in `innermostError`. "Last step" means the last `targetChain` entry.

| Rule | Pattern | Guard | Article |
| --- | --- | --- | --- |
| R01 | `Sql error number: 40197` | | KB-003 |
| R02 | `Sql error number: 2812` and `Could not find stored procedure` | | KB-007 |
| R03 | `Sql error number: 229` and `EXECUTE permission was denied` | | KB-008 |
| R04 | `SQL1109N` | | KB-020 |
| R05 | `Folder already exists at path` | | KB-001 |
| R06 | `Flight SQL` and `Deadline Exceeded` | | KB-002 |
| R07 | `'502 : BadGateway'` | | KB-022 |
| R08 | `timeout after '7200' seconds` | | KB-018 |
| R09 | `cannot be formatted to date` | | KB-011 |
| R10 | Whole error is `InternalServerError executing request` | No wrapper chain | KB-025 |
| R11 | `NULL values in column` | Last step is `Validation failed` | KB-012 |
| R12 | `Transform job execution failed` | | KB-010 |
| R13 | `see the Central MW child pipeline run` | | KB-016 |
| R14 | None | `wrapperOnly` is true and the last step is `Switch` | KB-009 |
| R15 | `PK_dm_` | The duplicate key value is a single hash | KB-005 |
| R16 | None | Message present, error empty, not `wrapperOnly`, duration at least 596160 seconds (6.9 days), last step is `Copy data to Raw layer` | KB-024 |

### Guards changed by the design fixes

- **R14.** "No further error" is now exact: the parser sets `wrapperOnly` when nothing but the wrapper sentence remains. INC-16328 has the same wrapper form around a real connection error, so it does not fire.
- **R15.** The message must contain `duplicate key value is (X)` where X is the placeholder `<HASH>` or a hexadecimal string of 16 or more characters. The sample tickets are anonymised and show `<HASH>`; real tickets would show the hash. A readable or multi-part key, as in INC-85642, does not fire.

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

## Required tests

- Each rule fires on at least one positive fixture and stays silent on at least one near-miss.
- R14 does not fire when a child error is present.
- R15 fires on `(<HASH>)` and on a hexadecimal value, and does not fire on INC-85642's two-part readable key.
- Two rules pointing at different articles yield `hint` with reason `conflict`.
- A changed `last_updated` yields `hint` with reason `article_changed`.
- Against `eval/expected.json`: no rule decides a ticket whose expected article differs or whose status is `no_match`, and exactly 24 tickets are decided. This test fails the build.
