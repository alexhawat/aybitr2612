# 04 Classifier (tier 2)

A decision model answers one typed question about the ticket. It returns a choice and, on some providers, a probability for every option. It writes no prose.

It handles tickets that are clear to a reader but not catchable by a literal pattern.

## Providers

Mastra's `Classifier` takes a decision model, created with a provider's `decisionModel()` factory. It does not take a chat model.

| Provider | Model | Choice probabilities | Role |
| --- | --- | --- | --- |
| OpenAI | `gpt-6-luna` | Yes | May decide |
| TypeSafe | `jev-1.16.0` | Yes | May decide |
| Anthropic | `claude-haiku-4-5-20251001` | No | Hints only |

- Provider selection is in [07](07-cli-and-config.md).
- `--tier2 off` skips the tier; the outcome is `skipped`.
- Jev limits: up to 255 options per choice, 64k tokens per request. 28 options and a 25 KB knowledge base fit.

## Call

One `classifier.decide({ state, questions })` per ticket, inside a normal workflow step.

### State

The parsed ticket fields a reader would use, and nothing else. `description` matters: INC-61993 has no error message and is matched on its description alone. `category` is sent only when it is informative; the default best guess is sent as null so it cannot mislead.

```json
{
  "title": "PROD - Daily Load",
  "jobName": "Daily Load",
  "environment": "prod",
  "durationSeconds": 9211,
  "targetChain": ["..."],
  "innermostError": "...",
  "description": null,
  "category": null,
  "emptyError": false,
  "wrapperOnly": false,
  "truncated": false
}
```

### Question

One `choice` question named `article`.

- **Instructions:** "Which knowledge base article explains this pipeline failure?"
- **Options:** one per fetched article, keyed by article ID. The description is an object with the article's `title`, `symptoms` and `root_cause`.
- **Escape option:** `none`, described as "No listed article explains this failure, or the ticket does not contain enough information to tell."
- Options are built at run time from the fetched articles.

## Decision policy

Thresholds `classifier.minProbability` and `classifier.minGap` are stored per provider in `eval/thresholds.json`.

The classifier **decides** only when all of these hold:

- The provider returns probabilities.
- The top option is an article, not `none`.
- Its probability is at least `minProbability`.
- The gap to the second option is at least `minGap`.
- No rule hint points at a different article.

Otherwise the outcome is `hint`, carrying the top three options.

- The classifier never decides "none". A `none` answer goes to the matcher.
- On Anthropic the outcome is always `hint`, with null probabilities.
- A failed, refused or invalid call yields `error`; the ticket goes to the matcher with no hints. The SDK's default of two retries applies.

## User reports: KB-026 as the test case

Some tickets are user reports with no error message. INC-61993 (KB-026) is the sample: the yard volume in the data warehouse is lower than the terminal reports. No rule covers it, because the signal is the meaning of free text; see [03](03-rules.md).

The classifier state includes the title and description for this reason. What it must get right is the direction and scope, not the words:

| Report says | Expected |
| --- | --- |
| Volume or occupancy (TEU) lower than the terminal's, across yard blocks | KB-026 |
| Volume higher than the terminal's | Not KB-026 |
| Wrong in one yard block or one container size only | Not KB-026 |

These three cases are in the held-out set. In the per-article form below, KB-026's question can ask the direction outright.

## Experiment: one yes/no question per article

Not part of the design until measured. See [08](08-evaluation.md).

- Ask one `boolean` question per article in the same call: "Is the failure in this ticket caused by the root cause this article describes?"
- "None" is then the case where no article scores high, not a competing option.
- Compare against the single choice question on the held-out set. Adopt only if it is better.

## Required tests

All with the AI SDK's mock decision model; no network.

- Top article above both thresholds: `decided`.
- Top option `none` with high probability: `hint`.
- Top article above `minProbability` but gap too small: `hint`.
- Probabilities absent: `hint`.
- A rule hint for a different article blocks a decision.
- A thrown provider error yields `error` and does not fail the ticket.
- The question builder produces one option per article plus `none`.
