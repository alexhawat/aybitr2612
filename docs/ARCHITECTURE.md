# Architecture

The resolver runs locally as a Mastra batch workflow. It accepts a ticket file, loads a knowledge base once and produces one result per input position. The [specs](specs/README.md) define target behaviour. The [build plan](BUILD_PLAN.md) tracks implementation.

![Primary resolution path for a valid ticket](workflow.svg)

The diagram above shows every stage. The [recommended path](workflow-recommended.svg) shows the default configuration, with the classifier and judge drawn as optional stages that are off.

## Workflow boundaries

Register both workflows on the same Mastra instance in `src/mastra/index.ts`.

1. **resolve-tickets** accepts a file path and resolved configuration. Validate the file and load the KB once. Assign each input a position before validating it. Keep errors on individual rows separate from batch errors.
2. **resolve-ticket** receives a valid row, its position and the run's immutable KB and configuration. It accumulates a trail as it moves through the enabled tiers. The first decision ends the primary search. A required check that cannot be completed follows the failure policy in [05](specs/05-matcher-verify-judge.md).
3. **resolve-tickets** collects successful and failed rows by position. Optional audit work uses a separate record and cannot change the primary decision. Publish results and measurements as defined in [06](specs/06-render-and-output.md).

The diagram shows all stages. By default only rules, matching, evidence verification and rendering run. Classification and judging each need explicit opt-in. The CLI and programmatic callers use the [same tier plan](specs/07-cli-and-config.md#tier-selection). If the plan omits tier 3 and the enabled tiers finish successfully without deciding, emit `deferred`. Do not invoke disabled tiers as fallback. A failed operation can end an individual ticket before a match is reached. Within tier 3, [judge selection](specs/07-cli-and-config.md#judge-selection) controls the second agent independently of code verification. The workflow never executes a proposed fix.

## Implementation map

| Boundary | Code | Design constraint |
| --- | --- | --- |
| Entry points | `src/cli/`, `src/lib/config.ts` | Resolve flags, environment, providers and thresholds once per run. |
| Batch | `src/mastra/workflows/resolve-tickets.ts`, `src/lib/kb.ts` | Use bounded `.foreach()` concurrency. Convert row exceptions to results inside the iteration. |
| Per-ticket routing | `src/mastra/workflows/resolve-ticket.ts` | Make `.branch()` predicates mutually exclusive. Mastra runs every matching branch. |
| Parse and rules | `src/lib/parse.ts`, `rules.ts`, `rule-engine.ts` | Keep extraction and eligibility deterministic. [03](specs/03-rules.md) owns the rule table and precedence. |
| Classifier | `src/mastra/classifiers/article-classifier.ts`, `src/lib/policy.ts` | Build questions from the loaded articles and invoke `classifier.decide({ state, questions })` inside a step. |
| Matcher and judge | `src/mastra/agents/`, `src/lib/verify.ts`, `normalize.ts`, `policy.ts` | Read structured responses from `response.object`. Code validates evidence and chooses routes. |
| Render | `src/lib/render.ts` | Look up the selected article in the same KB used for matching. Preserve the final decision and its provenance. |
| Evaluation | `src/cli/eval.ts` | Pass the registered workflow from `mastra.getWorkflow(...)` to `runEvals`. Keep labels outside resolver inputs. |

Use [01](specs/01-data-contracts.md) for the target schemas. Keep network and model calls outside the parser, rule engine, policy, verification, rendering and correctness scorer. Test those functions against fixtures with controlled model outputs.

## Prompt files

| Role | Static instructions | Runtime input |
| --- | --- | --- |
| Classifier | [classifier.json](../src/prompts/classifier.json) | Parsed ticket fields, KB choices and the fixed `none` criterion |
| Matcher | [matcher.json](../src/prompts/matcher.json) | Ticket, article descriptions and optional hints |
| Judge | [judge.json](../src/prompts/judge.json) | Ticket and one candidate’s symptoms and root cause |

[The prompt loader](../src/prompts/index.ts) imports JSON at build time and joins each instruction array with one newline between entries. Keep examples, secrets, ticket data and dynamic KB choices out of static instructions. Both Mastra agents and the optional CLI transport use these strings. The classifier still uses a decision API. Schemas, evidence checks and routing remain in code.

[Prompt versions](../src/prompts/versions.ts) hash the effective static text. JSON formatting alone does not affect the hash. Reports before the extraction identified prompts by hashing the surrounding source files. Use the recorded revision to interpret those older digests.

After an intentional text change, review the prompt diff and update the corresponding expected digest in [the prompt tests](../tests/prompts.test.ts). Run `npm test -- tests/prompts.test.ts tests/eval-cli.test.ts tests/freeze.test.ts` and repeat affected development checks before freezing. A change after final scoring requires a fresh holdout if its results informed the change.

## Data handling

The KB endpoint receives the article request. The classifier receives selected ticket fields and article descriptions. The matcher can receive the complete ticket, including free text, and the judge receives ticket data and one candidate's diagnostic fields. Audit can send a ticket to a model even when a rule resolved it. Provider selection therefore affects who receives data.

Treat ticket and KB text as untrusted data. Separate instructions from data, keep tools and credentials out of model context, constrain candidate IDs to the loaded KB and copy resolution steps in code. The engineer reviews those steps before acting.

Keep tracing local when enabled. Record identifiers, routes, timings and usage by default. Exclude credentials, raw prompts, raw responses and sensitive exception bodies from logs, traces and diagnostics. Results may contain literal evidence and article content. Protect output files as ticket data and keep them out of source control. Include a test with a planted secret in a provider error and a ticket containing instructions to ignore the KB.
