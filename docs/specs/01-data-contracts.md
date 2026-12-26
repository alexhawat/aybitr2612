# 01 Data contracts

Every object that crosses a step boundary. Each has a Zod schema in `src/lib/schemas.ts`.

## RawTicket (input)

Confirmed against `data/tickets.json` (34 tickets).

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ticket_info` | string | Yes | The whole ticket as free text; see [02](02-load-and-parse.md) |

- The input file is a JSON array of these objects.
- There is no ID field. The ID is on the first line of the text, as `Ticket INC-29772`.
- Unknown extra fields are kept and ignored. An `id` field, if present, is used only when the text has none.

## Article (knowledge base)

Confirmed against `data/kb-articles.json` (27 articles, all with the same fields).

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `KB-001` to `KB-027` |
| `title` | string | |
| `category` | string | For example `Database / capacity` |
| `last_updated` | string | ISO date |
| `symptoms` | string | |
| `error_signatures` | string[] | Descriptive labels, not literal error text; may be empty |
| `root_cause` | string | |
| `resolution_steps` | string[] | Copied into results unchanged |
| `tags` | string[] | `wrapper-error`, with an `Orchestration` category, drives the `needs_child_error` status |

## ParsedTicket

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | From the first line of the text |
| `title` | string or null | Second line, for example `PROD - Daily Load` |
| `environment` | string or null | For example `prod`, `test` |
| `jobName` | string or null | |
| `start`, `end` | string or null | ISO timestamps when present |
| `durationSeconds` | number or null | |
| `category` | string or null | The category line as written |
| `categoryArea` | string or null | The part before ` > `, for example `Source system` |
| `categoryRule` | string or null | The ticket system's own rule name, for example `ir_offline` |
| `description` | string or null | Free-text description when the ticket has one |
| `targetChain` | string[] | Step names from the wrapper prefixes, outermost first |
| `innermostError` | string | Message text after the wrappers are removed; may be empty |
| `rawText` | string | The original `ticket_info`, used by the evidence check |
| `flags.emptyError` | boolean | `innermostError` is empty |
| `flags.wrapperOnly` | boolean | The message is only a wrapper with no underlying error |
| `flags.truncated` | boolean | The message appears cut off |
| `flags.hasDescription` | boolean | |
| `flags.defaultCategory` | boolean | The category is absent or the default best guess |

## RuleOutcome

| Field | Type | Notes |
| --- | --- | --- |
| `kind` | `decided`, `hint` or `none` | |
| `articleId` | string | Present when `decided` |
| `ruleId` | string | Present when `decided` |
| `evidence` | string | The matched text, present when `decided` |
| `hints` | `{ ruleId, articleId, reason }[]` | Present when `hint`; `reason` is `article_changed`, `article_missing`, `conflict`, `category_mismatch` or `rules_disabled` |

## ClassifierOutcome

| Field | Type | Notes |
| --- | --- | --- |
| `kind` | `decided`, `hint`, `skipped` or `error` | |
| `articleId` | string | Present when `decided` |
| `top` | `{ articleId, probability }[]` | Up to three, highest first; `probability` is null when the provider returns none |
| `provider`, `modelId` | string | |
| `reason` | string | Why it did not decide, or why it was skipped |

## MatcherOutput

| Field | Type | Notes |
| --- | --- | --- |
| `answer` | article ID or `none` | Enum built from the fetched article IDs |
| `confidence` | number 0 to 1 | Self-reported; a routing signal only |
| `candidates` | `{ articleId, evidence, reasoning }[]` | One to three, best first; required even when `answer` is `none`, unless nothing is remotely relevant |
| `summary` | string | One sentence on what failed, in plain words |

- When `answer` is an article, it must be the first candidate.

## VerifyOutcome

| Field | Type | Notes |
| --- | --- | --- |
| `route` | `render` or `judge` | |
| `reasons` | string[] | Any of `none`, `low_confidence`, `hint_disagreement`, `evidence_rejected` |
| `candidates` | as in MatcherOutput | Candidates whose evidence passed the check |

## JudgeOutcome

| Field | Type | Notes |
| --- | --- | --- |
| `verdicts` | `{ articleId, explains, reason }[]` | One per candidate checked, in order |
| `accepted` | article ID or null | The first candidate the judge accepted |
| `unavailable` | boolean | A judge call failed, so a candidate could not be confirmed |

## TicketResult (output)

| Field | Type | Present | Notes |
| --- | --- | --- | --- |
| `ticketId` | string | Always | |
| `status` | `matched`, `needs_child_error`, `no_match` or `failed` | Always | The first three are the names used in `eval/expected.json`; see [06](06-render-and-output.md) |
| `summary` | string | Always | What failed, in one sentence |
| `articleId`, `articleTitle` | string | Matched statuses | |
| `resolutionSteps` | string[] | Matched statuses | Copied from the article |
| `decidedBy` | `rule`, `classifier`, `matcher` or `matcher+judge` | Unless `failed` | |
| `ruleId` | string | Rule decisions | |
| `evidence` | string | When available | Literal text from the ticket |
| `reasoning` | string | Matcher decisions | |
| `action` | string | `no_match`, `needs_child_error`, `failed` | What the engineer should do next |
| `nearest` | `{ articleId, articleTitle, rejectedBecause }` | `no_match`, when there is one | The closest article and why it was rejected |
| `flags.lowConfidence` | boolean | Always | Matcher and judge disagreed, or the judge was unavailable |
| `flags.kbFromSnapshot` | boolean | Always | Articles came from the snapshot |
| `trail` | object | Always | `RuleOutcome`, `ClassifierOutcome`, `VerifyOutcome`, `JudgeOutcome` as far as the ticket got |
| `error` | string | `failed` | |

## Files

| Contract | Schema | Notes |
| --- | --- | --- |
| Results file | `RunOutputSchema` | Layout in [06](06-render-and-output.md) |
| `eval/expected.json` | `ExpectedLabelsSchema` | `expected_article_ids` is empty exactly when the status is `no_match` |
| `eval/thresholds.json` | `ThresholdsFileSchema` | A default set, with optional overrides per provider |

The matcher's schema is built at run time by `makeMatcherOutputSchema(articleIds)`, so the model can only name fetched articles.

## Required tests

- Each schema accepts a valid example and rejects one with a missing required field.
- The article schema accepts all 27 articles in the snapshot.
- A `MatcherOutput` whose `answer` is not the first candidate is rejected.
- The 34 sample tickets, the 34 expected labels and the thresholds file validate.

These tests are in `tests/schemas.test.ts`.
