# Resolver specifications

These documents define target behaviour. The [build plan](../BUILD_PLAN.md) distinguishes working components from planned ones. Start with the [architecture](../ARCHITECTURE.md) for the workflow boundaries.

| Specification | Owns |
| --- | --- |
| [01 Data contracts](01-data-contracts.md) | Field names, shapes and invariants across steps |
| [02 Load and parse](02-load-and-parse.md) | File validation, KB fallback, identifiers, text extraction and flags |
| [03 Rules](03-rules.md) | Rule conditions, version checks, vetoes and conflicts |
| [04 Classifier](04-classifier.md) | Question, provider capabilities, probabilities and hint policy |
| [05 Matcher, verify, judge](05-matcher-verify-judge.md) | Candidate checks, routing, final choice and confidence |
| [06 Render and output](06-render-and-output.md) | Status, presentation, counts, audit reporting and file writes |
| [07 CLI and configuration](07-cli-and-config.md) | Commands, precedence, provider selection, request limits and exit codes |
| [08 Evaluation](08-evaluation.md) | Datasets, scoring, threshold selection and experiments |

## Maintaining the specs

Each numbered spec ends with required tests. A listed test is an acceptance criterion until it exists and passes. Keep a policy in its owning spec and link to it from other steps. When changing a boundary, update the contract and both producer and consumer tests together. Keep operational defaults in the configuration files and label illustrative values as examples.

The [decision log](../DECISIONS.md) explains trade-offs. The [rules appendix](../APPENDIX-RULES.md) keeps the reasoning behind each rule and the tickets that shaped the hard cases. Historical examples and experiments do not override the numbered specs.
