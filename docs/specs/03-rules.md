# 03 Rules (tier 1)

Exact-pattern rules that map a ticket straight to an article with no model call.

## Rule format

Rules are data in `src/lib/rules.ts`.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `R01` and up |
| `articleId` | string | |
| `articleLastUpdated` | string | The article's `last_updated` when the rule was written |
| `all` | pattern[] | Every pattern must match |
| `guard` | function, optional | Extra condition on the parsed ticket |
| `scope` | `innermostError` or `rawText` | Where patterns are matched; default `innermostError` |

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

Provisional: taken from the project overview, which reports a script check against the 34 tickets (24 decided, 10 unmatched, 0 conflicts). The script and tickets are not in the repository, so the table must be re-checked.

| Rule | Pattern | Article |
| --- | --- | --- |
| R01 | `Sql error number: 40197` | KB-003 |
| R02 | `Sql error number: 2812` and `Could not find stored procedure` | KB-007 |
| R03 | `Sql error number: 229` and `EXECUTE permission was denied` | KB-008 |
| R04 | `SQL1109N` | KB-020 |
| R05 | `Folder already exists at path` | KB-001 |
| R06 | `Flight SQL` and `Deadline Exceeded` | KB-002 |
| R07 | `502` and `BadGateway` | KB-022 |
| R08 | `timeout after '7200' seconds` | KB-018 |
| R09 | `cannot be formatted to date` | KB-011 |
| R10 | Whole error is `InternalServerError executing request` | KB-025 |
| R11 | `NULL values in column` and `Validation failed` | KB-012 |
| R12 | `Transform job execution failed` | KB-010 |
| R13 | `see the Central MW child pipeline run` | KB-016 |
| R14 | `Inner activity name: Switch`, with guard | KB-009 |
| R15 | `PK_dm_`, with guard | KB-005 |
| R16 | Guard only: empty error, duration at least 6.9 days, last target `Copy data to Raw layer` | KB-024 |

### Guards changed by the design fixes

- **R14.** "No further error" is defined as: after removing the wrapper prefixes and the "inner activity failed" sentence, `innermostError` is empty. If any other error text remains, the rule does not fire, because the real error is the child's.
- **R15.** The rule fires only when the duplicate key value in the message looks like a hash (a long hexadecimal string). KB-005 is about duplicate hash keys; a data mart key violation with a readable key goes to the later tiers.

### Not rules, on purpose

- `2627` alone: it appears in staging duplicates (KB-006) and in tickets with no article.
- "Cannot connect" messages: they can mean KB-014 or KB-015.

## Required tests

- Each rule fires on at least one positive fixture and stays silent on at least one near-miss.
- R14 does not fire when a child error is present.
- R15 does not fire when the duplicate value is a readable business key.
- Two rules pointing at different articles yield `hint` with reason `conflict`.
- A changed `last_updated` yields `hint` with reason `article_changed`.
- Against the labelled sample tickets: no rule decides a ticket whose label is a different article or "none". This test fails the build.
