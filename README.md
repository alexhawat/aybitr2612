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

## Planned tier controls

Both commands accept [the same tier list](docs/specs/07-cli-and-config.md#tier-selection). The first decision stops processing. If the chosen tiers run out without deciding, a successful partial search returns `deferred`. Only tier 3 can conclude `no_match`.

```sh
npm run resolve -- data/tickets.json --tiers 2
npm run resolve -- data/tickets.json --tiers 3 --judge off
npm run resolve -- data/tickets.json --tiers 3 --judge auto
npm run resolve -- data/tickets.json --tiers 1,3
npm run resolve -- data/tickets.json --tiers 1,2,3
npm run eval -- --tiers 2,3
npm run eval -- --compare tiers
npm run eval -- --compare judge
```

The [judge comparison](docs/specs/08-evaluation.md#judge-comparison) compares matcher-only inference with the default conditional judge. Add `--judge always` to compare against checking every verified candidate list. Evidence validation remains active in all modes.

The [comparison report](docs/specs/08-evaluation.md#tier-comparison-report) measures model cost, elapsed time, decision coverage and accuracy on the same inputs. Each plan runs separately and can incur provider charges.

## Planned matcher and judge benchmarks

Use [model overrides](docs/specs/07-cli-and-config.md#chat-model-selection) to pin a pair for inference or scoring. Use plural flags for [comparisons](docs/specs/08-evaluation.md#model-comparison) on dev.

```sh
npm run resolve -- data/tickets.json --tiers 3 --matcher-model openai/gpt-6.3-astra --judge-model anthropic/claude-haiku-5-5
npm run eval -- --tiers 3 --matcher-model openai/gpt-6.3-astra --judge-model anthropic/claude-haiku-5-5
npm run eval -- --compare models --judge off --matcher-models openai/gpt-6-luna,anthropic/claude-haiku-5-5,openai/gpt-6.3-astra,anthropic/claude-sonnet-5-6,anthropic/claude-opus-5-6
npm run eval -- --compare models --matcher-model openai/gpt-6.3-astra --judge always --judge-models openai/gpt-6-luna,anthropic/claude-haiku-5-5,anthropic/claude-sonnet-5-6,anthropic/claude-opus-5-6
```

These examples need both keys. A single-provider comparison can use two IDs from the same provider. Start with the following candidates from the [OpenAI](https://developers.openai.com/api/docs/models/) and [Anthropic](https://platform.claude.com/docs/en/models/overview) catalogues. Access and structured output still require live checks. The pinned Mastra type declarations do not list Sonnet 5.6 or Opus 5.6. Verify both IDs with the provider adapter before enabling them in the supported model registry.

| Role | OpenAI | Anthropic | What to measure |
| --- | --- | --- | --- |
| Low-cost matcher or judge | GPT-6 Luna | Claude Haiku 5.5 | Establish cost and latency for reading the catalogue or checking a single cause. |
| Stronger matcher or judge | GPT-6.3 Astra | Claude Sonnet 5.6 and Opus 5.6 | Measure whether close calls and false matches improve enough to justify the extra cost. |

Screen matchers with judging off. Pin the best candidate and compare inexpensive judges first. Test stronger judges on the same dev set if costly false matches remain. Confirm the preferred pair with conditional judging and the intended tier plan before freezing the final configuration.

## Reading guide

- [Assignment](assignment/senior-ai-engineer-assignment.md) and [worked examples](docs/PROJECT_OVERVIEW.md)
- [Architecture](docs/ARCHITECTURE.md), [workflow diagram](docs/workflow.svg) and [decisions](docs/DECISIONS.md)
- [Evaluation protocol and dataset roles](docs/specs/08-evaluation.md)

## Data provenance

The [KB snapshot](data/kb-articles.json) contains 27 articles. The [34 original tickets](data/tickets.json) have [reviewed labels](eval/golden.json) and a [review table](eval/golden.md). The [initial proposals](eval/expected.json) and [human review records](hitl/) document how the labels were obtained.

The [50 synthetic tickets](data/tickets-set2.json) have [proposed labels](eval/golden-set2-proposed.json) and a [review table](eval/golden-set2-proposed.md). They have already informed rule design and belong to regression testing. A fresh, independently reviewed holdout is still pending.
