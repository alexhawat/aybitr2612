# Design v2: decision-model first

Revised design for the ticket resolver. It replaces the three-tier plan in `docs/PROJECT_OVERVIEW.md` (pull request 1). Load, parse and render are unchanged from that plan; the tiers in between are redesigned.

Status: design only. Nothing here has been run. The 34 sample tickets are not in the repository, so no claim about a specific ticket has been checked.

## What changed and why

| Area | Previous plan | This design |
| --- | --- | --- |
| Decision model | Optional Jev tier, off by default | Always on; runs on OpenAI, Anthropic or Jev |
| Question asked | One forced choice over 27 articles plus `none` | One yes/no question per article, plus two cross-checks, in one call |
| "No known article" | A competing option | The outcome when no article scores high |
| Judge | Separate LLM agent | The per-article yes/no answer is the judge |
| Rules | 16 patterns fitted to the samples | 7 hard error codes only |
| LLM matcher | Every ticket the rules miss | Only tickets the decision model leaves open |
| Statuses | 3 | 4: adds `needs_review` |

Reasons:

- **A forced choice must sum to 1.** A ticket with no article still has to put its probability somewhere, and look-alike articles (KB-005 and KB-006, KB-014 and KB-015) split the vote. Independent yes/no questions have neither problem.
- **The decision model runs for the reviewers.** `Classifier` takes a decision model, and the OpenAI and Anthropic providers both expose one. The tier no longer depends on a TypeSafe key.
- **Rules fitted to 34 tickets do not generalise.** Only patterns that are literal error codes are kept.

## Flow

```
load -> parse -> rules (7 hard codes) --------------------------> render
                   |
                   v
                 decide: one decision-model call per ticket
                   |
                   v
                 policy (code)
                   |-- one clear article, checks agree ---------> render
                   |-- everything else --> matcher (LLM) -> reconcile -> render
```

Expected model calls per ticket: zero (rule), one (decision model), or two (decision model plus matcher).

## Steps

### 1. Load and parse (code)

As in the previous plan, with one change: a ticket that fails validation gets a `needs_review` result with the parse error. It does not stop the batch.

The parsed ticket is the **state** for every later step:

```json
{
  "environment": "prod",
  "jobName": "Daily Load",
  "durationSeconds": 9211,
  "targetChain": ["Raw Vault Load Frequent", "create_table", "check_job_status"],
  "innermostError": "FUNCTION ERROR: Input text cannot be formatted to date ...",
  "flags": { "emptyError": false, "truncated": false }
}
```

### 2. Rules (code, decides)

Seven rules, each a literal error code or message that names one article:

| Pattern | Article |
| --- | --- |
| `Sql error number: 40197` | KB-003 |
| `Sql error number: 2812` and `Could not find stored procedure` | KB-007 |
| `Sql error number: 229` and `EXECUTE permission was denied` | KB-008 |
| `SQL1109N` | KB-020 |
| `Folder already exists at path` | KB-001 |
| `cannot be formatted to date` | KB-011 |
| `timeout after '7200' seconds` | KB-018 |

- A rule decides only when it is the single rule that fires and its article exists in the fetched set with the recorded `last_updated`.
- Otherwise the hit is passed on as a hint.
- The patterns come from the previous plan and must be re-checked against the tickets before use.
- Rules also give a partial result when no API key is set.

### 3. Decide (decision model, one call)

One `Classifier.decide()` call per ticket. The state is the parsed ticket. The questions are built at run time from the fetched articles, so a new article needs no code change.

**Per-article questions (27 today).** One boolean question per article:

```ts
questions[`explains_${article.id}`] = {
  type: 'boolean',
  instructions: 'Is the failure in this ticket caused by the root cause this article describes?',
  criteria: {
    true: { title: article.title, symptoms: article.symptoms, rootCause: article.root_cause },
    false: 'The ticket shows a different cause, or too little information to tell.',
  },
}
```

**Cross-check 1: `component`.** A choice question: which component reported the error.

| Option | Meaning |
| --- | --- |
| `source_system` | The terminal's source system, database or API |
| `integration_runtime` | The self-hosted runtime or its drivers |
| `query_engine` | The lake query engine or its catalog |
| `target_database` | The cloud SQL database, including staging and data mart loads |
| `transform` | The external transform job |
| `central_upload` | The upload to Central, including validation |
| `orchestration_only` | Only a wrapper message; no component error is visible |
| `other` | None of the above |

**Cross-check 2: `noRootCause`.** A boolean question: does the error text only point to another run or activity, without stating an underlying cause.

Design rules applied, taken from the Mastra and TypeSafe guidance: one judgment per question, exclusive options, an escape option on every open list, and ticket fields in the state, not in the instructions.

Size: the whole knowledge base is about 25 KB, well inside Jev's default limit of 64k tokens per request. If the knowledge base grows past roughly 150 articles, the article questions are split across several calls.

Implementation note: questions built at run time must be passed to `decide()` per call, inside a normal workflow step. Mastra's `.classifier()` step requires questions fixed in the constructor.

### 4. Policy (code)

Two thresholds, `high` and `low`, stored per provider. The starting values of 0.85 and 0.30 are placeholders until the evaluation sets them.

A ticket is **matched by the decision model** only when all of these hold:

- Exactly one article scores at or above `high`.
- Every other article scores at or below `low`.
- `component` agrees with that article's category. The mapping is by category prefix (for example "Database", "Data mart", "Staging" and "Deployment" map to `target_database`); an unknown prefix skips this check.
- `noRootCause` is consistent: it may be true only if the article carries the `wrapper-error` tag.
- No rule hint points at a different article.

Every other ticket goes to the matcher, including:

- No article above `low` (a likely "no known article").
- Two or more articles above `low` (ambiguous).
- A cross-check that disagrees.
- A failed or refused decision call.

The cross-checks stand in for quoted evidence, which a decision model cannot give: a match must be consistent across independent answers.

### 5. Matcher (LLM, open tickets only)

One Mastra agent on an Anthropic or OpenAI chat model. It receives the parsed ticket, all articles, and the decision model's scores as hints. It returns a validated object:

```json
{
  "articleId": "KB-006",
  "evidence": "Violation of PRIMARY KEY constraint",
  "reasoning": "Sink-side failure; the duplicate is a readable business key, not a hash.",
  "summary": "Duplicate business key when copying from the lake to staging."
}
```

- `articleId` is an enum of the fetched IDs plus `none`.
- `evidence` must be a substring of the ticket after whitespace and quote normalisation. If not, the answer is rejected.
- `summary` is what the result shows for tickets with no article.

### 6. Reconcile (code)

There is no separate judge. The decision model's score for the matcher's article is the second opinion.

| Matcher says | Decision model score for that article | Result |
| --- | --- | --- |
| Article X, evidence verified | Above `low` | `matched` |
| Article X | At or below `low` | `needs_review`, both views listed |
| `none` | No article at or above `high` | `no_known_article` |
| `none` | One article at or above `high` | `needs_review` |
| Evidence rejected or call failed | Any | `needs_review` |

### 7. Render (code)

Resolution steps are copied from the article. Every result records who decided it and the scores behind it.

| Status | Meaning |
| --- | --- |
| `matched` | One article; its steps are the proposed resolution |
| `needs_child_error` | Matched an article tagged `wrapper-error` (KB-009, KB-010, KB-016): the diagnosis is incomplete until the child run is read |
| `no_known_article` | Both models agree nothing fits; escalate, candidate for a new article |
| `needs_review` | The models disagree or a step failed; candidates are listed |

```json
{
  "ticketId": "INC-00000",
  "status": "matched",
  "articleId": "KB-014",
  "decidedBy": "decision-model",
  "scores": { "KB-014": 0.94, "KB-015": 0.08 },
  "checks": { "component": "target_database", "noRootCause": false },
  "resolutionSteps": ["(copied from KB-014)"]
}
```

## Providers

One setting, `DECISION_PROVIDER`, chosen automatically from whichever key is present.

| Provider | Model | Notes |
| --- | --- | --- |
| OpenAI | `gpt-6-luna` | Native decision API; returns probabilities. Default for reviewers |
| TypeSafe | `jev-1.16.0` | Pinned long-term support release, for repeatable runs |
| Anthropic | `claude-haiku-4-5-20251001` | Yes/no estimates are prompted and not calibrated; uses stricter thresholds, so more tickets reach the matcher |

Thresholds are per provider and are not transferable. The matcher model is set separately with `MATCHER_MODEL`.

## Evaluation

- **Labels.** All 34 tickets, each with a one-line rationale, especially the "no article" ones.
- **Held-out set.** Two reworded synthetic tickets per article, plus about ten near-miss tickets with no article. Thresholds are tuned on the 34 and reported on the held-out set.
- **Metrics.** Exact match, false-match rate (the costly error), recall on "no article", share decided at each step, cost and latency.
- **Comparisons for the design document.**
  - Per-article yes/no questions against one forced choice.
  - With and without the cross-checks.
  - The three providers.
- **`--audit` mode.** Runs the matcher on every ticket and reports disagreements with rules and the decision model.
- **Unit tests.** The policy and reconcile tables are tested with the AI SDK's mock decision model, with no network.

## Failure handling

- Decision call fails, is refused or returns an invalid answer: the ticket goes to the matcher.
- Matcher fails: `needs_review`.
- Knowledge base endpoint down: fall back to `data/kb-articles.json` and say so in the output.
- No API key: rules only; everything else is `needs_review`.
- Tickets run with bounded concurrency and the SDK's default retries.

## Open questions to settle before coding

- Accuracy is unmeasured. Whether 27 yes/no questions beat one choice on these tickets is for the evaluation to show.
- Whether a decision call has a limit on the number of questions. The provider docs state token limits only.
- Whether Jev charges for the state once per request or once per question.
- Whether the reviewers' OpenAI key has access to the decision model. If not, the Anthropic path is the fallback.
- The seven rule patterns and all ticket labels, against the real tickets.
