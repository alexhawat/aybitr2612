# Specifications

Step-level specifications for the ticket resolver. Read [ARCHITECTURE.md](../ARCHITECTURE.md) first.

| Spec | Covers |
| --- | --- |
| [01 Data contracts](01-data-contracts.md) | Every object that crosses a step boundary |
| [02 Load and parse](02-load-and-parse.md) | Reading inputs, fetching articles, parsing ticket text |
| [03 Rules](03-rules.md) | Tier 1: rule format, the rule table, guards |
| [04 Classifier](04-classifier.md) | Tier 2: question, providers, decision policy |
| [05 Matcher, verify, judge](05-matcher-verify-judge.md) | Tier 3 |
| [06 Render and output](06-render-and-output.md) | Result statuses, output file, terminal summary |
| [07 Command line and configuration](07-cli-and-config.md) | Commands, flags, environment, exit codes |
| [08 Evaluation](08-evaluation.md) | Labels, held-out set, metrics, threshold tuning |

## Conventions

- **Must** marks behaviour a test has to cover. Each spec ends with its required tests.
- **Provisional** marks anything that depends on the 34 sample tickets, which are not in the repository yet. These parts must be re-checked against the real tickets before they are coded.
- Field names are the ones used in code. Schemas live in `src/lib/schemas.ts`.
- Thresholds are named here and their values live in `evals/thresholds.json`.
