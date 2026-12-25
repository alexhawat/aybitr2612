# Project overview

Working notes for the AYBI Senior AI Engineer take-home. This is the plan, not the final design document; `DESIGN.md` will be written from it once the code exists.

## The project in 10 points

1. **The problem.** AYBI's nightly data pipelines fail. Each failure creates a ticket with the job name, environment, timings and a raw error message.
2. **Today's process.** An engineer reads the ticket, searches the knowledge base for how it was fixed before, and works out the resolution by hand.
3. **The goal.** Automate that: understand a ticket, then propose a resolution based on the known articles.
4. **The inputs.** 34 sample tickets (one free-text `ticket_info` string each) and 27 knowledge base articles from an open REST endpoint. A snapshot of the articles is in `data/kb-articles.json`.
5. **The framework.** It must be built with Mastra, using Anthropic or OpenAI models so the reviewers can run it.
6. **It must run.** The reviewers run the submission themselves. A project they cannot run is not considered.
7. **It must take new tickets.** They may test with other tickets in the same format, so pointing it at a new file has to be one command.
8. **The real test is judgment.** Some tickets have no matching article, some have no error text, and several look alike but need different fixes. Saying "no known article" is a correct answer.
9. **The design document counts as much as the code.** A few pages on how it works, the decisions made, the alternatives considered and why.
10. **The follow-up is a conversation.** Every choice should be one I can explain and defend.

## What to build

- A Mastra **workflow** that takes a tickets file and returns one result per ticket.
- A deterministic **rule engine** that resolves the certain cases with no model call.
- An optional **Jev classifier** tier, off by default.
- Two small **agents** used as steps: a matcher and a judge.
- Plain TypeScript functions for parsing and verification, with unit tests.
- A **command-line entry point**: `npm run resolve -- path/to/tickets.json`.
- An **evaluation script** that scores the workflow against hand labels for the 34 tickets.
- **Tracing** stored locally, viewable in Mastra Studio.
- `README.md` (setup in a few lines), `.env.example`, and `DESIGN.md`.

Out of scope: executing fixes automatically, a web interface, a vector database, a hosted deployment.

## Design in one paragraph

A fixed workflow with three tiers of increasing cost. Tier 1 is code: exact rules that decide the certain cases. Tier 2 is an optional decision model (Jev) that decides the clear-but-not-literal cases. Tier 3 is an LLM matcher, checked by code and, when uncertain, by an LLM judge. A ticket stops at the first tier that can decide it. Anything nobody can match is escalated as "no known article".

![Three-tier ticket resolution workflow](workflow.svg)

The same flow as text:

```
load -> parse -> tier 1: rules ----------------------------> render
                    |
                    v
                 tier 2: Jev (optional) -------------------> render
                    |
                    v
                 tier 3: matcher agent -> verify -> judge --> render
                                                        \--> escalate
```

## Why a workflow and not a free agent

Every ticket follows the same path, so the order of steps is known in advance. A fixed workflow is cheaper, repeatable and testable step by step. A free agent that decides when to search adds unpredictability that 27 articles do not justify. Models are used only where code cannot decide.

## The workflow, step by step

### 1. Load (code)

Reads the tickets file and fetches the articles from the endpoint, falling back to `data/kb-articles.json` if the endpoint is down. Validates both with Zod so a malformed ticket fails loudly instead of producing a silent wrong answer.

- Input: a path such as `data/tickets.json`.
- Output: a list of raw tickets and a list of 27 articles.

### 2. Parse (code)

Turns the free-text string into fields. The key move is extracting the **innermost error**: tickets start with a long chain of "Operation on target X failed:" prefixes that describe where the pipeline was, not what went wrong.

Example, INC-29772:

```json
{
  "id": "INC-29772",
  "environment": "prod",
  "jobName": "Daily Load",
  "durationSeconds": 9211,
  "category": null,
  "targetChain": ["Raw Vault Load Frequent", "TOS Load <ENTITY> Incremental", "create_table", "check_job_status", "Fail1"],
  "innermostError": "FUNCTION ERROR: Input text cannot be formatted to date Details Invalid format: \"04-OCT-26\" is malformed at \"-OCT-26\"",
  "flags": { "emptyError": false, "truncated": false, "hasDescription": false }
}
```

Example, INC-52445: the message ends after the last "failed:", so `innermostError` is empty and `flags.emptyError` is true. `durationSeconds` is 601605, which is just under seven days. Those two facts are the whole signal.

Fields that may be missing (start, end, duration, category, job name) are parsed as optional. The `Category` line is kept but treated as a weak hint: most values are "Other > Other (rule: default, best guess)".

### 3. Tier 1: rule engine (code, decides)

Exact-pattern rules that map a ticket straight to an article. When exactly one rule fires, the ticket skips every model and goes to render.

Why hand-written rules: the articles' own `error_signatures` are mostly descriptive labels, not error text. KB-001's signatures are "staging folder exists" and "create table step fails", while the tickets say `Folder already exists at path`. Signatures cannot be matched mechanically, so the rules are written against real error strings.

First-pass rule set:

| Rule | Pattern in the ticket | Article | Sample tickets |
| --- | --- | --- | --- |
| R01 | `Sql error number: 40197` | KB-003 | INC-95319, INC-86748 |
| R02 | `Sql error number: 2812` and `Could not find stored procedure` | KB-007 | INC-41544 |
| R03 | `Sql error number: 229` and `EXECUTE permission was denied` | KB-008 | INC-14914 |
| R04 | `SQL1109N` | KB-020 | INC-80239 |
| R05 | `Folder already exists at path` | KB-001 | INC-19494, INC-22337, INC-86414 |
| R06 | `Flight SQL` and `Deadline Exceeded` | KB-002 | INC-86387, INC-66838 |
| R07 | `502` and `BadGateway` | KB-022 | INC-61750 |
| R08 | `timeout after '7200' seconds` | KB-018 | INC-82226 |
| R09 | `cannot be formatted to date` | KB-011 | INC-29772, INC-17602 |
| R10 | Whole message is `InternalServerError executing request` | KB-025 | INC-64810 |
| R11 | `NULL values in column` under `Validation failed` | KB-012 | INC-17747 |
| R12 | `Transform job execution failed` | KB-010 | INC-26226 |
| R13 | `see the Central MW child pipeline run` | KB-016 | INC-38140 |
| R14 | `Inner activity name: Switch` with no further error | KB-009 | INC-76510, INC-39260, INC-92238 |
| R15 | `PK_dm_` | KB-005 | INC-92657, INC-16499 |
| R16 | Empty error, duration at least 6.9 days, last step `Copy data to Raw layer` | KB-024 | INC-52445 |

Checked by script against the 34 sample tickets: 24 are decided by exactly one rule, 10 match no rule, and none match two. Whether each of those 24 points at the right article still depends on the first-pass mapping.

What makes a rule safe to trust:

- **Exact patterns with guards.** `2627` alone is not a rule: it appears in a staging duplicate (KB-006) and in INC-85642, which has no article.
- **Exactly one rule must fire.** Zero hits, or two rules pointing at different articles, send the ticket down to the next tier.
- **Rules never say "none".** An unknown error always goes on to a model.
- **Zero false positives on the labelled set.** A test runs every rule against all 34 labels and fails on any wrong hit.
- **Tied to the article version.** Each rule records its article ID and that article's `last_updated`. If the live article is missing or newer, the rule stops deciding and becomes a hint for the next tier.

Rules live in one data file (`src/lib/rules.ts`), so adding a failure type is one entry plus one test case.

### 4. Tier 2: Jev classifier (decision model, optional)

Jev is TypeSafe AI's decision model. It answers typed questions about a text and returns structured values only: a choice with probabilities, a score, or a yes/no probability. It writes no prose. Mastra supports it through its `Classifier` primitive and a `.classifier()` workflow step.

Where it goes: between the rules and the LLM. It handles tickets that are clear to a reader but not catchable by a literal pattern.

- **Question asked:** "Which article explains this failure?" as a choice over the fetched article IDs plus `none`.
- **It decides only when** the top choice is an article, its probability is above a threshold, and the gap to the second choice is wide. Both numbers are tuned on the labelled set.
- **It never decides "none".** A `none` answer, or a low-confidence one, passes the ticket to tier 3 with Jev's top candidates attached as hints.
- **Second use:** the judge's question in step 7 ("does this article's root cause explain this ticket?") is a yes/no decision, so Jev can serve as the judge when enabled.

Example, INC-16328: the error is "Cannot connect to SQL Database ... Server provided routing information, but timeout already expired". No rule is safe here, because connection errors can also mean KB-015 (on-premises source unreachable). A classifier that returns KB-014 with high probability and KB-015 far behind can decide it without an LLM call.

Why it is off by default:

- The brief asks for Anthropic or OpenAI models so the reviewers can run the project. Jev is a hosted model with waitlisted access, and they may not have a key.
- It returns no reasoning or quoted evidence, so the substring check in step 6 does not apply. Its decisions rest on a probability threshold alone.

How it is switched: the tier runs only when `TYPESAFE_API_KEY` is set and `--tier2 jev` is passed. Without them the workflow goes from tier 1 straight to tier 3 and behaves identically for the reviewers.

Value for the submission: it shows a three-speed design (code, fast decision model, LLM) and gives a measured comparison for the design document: accuracy, latency and cost with and without the tier.

### 5. Tier 3: matcher agent (LLM, structured output)

A Mastra agent on Claude or OpenAI receives the parsed ticket, any hints from earlier tiers, and all 27 articles. It returns a Zod-validated object:

```json
{
  "articleId": "KB-006",
  "confidence": 0.86,
  "evidence": "Violation of PRIMARY KEY constraint 'PK_<SCHEMA>_<ENTITY>'",
  "reasoning": "Sink-side failure copying lake to DWH; the duplicate is a readable business key (terminal, business key), not a hash."
}
```

`articleId` is an enum built at runtime from the fetched article IDs plus `"none"`. The model cannot return an article that does not exist. With this few articles, everything fits in one prompt, so there is no retrieval step to miss the right one.

This is where near-identical tickets are separated. Three primary-key violations, three outcomes:

| Ticket | What the error says | Result | Decided by |
| --- | --- | --- | --- |
| INC-92657 | `dm.<ENTITY> FACT`, duplicate value is a hash | KB-005 | Rule R15 |
| INC-57931 | Lake-to-DWH copy, duplicate value is `(<TERMINAL>, <BUSINESS_KEY>)`, message truncated | KB-006 | Matcher |
| INC-85642 | `adm.Watermark`, duplicate is a pipeline name and timestamp | none | Matcher and judge |

### 6. Verify (code)

Checks the matcher's answer before anyone trusts it:

- `articleId` exists in the fetched set, or is `"none"`.
- `evidence` is a literal substring of the ticket. If the model quotes something the ticket does not say, the result is rejected.
- If an earlier tier left a hint and the matcher chose a different article, the ticket is marked as a disagreement.
- Confidence below a threshold marks the ticket as uncertain.

Clean results go to render. Disagreements, uncertain results and every `none` go to the judge.

### 7. Judge (LLM, uncertain cases only)

A second agent, preferably on the other provider, answers one narrow question: does this article's root cause explain this ticket? It verifies; it does not choose.

Example, INC-84115: the error says the self-hosted integration runtime is offline. A matcher could be tempted by KB-015 (cannot reach the on-premises source). The judge compares root causes: KB-015 is about a lost network path to the terminal, while here the runtime itself is down. It rejects the match and the ticket is escalated as "no known article".

Running the judge only on uncertain cases keeps the cost low: most tickets cost zero or one model call.

### 8. Render (code)

Builds the final result. The resolution steps are copied from the chosen article, so no model ever invents a fix. Every result records which tier decided it.

Matched by a rule:

```json
{
  "ticketId": "INC-95319",
  "status": "matched",
  "articleId": "KB-003",
  "articleTitle": "Target SQL database resource limit reached (error 40197 with code 1104 / 8645)",
  "decidedBy": "rule",
  "ruleId": "R01",
  "evidence": "Sql error number: 40197",
  "resolutionSteps": ["(copied from KB-003)"]
}
```

Escalated:

```json
{
  "ticketId": "INC-18108",
  "status": "no_known_article",
  "decidedBy": "matcher+judge",
  "summary": "Key vault secret is disabled or expired (expiry 2026-11-04).",
  "action": "Escalate to an engineer; candidate for a new knowledge base article."
}
```

A third status, `needs_child_error`, covers KB-009 and KB-016, whose own guidance is "open the child run and read the real error". The honest output there is the article plus a note that the diagnosis is incomplete.

Results are written to `out/results.json` with a readable summary table in the terminal, including how many tickets each tier decided.

## Trade-offs to defend

- **Rules are only certain for failures already seen.** They are hand-written, so each new failure type needs a new rule, and an unseen ticket could match a pattern for the wrong reason. Mitigations: narrow patterns, the one-rule requirement, the article-version check, and `--audit`.
- **`--audit` mode.** Runs the LLM matcher on tickets the rules or Jev already decided and reports every disagreement. This is how the "100% sure" claim is measured instead of assumed.
- **Jev adds a dependency the reviewers may not have.** Hence off by default, with identical behaviour without it.
- **No embeddings or vector store.** 27 articles fit in a prompt. Retrieval becomes worth adding at a few hundred articles; the rule engine and matcher interface would not change.

## Evaluation

- Hand-label all 34 tickets with the expected article or "none" (`evals/labels.json`).
- Score exact match overall and per tier, and separately score the no-article cases, since false matches are the costly error.
- Report cost and latency per tier, with and without tier 2.
- Use Mastra's evals to run the workflow against the labels, and an LLM judge only for the quality of explanations.
- Six articles (KB-013, 015, 019, 021, 023, 027) match none of the sample tickets. Write a few synthetic tickets for them, because the reviewers' own test tickets may hit them.

## Running, testing and deployment

**No deployment is needed.** The brief asks for code the reviewers can run, not a hosted service.

- **For the reviewers:** clone, `npm install`, copy `.env.example` to `.env` and add an Anthropic or OpenAI key, then `npm run resolve -- data/tickets.json`. Four steps, no accounts beyond the model provider.
- **For my own testing:** everything runs on a laptop. Needs Node 22 or later and one API key. With the rule engine, a full run of 34 tickets is roughly ten to twenty model calls.
- **Studio:** Mastra's local development server gives a browser view of the workflow, each run and its traces. Useful for debugging and for the follow-up conversation.
- **Traces:** stored in a local file database, so nothing leaves the machine.
- **If it ever had to be deployed:** Mastra can run as a server and documents managed runners and its own platform. In production this would be triggered by the ticketing system's webhook. One paragraph on that belongs in `DESIGN.md`; building it does not belong in the submission.

## To confirm before coding

- Exact Mastra signatures for `createWorkflow`, `.foreach()`, `.branch()`, `.classifier()`, `structuredOutput`, `runEvals` and observability storage, against the installed version.
- Whether Mastra's `Classifier` accepts a choice list built at runtime with 28 options, and whether it also accepts Anthropic or OpenAI models. If it does, tier 2 can run for the reviewers too.
- Jev access: TypeSafe's API is hosted and was waitlisted at launch.
- The ticket-to-article mapping and the rule table are a first pass. Each needs a careful read of the article before it is trusted.
