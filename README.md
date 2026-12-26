# AYBI ticket resolver

A Mastra workflow for proposing a knowledge base article and its resolution steps for a failed data pipeline. An engineer decides whether to apply the steps.

**Current status.** The Zod contracts and schema tests are available. The resolver and evaluator entry points are stubs that exit with code 1. The [build plan](docs/BUILD_PLAN.md) tracks the work required to run the [target specifications](docs/specs/README.md).

## Check the current checkout

Use Node.js 22.13 or later. From the repository root, run the following commands. The tests use local fixtures and require no model key.

```sh
npm ci
npm test
npm run typecheck
```

## Reviewer quick start

These steps apply once the end-to-end resolver lands. Default chat model IDs are pending one-key smoke tests. Start in a fresh clone.

1. Run `npm ci`.
2. Copy `.env.example` to `.env` and set either `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`.
3. Run `npm run resolve -- data/tickets.json`. Substitute your own JSON file of [ticket objects](docs/specs/02-load-and-parse.md) to test new inputs.
4. Inspect the terminal summary and `out/results.json`. Check individual failures even when the command succeeds.

**Data handling.** Model calls send ticket content and article information to configured providers. Use inputs approved for that purpose. `--offline-kb` selects the local article snapshot and still permits remote model calls. See [configuration](docs/specs/07-cli-and-config.md) and [data flow](docs/ARCHITECTURE.md).

## Reading guide

- [Assignment](assignment/senior-ai-engineer-assignment.md) and [worked examples](docs/PROJECT_OVERVIEW.md)
- [Architecture](docs/ARCHITECTURE.md), [workflow diagram](docs/workflow.svg) and [decisions](docs/DECISIONS.md)
- [Evaluation protocol and dataset roles](docs/specs/08-evaluation.md)

## Data provenance

The [KB snapshot](data/kb-articles.json) contains 27 articles. The [34 original tickets](data/tickets.json) have [reviewed labels](eval/golden.json) and a [review table](eval/golden.md). The [initial proposals](eval/expected.json) and [human review records](hitl/) document how the labels were obtained.

The [50 synthetic tickets](data/tickets-set2.json) have [proposed labels](eval/golden-set2-proposed.json) and a [review table](eval/golden-set2-proposed.md). They have already informed rule design and belong to regression testing. A fresh, independently reviewed holdout is still pending.
