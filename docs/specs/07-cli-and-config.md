# 07 Command line and configuration

## Commands

| Command | Purpose |
| --- | --- |
| `npm run resolve -- <tickets.json>` | Resolve a tickets file |
| `npm run eval` | Score the workflow against the labels |
| `npm test` | Unit tests, no network and no API key |
| `npm run dev` | Mastra Studio, to inspect runs and traces |

## `resolve` flags

| Flag | Default | Effect |
| --- | --- | --- |
| `--out <path>` | `out/results.json` | Output file |
| `--tier2 <auto, off, openai, typesafe, anthropic>` | `auto` | Classifier provider, or off |
| `--no-rules` | Off | Rules give hints only |
| `--audit` | Off | Run the matcher on every ticket and report disagreements |
| `--concurrency <n>` | `4` | Tickets processed at once |
| `--offline-kb` | Off | Use the snapshot without fetching |

## `eval` flags

| Flag | Default | Effect |
| --- | --- | --- |
| `--set <dev, heldout, all>` | `all` | Which labelled set to score |
| `--tune` | Off | Sweep thresholds on the dev set and write `eval/thresholds.json` |
| `--compare <name>` | None | Run a named comparison from [08](08-evaluation.md) |

## Environment

Listed in `.env.example`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | One of these two | Chat and decision models |
| `OPENAI_API_KEY` | One of these two | Chat and decision models |
| `TYPESAFE_AI_API_KEY` | No | Jev as the classifier |
| `KB_URL` | No | Knowledge base endpoint, preset in `.env.example`; the snapshot is used when unset or unreachable |
| `DECISION_PROVIDER` | No | Same values as `--tier2`; the flag wins |
| `MATCHER_MODEL` | No | Chat model for the matcher, as `provider/model` |
| `JUDGE_MODEL` | No | Chat model for the judge |
| `JUDGE_MODE` | No | `llm` (default) or `decision` |

## Provider selection

With `--tier2 auto`:

| Keys present | Classifier | Matcher | Judge |
| --- | --- | --- | --- |
| TypeSafe plus any | TypeSafe, may decide | From the chat key | Other chat provider if present |
| OpenAI and Anthropic | OpenAI, may decide | Anthropic | OpenAI |
| OpenAI only | OpenAI, may decide | OpenAI | OpenAI |
| Anthropic only | Anthropic, hints only | Anthropic | Anthropic |
| None | Skipped | Unavailable | Unavailable |

- Explicit `MATCHER_MODEL` and `JUDGE_MODEL` override the table.
- With no chat key, rule decisions are still produced and every other ticket is `failed` with a message naming the missing key.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Run completed; individual tickets may still be `failed` |
| 1 | Unexpected error |
| 2 | Bad input: tickets file missing or invalid, or no usable knowledge base |

## Setup for a reviewer

1. Clone the repository.
2. `npm install`
3. Copy `.env.example` to `.env` and add an Anthropic or OpenAI key.
4. `npm run resolve -- data/tickets.json`

Requires Node 22.13 or later. No account is needed beyond the model provider.

## Required tests

- Each row of the provider selection table.
- Flag over environment precedence for `--tier2`.
- Exit code 2 for a missing tickets file.
