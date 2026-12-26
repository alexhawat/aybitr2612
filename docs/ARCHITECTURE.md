# Architecture

How the ticket resolver is put together. This is the three-tier design from [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) with the changes from [DESIGN_FIXES.md](DESIGN_FIXES.md) applied. Step-level detail is in [specs/](specs/README.md).

Status: the data contracts and the file structure exist; every other module is a typed stub until its build stage. The ticket-dependent parts of the specs are checked against the 34 sample tickets and the expected labels.

## Goal and scope

- **Input:** a file of failed-pipeline tickets, and the knowledge base articles.
- **Output:** one result per ticket: the matching article with its resolution steps, or "no known article".
- **Out of scope:** running fixes, a web interface, a vector database, a hosted deployment.

## Pipeline

```
                 +---------------------- per ticket ----------------------+
load KB, tickets |                                                        |
      |          |  parse -> rules --decided---------------------------+  |
      +--------> |             | hint or nothing                       |  |
                 |             v                                       |  |
                 |          classifier --decided----------------------+|  |
                 |             | hints                                ||  |
                 |             v                                      vv  |
                 |          matcher -> verify --clean--------------> render
                 |                        | uncertain, disagreement, none |
                 |                        v                            ^  |
                 |                      judge -------------------------+  |
                 +--------------------------------------------------------+
                                                                    |
                                                         results file + summary
```

A ticket stops at the first tier that can decide it.

| Tier | Component | Type | Decides when |
| --- | --- | --- | --- |
| 1 | Rule engine | Code | Exactly one rule fires and its article version matches |
| 2 | Classifier | Decision model | Top article clears the probability and gap thresholds |
| 3 | Matcher, verify, judge | LLM plus code | Always produces a final answer |

Model calls per ticket: none (rule), one (classifier), two (classifier and matcher), or three or more (plus judge).

## Components

| Component | Kind | Responsibility | Spec |
| --- | --- | --- | --- |
| Loader | Code | Read tickets, fetch articles with snapshot fallback, validate | [02](specs/02-load-and-parse.md) |
| Parser | Code | Free text to fields; extract the innermost error | [02](specs/02-load-and-parse.md) |
| Rule engine | Code | Exact patterns to an article, a hint, or nothing | [03](specs/03-rules.md) |
| Classifier | Mastra `Classifier` | One choice question over the article IDs plus `none` | [04](specs/04-classifier.md) |
| Matcher | Mastra agent | Ranked candidates with quoted evidence | [05](specs/05-matcher-verify-judge.md) |
| Verifier | Code | Check IDs, evidence and agreement; route to render or judge | [05](specs/05-matcher-verify-judge.md) |
| Judge | Mastra agent | Yes or no per candidate: does the root cause explain the ticket | [05](specs/05-matcher-verify-judge.md) |
| Renderer | Code | Build the result; copy resolution steps from the article | [06](specs/06-render-and-output.md) |
| Command line | Code | `resolve` and `eval` entry points | [07](specs/07-cli-and-config.md) |
| Evaluation | Code plus Mastra evals | Score against labels; tune thresholds | [08](specs/08-evaluation.md) |

## Workflow structure in Mastra

Two workflows, both registered on one `Mastra` instance.

- **`resolve-ticket`** takes one raw ticket and the loaded articles and returns one result. Steps: parse, rules, classifier, matcher, verify, judge, render. Routing between steps uses `.branch()` with mutually exclusive conditions.
- **`resolve-tickets`** takes a file path. It loads and validates, then runs `resolve-ticket` for each ticket with `.foreach(step, { concurrency })`, then writes the output.

Notes on Mastra features, checked against `@mastra/core` 1.91.0:

- **Classifier step.** The article list is built at run time, so the classifier is called with `classifier.decide({ state, questions })` inside a normal step. The `.classifier()` workflow method needs questions fixed in the constructor.
- **Structured output.** Agents return validated objects through `agent.generate(prompt, { structuredOutput: { schema } })`, read from `response.object`.
- **Branching.** Every `.branch()` condition that is true runs, so conditions must be mutually exclusive.
- **Evaluation.** `runEvals` takes its target from the `Mastra` instance (`mastra.getWorkflow(...)`), not a direct import.
- **Runtime.** Node 22.13 or later.

## Source layout

```
src/
  mastra/
    index.ts                 Mastra instance: workflows, agents, storage, tracing
    workflows/
      resolve-ticket.ts      One ticket through the tiers
      resolve-tickets.ts     Load, loop over tickets, write output
    agents/
      matcher.ts
      judge.ts
    classifiers/
      article-classifier.ts  Provider selection and question builder
  lib/
    schemas.ts               Zod schemas for every contract
    not-implemented.ts       Error thrown by stubs until their stage lands
    config.ts                Environment and flags
    kb.ts                    Fetch articles, snapshot fallback
    parse.ts                 Ticket text to ParsedTicket
    rules.ts                 Rule data
    rule-engine.ts           Rule evaluation and guards
    policy.ts                Classifier decision policy, judge routing
    verify.ts                Matcher output checks
    normalize.ts             Whitespace and quote normalisation
    render.ts                Result builder, terminal summary
  cli/
    resolve.ts
    eval.ts
tests/                       Unit tests, no network
eval/
  golden.json                The golden set: one reviewed label per sample ticket
  expected.json              The labels as first proposed, before review
  synthetic.json             Held-out synthetic tickets with labels
  thresholds.json            Thresholds: strict defaults, tuned values per provider
data/
  kb-articles.json           Knowledge base snapshot
  tickets.json               The 34 sample tickets
out/                         Results; not committed
```

Code in `src/lib` has no Mastra or network dependency except `kb.ts`, so it is unit-testable on its own.

## Models and providers

| Role | Default | Alternative | Setting |
| --- | --- | --- | --- |
| Classifier | OpenAI `gpt-6-luna` | TypeSafe `jev-1.16.0`, Anthropic `claude-haiku-4-5-20251001` | `DECISION_PROVIDER` |
| Matcher | A strong chat model from the available provider | Any Anthropic or OpenAI chat model | `MATCHER_MODEL` |
| Judge | The other provider when both keys are set | Same provider, same or different model | `JUDGE_MODEL` |

- The provider is picked from whichever API key is present; see [07](specs/07-cli-and-config.md).
- Anthropic's decision model returns no choice probabilities, so on Anthropic the classifier only passes hints and never decides.
- Exact chat model IDs are confirmed against the installed model registry at build time.

## Data flow and contracts

All data that crosses a step boundary has a Zod schema in `src/lib/schemas.ts`. The contracts are specified in [01](specs/01-data-contracts.md).

```
RawTicket -> ParsedTicket -> RuleOutcome -> ClassifierOutcome -> MatcherOutput
          -> VerifyOutcome -> JudgeOutcome -> TicketResult
```

Each stage adds to a per-ticket trail that ends up in the result, so every result shows which tier decided it and why.

## Failure handling

| Failure | Behaviour |
| --- | --- |
| Tickets file missing or not valid JSON | Stop with a clear message and a non-zero exit code |
| One ticket fails validation or parsing | That ticket gets a `failed` result; the batch continues |
| Knowledge base endpoint down | Use the snapshot; say so in the summary |
| Classifier call fails or is refused | Go to the matcher with no hints |
| Matcher call fails after retries | `failed` result for that ticket |
| Judge call fails | Treat as "not confirmed"; the result is marked low confidence |
| No API key | Rules only; other tickets get a `failed` result naming the missing key |

## Observability

- Traces are stored in a local file database through Mastra storage, so nothing leaves the machine.
- Mastra Studio shows each run, step and classifier call.
- Each result records the deciding tier, rule ID, scores and model IDs.
- The terminal summary reports how many tickets each tier decided, cost and duration.

## Related documents

- [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md): the problem, the design in prose, examples.
- [DESIGN_FIXES.md](DESIGN_FIXES.md): the five changes applied here.
- [DECISIONS.md](DECISIONS.md): decision log with alternatives.
- [BUILD_PLAN.md](BUILD_PLAN.md): build order and acceptance checks.
- [specs/](specs/README.md): step-level specifications.
