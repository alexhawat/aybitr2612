# 07 Command line and configuration

See the [reviewer quick start](../../README.md#reviewer-quick-start) for setup and current implementation status. Run commands from the project root. `npm test` requires neither network nor credentials. `npm run dev` starts Mastra Studio.

## Setup and shortcuts

The [Makefile](../../Makefile) defaults to help. Inference shortcuts hide successful readiness checks and command echoes. Keep setup prompts, download notices and failures visible. Follow the [quick start](../../README.md#quick-start-with-make) to check Node and npm, install locked dependencies when needed, create `out/` and copy [.env.example](../../.env.example) only when `.env` is absent. Model-backed shortcuts check for a usable key and prompt on the terminal if needed. A single OpenAI API key selects Luna with the template defaults. Blank `KB_URL` uses the bundled snapshot.

- `make resolve` reads `out/tickets.json` by default, accepts a positional path or explicit `FILE=` override and writes `out/new-results.json`. `make sample` reads the development array. `make resolve paste` and `make paste` read one ticket on stdin. All three explicitly select `--tiers 1,3 --judge off --offline-kb`. The matcher can incur API costs.
- `make offline`, `make sample-offline` and `make paste-offline` select rules only with separate outputs. `make eval-offline` scores rules on dev and challenge.
- Both paste shortcuts print [details and any hints](06-render-and-output.md). Use stdin with explicit tiers and a configured decision provider to see Tier 2 hints. Batch files accept JSON arrays only.

## Commands and flags

`npm run resolve -- <tickets.json> [flags]` takes one JSON array file or `-` for [one ticket on standard input](../../README.md#paste-one-ticket). Standard input is read to EOF before KB or model calls. The result and measurements identify the input as `-`. Only this mode displays [match details](../../README.md#what-a-match-shows) in place of the batch table. Invalid pasted input exits 2 without publishing files. `npm run eval -- [flags]` uses the paths in [08](08-evaluation.md). Resolve relative paths from the working directory.

| Scope | Flag | Default | Behavior |
| --- | --- | --- | --- |
| Both | `--tiers <list>` | See below | Ordered subset of `1,2,3` for inference or scoring |
| Both | `--rules <mode>` | `decide` | `decide`, `hint` or `off` per [03](03-rules.md). `--no-rules` aliases `--rules off` |
| Both | `--tier2 <provider>` | `DECISION_PROVIDER` or `off` | `auto`, `off`, `openai` or `typesafe` (Jev) |
| Both | `--judge <policy>` | `off` | `off`, `auto` or `always` per [judge selection](#judge-selection) |
| Both | `--matcher-model <provider/id>` | `MATCHER_MODEL` or automatic | Select the tier 3 matcher independently |
| Both | `--judge-model <provider/id>` | `JUDGE_MODEL` or automatic | Select the enabled judge independently |
| Eval | `--matcher-models <list>` | None | Comma-separated matcher IDs for `--compare models` |
| Eval | `--judge-models <list>` | None | Comma-separated judge IDs for `--compare models` |
| Both | `--concurrency <n>` | `4` | Positive safe integer in decimal, maximum tickets in flight |
| Resolve | `--out <path>` | `out/results.json` | Results and associated measurements per [06](06-render-and-output.md) |
| Resolve | `--audit` | Off | Independently compare early decisions with the matcher |
| Resolve | `--offline-kb` | Off | Use the snapshot directly. Model requests remain enabled |
| Eval | `--set <name>` | `dev` | `dev`, `challenge`, `heldout` or `all` |
| Eval | `--tune` | Off | Select thresholds on dev only |
| Eval | `--compare <name>` | None | `tiers`, `providers`, `judge`, `models` or `audit` on dev only |

Reject unknown or repeated flags, both spellings of the rules option together, missing values, invalid enums, extra arguments and output paths that overwrite inputs. Reject `--tune` with `--compare`, either with a non-dev set, and explicit overrides for a dimension controlled by the experiment in [08](08-evaluation.md) except the documented TypeSafe opt-in, judge comparison policy and model lists. Validate configuration and requested datasets before making network calls.

## Tier selection

Use the same plan for `resolve`, individual `eval` runs and programmatic inference. Pass `tiers` as an ordered array of tier numbers in the workflow configuration. A direct single-ticket invocation uses the same validation and defaults as a batch. Parsing, KB loading and rendering are shared infrastructure.

| `--tiers` | First stage and fallback order |
| --- | --- |
| `1` | Rules only |
| `2` | Classifier only |
| `3` | Matcher, verification and optional judging |
| `1,2` | Rules → classifier |
| `1,3` | Rules → tier 3 |
| `2,3` | Classifier → tier 3 |
| `1,2,3` | Rules → classifier → tier 3 |

Stop at the first decision. An omitted tier contributes no calls, hints, vetoes or credential requirements. Tier 3 always includes its verification policy. For a plan ending before tier 3, use [06](06-render-and-output.md) to distinguish a deliberate deferral from a processing failure.

- Without a list, start with tiers 1 and 3. Remove tier 1 for `--rules off` or `--no-rules`. Include tier 2 only when `--tier2` or `DECISION_PROVIDER` explicitly selects `auto`, `openai` or `typesafe`.
- With a list, require one of the seven exact forms above. Reject explicit switches that contradict membership. For example, reject `--tiers 2 --tier2 off` and `--tiers 3 --rules hint`. An explicit `--tier2` value other than `off` requires tier 2. Explicit inclusion of tier 2 overrides an environment default of `off` with `auto`. Ignore environment settings for omitted roles.
- Reject rules in hint mode without a later tier, audit unless both tier 3 and an earlier decision-capable tier are present, and an explicit list with `--tune` or `--compare`. Experiments own their plans. An explicit tier list requires usable credentials for the selected models before processing. An explicit rules-only plan needs no model key.

## Judge selection

Both commands and the programmatic workflow option `judgePolicy` use the same three values. Apply the policy whenever a ticket reaches tier 3, including in mixed plans. The matcher and deterministic verification always run on that path.

| Policy | When to call the judge |
| --- | --- |
| `off` (default) | Never. Use the [matcher-only decision](05-matcher-verify-judge.md#verification). |
| `auto` | Only when verified candidates remain and verification records a reason. |
| `always` | Whenever verified candidates remain, including a clean high-confidence answer. |

Without tier 3 the effective policy is `off`. Reject explicit `auto` or `always` on such a plan. With `off`, ignore judge-specific environment settings and skip judge initialization, credentials and calls. The matcher still needs an authenticated chat provider. `JUDGE_MODEL` chooses the model when enabled. It never enables judging by itself.

For [the judge comparison](08-evaluation.md#judge-comparison), `--judge` selects the enabled arm. Require `--judge auto` or `--judge always` there and reject explicit tier, rule or classifier controls. Other comparisons retain the chosen policy on arms containing tier 3 and disable judging on the rest. Require `--judge auto` with `--tune` because only `auto` uses the confidence threshold to route candidates.

## Chat model selection

Use the same model resolver for inference and evaluation. Programmatic callers supply `matcherModel` and `judgeModel` on the workflow configuration. For each enabled role, resolve an explicit CLI or programmatic value first, then its environment variable, then the provider defaults below. Accept `openai/<id>` or `anthropic/<id>`. Require different models for the two active roles. They may share a provider. Changing either chat role leaves the tier 2 classifier unchanged.

Reject explicit models for roles omitted from the entire invocation, including judge flags without `--judge auto` or `--judge always`. Ignore environment values for disabled roles. In multi-arm experiments apply a role's selection only in arms where it runs. Validate all requested models and credentials up front against the supported structured-output registry. On a runtime denial or unsupported response, apply [05](05-matcher-verify-judge.md) to that role and record the error. Never silently substitute a different model.

For [model comparisons](08-evaluation.md#model-comparison), require at least one plural list and at least two distinct configurations. Each list replaces that role's environment setting and must contain distinct, nonempty provider-qualified IDs. Reject a singular flag and list for the same role, lists outside this experiment, any judge list with judging off and explicit tier, rule or classifier controls. A singular flag can fix the other role. Reject any overlap between the matcher and judge lists before the first call. The experiment always uses tier 3 alone.

## Environment and provider selection

Load `.env` without overwriting process variables. A flag wins over the corresponding environment setting. Treat blank keys as absent. `KB_URL` configures the optional endpoint in [02](02-load-and-parse.md). Evaluation always uses the pinned snapshot.

Choose tier 3 authentication independently with `OPENAI_AUTH` and `ANTHROPIC_AUTH`. Reject unknown nonblank values. Apply the same selection to inference, testing, audits, evaluation and threshold tuning.

- `api` (default) uses Mastra with the corresponding `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`.
- `subscription` uses the operator's own signed-in [Codex or Claude Code CLI](../../README.md#live-model-smoke-tests) locally. Verify ChatGPT or Claude.ai login before sending data. Never extract session tokens, proxy another user's account, forward API keys or silently switch billing modes. Require plan access to the selected model. Reject missing CLIs, unsupported settings and failed logins. Use this path only for personal local runs allowed by the [provider terms](https://code.claude.com/docs/en/legal-and-compliance). The resolver does not provide hosted subscription login.

**Subscription mode is isolated and for local testing only.** The registered Mastra workflow delegates the selected chat calls to a CLI. The submitted default uses Mastra agents.

- The code lives in `src/local/`. No resolver module imports it, and a test enforces that. Deleting the folder leaves the resolver working.
- It registers itself through a seam in `src/mastra/agents/chat-config.ts`. Only a local entry point does that: the smoke scripts today, and `resolve` or `eval` only when started with the explicit `--local-subscription` flag.
- Without that, `OPENAI_AUTH=subscription` or `ANTHROPIC_AUTH=subscription` stops with a clear message. It never falls back to an API key and never runs silently.
- Reviewers need only an API key. Label subscription results by transport and model. They qualify for development comparisons and tuning only under [0080 D8](../../plans/0080-data-and-freeze-wave-plan.md#decisions). Report CLI latency and unknown incremental charges separately from API measurements.

### Tier 2 credentials

Select [native decision models](04-classifier.md#request) independently of the tier 3 login. Apply the same rules to inference, testing, evaluation and threshold tuning.

- `off` or omitted tier 2 requires no decision key. Ignore unused provider settings.
- `auto` uses OpenAI only when `OPENAI_API_KEY` is present and `OPENAI_AUTH=api` (the default). Otherwise skip the classifier in the implicit plan. Never automatically spend an API key for a provider set to subscription or select Jev merely because its key exists.
- Explicit `openai` or `typesafe` via flag or `DECISION_PROVIDER` authorizes the corresponding decision API even with subscription chat. Require that decision key before processing. Reject `anthropic` as a tier 2 provider.
- An explicit plan or comparison requiring tier 2 must resolve a usable classifier or fail preflight. A tier 2 only run needs no chat login. For subscription-only inference choose `--tiers 1,3` or `--tiers 3`. With a decision key, combine either classifier with either subscription. Never change providers after a runtime failure. Follow [04](04-classifier.md) instead.

### Tier 3 defaults

| Authenticated chat providers | Matcher | Judge if explicitly enabled with default matcher |
| --- | --- | --- |
| Both | GPT-6 Luna | Claude Haiku 5.5 |
| OpenAI only | GPT-6 Luna | Require an explicit different ID, such as GPT-6.3 Astra |
| Anthropic only | Claude Sonnet 5.6 | Claude Haiku 5.5 |
| Neither | Unavailable | Unavailable |

- Judging defaults to off. Resolve all matchers first. With judging enabled, prefer an available judge outside that list in order of Haiku 5.5, Luna and Sonnet 5.6. If none qualifies, require an explicit different judge. Never implicitly select Astra or Opus.
- Pin concrete IDs for active roles in the [freeze](../../eval/FREEZE.json). Disabled roles have null model IDs. Record resolved IDs in the run. Test each chat provider with its key alone and verify optional [decision model IDs](04-classifier.md#request) separately before recommending them. When judging is enabled, only chat judging is supported. Reject legacy `JUDGE_MODE` values other than `llm`.
- For the implicit plan without an authenticated chat provider and with valid auto or off settings, keep rule decisions. Every ticket still requiring tier 3 becomes `failed` with an action explaining API and local login options. An audit that lacks a model reports an audit error.

## Request limits and data handling

For the optional KB fetch allow 10 seconds per attempt including the body. For each logical model call allow 30 seconds per attempt. Retry timeouts, connection failures, HTTP 408, 429 and 5xx at most twice, waiting one then two seconds. Count SDK retries toward that limit. Cancel timed-out requests. Do not retry refusals, authentication errors or other permanent errors. Use the fallback for the exhausted stage in [02](02-load-and-parse.md), [04](04-classifier.md) or [05](05-matcher-verify-judge.md).

A matcher may make **one** additional logical call for invalid structured output or loss of all supplied candidates during verification. Both conditions share that allowance. The primary maximum per ticket is six logical calls (one classifier, two matcher, three judge), at most 18 model requests, excluding the batch KB fetch. An independent audit adds at most two matcher calls per early decision.

Apply the [data handling policy](../ARCHITECTURE.md#data-handling) to both commands, including audit, repair and evaluation calls. Never print provider keys or request headers.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Completed with no failed resolve rows, including deferrals, abstentions or an empty batch. Evaluation can score partial failures |
| 1 | Unexpected error, write failure, any failed resolve row, an entirely failed nonempty evaluation run, or no qualifying tuning result |
| 2 | Invalid invocation, configuration, file-level input, requested evaluation set or unusable KB |

Resolve writes all rows and measurements before returning 1 for any `failed` row, even when other tickets succeeded. Check the current run's publication before consuming files after a write error. Evaluation counts processing failures against accuracy and still saves the report. For multiple sets or comparison arms, report each separately and return 1 if any nonempty run failed entirely. Report diagnostics to stderr.

## Live model checks

Run the [provider-specific or combined commands](../../README.md#live-model-smoke-tests) explicitly. Preflight every selected provider before the first case. Exclude live checks from offline tests and evaluation totals. Use synthetic data with direct [structured calls](05-matcher-verify-judge.md#structured-responses) so earlier tiers and judge policy cannot skip cases.

| Provider | Model IDs | Roles | Effort |
| --- | --- | --- | --- |
| OpenAI | `openai/gpt-6-luna`, `openai/gpt-6.3-astra` | Each as matcher and judge | low |
| Anthropic | `anthropic/claude-haiku-5-5`, `anthropic/claude-sonnet-5-6`, `anthropic/claude-opus-5-6` | Each as matcher and judge | low |

Require normal completion, confirmation of the requested model ID and successful role-specific Zod validation. The matcher must select TEST-1 with a literal ticket quote of at least 12 characters. Independently require the judge to accept the matching root cause. Run each case once without application retries or repair. Continue after individual failures and exit nonzero on any failure. A missing served ID leaves a CLI result unverified and fails qualification. Record version, model, authentication mode, effort, role and live result before enabling that combination for model comparisons. Repeat after model, adapter or schema changes. Mock results cannot qualify a model.

### ChatGPT subscription diagnostic

Keep subscription-only models and pacing in [local diagnostics](../SUBSCRIPTION_TESTS.md). Exclude unconfirmed served models from ranking. The API registry and resolver defaults remain independent of these experiments.

## Required tests

- Inspect the low effort field and native schema for all ten API requests and the corresponding local CLI arguments. Test mixed credentials, login failures, unexpected model IDs and absence of billing fallback.

- Check model precedence for both commands and direct inference. Test one-provider and cross-provider pairs, rejection of identical roles, disabled roles, hidden environment overrides, invalid IDs, unsupported structured output and a missing key in the last matrix entry. Invalid plans make no calls.
- Check the default and all judge policies for resolve, eval and programmatic inference. Test a mixed plan, omitted tier 3, incompatible comparison flags and a stale judge model override with judging off. Assert no judge initialization or calls with `off`.
- Exercise all seven plans on both commands and the single-ticket workflow. Assert exact stage order, short-circuiting, absence of skipped model calls, no inherited votes, and identical decisions for the same mocked responses. Reject empty, repeated, descending, unknown and conflicting tier selections. Test TypeSafe alone in explicit classifier-only mode and no credentials in rules-only mode.

- Test subscription-only implicit skipping, explicit tier 2 without a key, a stale OpenAI key with subscription mode, and both decision providers paired with each subscription. Reject `--tier2 anthropic`.
- Exercise all eight combinations of keys, including TypeSafe alone, auto with all keys, explicit TypeSafe, off, missing explicit keys, unavailable decision models and incompatible chat overrides. Check matcher override changes the default judge. Test flag, process and file precedence.
- Reject zero, negative, fractional or nonnumeric concurrency, unknown or conflicting flags, unavailable sets and tuning on held-out data before any calls.
- Check every exit code, including non-array input, an invalid row in a valid batch, all failed, unavailable KB, write failure and partial success. Verify an alternate ticket path works.
- Stub timers and clients to check retry limits, shared repair budget, cancellation, offline KB with live-model stubs, credential redaction and a ticket instructing the model to ignore the KB.
