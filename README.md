# AYBI ticket resolver

A Mastra workflow for proposing a knowledge base article and its resolution steps for a failed data pipeline. An engineer decides whether to apply the steps.

## Quick start with Make

**You need** GNU Make on Linux, macOS or Windows under WSL, and one API key (OpenAI or Anthropic). Node.js 22.13+ (22.x) and npm are also required, but `make` fetches them if they are missing.

Run one command from the repository root, with your own ticket file:

```sh
make resolve path/to/tickets.json
```

or paste a single ticket:

```sh
make resolve paste
```

The ticket file is a [JSON array](#resolve-new-tickets-from-the-cli). For a path that contains spaces use `make resolve FILE="my tickets.json"`. With no argument, `make resolve` reads `out/tickets.json`. Results go to `out/new-results.json`, or `out/pasted-result.json` for a pasted ticket.

A completed run shows the outcome for each ticket. In this example both tickets were resolved by rules before the matcher was needed.

```text
AYBI  |  2 tickets  ·  17 ms  ·  KB snapshot (27 articles)

#  Ticket     Outcome            Article  Decided by
─  ─────────  ─────────────────  ───────  ──────────
1  INC-95319  Matched            KB-003   Rule R01
2  INC-76510  Needs child error  KB-009   Rule R14

Outcome     Matched 1  ·  Needs child error 1
Decisions   Rules 2
Usage       No model calls

Needs child error — open the failed child run and resubmit its error.

Results     out/new-results.json
Metrics     out/new-results.json.metrics.json
```

Open **Results** for the [evidence and resolution steps](#what-a-match-shows). **No match** means the matcher found no suitable article. **Deferred** means the enabled tiers stopped without deciding. **Failed** means processing failed for that row. **Cost unavailable** means the run lacks a price or usage measurement, so charges may still apply.

**What the first run does, in order.** Each step is skipped when already done.

| Step | Target | What it does |
|---|---|---|
| 1 | `make setup-resolve` | Checks for Node.js 22.13+ and npm. If missing, downloads the official Node.js 22 build into `.tools/node` in this folder and verifies its checksum. Nothing is installed system-wide and no administrator rights are needed. It needs `curl` or `wget`, and `tar`. |
| 2 | `make install` | Runs `npm ci`. Skipped while the installed packages match the lockfile. |
| 3 | `make check-resolve` | Creates `.env` from [.env.example](.env.example) and `out/` if absent. If no usable key is set, asks you to paste one in the terminal and saves it to `.env`. Input is hidden. A key starting `sk-ant-` is saved as `ANTHROPIC_API_KEY`, any other as `OPENAI_API_KEY`. |
| 4 | `make resolve` | Runs rules first, then the model for unresolved tickets. |

A usable key is a nonblank `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` whose `OPENAI_AUTH` or `ANTHROPIC_AUTH` is `api`, the default. A key exported in your shell also counts. With the default `.env`, an OpenAI key selects GPT-6 Luna and an Anthropic key selects Claude Sonnet 5.6. Tier 2 and judging are off.

`make resolve`, `make paste` and `make sample` send ticket and KB content to the configured provider and can incur charges. To try without a key, run `make sample-offline`.

**If something goes wrong.** Run the command from the repository root, the folder that holds `Makefile`. Elsewhere Make itself answers `No targets specified and no makefile found` or `No rule to make target 'resolve'`, before anything of this project runs.

| Message | Cause and fix |
|---|---|
| `No ticket file at "..."` | The path is wrong. Give a file, or use `make resolve paste` |
| `Ticket file contains invalid JSON` or `must contain a JSON array` | Fix the file. See the [input format](#resolve-new-tickets-from-the-cli) |
| `Empty ticket on standard input` | `make resolve paste` received nothing. Paste the ticket, then Enter and Ctrl+D |
| `No API key found. Set OPENAI_API_KEY ...` | There is no terminal to ask in. Put the key in `.env` |
| `... is set, but ..._AUTH is '...'` | Set that `_AUTH` value to `api` in `.env` |
| `Chat credentials required`, or a matcher failure on every ticket | The key is missing, rejected or out of credit. Check it with the provider |
| `Could not download Node.js` or `npm ci failed` | No network, or a proxy is needed. Set `HTTPS_PROXY`, or install Node.js 22 yourself |
| `Cannot write ...` | The folder is read-only or the disk is full |
| `Automatic setup supports Linux and macOS` or `Unsupported processor` | Install Node.js 22 yourself, then rerun |
| A syntax error from `make` itself | The `make` on this machine is not GNU Make. Install it and run `gmake` |

Make cannot take `--paste`: it reads words that start with a dash as its own options. Use the word `paste`. When there is no terminal to ask in, for example in CI, `make check-resolve` stops and tells you to set the key in `.env`. On Windows without WSL, install Node.js 22 yourself and use the [commands without Make](#the-same-steps-without-make).

| Command | What it does |
|---|---|
| `make` or `make help` | List shortcuts without running inference |
| `make setup-resolve` | Check Node.js and npm, or download them into `.tools/node` |
| `make install` | Install locked dependencies when they are out of date |
| `make check-resolve` or `make setup` | Prepare `.env` and ask for a key if none is set |
| `make resolve <file>` / `make offline` | Write `out/new-results.json` or rules-only `out/new-results-offline.json` |
| `make resolve paste` or `make paste` / `make paste-offline` | Read [one pasted ticket](#paste-one-ticket) with the recommended tiers or local rules only |
| `make sample` / `make sample-offline` | Run the bundled tickets into `out/sample-results.json` or `out/sample-results-offline.json` |
| `make eval-offline` | Score rules on development and Set 2 |
| `make test`, `make lint`, `make typecheck` | Run individual checks |
| `make ci` | Run local CI and check documentation links |
| `make kb` | Start the [local KB server](#test-a-new-kb-article-locally) |

### The same steps without Make

These are the commands the targets run, for Linux, macOS or WSL. Start from the repository root with Node.js 22.13+ (22.x) and npm installed, for example from [nodejs.org](https://nodejs.org/en/download).

```sh
node --version
```

```sh
npm ci
```

```sh
cp -n .env.example .env
```

```sh
mkdir -p out
```

Open `.env` in an editor and set `OPENAI_API_KEY=` to your key. Leave `OPENAI_AUTH=api`. Then resolve a file:

```sh
npm run resolve -- path/to/tickets.json --tiers 1,3 --judge off --offline-kb --out out/new-results.json
```

or one pasted ticket, ending with Enter then Ctrl+D:

```sh
npm run resolve -- - --tiers 1,3 --judge off --offline-kb --out out/pasted-result.json
```

Each resolver command also writes a `.metrics.json` file next to the results. Repeating a command replaces its previous output.

## Paste one ticket

Run `make resolve paste` (or `make paste`). Paste **one** ticket into the running command, press **Enter**, then **Ctrl+D** on an empty line (macOS or Linux). Paste the original multiline text or a quoted JSON string like this one, including both double quotes.

```text
"Ticket OPS-17\nMessage:\nInternalServerError executing request"
```

Read `out/pasted-result.json` for the full result. For rules only, run `make paste-offline` and read `out/pasted-result-offline.json`. The example resolves to KB-025. Each command reads until end of input. Start it again for another ticket.

On macOS, `pbpaste | make paste` reads the clipboard directly. The equivalent npm command accepts the same standard input.

```sh
npm run resolve -- - --tiers 1,3 --judge off --offline-kb --out out/pasted-result.json
```

The dash reads one ticket in memory. There is no temporary input file. Results may include sensitive excerpts. Use the batch command below for multiple tickets.

### What a match shows

For a pasted ticket the first line gives the ticket ID, outcome and decision source. The selected KB title and any next action come first. Evidence, reasoning, optional hints and numbered steps follow. Timing, usage and file paths appear at the end. File-based runs keep the compact table, even for one row. Both paths save the same detailed JSON.

| Section | What to check | JSON fields |
|---|---|---|
| Evidence | Exact ticket excerpts. Rules list each matched condition, including activity names. Absence checks have no quote. | `evidence`, `matchedConditions` for rules |
| Reasoning | The rule author’s explanation or the final verified candidate’s model rationale. | `reasoning` |
| Resolution | The selected article’s steps in their original order. Check any next action first, especially for a missing child error. | `resolutionSteps`, optional `action` |

For example, R20 combines a sink-side SQL 2627 error, the duplicate key and the lake copy activity. Its explanation identifies a staging business-key collision without a model call. A judge’s acceptance reason is shown separately if available. The optional Tier 2 classifier returns scores only, so its explanation reports the winning probability without inventing a ticket quote. When there is no selection, the CLI shows a summary and next action instead of a fix.

### When a tier gives a hint

Both paste commands show **Hints** only when a tier suggested an answer without deciding. Each entry explains why and compares the suggestion with the final article or `none`. A deferred or failed ticket has no final decision. See `trail.rules.hits` and `trail.classifier` in the JSON.

This saved development example (INC-41544) used rules in hint mode and the optional classifier. Only its first choice counts as a vote.

```text
Hints
  Tier 1 · R02 → KB-007
    Rules were set to hint only. Agrees with final decision (KB-007).
  Tier 2 · openai/gpt-6-luna → KB-008 (probability 0.98)
    Conflicting rule vote. Disagrees with final decision (KB-007).
```

`make paste` runs tiers 1 and 3, so only rule hints can appear there. To include Tier 2, configure a [decision provider](docs/specs/04-classifier.md) and run `npm run resolve -- - --tiers 1,2,3 --judge off --offline-kb` (API charges may apply). To see a rule hint locally, try this category mismatch. R18 suggests KB-015 and defers.

```sh
printf '%s\n' 'Ticket TEST-HINT' 'Category: Integration runtime' 'Message:' \
  "Failure happened on 'Source' side network-related error occurred" | make paste-offline
```

## Resolve new tickets from the CLI

**1. Set up once.** Use Node.js 22.x (22.13 or newer) and npm. Run these commands from the repository root.

```sh
npm ci
cp -n .env.example .env
mkdir -p out
```

Set `OPENAI_API_KEY` in `.env`. The copy command preserves an existing file. With the [recommended settings](.env.example), rules run first and GPT-6 Luna handles unresolved tickets. Tier 2 and judging stay off. Luna receives ticket content and KB information and can incur API charges.

**2. Save your tickets** as a UTF-8 JSON array in `out/tickets.json`. Use one object per ticket. File input requires a single JSON array regardless of filename extension. It cannot read JSONL directly. Only `ticket_info` is required. A first line like `Ticket OPS-17` takes precedence over `id`.

```json
[
  {
    "id": "OPS-17",
    "ticket_info": "Message:\nInternalServerError executing request"
  }
]
```

**3. Run inference** with the bundled KB and read the results.

```sh
npm run resolve -- out/tickets.json --tiers 1,3 --judge off --offline-kb --out out/new-results.json
```

Open `out/new-results.json` for the status, suggested article and resolution steps in input order. The example matches KB-025. Timing, model usage and cost are in `out/new-results.json.metrics.json`. Costs use the dated list prices in [`src/lib/prices.ts`](src/lib/prices.ts) and are estimates, not your bill. Change `--out` to keep previous batches. If the status is `needs_child_error`, retrieve the underlying child error before applying a fix.

For a **fully offline** run without an API key, change `--tiers 1,3` to `--tiers 1`. Unresolved tickets return `deferred`. The `--offline-kb` flag alone selects the snapshot and still allows model calls.

## Reviewer quick start

Use Node.js 22.x (22.13 or newer in that series) and npm. Review the `main` branch, which is the default.

1. Clone with `git clone https://github.com/alexhawat/aybitr2612.git` and enter the directory with `cd aybitr2612`.
2. Install the locked dependencies with `npm ci`.
3. Run `cp -n .env.example .env` and add one key in the ignored file, either `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`. An API key alone leaves the classifier off. The example uses the bundled KB. Set `KB_URL` to use an endpoint instead.
4. Run `npm run resolve -- data/tickets.json`. Check the terminal summary, `out/results.json` and `out/results.json.metrics.json`. Each input has a result in the original order. A failed row makes `resolve` exit 1 after writing both files. Deferrals and empty batches count as successful processing.

**No key needed for rules only.** Skip the third step and run `npm run resolve -- data/tickets.json --tiers 1 --offline-kb`. Expect 29 article selections and five deferrals. Four of the 29 are `needs_child_error`: the article was found, but the ticket only reports a parent failure, so fetch the child run's error first. The [design](DESIGN.md) and [evaluation results](docs/EVALUATION.md) explain the limits of that run.

**Automation.** Use [exit codes](docs/specs/07-cli-and-config.md#exit-codes) to distinguish processing or publication failures (1) from invalid configuration or input (2). Verify that `run.generationId` in the results matches `generationId` in the metrics before combining them. See [output publication and recovery](docs/specs/06-render-and-output.md#measurements-and-audit) for interrupted writes.

### Frozen evaluation and defaults

The [development comparison](docs/EVALUATION.md#distinct-model-api-comparison) supports rules followed by GPT-6 Luna with judging off. This is the default when OpenAI is available, including with both keys. For Anthropic alone the default is rules followed by Sonnet 5.6 with judging off. The [frozen API evaluation](docs/EVALUATION.md#frozen-api-evaluation) scored **60/64 (93.75%)** on independent tickets. All four errors had the correct article but missed the need to request a child error. Tier 1 handled three tickets and Luna handled 61.

```sh
npm run resolve -- data/tickets.json --tier2 off --judge off --matcher-model openai/gpt-6-luna
```

To enable the classifier, choose `--tier2 openai`, `--tier2 typesafe`, a plan containing tier 2 or an explicit `DECISION_PROVIDER`. To enable judging, use `--judge auto` or `--judge always`. A judge must use a different model. With Luna matching and only an OpenAI key, explicitly select a different judge with `--judge-model`. With Anthropic available, the judge for Luna or Sonnet defaults to Haiku 5.5. See [model selection](docs/specs/07-cli-and-config.md#tier-3-defaults).

[API comparisons](docs/EVALUATION.md#distinct-model-api-comparison) cover both chat providers and a separate OpenAI Decisions trial. TypeSafe Jev remains untested live.

## Check the current checkout

Use Node.js 22.x (22.13 or newer in that series). From the repository root, run the following commands. The tests use local fixtures and require no model key.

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

The smoke scripts exercise candidate chat models as matcher and judge at **low effort only**. Export the API credentials in the shell before running these commands. The smoke scripts use synthetic data and consume API credit or plan usage. `npm test` uses mocks.

| Command | Models | Cases |
| --- | --- | --- |
| `npm run smoke:openai` | GPT-6 Luna and GPT-6.3 Astra | 4 |
| `npm run smoke:claude` | Claude Haiku 5.5, Sonnet 5.6 and Opus 5.6 | 6 |
| `npm run smoke:models` | Both providers | 10 |

Use `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` for the corresponding provider. Running both suites requires both keys.

## Evaluate reviewed tickets

Run `npm run eval -- --tiers 1` without credentials to score the 34 reviewed development tickets. The command prints exact accuracy, coverage, errors and deferrals. Detailed JSON reports under `out/eval/` include predictions and ticket-level measurements. Keep them private.

The default set is `dev`. A missing or unreviewed set stops the command before inference, including when you request `--set all`. Comparisons are independent dev runs. `npm run eval -- --tune --judge auto` makes repeated provider calls and can update `eval/thresholds.json` after a successful dev recheck.

## Tier controls

The resolver accepts [the same tier list](docs/specs/07-cli-and-config.md#tier-selection). The first decision stops processing. If the chosen tiers run out without deciding, a successful partial search returns `deferred`. Only tier 3 can conclude `no_match`.

```sh
# Choose one decision API for a classifier-only run
npm run resolve -- data/tickets.json --tiers 2 --tier2 openai
npm run resolve -- data/tickets.json --tiers 2 --tier2 typesafe
npm run resolve -- data/tickets.json --tiers 3 --judge off
npm run resolve -- data/tickets.json --tiers 3 --judge auto
npm run resolve -- data/tickets.json --tiers 1,3
npm run resolve -- data/tickets.json --tiers 1,2,3
npm run eval -- --tiers 2,3
npm run eval -- --compare providers --tier2 typesafe
npm run eval -- --compare tiers
npm run eval -- --compare judge --judge auto
```

The [judge comparison](docs/specs/08-evaluation.md#judge-comparison) compares matcher-only inference with the optional conditional judge. Replace `--judge auto` with `--judge always` to compare against checking every verified candidate list. Evidence validation remains active in all modes.

The [comparison report](docs/specs/08-evaluation.md#tier-comparison-report) measures model cost, elapsed time, decision coverage and accuracy on the same inputs. Each plan runs separately and can incur provider charges.

## Matcher and judge benchmarks

Use [model overrides](docs/specs/07-cli-and-config.md#chat-model-selection) to pin a pair for inference or scoring. Use plural flags for [comparisons](docs/specs/08-evaluation.md#model-comparison) on dev.

```sh
npm run resolve -- data/tickets.json --tiers 3 --judge auto --matcher-model openai/gpt-6.3-astra --judge-model anthropic/claude-haiku-5-5
npm run eval -- --tiers 3 --judge auto --matcher-model openai/gpt-6.3-astra --judge-model anthropic/claude-haiku-5-5
npm run eval -- --compare models --judge off --matcher-models openai/gpt-6-luna,anthropic/claude-haiku-5-5,openai/gpt-6.3-astra,anthropic/claude-sonnet-5-6,anthropic/claude-opus-5-6
npm run eval -- --compare models --matcher-model openai/gpt-6.3-astra --judge always --judge-models openai/gpt-6-luna,anthropic/claude-haiku-5-5,anthropic/claude-sonnet-5-6,anthropic/claude-opus-5-6
```

These examples need access to both chat providers. For a single-provider comparison, specify two or more IDs from that provider. The [live results](docs/EVALUATION.md#qualification-and-setup) include the earlier Anthropic baseline. The [distinct-model tests](docs/EVALUATION.md#distinct-model-api-comparison) also cover OpenAI at low effort. The [offline router test](tests/model-routing.test.ts) checks that Mastra forwards both Claude 5.6 IDs and an explicit JSON schema. The interrupted model comparison does not support a ranking.

| Role | OpenAI | Anthropic | What to measure |
| --- | --- | --- | --- |
| Low-cost matcher or judge | GPT-6 Luna | Claude Haiku 5.5 | Establish cost and latency for reading the catalogue or checking a single cause. |
| Stronger matcher or judge | GPT-6.3 Astra | Claude Sonnet 5.6 and Opus 5.6 | Measure whether close calls and false matches improve enough to justify the extra cost. |

Screen matchers with judging off. Pin the best candidate and compare inexpensive judges first. Test stronger judges on the same dev set if costly false matches remain. Confirm the preferred pair with conditional judging and the intended tier plan before freezing the final configuration.

For optional development checks, see [local ChatGPT and Claude tests](docs/SUBSCRIPTION_TESTS.md).

See [projected API costs and judge value](docs/EVALUATION.md#api-cost-projections-and-judge-value) for per-ticket estimates and the effect of removing judging on the same verified proposals.

## Editing the prompts

Edit the [classifier](src/prompts/classifier.json), [shared matcher](src/prompts/matcher.json) or [judge](src/prompts/judge.json) in its own JSON file. Each instruction array is joined with newlines. The classifier file also supplies the abstention criterion. Restart the command to load changes. All matchers use 0.80. See [prompt versioning and tests](docs/ARCHITECTURE.md#prompt-files) and the [experimental results](docs/EVALUATION.md#haiku-confidence-tuning).

## Reading guide

- [Assignment](assignment/senior-ai-engineer-assignment.md) and [worked examples](docs/PROJECT_OVERVIEW.md)
- [Recommended-path diagram](docs/workflow-recommended.svg): the default configuration, as used in the submitted design document
- [Architecture](docs/ARCHITECTURE.md), [workflow diagram](docs/workflow.svg) and [decisions](docs/DECISIONS.md)
- [Evaluation protocol and dataset roles](docs/specs/08-evaluation.md)

## Data provenance

The [KB snapshot](data/kb-articles.json) contains 27 articles. The [34 original tickets](data/tickets.json) have [reviewed labels](eval/golden.json) and a [review table](eval/golden.md). The [initial proposals](eval/expected.json) and [human review records](hitl/) document how the labels were obtained.

The [50 synthetic tickets](data/tickets-set2.json) have [reviewed labels](eval/golden-set2.json) and a [review table](eval/golden-set2.md). The reviewer confirmed all 50 [initial proposals](eval/golden-set2-proposed.json). They have already informed rule design and belong to regression testing. The [freeze manifest](eval/FREEZE.json) pins 64 private, independently reviewed cases. Only the operator has the inputs needed for full hash verification.

## Development

Pull requests go into `test`; only `test` is merged into `main`. Run all checks locally with `npm run ci`. The branch flow, the checks, the size limits and how to request an exemption are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Offline checks

Run `npm run ci` after a locked install. Its coverage gate applies to `src/lib/**/*.ts` only. Run `npm run coverage:all` for a separate, informational report over all TypeScript under `src/`. Check the [reviewed regression results](docs/EVALUATION.md#tier-1-after-the-reviewed-rule-changes) locally with `npm run eval -- --tiers 1` and `npm run eval -- --set challenge --tiers 1`. See [the contributor guide](CONTRIBUTING.md) for the release checks.
