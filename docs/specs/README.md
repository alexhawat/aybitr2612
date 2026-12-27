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

## Review of merged changes through PR #70

| PRs into test | Decisions checked | Owning documents |
| --- | --- | --- |
| [#55](https://github.com/alexhawat/aybitr2612/pull/55), [#63](https://github.com/alexhawat/aybitr2612/pull/63), [#64](https://github.com/alexhawat/aybitr2612/pull/64), [#65](https://github.com/alexhawat/aybitr2612/pull/65) | Reviewed labels, retired cases, API freeze and exact status scoring | [08](08-evaluation.md) |
| [#56](https://github.com/alexhawat/aybitr2612/pull/56), [#60](https://github.com/alexhawat/aybitr2612/pull/60), [#61](https://github.com/alexhawat/aybitr2612/pull/61), [#62](https://github.com/alexhawat/aybitr2612/pull/62) | R18 source checks, logging variants and both rule modes on reviewed negatives | [03](03-rules.md) |
| [#57](https://github.com/alexhawat/aybitr2612/pull/57) | Opt-in decisions and judging, distinct matcher and judge models | [04](04-classifier.md), [05](05-matcher-verify-judge.md), [07](07-cli-and-config.md) |
| [#58](https://github.com/alexhawat/aybitr2612/pull/58) | Paired publication and partial failure exit codes | [06](06-render-and-output.md), [07](07-cli-and-config.md) |
| [#59](https://github.com/alexhawat/aybitr2612/pull/59) | Offline smoke test, whole-source coverage and dependency audit | [Quality gates](../../plans/0000-quality-gates-wave-plan.md) |
| [#66](https://github.com/alexhawat/aybitr2612/pull/66), [#67](https://github.com/alexhawat/aybitr2612/pull/67), [#68](https://github.com/alexhawat/aybitr2612/pull/68) | One-key setup, fresh clone verification and Make shortcuts | [07](07-cli-and-config.md), [Fresh clone](../../plans/0090-submission-wave-plan.md) |
| [#69](https://github.com/alexhawat/aybitr2612/pull/69), [#70](https://github.com/alexhawat/aybitr2612/pull/70) | One stdin ticket, original evidence, explanations and KB steps | [01](01-data-contracts.md), [02](02-load-and-parse.md), [03](03-rules.md), [06](06-render-and-output.md), [07](07-cli-and-config.md) |
