# 07 Command line and configuration

See the [reviewer quick start](../../README.md#reviewer-quick-start) for setup and current implementation status. Run commands from the project root. `npm test` requires neither network nor credentials. `npm run dev` starts Mastra Studio.

## Commands and flags

`npm run resolve -- <tickets.json> [flags]` takes exactly one input path. `npm run eval -- [flags]` uses the paths in [08](08-evaluation.md). Resolve relative paths from the working directory.

| Scope | Flag | Default | Behavior |
| --- | --- | --- | --- |
| Both | `--rules <mode>` | `decide` | `decide`, `hint` or `off` per [03](03-rules.md). `--no-rules` aliases `--rules off` |
| Both | `--tier2 <provider>` | `DECISION_PROVIDER` or `auto` | `auto`, `off`, `openai`, `anthropic` or `typesafe` |
| Both | `--concurrency <n>` | `4` | Positive safe integer in decimal, maximum tickets in flight |
| Resolve | `--out <path>` | `out/results.json` | Results and associated measurements per [06](06-render-and-output.md) |
| Resolve | `--audit` | Off | Independently compare early decisions with the matcher |
| Resolve | `--offline-kb` | Off | Use the snapshot directly. Model requests remain enabled |
| Eval | `--set <name>` | `dev` | `dev`, `challenge`, `heldout` or `all` |
| Eval | `--tune` | Off | Select thresholds on dev only |
| Eval | `--compare <name>` | None | `tiers`, `providers` or `audit` on dev only |

Reject unknown or repeated flags, both spellings of the rules option together, missing values, invalid enums, extra arguments and output paths that overwrite inputs. Reject `--tune` with `--compare`, either with a non-dev set, and explicit overrides for a dimension controlled by the experiment in [08](08-evaluation.md) except its documented TypeSafe opt-in. Validate configuration and requested datasets before making network calls.

## Environment and provider selection

Load `.env` without overwriting process variables. A flag wins over the corresponding environment setting. Treat blank keys as absent. `KB_URL` configures the optional endpoint in [02](02-load-and-parse.md). Evaluation always uses the pinned snapshot.

Full resolution needs `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`. The table covers `auto` with and without `TYPESAFE_AI_API_KEY`. That key alone never enables a model.

| Chat keys | Classifier | Matcher | Judge |
| --- | --- | --- | --- |
| Both | OpenAI | Anthropic | OpenAI |
| OpenAI only | OpenAI | OpenAI | OpenAI |
| Anthropic only | Anthropic, hints only | Anthropic | Anthropic |
| Neither | Skipped | Unavailable | Unavailable |

- `--tier2 off` skips the classifier. A named provider needs its own key. TypeSafe requires explicit selection and a chat key for fallback. Reject missing credentials for an explicit selection. An unsupported decision model discovered at runtime follows the classifier error path in [04](04-classifier.md).
- `MATCHER_MODEL` and `JUDGE_MODEL` accept `provider/model` for an available OpenAI or Anthropic chat provider. Reject malformed, unknown or incompatible overrides. Resolve the matcher first. Unless overridden, choose the other chat provider for the judge when both keys exist, otherwise use the same provider.
- The release configuration must pin concrete chat and classifier model IDs after smoke tests with the installed SDK. Test each chat provider with its key alone. Candidate classifier IDs to verify are `gpt-6-luna` (OpenAI), `claude-haiku-4-5-20251001` (Anthropic) and `jev-1.16.0` (TypeSafe). Record the resolved IDs in the run. Until those defaults are verified, identify them as pending in setup instructions. Only chat judging is supported. Reject `JUDGE_MODE` values other than `llm`.
- Without a chat key and with valid auto or off settings, keep rule decisions. Every ticket requiring a model becomes `failed` with an action naming the two supported key variables. An audit that lacks a model reports an audit error.

## Request limits and data handling

For the optional KB fetch allow 10 seconds per attempt including the body. For each logical model call allow 30 seconds per attempt. Retry timeouts, connection failures, HTTP 408, 429 and 5xx at most twice, waiting one then two seconds. Count SDK retries toward that limit. Cancel timed-out requests. Do not retry refusals, authentication errors or other permanent errors. Use the fallback for the exhausted stage in [02](02-load-and-parse.md), [04](04-classifier.md) or [05](05-matcher-verify-judge.md).

A matcher may make **one** additional logical call for invalid structured output or loss of all supplied candidates during verification. Both conditions share that allowance. The primary maximum per ticket is six logical calls (one classifier, two matcher, three judge), at most 18 model requests, excluding the batch KB fetch. An independent audit adds at most two matcher calls per early decision.

Apply the [data handling policy](../ARCHITECTURE.md#data-handling) to both commands, including audit, repair and evaluation calls. Never print provider keys or request headers.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Completed, including partial ticket failures or an empty resolve batch |
| 1 | Unexpected error, write failure, all tickets in a nonempty run failed, or no qualifying tuning result |
| 2 | Invalid invocation, configuration, file-level input, requested evaluation set or unusable KB |

A completed batch writes its results even if every ticket failed. For multiple sets or comparison arms, report each separately and return 1 if any nonempty run failed entirely. Report diagnostics to stderr.

## Required tests

- Exercise all eight combinations of keys, including TypeSafe alone, auto with all keys, explicit TypeSafe, off, missing explicit keys, unavailable decision models and incompatible chat overrides. Check matcher override changes the default judge. Test flag, process and file precedence.
- Reject zero, negative, fractional or nonnumeric concurrency, unknown or conflicting flags, unavailable sets and tuning on held-out data before any calls.
- Check every exit code, including non-array input, an invalid row in a valid batch, all failed, unavailable KB, write failure and partial success. Verify an alternate ticket path works.
- Stub timers and clients to check retry limits, shared repair budget, cancellation, offline KB with live-model stubs, credential redaction and a ticket instructing the model to ignore the KB.
