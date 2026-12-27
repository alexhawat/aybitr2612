# Local subscription tests

> Use these commands for development only. The [historical results](EVALUATION.md#subscription-reruns) used a different Haiku prompt. Current runs use shared instructions at 0.80. Subscription diagnostics cannot qualify for final scoring.

Use these commands from the repository root with dependencies installed. The development set contains 34 reviewed tickets and the snapshot has 27 articles. The commands send ticket and article content to the selected provider. They use subscription quota. They never send review labels. Keep the detailed reports in the ignored `out/` directory.

## ChatGPT through Codex

1. Run `codex --version` and `codex login status`. If needed, run `codex login` and choose ChatGPT. See [Codex authentication](https://developers.openai.com/codex/auth/) and [noninteractive execution](https://developers.openai.com/codex/noninteractive/).
2. Run `npm run smoke:chatgpt` for one synthetic matcher case and one synthetic judge case. If the CLI refuses the requested model or authentication fails, stop and check access.
3. Run `npm run batch:chatgpt` for one matcher-only pass over the development tickets.
4. If your Codex login supports a second model, run `npm run eval:chatgpt -- --judge auto --judge-model openai/gpt-6-luna` to compare a fresh matcher-only baseline with automatic judging. Replace `auto` with `always` to check every eligible answer. For just the judged pass, use `batch:chatgpt` with the same flags.
5. The tested ChatGPT account could not access GPT-6 Luna through Codex. Use the [cross-provider commands](#cross-provider-comparisons) with Claude Code if you only have one supported ChatGPT model. The two smoke probes are independent. Evaluations require different matcher and judge models.

Run only one batch at a time. The launcher uses one worker and spaces successive chat calls by at least 16 seconds after rate limits interrupted faster runs. Budget roughly 20 minutes for a single pass with 34 matcher calls and 40 candidate checks. The interval is a local choice and subscription limits can vary. Batch time and the 30-second attempt timeout include pacing. On HTTP 429, allow the subscription to recover before another run. Check failed counts and judge availability before interpreting scores.

The [launcher](../scripts/chatgpt.ts) sets subscription mode for this process only, disables API keys and pins the matcher to `openai/gpt-5.6-luna`. No ChatGPT token belongs in `.env`. The two OpenAI API candidates were unavailable on the tested ChatGPT account. The resolver never substitutes another model on failure.

A valid reply with no served model ID verifies the output format and task behavior only. The probe prints a warning and the comparison records `rankEligible: false`. Leave these results out of model rankings, tuning and frozen selection. A conflicting ID is an error. The strict qualification checks still require a served ID.

## Claude Code

Use a signed-in Claude Code CLI, or the optional setup token supported by [PR #46](https://github.com/alexhawat/aybitr2612/pull/46). Keep `ANTHROPIC_AUTH=subscription` and any `CLAUDE_CODE_OAUTH_TOKEN` in the ignored, owner-only `.env`. The following shell commands use the development set and explicitly select each chat role.

```sh
export ANTHROPIC_AUTH=subscription
H=anthropic/claude-haiku-5-5
S=anthropic/claude-sonnet-5-6
O=anthropic/claude-opus-5-6
node --env-file=.env --import tsx scripts/smoke-models.ts anthropic
npm run eval -- --local-subscription --compare models --judge off --matcher-models "$H,$S,$O"
npm run eval -- --local-subscription --compare models --judge auto --matcher-model "$H" --judge-models "$S,$O"
npm run eval -- --local-subscription --compare models --judge auto --matcher-model "$S" --judge-models "$H,$O"
npm run eval -- --local-subscription --compare models --judge auto --matcher-model "$O" --judge-models "$H,$S"
npm run eval -- --local-subscription --compare judge --judge auto --matcher-model "$H" --judge-model "$S"
npm run eval -- --local-subscription --compare judge --judge always --matcher-model "$H" --judge-model "$S"
npm run eval -- --local-subscription --tiers 1,3 --judge auto --matcher-model "$H" --judge-model "$S"
npm run eval -- --local-subscription --tiers 1,3 --judge auto --rules hint --matcher-model "$H" --judge-model "$S"
npm run eval -- --local-subscription --compare audit --tier2 off --matcher-model "$S" --judge off
```

The four model comparisons run three matcher-only batches and six judged batches. In historical trials, Haiku 5.5 alone used the [component and quote instructions](experiments/matcher-haiku.json) for matching. All judges use the [same instructions](../src/prompts/judge.json). See [development results](EVALUATION.md#subscription-reruns) for the controls and limitations. Run tuning in an isolated copy because a successful sweep writes thresholds.

## Cross-provider comparisons

Use both local logins described above. Run the two commands sequentially from the repository root in a subshell. They use subscriptions for both roles and suppress API credentials. Each command runs three fresh tier 3 batches on the same development inputs. The first fixes the ChatGPT judge, the second fixes the ChatGPT matcher. Both use automatic judging and the common 0.80 comparison threshold.

```sh
(
  set -e
  export OPENAI_AUTH=subscription ANTHROPIC_AUTH=subscription
  export OPENAI_API_KEY=''
  export ANTHROPIC_API_KEY=''
  export TYPESAFE_AI_API_KEY=''
  C=anthropic/claude-haiku-5-5,anthropic/claude-sonnet-5-6,anthropic/claude-opus-5-6
  G=openai/gpt-5.6-luna
  npm run eval -- --local-subscription --concurrency 1 --compare models --judge auto \
    --matcher-models "$C" --judge-model "$G"
  sleep 16
  npm run eval -- --local-subscription --concurrency 1 --compare models --judge auto \
    --matcher-model "$G" --judge-models "$C"
)
```

With a single worker, successive Codex calls share a 16-second minimum start interval across the three batches in each command. The pause between commands preserves that interval. Claude calls can run between Codex calls. Allow time for 204 ticket evaluations. See [the cross-provider results](EVALUATION.md#cross-provider-subscription-results) for per-role counts and paired replays.

## Reading the results

Open the `Report` path printed by the command. For a single batch inspect `scores.exact`, `output.summary.byStatus` and `metrics.rows`. A successful command can include individual ticket failures. In comparison reports, inspect each arm’s `score.exact`, `failures`, `roles.judge.reached` (tickets), `roles.judge.calls` (candidate checks), `prompts` and `replay`. Independent runs can yield different matcher outputs. The replay isolates the judge’s effect on the same verified proposals.

## Tier 2 remains separate

A live classifier needs native decision scores from OpenAI Decisions or TypeSafe Jev. Neither CLI supplies them. The [tier and provider comparisons](specs/08-evaluation.md#tier-comparison-report) require separate API credentials and can incur charges. Keep them out of subscription-only runs.
