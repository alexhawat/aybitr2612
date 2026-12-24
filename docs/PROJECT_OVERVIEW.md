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
- Two small **agents** used as steps inside it: a matcher and a judge.
- Plain TypeScript functions for parsing, shortlisting and verification, with unit tests.
- A **command-line entry point**: `npm run resolve -- path/to/tickets.json`.
- An **evaluation script** that scores the workflow against hand labels for the 34 tickets.
- **Tracing** stored locally, viewable in Mastra Studio.
- `README.md` (setup in a few lines), `.env.example`, and `DESIGN.md`.

Out of scope: executing fixes automatically, a web interface, a vector database, a hosted deployment.

## Why a workflow and not a free agent

Every ticket follows the same path, so the order of steps is known in advance. A fixed workflow is cheaper, repeatable and testable step by step. A free agent that decides when to search adds unpredictability that 27 articles do not justify. The model is used only where code cannot decide.

## The workflow, step by step

```
load -> parse -> shortlist -> match (model) -> verify -> render
                                                  \-> judge (model) -> render or escalate
```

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

### 3. Shortlist (code)

Produces hints for the model. It does not decide.

- **Literal signatures.** Some article signatures appear verbatim in errors and are reliable: `40197`, `2812`, `229`, `SQL1109N`, `7200 seconds`, `cannot be formatted to date`, `InternalServerError`.
- **Structural rules.** Empty error plus a duration near seven days points to KB-024 (copy hangs until the platform timeout).

Example: INC-95319 contains "Sql error number: 40197", so the shortlist is `[KB-003]`.

Limit found in the data: many signatures are descriptive labels, not error text. KB-001's signatures are "staging folder exists" and "create table step fails", while the tickets say `Folder already exists at path`. So a signature miss means nothing, and the model always sees all 27 articles with the shortlist marked as a hint. With this few articles, everything fits in one prompt.

### 4. Match (model, structured output)

A Mastra agent receives the parsed ticket, the shortlist and all articles, and returns a Zod-validated object:

```json
{
  "articleId": "KB-006",
  "confidence": 0.86,
  "evidence": "Violation of PRIMARY KEY constraint 'PK_<SCHEMA>_<ENTITY>'",
  "reasoning": "Sink-side failure copying lake to DWH; the duplicate is a readable business key (terminal, business key), not a hash."
}
```

`articleId` is an enum built at runtime from the fetched article IDs plus `"none"`. The model cannot return an article that does not exist.

This is where near-identical tickets are separated. Three primary-key violations, three outcomes:

| Ticket | What the error says | Result |
| --- | --- | --- |
| INC-57931 | Lake-to-DWH copy, duplicate value is `(<TERMINAL>, <BUSINESS_KEY>)` | KB-006 |
| INC-92657 | `dm.<ENTITY> FACT`, duplicate value is a hash | KB-005 |
| INC-85642 | `adm.Watermark`, duplicate is a pipeline name and timestamp | none |

### 5. Verify (code)

Checks the model's answer before anyone trusts it:

- `articleId` exists in the fetched set, or is `"none"`.
- `evidence` is a literal substring of the ticket. If the model quotes something the ticket does not say, the result is rejected.
- If the shortlist had a literal-signature hit and the model chose a different article, the ticket is marked as a disagreement.
- Confidence below a threshold marks the ticket as uncertain.

Clean results go to step 7. Disagreements and uncertain results go to step 6.

### 6. Judge (model, uncertain cases only)

A second agent, preferably on the other provider, answers one narrow question: does this article's root cause explain this ticket? It verifies; it does not choose.

Example, INC-84115: the error says the self-hosted integration runtime is offline. A matcher could be tempted by KB-015 (cannot reach the on-premises source). The judge compares root causes: KB-015 is about a lost network path to the terminal, while here the runtime itself is down. It rejects the match and the ticket is escalated as "no known article".

Running the judge only on uncertain cases keeps the cost close to one model call per ticket.

### 7. Render (code)

Builds the final result. The resolution steps are copied from the chosen article, so the model never invents a fix.

Matched:

```json
{
  "ticketId": "INC-95319",
  "status": "matched",
  "articleId": "KB-003",
  "articleTitle": "Target SQL database resource limit reached (error 40197 with code 1104 / 8645)",
  "confidence": 0.95,
  "evidence": "Sql error number: 40197 ... Error code 1104",
  "resolutionSteps": ["(copied from KB-003)"],
  "path": "shortlist+matcher"
}
```

Escalated:

```json
{
  "ticketId": "INC-18108",
  "status": "no_known_article",
  "summary": "Key vault secret is disabled or expired (expiry 2026-11-04).",
  "nearestArticles": [],
  "action": "Escalate to an engineer; candidate for a new knowledge base article."
}
```

A third status, `needs_child_error`, covers articles such as KB-009 and KB-016 whose own guidance is "open the child run and read the real error". The honest output there is the article plus a note that the diagnosis is incomplete.

Results are written to `out/results.json` with a readable summary table in the terminal.

## Evaluation

- Hand-label all 34 tickets with the expected article or "none" (`evals/labels.json`).
- Score exact match, and separately score the no-article cases, since false matches are the costly error.
- Use Mastra's evals to run the workflow against the labels, and an LLM judge only for the quality of explanations.
- Six articles (KB-013, 015, 019, 021, 023, 027) match none of the sample tickets. Write a few synthetic tickets for them, because the reviewers' own test tickets may hit them.

## Running, testing and deployment

**No deployment is needed.** The brief asks for code the reviewers can run, not a hosted service.

- **For the reviewers:** clone, `npm install`, copy `.env.example` to `.env` and add an Anthropic or OpenAI key, then `npm run resolve -- data/tickets.json`. Four steps, no accounts beyond the model provider.
- **For my own testing:** everything runs on a laptop. Needs Node 22 or later and one API key. A full run of 34 tickets is a few dozen model calls.
- **Studio:** Mastra's local development server gives a browser view of the workflow, each run and its traces. Useful for debugging and for the follow-up conversation.
- **Traces:** stored in a local file database, so nothing leaves the machine.
- **If it ever had to be deployed:** Mastra can run as a server and documents managed runners and its own platform. In production this would be triggered by the ticketing system's webhook. One paragraph on that belongs in `DESIGN.md`; building it does not belong in the submission.

## To confirm before coding

- Exact Mastra signatures for `createWorkflow`, `.foreach()`, `.branch()`, `structuredOutput`, `runEvals` and observability storage, against the installed version.
- Whether Mastra's `Classifier` accepts Anthropic or OpenAI models. If so it is an alternative for step 4; if it needs a decision model such as Jev, keep it as an optional matcher behind a flag.
- The ticket-to-article mapping in this file is a first pass and needs a careful read of each article.
