# AYBI ticket resolver

A Mastra workflow for proposing a knowledge base article and its resolution steps for a failed data pipeline. An engineer decides whether to apply the steps.

**Current status.** The [resolver](plans/0060-workflow-and-cli-wave-plan.md) processes ordered batches with rules, optional decision models and verified chat matching. The [evaluation command](plans/0070-evaluation-wave-plan.md) scores reviewed labels against the pinned KB. Default model IDs await qualification.

## Check the current checkout

Use Node.js 22.13 or later. From the repository root, run the following commands. The tests use local fixtures and require no model key.

```sh
npm ci
npm test
npm run typecheck
```

## Test a new KB article locally

Run `npm run kb:serve` from the repository root. In a second terminal, run the following commands against the loopback server. Set `KB_PORT` when starting the server to change the default port and adjust the URL accordingly.

```sh
export KB_URL=http://127.0.0.1:4319/api/v1/articles
curl -fsS "$KB_URL"
curl -i --json @examples/kb-028.json "$KB_URL"
curl -fsS "$KB_URL"
```

The first GET returns 27 articles. POST returns 201 and the next GET includes [KB-028](examples/kb-028.json). A repeat POST returns 409. Restart the server to discard changes. The server never writes to the snapshot or MockAPI.

Run `npm test -- tests/kb.test.ts` for an isolated check. It checks the reviewed rule targets and verifies that the classifier and matcher can offer the new ID. Use the exported `KB_URL` with `--tiers 1,2,3` or `--tiers 1,3`. Tier 1 still runs. A ticket with only the new offline heartbeat symptom has no rule hit and continues to the next enabled tier. [Evaluation](docs/specs/08-evaluation.md) stays on the pinned snapshot.

## Live model smoke tests

All five chat models run as matcher and judge at **low effort only**. Export the credentials or login settings in the shell before running these commands. The smoke scripts use synthetic data and consume API credit or plan usage. `npm test` uses mocks.

| Command | Models | Cases |
| --- | --- | --- |
| `npm run smoke:openai` | GPT-6 Luna and GPT-6.3 Astra | 4 |
| `npm run smoke:claude` | Claude Haiku 5.5, Sonnet 5.6 and Opus 5.6 | 6 |
| `npm run smoke:models` | Both providers | 10 |

API mode is the default and reads `OPENAI_API_KEY` and/or `ANTHROPIC_API_KEY`. It is the only mode the resolver itself uses, and the only one a reviewer needs.

**Local testing with a personal subscription.** This path is isolated in `src/local/`, does not use Mastra, and is not part of the submitted resolver. For it, install the official [Codex](https://developers.openai.com/codex/auth/) or [Claude Code](https://code.claude.com/docs/en/authentication) CLI, sign in with your own eligible account and select the corresponding mode. For example, with both CLIs installed, run the following.

```sh
codex login
claude auth login
export OPENAI_AUTH=subscription
export ANTHROPIC_AUTH=subscription
npm run smoke:models
```

You can mix modes across providers. Access depends on the plan, CLI version and model. A CLI that omits the served model ID cannot pass [live qualification](docs/specs/07-cli-and-config.md#live-model-checks). Sign-in and plan limits stay with each CLI. Tier 2 uses [OpenAI Decisions or TypeSafe Jev](docs/specs/04-classifier.md#request) with a separate API key. The smoke scripts run independently of ticket resolution.

## Reviewer quick start

Start with a local run. These commands use the pinned KB and rules only, so they require no credentials.

```sh
npm ci
npm run resolve -- data/tickets.json --tiers 1 --offline-kb
```

Expect 29 selections and five deferrals. To try the model path, follow these steps.

1. Confirm the local run succeeded.
2. Set `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` in the ignored `.env` file. Leave `KB_URL` unset for the snapshot. OpenAI API access also enables automatic tier 2 requests unless you set `--tier2 off`.
3. Run `npm run resolve -- data/tickets.json`. Substitute your own JSON file of [ticket objects](docs/specs/02-load-and-parse.md) to test new inputs.
4. Inspect the terminal summary and `out/results.json`. Timings, calls and audit data go to `out/results.json.metrics.json`. Check individual failures even when the command succeeds.

**Data handling.** Model calls send ticket content and article information to configured providers. Use inputs approved for that purpose. `--offline-kb` selects the local article snapshot and still permits remote model calls. See [configuration](docs/specs/07-cli-and-config.md) and [data flow](docs/ARCHITECTURE.md).

## Evaluate reviewed tickets

Run `npm run eval -- --tiers 1` without credentials to score the 34 reviewed development tickets. The command prints exact accuracy, coverage, errors and deferrals. Detailed JSON reports under `out/eval/` include predictions and ticket-level measurements. Keep them private.

The default set is `dev`. A missing or unreviewed set stops the command before inference, including when you request `--set all`. Comparisons are independent dev runs. `npm run eval -- --tune` makes repeated provider calls and can update `eval/thresholds.json` after a successful dev recheck.

## Tier controls

The resolver accepts [the same tier list](docs/specs/07-cli-and-config.md#tier-selection). The first decision stops processing. If the chosen tiers run out without deciding, a successful partial search returns `deferred`. Only tier 3 can conclude `no_match`.

```sh
# Choose one decision API for a classifier-only run
npm run resolve -- data/tickets.json --tiers 2 --tier2 openai
npm run resolve -- data/tickets.json --tiers 2 --tier2 typesafe
# Local testing only: combine Jev with a signed-in Claude Code session
ANTHROPIC_AUTH=subscription npm run resolve -- data/tickets.json --local-subscription --tiers 2,3 --tier2 typesafe --matcher-model anthropic/claude-sonnet-5-6 --judge off
npm run resolve -- data/tickets.json --tiers 3 --judge off
npm run resolve -- data/tickets.json --tiers 3 --judge auto
npm run resolve -- data/tickets.json --tiers 1,3
npm run resolve -- data/tickets.json --tiers 1,2,3
npm run eval -- --tiers 2,3
npm run eval -- --compare providers --tier2 typesafe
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

These examples need access to both chat providers. A single-provider comparison can use two IDs from the same provider. Start with the following candidates from the [OpenAI](https://developers.openai.com/api/docs/models/) and [Anthropic](https://platform.claude.com/docs/en/models/overview) catalogues. Access and structured output still require live checks. With `@mastra/core` 1.91.0, the [offline router test](tests/model-routing.test.ts) confirms that Mastra forwards both Claude 5.6 IDs and an explicit JSON schema to a mocked Anthropic endpoint. Its model registry omits both IDs and automatic structured output detection returns false. Require a live structured response through the intended agent path before enabling either in the resolver registry.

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

## Development

Pull requests go into `test`; only `test` is merged into `main`. Run all checks locally with `npm run ci`. The branch flow, the checks, the size limits and how to request an exemption are in [CONTRIBUTING.md](CONTRIBUTING.md).
