# 01 Data contracts

These are the target step contracts. [Current Zod schemas](../../src/lib/schemas.ts) cover the initial shapes. Rule hits, verification routes, judge outcomes, reporting and stricter validation below still require implementation. Validate individual records at step boundaries and check relationships against the ticket, loaded articles and trail before writing.

## Inputs

- **RawTicket** has a nonblank `ticket_info` string and an optional nonblank `id` string. Keep unknown fields but ignore them. [02](02-load-and-parse.md) defines ID precedence and per-row failures.
- **LoadedKb** has `source` (`endpoint` or `snapshot`) and a nonempty `articles` array. Use the same ID set for all steps. The snapshot’s `KB-001` through `KB-027` are examples. New IDs are allowed.

Each **Article** requires these fields.

| Field | Contract |
| --- | --- |
| `id` | Unique, nonblank string without surrounding whitespace. Reserve `none` for the model’s escape option. |
| `title`, `category`, `symptoms`, `root_cause` | Nonblank strings |
| `last_updated` | Valid calendar date in exact `YYYY-MM-DD` format |
| `resolution_steps` | Nonempty array of nonblank strings. Preserve order and text exactly. |
| `error_signatures`, `tags` | String arrays, possibly empty. Signatures describe errors and tags do not determine status. |

## ParsedTicket

All fields are present. [02](02-load-and-parse.md) defines extraction and fallback behavior.

| Field | Contract |
| --- | --- |
| `id` | Resolved, nonblank string |
| `title`, `environment`, `jobName`, `description` | String or null each |
| `start`, `end` | Local timestamp string or null each |
| `durationSeconds` | Nonnegative integer or null |
| `category`, `categoryArea`, `categoryRule` | Full category value, area and rule name, each a string or null |
| `targetChain` | Step names as strings, outermost first |
| `innermostError` | String, possibly empty |
| `rawText` | Original `ticket_info` without any changes |
| `flags` | Booleans `emptyError`, `wrapperOnly`, `truncated`, `hasDescription`, `defaultCategory`. A pure wrapper implies an empty error. |

## RuleOutcome

[03](03-rules.md) defines eligibility, mode and precedence. Omit `trail.rules` when rules are off. When evaluated, use one of these variants.

| `kind` | Other fields |
| --- | --- |
| `none` | No fields |
| `hint` | `hits` |
| `decided` | `hits`, selected `ruleId`, loaded `articleId`, nonblank `evidence` copied from `rawText`, plus `explanation` on built-in rules |

`hits` contains every matching rule once as `{ ruleId, articleId, reasons }`. The list is nonempty. Each `reasons` array uses the codes and order in [03](03-rules.md#evaluation). Missing articles are diagnostic only. A decision identifies its primary hit by `ruleId` and uses that hit’s article.

## ClassifierOutcome

| `kind` | Other fields |
| --- | --- |
| `decided` | `provider`, `modelId`, `top`, `articleId` equal to the first option and different from `none` |
| `hint` | `provider`, `modelId`, `top`, `reason` |
| `skipped`, `error` | `reason` only |

`provider` is `openai` or `typesafe` (Jev). `modelId` and `reason` are nonblank strings when present. `top` contains one to three distinct `{ articleId, probability }` options in rank order. IDs come from the loaded set plus `none`. Probabilities lie in [0, 1]. A choice-only response supplies one hint with null probability. See [04](04-classifier.md) for validation and voting.

## Judge response

The agent returns exactly `{ explains: boolean, reason: string }` with a nonblank reason. [05](05-matcher-verify-judge.md#structured-responses) validates it before the workflow creates a verdict. The workflow supplies article identity and handles unavailable checks.

## MatcherOutput

Build the schema from the loaded article IDs at run time.

| Field | Contract |
| --- | --- |
| `answer` | Loaded article ID or `none` |
| `confidence` | Number in [0, 1] used for routing |
| `candidates` | Up to three ranked `{ articleId, evidence, reasoning }` entries. Each uses a loaded ID and nonblank strings for the quote and rationale. |
| `summary` | Nonblank, one-sentence failure description |

An article answer requires that article as the first candidate. A `none` answer may include candidates or an empty list.

## VerifyOutcome

[05](05-matcher-verify-judge.md) owns the routing table and evidence check.

- `route` is `render`, `judge`, `retry` or `failed`. Validate it against the effective `judgePolicy`, survivors and reasons together. A nonempty reasons list alone does not mandate judging.
- `reasons` is an array of applicable codes from `none`, `low_confidence`, `hint_disagreement`, `evidence_rejected`, `no_verified_candidates`.
- `candidates` keeps verified candidates in rank order with unique IDs and evidence restored to the original ticket span. Rendering an article requires its verified candidate. Only an explicit `none` with no proposed candidates can render directly with an empty list.

## JudgeOutcome

Omit `trail.judge` unless a check was attempted. A disabled or bypassed judge has no verdict and does not count as unavailable.

- `verdicts` is an ordered, nonempty prefix of the verified list, one `{ articleId, outcome, reason }` per attempted candidate. The outcome is `accepted`, `rejected` or `unavailable`. Supply a nonblank explanation or sanitized failure reason.
- `accepted` is the accepted ID or null. Stop at the first acceptance. Without acceptance every verified candidate has a verdict.
- `unavailable` is true exactly when any verdict is unavailable, including when a later candidate succeeds. An unavailable check cannot supply a rejection.

## TicketResult

Every result has a nonblank `ticketId`, `status`, nonblank `summary`, `flags` and `trail`. [06](06-render-and-output.md) defines rendering. Omit inapplicable fields.

| Status | Additional fields |
| --- | --- |
| `matched` | `decidedBy`, article fields, optional `action` for an operational note |
| `needs_child_error` | `decidedBy`, article fields and required `action`. Required exactly when the ticket is a pure wrapper or the selected article is child-diagnostic ([06](06-render-and-output.md)); `matched` is invalid then |
| `no_match` | `decidedBy`, required `action`, optional `nearest` |
| `deferred` | Required `action` explaining how to continue, no decider or selected article |
| `failed` | Required `error` and `action` |

- `deferred` is a runtime status only. Keep the primary trail and omit `error`, `nearest` and article fields. Only a selected plan ending before tier 3 can defer.
- `decidedBy` is `rule`, `classifier`, `matcher` or `matcher+judge`. It must agree with the trail. A `no_match` comes only from the last two.
- Article fields are the selected `articleId`, `articleTitle` and `resolutionSteps` from the same loaded article. Rule selections also require `ruleId` and `evidence`. Matcher selections, including judge changes, require the final candidate’s `evidence` and `reasoning`. Evidence must be a nonblank substring of `rawText`. Rule selections copy `reasoning` and `matchedConditions` from `trail.rules.explanation` without changes. Each condition has a nonblank `condition` and an optional literal `evidence` string. Every quoted condition must occur in the input. Built-in rules always supply both explanation fields. Older reports without the explanation remain readable. Classifier selections omit evidence and report the winning probability in a deterministic explanation.
- `action` and `error` are nonblank strings when present. `nearest` is `{ articleId, articleTitle, rejectedBecause }` from the first explicit rejection, with no steps.
- `flags` contains booleans `lowConfidence` per [05](05-matcher-verify-judge.md) and `kbFromSnapshot` per [02](02-load-and-parse.md).
- `trail` holds the available primary outcomes as `rules`, `classifier`, `matcher`, `verify`, `judge`. Preserve completed stages on failure. A failure before processing has an empty trail. After repair, keep the latest structurally valid matcher response and its corresponding verification together. Count all attempts in the measurements. Keep audit work separate.

## Files

- [06](06-render-and-output.md) owns the results file and separate usage and audit records. `summary.duplicateIds` is an array of `{ ticketId, positions }` with one-based integer positions.
- [08](08-evaluation.md) owns label and threshold files. `expected_article_ids` is empty exactly for `no_match`. Threshold overrides are specific to stage, provider and model.

## Required tests

- Validate the 34 input tickets, 27 articles, 34 reviewed labels and threshold defaults. For every variant test valid records and missing required fields.
- Reject blank inputs, empty or duplicate article sets, reserved IDs, blank steps, impossible dates and trailing date junk.
- Reject decisions with the wrong primary hit or classifier vote, unknown matcher IDs, an article answer without its first candidate, and direct article rendering without verified evidence.
- Test actual acceptance, explicit rejection, unavailability and contradictory judge fields. Reject duplicate verdicts for one candidate and verdicts after acceptance.
- Validate deferred rows with a classifier hint or no rule hit. Reject a deferral carrying a fix, decider or nearest article.
- Validate a coherent KB-009 wrapper result. Reject mismatched article, title, steps or trail, and any abstention carrying selected article fields. Verify that late failures retain the trail.
