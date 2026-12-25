# 01 Data contracts

Every object that crosses a step boundary. Each has a Zod schema in `src/lib/schemas.ts`.

## RawTicket (input)

Provisional: the exact shape must be confirmed against the sample tickets file.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | Yes | For example `INC-29772` |
| `ticket_info` | string | Yes | Free text: job name, environment, timings, category, error message |

- The input file is a JSON array of these objects.
- Unknown extra fields are kept and ignored.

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
| `tags` | string[] | `wrapper-error` drives the `needs_child_error` status |

## ParsedTicket

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | |
| `environment` | string or null | For example `prod`, `test` |
| `jobName` | string or null | |
| `start`, `end` | string or null | ISO timestamps when present |
| `durationSeconds` | number or null | |
| `category` | string or null | Weak hint only |
| `description` | string or null | Free-text description when the ticket has one |
| `targetChain` | string[] | Names from the "Operation on target X failed" prefixes, outermost first |
| `innermostError` | string | Text after the last wrapper prefix; may be empty |
| `rawText` | string | The original `ticket_info`, used by the evidence check |
| `flags.emptyError` | boolean | `innermostError` is empty |
| `flags.truncated` | boolean | The message appears cut off |
| `flags.hasDescription` | boolean | |

## RuleOutcome

| Field | Type | Notes |
| --- | --- | --- |
| `kind` | `decided`, `hint` or `none` | |
| `articleId` | string | Present when `decided` |
| `ruleId` | string | Present when `decided` |
| `evidence` | string | The matched text, present when `decided` |
| `hints` | `{ ruleId, articleId, reason }[]` | Present when `hint`; `reason` says why the rule did not decide |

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

## TicketResult (output)

| Field | Type | Present | Notes |
| --- | --- | --- | --- |
| `ticketId` | string | Always | |
| `status` | `matched`, `needs_child_error`, `no_known_article` or `failed` | Always | See [06](06-render-and-output.md) |
| `summary` | string | Always | What failed, in one sentence |
| `articleId`, `articleTitle` | string | Matched statuses | |
| `resolutionSteps` | string[] | Matched statuses | Copied from the article |
| `decidedBy` | `rule`, `classifier`, `matcher` or `matcher+judge` | Unless `failed` | |
| `ruleId` | string | Rule decisions | |
| `evidence` | string | When available | Literal text from the ticket |
| `reasoning` | string | Matcher decisions | |
| `action` | string | `no_known_article`, `needs_child_error`, `failed` | What the engineer should do next |
| `flags.lowConfidence` | boolean | Always | Matcher and judge disagreed, or the judge was unavailable |
| `flags.kbFromSnapshot` | boolean | Always | Articles came from the snapshot |
| `trail` | object | Always | `RuleOutcome`, `ClassifierOutcome`, `VerifyOutcome`, `JudgeOutcome` as far as the ticket got |
| `error` | string | `failed` | |

## Required tests

- Each schema accepts a valid example and rejects one with a missing required field.
- The article schema accepts all 27 articles in the snapshot.
- A `MatcherOutput` whose `answer` is not the first candidate is rejected.
