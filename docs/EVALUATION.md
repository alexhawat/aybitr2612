# Evaluation results

**Current configuration.** The defaults are rules and GPT-6 Luna at 0.80, with Sonnet 5.6 for Anthropic-only matching. Tier 2 and judging require opt-in. Historical results below include same-model pairs that are no longer accepted. All models use the shared matcher. The archived Haiku prompt and 0.70 trial require repeated validation on separate development cases that did not inform the rules. Subscription runs provide development evidence only. The initial three-model API comparison stopped for insufficient credits. The [new API runs](#distinct-model-api-comparison) used explicit model pairs and separate credentials for each provider.

## Frozen API evaluation

**60/64 exact on the independent holdout (93.75%).** The resolver selected an accepted article on all 54 known cases and correctly abstained on all ten unknowns. Four tickets needed a child error before the engineer could proceed. The resolver returned `matched` for all four, so it omitted the instruction to fetch the underlying error. Counting article IDs alone would hide this failure.

**After this run, the status rule changed and has not been re-measured.** Selecting KB-009 or KB-016 now yields `needs_child_error` whatever the wording ([decision D11](DECISIONS.md)). The change was designed from the public knowledge base and public tickets only. The 60/64 above stays the only independent score, and this holdout is retired for independent scoring because its result informed the change. No claim is made about what it would score now.

[PR #64](https://github.com/alexhawat/aybitr2612/pull/64) froze the [manifest](../eval/FREEZE.json) before scoring. On 2026-12-27 the operator verified the hashes and ran development, Set 2 and then the private holdout once each at [`19d2d09`](https://github.com/alexhawat/aybitr2612/commit/19d2d0993bc93d0a7253cb705e9f70dba9e8c4e6). The first two sets informed the rules. Only the third measures independent performance. The private set combines 54 eligible original reviews and ten fresh reviews, excluding the ten retired cases. Its synthetic case mix may differ from production.

| Dataset | Exact | Correct article | Correct no match | Exact via rules | Exact via Luna | False matches |
|---|---:|---:|---:|---:|---:|---:|
| Development | 34/34 | 30/30 | 4/4 | 29/29 | 5/5 | 0 |
| Set 2 | 49/50 | 42/42 | 7/8 | 34/34 | 15/16 | 1 |
| Independent | 60/64 | 54/54 | 10/10 | 3/3 | 57/61 | 0 |

All tickets received a decision. No requests needed a second attempt, and no ticket failed processing. Tier 1 decided 63/84 regression cases (75%) but only 3/64 independent cases (4.69%). Budgeting from regression traffic would substantially understate how often Luna was needed here.

**Why only three Tier 1 decisions?** All 64 tickets went through the [rule engine](../src/lib/rule-engine.ts) in `decide` mode. Each of the 61 remaining trails recorded `none` with zero hits. There were no vetoes or conflicts. Ten were correct abstentions by Luna and six selected articles outside the 24 targeted by rules. The other 45 selected a correct article with a rule, yet no rule satisfied all required patterns and guards. Among 48 cases resolved to a rule-covered article, only 3 triggered a rule (6.25%). The saved trails cannot distinguish a failed pattern from a failed guard. Earlier sets informed rule design, so their higher coverage may reflect familiar wording and log formats.

**Where errors occurred.** On Set 2, Luna selected KB-017 for [INC-37544](NEGATIVE_REGRESSIONS_SET2.md#3-inc-37544--timeout-waiting-for-an-approval-file), an approval-file wait. Tier 1 correctly deferred. The earlier saved run scored 50/50. Both the rule version and model responses can vary across runs. On the holdout, all 50 ordinary matches had the correct status, but child-error recall was 0/4. The [parser](../src/lib/parse.ts) checks for a literal wrapper message after unwrapping. The [renderer](../src/lib/render.ts) uses that flag to set status even when Luna supplies the article. Test wrapper recognition on new development examples before changing the matcher. Any change based on these results needs a fresh independent test.

| Dataset | Luna API calls | Input tokens | Output tokens | Batch seconds | Estimated USD |
|---|---:|---:|---:|---:|---:|
| Development | 5 | 17,883 | 1,281 | 4.815 | 0.00243 |
| Set 2 | 16 | 55,810 | 2,759 | 7.782 | 0.00696 |
| Independent | 61 | 205,689 | 8,116 | 23.446 | 0.02463 |

All 82 calls confirmed `gpt-6-luna` via the OpenAI API with low effort. Reported cached input was zero. Using the [comparison rates](#distinct-model-api-comparison) of $0.10 per million input tokens and $0.50 per million output tokens gives about $0.03402 in total, excluding review costs. This estimate uses recorded usage and does not establish invoice charges.

**Run settings.** Each invocation used `OPENAI_AUTH=api`, `DECISION_PROVIDER=off` and the following arguments after the set name. The matcher threshold was 0.80 with no overrides. The public sets can be rerun with an OpenAI API key.

```sh
npm run eval -- --set dev --tiers 1,3 --judge off --matcher-model openai/gpt-6-luna --concurrency 4
npm run eval -- --set challenge --tiers 1,3 --judge off --matcher-model openai/gpt-6-luna --concurrency 4
```

The operator used the same CLI entry point with `--set heldout` in a private working directory. The [aggregate record](frozen-results.json) includes the private report digests for verification. The holdout has already been scored. Keep it out of routine CI and tuning.

## Anthropic API development runs

**All 34 reviewed development tickets matched their expected outcomes in the default run.** That includes 30 correct articles, three of which required a child error, and four correct abstentions. Under the later status rule INC-38140 also requires a child error, so the reviewed set now has four; this run predates that change. These tickets informed rule design. See the [independent result](#frozen-api-evaluation) for the later Luna run.

### Qualification and setup

All six role checks passed with the API at low effort. The matcher returned the expected article and a verbatim evidence span. The judge confirmed that the article explained the ticket. Each response confirmed the requested model ID.

| Anthropic model ID | Matcher | Judge | Use |
| --- | --- | --- | --- |
| `claude-haiku-5-5` | Pass | Pass | Candidate |
| `claude-sonnet-5-6` | Pass | Pass | Historical default for both roles |
| `claude-opus-5-6` | Pass | Pass | Candidate |

The baseline used the 27-article snapshot, concurrent processing of up to four tickets, default matcher confidence 0.80 and automatic judging. The classifier was inactive. All complete live runs below used Sonnet for each active role. The default run used `npm run eval`. Subsequent rows used the flags shown with `npm run eval --`. The two judge rows are separate runs within one comparison.

| Run in execution order | Exact | Matcher calls | Judge calls | Input tokens | Output tokens | Batch seconds | Mean ms | p50 ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | 34/34 | 5 | 8 | 40,518 | 3,145 | 8.631 | 827.2 | 0.5 | 6,564.9 |
| `--tiers 1` | 29/34 | 0 | 0 | 0 | 0 | 0.019 | 0.7 | 0.3 | 2.7 |
| `--tiers 3` | 34/34 | 34 | 9 | 220,361 | 14,265 | 31.348 | 3,336.5 | 2,843.6 | 7,585.6 |
| `--tiers 1,3` | 34/34 | 5 | 8 | 40,518 | 3,370 | 9.211 | 886.9 | 0.5 | 7,551.7 |
| `--tiers 1,3 --rules hint` | 34/34 | 34 | 8 | 219,534 | 13,836 | 30.398 | 3,301.4 | 2,852.3 | 7,421.8 |
| `--compare judge` off | 34/34 | 34 | 0 | 209,468 | 12,821 | 26.288 | 2,927.1 | 2,825.4 | 4,311.6 |
| `--compare judge` auto | 34/34 | 34 | 8 | 218,981 | 14,267 | 30.944 | 3,376.3 | 2,905.8 | 7,908.4 |

In the default run rules made 29/34 decisions, the matcher made 1/34 alone and the matcher with judge made 4/34. Each decider was correct on all its decisions. Classifier accuracy is undefined at 0/0. Article accuracy was 30/30, missed matches 0/30, abstention recall 4/4, coverage and decision accuracy 34/34, false matches 0/34, deferrals 0/34 and failures 0/34. Throughput was 3.94 inputs per primary second. All complete chat runs had the same final outcomes. The five rules-only deferrals are explained below.

Elapsed times measure primary batch work. Each configuration ran once. Calls equaled attempts and reported cached input tokens were zero. API spend and cost per ticket are unknown because no provider charge or deployment rate table was available. The two rules-only timings in this appendix are separate observations. Detailed private reports include per-ticket measurements, file hashes, prompt versions and source revisions. The first four rows used `a979b69`, hints used `4040d25`, and the judge comparison used `31eaa74`. Only documentation changed across those revisions.

### What the comparisons establish

- Letting rules decide reduced calls from 43 to 13 versus chat alone. Passing rules as hints still required 34 matcher calls. The tier subset was run individually because the full matrix requires a decision provider. OpenAI Decisions and TypeSafe were unavailable, so their comparison remains unmeasured.
- In the judge comparison, automatic judging checked eight candidates across four tickets. Judge calls used 9,513 input and 1,161 output tokens with zero retries and 14.458 seconds of cumulative stage time. The observed batch difference was +4.656 seconds. Mean, p50 and p95 ticket latency changed by +449.2, +80.4 and +3,596.8 ms. Exact and false-match rates changed by zero percentage points. Neither run failed any tickets. The dollar difference is unknown.
- Both raw matcher and final choices scored 34/34 in each judge arm. Replaying the same verified answers from the enabled run with judging off scored 34/34. There were zero corrections, regressions or changes between wrong answers. Neither the independent runs nor the replay establishes a general benefit from judging.
- Low effort produced no observed errors on these completed development runs. No other effort level was tested.

### Interrupted API comparison

The three-model matcher comparison stopped yielding valid responses after four Sonnet tickets. The provider rejected the remaining 98 requests for insufficient credits. No model completed that comparison. All three arms are excluded from rankings. Qualification establishes that each ID works in its role on the synthetic test case.

## Claude Code subscription results

Wave 0080 accepts explicitly labelled subscription development measurements under [decision D8](../plans/0080-data-and-freeze-wave-plan.md#decisions). These runs used the registered Mastra workflow with Claude Code handling the chat calls. The API baseline above exercises the Mastra agent integration. Compare models within the same transport. CLI timing includes process startup. Subscription cost and token totals were unavailable in the reports.

### Matcher comparison

At `399a61ca38ac7a01d73ff0ded60812f24812aaeb` all three Claude models passed both synthetic role checks. Each then processed the same 34 reviewed development tickets against the pinned 27-article snapshot at low effort and concurrency four. Rules, classifier and judge were off. Verification and one repair remained active. The threshold was 0.80. All calls confirmed the requested model. No response was reused across runs.

| Matcher in run order | Exact | Correct articles | Correct abstentions | False matches | Failed | Calls | Batch seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sonnet 5.6 | 34/34 | 30/30 | 4/4 | 0/34 | 0/34 | 34 | 35.77 |
| Haiku 5.5 | 26/34 | 22/30 | 4/4 | 0/34 | 8/34 | 41 | 74.58 |
| Opus 5.6 | 34/34 | 30/30 | 4/4 | 0/34 | 0/34 | 34 | 49.77 |

**Keep Sonnet 5.6.** It tied Opus on exact accuracy and finished sooner in this run. One batch per model cannot establish a lasting speed advantage. Haiku proposed the expected article in each failed case, but its supporting quote was absent from the ticket after normalization. An unverified answer earns zero credit.

| Ticket | Haiku proposal | Verification outcome |
| --- | --- | --- |
| INC-52445 | KB-024 | No candidate retained valid evidence |
| INC-29772 | KB-011 | One alternative survived, selected article failed verification |
| INC-16328 | KB-014 | No candidate retained valid evidence |
| INC-57931 | KB-006 | One alternative survived, selected article failed verification |
| INC-86387 | KB-002 | One alternative survived, selected article failed verification |
| INC-17602 | KB-011 | No candidate retained valid evidence |
| INC-21265 | KB-004 | Two alternatives survived, selected article failed verification |
| INC-61993 | KB-026 | Two alternatives survived, selected article failed verification |

### Sonnet threshold selection

The subscription sweep used Sonnet 5.6 as matcher and automatic judge. The classifier stayed disabled. All trials passed the availability, false-match, failure and article gates. Each had zero false matches and zero failures across 34 inputs.

| Rules | Confidence | Exact | Correct articles | Judged tickets | Calls | Batch seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Off | 0.80 | 34/34 | 30/30 | 4 | 44 | 47.89 |
| Off | 0.70 | 34/34 | 30/30 | 4 | 44 | 45.96 |
| Off | 0.90 | 33/34 | 29/30 | 9 | 48 | 50.04 |
| On, recheck | 0.80 | 34/34 | 30/30 | 4 | 15 | 14.81 |

The 0.90 trial missed one known article. Its aggregate trial record does not identify the ticket. The 0.80 and 0.70 trials tied on exact matches and calls, so the specified higher-confidence tie-break retained **0.80**. Tuning wrote to an isolated copy. The tracked default already has this value. The rules-enabled recheck passed. The incomplete API comparison is excluded throughout.

### Haiku evidence experiments

Two exploratory Claude Code runs used separate copies of the original matcher on the same development set. Only instructions changed. The 12-character minimum, case-sensitive verification, disabled judge and repair budget stayed fixed. These follow-ups informed the analysis and did not replace any benchmark above.

| Prompt change | Exact | False matches | Failures | Calls | Batch seconds |
| --- | ---: | ---: | ---: | ---: | ---: |
| Prefer one continuous 12–60 character span from one line, verify it occurs literally and put the explanation in reasoning | 33/34 | 1/34 | 0/34 | 34 | 60.31 |
| Also require a cause that explains the specific component and operation, abstaining on superficial similarity | 33/34 | 0/34 | 0/34 | 34 | 59.48 |

The shorter-quote run chose KB-015 for INC-84115, confusing an offline integration runtime with a database network error. The second version avoided that error but abstained on INC-61993, a yard-discrepancy report covered by KB-026. Both variants remain experimental.

## Subscription reruns

These are development results. [Reproduction commands](SUBSCRIPTION_TESTS.md) use the same 34 reviewed tickets and 27 articles. No challenge or holdout labels were used. All Claude requests used low effort, four workers and the Claude Code subscription. Every reported Claude model ID was confirmed. API-equivalent spend, subscription cost per input, token counts and cache savings are unknown. CLI times include process startup. Batches overlapped, so these timings cannot establish a stable speed ranking.

The isolated Claude source matches `9b95d2a` with the local token adapter from `399a61c`. The first reports inherited parent Git revision `4e6856f` while the code was being committed. We verified the source files against those two revisions and checked the input and prompt hashes. The original common matcher threshold was 0.80. All model comparisons continue to use 0.80 even after tuning. The judge-policy comparisons below also preceded the Haiku override.

### Matcher only

Every ticket reached tier 3 without rules, classifier or judge. Raw is the pre-verification choice count. Exact includes verification and rendering. Both counts are out of 34. Haiku 5.5 used [experimental instructions](experiments/matcher-haiku.json). Sonnet 5.6 and Opus 5.6 use the original prompt. This compares historical combinations of model and prompt. The earlier shared-prompt trial remains above.

| Matcher | Judge | Exact | Raw | False matches | Failed | Matcher calls | Tickets judged | Judge calls | Batch s | Mean / p50 / p95 ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Haiku | Off | 33 | 33 | 0 | 0 | 34 | 0 | 0 | 59.45 | 6595 / 6086 / 8837 |
| Sonnet | Off | 34 | 34 | 0 | 0 | 34 | 0 | 0 | 36.85 | 4239 / 4068 / 6013 |
| Opus | Off | 34 | 34 | 0 | 0 | 34 | 0 | 0 | 48.07 | 5541 / 5619 / 6804 |

The new Haiku run replicated the second experiment. It abstained on INC-61993 (KB-026), with no invalid evidence failures. That improves on 26/34 with the original prompt. The development cases influenced the change, so the improvement needs independent testing.

### Automatic judging across the nine Claude pairs

Each row is a new tier 3 run. Read across rows with the same matcher to compare judges. All judges received the same static prompt. Each judge call checks a single candidate.

| Matcher | Judge | Exact | Raw | False matches | Failed | Matcher calls | Tickets judged | Judge calls | Batch s | Mean / p50 / p95 ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Haiku | Haiku | 33 | 33 | 0 | 0 | 34 | 10 | 17 | 76.34 | 8516 / 6555 / 16840 |
| Haiku | Sonnet | 34 | 33 | 0 | 0 | 34 | 8 | 13 | 68.10 | 7827 / 6509 / 15315 |
| Haiku | Opus | 33 | 33 | 0 | 0 | 34 | 8 | 15 | 74.35 | 8407 / 6653 / 17741 |
| Sonnet | Haiku | 34 | 34 | 0 | 0 | 34 | 4 | 10 | 47.90 | 5248 / 4025 / 14001 |
| Sonnet | Sonnet | 34 | 34 | 0 | 0 | 34 | 5 | 10 | 47.13 | 5135 / 4120 / 11206 |
| Sonnet | Opus | 34 | 34 | 0 | 0 | 34 | 5 | 10 | 48.01 | 5161 / 3756 / 15959 |
| Opus | Haiku | 34 | 34 | 0 | 0 | 34 | 4 | 12 | 61.32 | 6837 / 5573 / 17311 |
| Opus | Sonnet | 33 | 34 | 0 | 0 | 34 | 5 | 13 | 59.68 | 6524 / 5560 / 14670 |
| Opus | Opus | 34 | 34 | 0 | 0 | 34 | 4 | 12 | 59.60 | 6639 / 5406 / 16706 |

Cumulative role time can exceed batch time under concurrency. The paired replay removes judging from each run’s own verified proposals. Rows below follow the matrix order.

| Row | Matcher s | Judge s | Matcher retries | Judge retries | Corrections | Regressions | Changed wrong answers |
|---:|---:|---:|---:|---:|---|---|---|
| 1 | 224.79 | 64.68 | 0 | 0 | INC-61993 | INC-21265 | — |
| 2 | 228.25 | 37.81 | 0 | 0 | INC-61993 | — | — |
| 3 | 231.97 | 53.81 | 0 | 0 | INC-61993 | INC-52445 | — |
| 4 | 143.49 | 34.89 | 0 | 0 | — | — | — |
| 5 | 144.51 | 30.03 | 0 | 0 | — | — | — |
| 6 | 140.13 | 35.31 | 0 | 0 | — | — | — |
| 7 | 190.16 | 42.23 | 0 | 0 | — | — | — |
| 8 | 183.61 | 38.14 | 0 | 0 | — | — | INC-21265 |
| 9 | 183.67 | 42.02 | 0 | 0 | — | — | — |

All three Haiku arms recovered KB-026 on INC-61993. The Haiku judge also rejected KB-004 on INC-21265 and the Opus judge rejected KB-024 on INC-52445. With Opus matching and Sonnet judging, INC-21265 was already wrong under the off-policy replay. Sonnet as matcher scored 34/34 with all three judges and without one. These results supported the Anthropic-only matcher choice. The limited paired samples cannot identify a universally better judge.

For each fixed matcher, the counts of identical routed candidate lists were as follows. In every nonempty subset both judges were correct on every shared input. Different candidate lists and routing confound the full-batch comparisons.

| Matcher | Haiku vs Sonnet | Haiku vs Opus | Sonnet vs Opus |
|---|---:|---:|---:|
| Haiku | 0 | 1 | 1 |
| Sonnet | 2 | 2 | 3 |
| Opus | 1 | 4 | 1 |

### Haiku matcher with Sonnet judge

Each experiment started with an independent off run. The changes compare enabled minus off. All four runs had zero false matches and processing failures. Costs and cost differences are unknown.

| Experiment | Policy | Exact / 34 | Matcher calls | Tickets judged | Judge calls | Judge retries | Judge s | Batch s | Mean ms | p50 ms | p95 ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| auto | off | 32 | 34 | 0 | 0 | 0 | 0.0 | 58.42 | 6551 | 6382 | 8835 |
| auto | auto | 33 | 34 | 7 | 12 | 0 | 35.94 | 68.97 | 7728 | 6658 | 15065 |
| | Change | +2.94 pp | | | | | | +10.55 | +1177 | +276 | +6230 |
| always | off | 33 | 34 | 0 | 0 | 0 | 0.0 | 60.37 | 6750 | 6338 | 9614 |
| always | always | 32 | 34 | 34 | 42 | 0 | 125.12 | 92.63 | 10322 | 9641 | 15418 |
| | Change | -2.94 pp | | | | | | +32.26 | +3572 | +3304 | +5803 |

The automatic comparison’s off run missed INC-21265 and INC-61993. On the enabled run’s identical proposals, removing judging scored 34/34. Judging rejected KB-009 on INC-76510, a regression. The separate always-on baseline missed INC-61993. Replaying the always-on arm scored 32/34 both ways. Judging corrected INC-52445 and INC-61993 but lost INC-76510 and INC-26226 (KB-010). Neither replay changed one wrong answer into another.

### Rules, hints and audit

Rules alone scored 29/34 with five deferrals. With tiers 1 and 3, both Haiku and Sonnet matching scored 34/34 with Sonnet judging. Each needed five matcher calls and eleven candidate checks across five tickets. Passing rules as hints to Haiku scored 34/34 with 34 matcher calls and thirteen checks across seven tickets. A separate Sonnet audit agreed with all 29 rule decisions, with both sides correct and zero audit errors. The primary audit run scored 34/34.

Tier 2 was disabled for these subscription runs. See the [subsequent API tests](#distinct-model-api-comparison) for OpenAI Decisions. The provider comparison still needs a TypeSafe key.

### Haiku confidence tuning

With Sonnet judging automatically, the classifier disabled and rules off, all three trials passed the development gates with zero false matches and zero failures. The rules-enabled recheck passed. The 0.70 override was experimental and has been removed. Each setting made fresh calls, so small differences may reflect sampling.

| Confidence | Exact | Matcher calls | Judge calls | Batch s |
|---|---:|---:|---:|---:|
| 0.80 | 33/34 | 34 | 12 | 68.15 |
| 0.70 | 34/34 | 34 | 13 | 68.03 |
| 0.90 | 32/34 | 34 | 28 | 77.39 |
| 0.70 with rules | 34/34 | 5 | 10 | 23.78 |

A fresh tier 3 run loaded the experimental override from `eb971f9` with the token adapter from PR #46. It scored 33/34 in 67.01 seconds with no failures or false matches. Haiku made 34 calls. Sonnet checked seven tickets in twelve calls and rejected the correct KB-009 proposal on INC-92238. This independent execution uses the same development cases. It illustrates the variation between runs.

### ChatGPT subscription diagnostics

Codex CLI 0.146.0 rejected both configured API candidates on the tested ChatGPT account. The account listed `gpt-5.6-luna`. We requested it explicitly for both roles. Synthetic matcher and judge outputs passed their task checks, but Codex omitted the served ID. Exclude these diagnostics from model rankings and frozen selection.

HTTP 429 interrupted the initial parallel runs. In the automatic comparison 31 and 32 tickets failed in the off and enabled arms. In the always-on comparison 31 and 34 failed. Neither enabled arm reached the judge. Serial calls without pacing still failed on 29 tickets and reached judging on seven. Those batches measure availability under load and cannot establish model quality.

The paced run at `fbeaf53` used `npm run batch:chatgpt -- --judge always`, one worker, low effort and a 16-second minimum between logical calls. All 34 tickets reached the matcher. There were 38 matcher calls including four repairs, 38 judge calls across 32 tickets and no reported 429s. The 1,204.43 seconds include deliberate waiting. Do not compare this timing with four-worker Claude batches.

| Diagnostic | Result |
|---|---:|
| Raw choice under the scoring protocol, counting processing failures as wrong | 32/34 |
| Verified results replayed without the judge | 31/34 |
| Final exact with all eligible answers judged | 30/34 |
| Correct articles | 27/30 |
| Correct abstentions | 3/4 |
| False matches | 0/34 |
| Failed evidence verification | 2/34 |

The initial answer field agreed with the labels on every ticket. That alone cannot authorize an answer. INC-52445 and INC-18108 had no verified candidates after repair. On INC-16328 the proposed KB-014 did not survive verification. The judge rejected the remaining KB-009 alternative, changing one wrong outcome to another. On INC-26226 the judge rejected a correct KB-010 proposal. The [paired replay](../src/lib/eval/judge-replay.ts) on the same saved proposals showed one regression and no corrections. The 31/34 figure is a replay, with no separate live timing. No model ID was confirmed by the CLI in any of the 76 calls.

## Cross-provider subscription results

The [mixed-role commands](SUBSCRIPTION_TESTS.md#cross-provider-comparisons) pair Claude Code and ChatGPT through Codex. Both use subscriptions with API keys disabled. The runs used `3f75af6` with the setup-token adapter from [PR #46](https://github.com/alexhawat/aybitr2612/pull/46). Each pairing starts fresh on the same 34 reviewed development tickets and 27 KB articles. Only tier 3 runs, with low effort, automatic judging and a common 0.80 threshold, including Haiku. Only the Haiku 5.5 matcher uses the special prompt. Sonnet and Opus are version 5.6.

ChatGPT denotes the requested `openai/gpt-5.6-luna`. Codex omitted served IDs, so these results are diagnostic and excluded from rankings. All comparisons use one worker with at least 16 seconds between Codex calls. Batch and ticket times include pacing. Comparing these times with the four-worker Claude runs would be misleading. Costs and token totals are unavailable.

Raw counts the first matcher choice under the scoring protocol. Replay off removes judging from that same run’s verified proposals. Exact counts the final outcomes. Each count is out of 34. Judge calls count individual candidate checks.

### Claude matching and ChatGPT judging

| Matcher | Judge | Raw | Replay off | Exact | False matches | Failed | Matcher calls | Tickets judged | Judge calls | Batch s | Mean / p50 / p95 ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Haiku | ChatGPT | 34 | 34 | 33 | 1 | 0 | 34 | 8 | 12 | 357.49 | 10513 / 7036 / 28673 |
| Sonnet | ChatGPT | 34 | 34 | 33 | 1 | 0 | 34 | 4 | 8 | 254.38 | 7481 / 4614 / 43632 |
| Opus | ChatGPT | 34 | 34 | 33 | 1 | 0 | 34 | 4 | 9 | 310.88 | 9143 / 6153 / 44214 |

All three matchers correctly abstained on INC-84115, an offline integration runtime. In each run the ChatGPT judge accepted KB-015, a database network article. That changed a correct abstention into a false match each time. The replays showed no corrections. This is one repeated development case, not three distinct mistakes. All Claude matcher IDs were confirmed. There were no unavailable judges or processing failures.

### ChatGPT matching and Claude judging

| Matcher | Judge | Raw | Replay off | Exact | False matches | Failed | Matcher calls | Tickets judged | Judge calls | Batch s | Mean / p50 / p95 ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ChatGPT | Haiku | 34 | 33 | 33 | 1 | 0 | 38 | 5 | 11 | 620.1 | 18237 / 16892 / 31353 |
| ChatGPT | Sonnet | 34 | 32 | 32 | 1 | 0 | 37 | 6 | 15 | 616.02 | 18117 / 16347 / 31336 |
| ChatGPT | Opus | 34 | 34 | 34 | 0 | 0 | 38 | 4 | 7 | 642.74 | 18903 / 16656 / 44719 |

ChatGPT proposed the correct first choice on every ticket in all three batches. Verification sometimes rejected the evidence for that choice and retained only alternatives. Each Claude judge saw only the verified candidates. On the same proposals, replaying with judging off produced exactly the same number of correct outcomes in each batch. No Claude judge corrected a wrong outcome or overturned a correct one.

| Run | Ticket | Correct proposal removed | What the judge did |
|---|---|---|---|
| Haiku judging | INC-57931 | KB-006 | Accepted KB-005 |
| Sonnet judging | INC-57931 | KB-006 | Rejected KB-005 and KB-009, producing no match |
| Sonnet judging | INC-86748 | KB-003 | Accepted KB-004 |

With Opus judging, both tickets retained their correct articles and bypassed the judge. Opus checked four other tickets. Only one ticket had identical routed candidate lists in the Haiku and Sonnet runs, and both got it right. Neither comparison with Opus had any such shared inputs. The 34/34 result therefore provides little evidence for choosing a judge. Keep the existing defaults.

### Cross-provider checks

Across the six runs, all 204 evaluations of the 34 tickets completed and neither CLI reported rate limiting. All Claude judge IDs were confirmed. There was one matcher retry on INC-86414 in the ChatGPT and Opus run, and no judge retries or unavailable judges. Cumulative role seconds exclude deliberate pacing. The first three rows used ChatGPT as judge and the last three used it as matcher.

| Matcher | Judge | Matcher s | Judge s | Exact change vs first row in direction | Batch change s |
|---|---|---:|---:|---:|---:|
| Haiku | ChatGPT | 240.75 | 72.25 | 0 pp | 0.00 |
| Sonnet | ChatGPT | 163.74 | 46.43 | 0 pp | −103.11 |
| Opus | ChatGPT | 204.46 | 53.97 | 0 pp | −46.61 |
| ChatGPT | Haiku | 307.35 | 47.36 | 0 pp | 0.00 |
| ChatGPT | Sonnet | 319.81 | 53.36 | −2.94 pp | −4.07 |
| ChatGPT | Opus | 352.80 | 29.27 | +2.94 pp | +22.64 |

## API cost projections and judge value

**In the historical Claude comparison, rules followed by Haiku without a judge was the lowest-cost candidate reaching a decision on all 34 tickets.** On the saved rules-first batch, removing Sonnet judging in replay left one missed article. Keeping the judge recovered that article at an estimated additional $1.26 per 1,000 inputs. This is a candidate for further evaluation. The default configuration is unchanged.

### Cost per ticket and at scale

These estimates use [Anthropic standard API prices](https://platform.claude.com/docs/en/about-claude/pricing#model-pricing) checked on 2026-12-27. Rates are USD per million tokens, with Haiku requests below 100,000 input tokens. Recheck prices before budgeting.

| Model | Input | Output |
|---|---:|---:|
| Haiku 5.5 | $0.10 | $0.50 |
| Sonnet 5.6 | $2.00 | $10.00 |
| Opus 5.6 | $4.00 | $20.00 |

| Configuration | Dev exact | Matcher / judge calls per 34 | USD per ticket | USD per 1,000 | USD per million |
|---|---:|---:|---:|---:|---:|
| Rules only | 29/34 (85.3%) | 0 / 0 | 0 | 0 | 0 |
| Rules + Haiku, judge off (replay) | 33/34 (97.1%) | 5 / 0 | 0.000123 | 0.12 | 123 |
| Rules + Haiku, automatic Sonnet judge | 34/34 (100%) | 5 / 11 | 0.001381 | 1.38 | 1,381 |
| Rules + Sonnet, judge off (replay) | 34/34 (100%) | 5 / 0 | 0.002459 | 2.46 | 2,459 |
| Haiku only | 33/34 (97.1%) | 34 / 0 | 0.000805 | 0.80 | 805 |
| Haiku, automatic Haiku judge | 33/34 (97.1%) | 34 / 17 | 0.000900 | 0.90 | 900 |
| Haiku, automatic Sonnet judge | 34/34 (100%) | 34 / 13 | 0.002269 | 2.27 | 2,269 |
| Sonnet only | 34/34 (100%) | 34 / 0 | 0.016093 | 16.09 | 16,093 |

The rows use the [rules-first checks](#rules-hints-and-audit) and [standalone and paired Claude batches](#subscription-reruns) at 0.80, before the Haiku override. Replay rows reuse the saved verified proposals and remove judge calls. Each volume is rounded independently. Rules alone deferred five cases. No row includes tier 2, infrastructure, review labor, cache or batch discounts. Subscription quota and actual bills cannot be inferred from these projections.

**How to reproduce the estimates.** Use measured Sonnet API tokens as a proxy for each role because the subscription reports lack comparable billing data. Multiply each token count by the corresponding input or output rate, divide by one million, sum both roles and divide by 34 for the average per incoming ticket. Scale the judge totals by the observed number of candidate checks divided by eight. For example, the five rules-first Haiku calls cost an estimated (31,005 × $0.10 + 2,161 × $0.50) / 1,000,000 = $0.004181 per 34 inputs.

| Sonnet API sample | Matcher input / output tokens | Judge input / output tokens |
|---|---:|---:|
| Rules first, 5 matcher calls and 8 checks | 31,005 / 2,161 | 9,513 / 1,209 |
| Tier 3 only, 34 matcher calls and 8 checks | 209,468 / 12,821 | 9,513 / 1,161 |

The second row combines the independent judge-off matcher sample and the judge portion of the enabled sample. Different prompts and output lengths affect actual Haiku consumption. The biggest uncertainty for rules-first deployments is how often new tickets pass through the rules to the matcher. The observed 5/34 rate comes from tickets used to develop those rules.

### What the judge changed

Independent runs measure end-to-end accuracy, calls and latency. To isolate the judge, [paired replay](../src/lib/eval/judge-replay.ts) renders the same verified proposals with judging disabled and compares both outcomes with the reviewed labels. A correction turns a wrong outcome into a correct one. A regression does the reverse. Changes between two wrong outcomes count as neither. The following rows use one automatic tier 3 run per pair with no classifier or rules.

| Matcher | Judge | Corrections | Regressions | Net correct tickets |
|---|---|---:|---:|---:|
| Haiku | Haiku | 1 | 1 | 0 |
| Haiku | Sonnet | 1 | 0 | +1 |
| Haiku | Opus | 1 | 1 | 0 |
| Sonnet | Haiku | 0 | 0 | 0 |
| Sonnet | Sonnet | 0 | 0 | 0 |
| Sonnet | Opus | 0 | 0 | 0 |
| Haiku | ChatGPT | 0 | 1 | −1 |
| Sonnet | ChatGPT | 0 | 1 | −1 |
| Opus | ChatGPT | 0 | 1 | −1 |

These are repeated observations on the same small set. All three Claude judges recovered INC-61993 for Haiku. ChatGPT made the same false match on INC-84115 three times, and its served model ID was unconfirmed. On a fresh Haiku run at 0.70, Sonnet corrected INC-61993 but lost INC-92238. The [always-on test](#haiku-matcher-with-sonnet-judge) also broke even with two corrections and two regressions.

For a cost-sensitive deployment, compare rules followed by Haiku with judging off, the same path with automatic Sonnet judging, and rules followed by Sonnet with judging off on human-reviewed Set 2. Keep deterministic evidence verification and the single repair allowance in all three. Check false matches, missed articles, failures and calls separately. Select a configuration before the independent holdout run. A single recovered ticket on development data does not establish a reliable return on judge spend.

## Development baseline with rules only

Run `npm run eval -- --tiers 1` from the repository root. This uses the pinned 27-article snapshot, excludes the classifier and chat stages, and makes zero provider calls. The report in `out/eval/` records the source revision, file hashes, settings, per-ticket predictions and timings.

| Metric | Count | Rate |
| --- | ---: | ---: |
| Exact status and article | 29/34 | 85.29% |
| Correct article among known causes | 29/30 | 96.67% |
| False matches | 0/34 | 0% |
| Missed matches by explicit abstention | 0/30 | 0% |
| Correct abstentions | 0/4 | 0% |
| Decision coverage | 29/34 | 85.29% |
| Accuracy among decisions | 29/29 | 100% |
| Deferrals | 5/34 | 14.71% |
| Processing failures | 0/34 | 0% |

At `8c0d05f`, the primary batch took 17.96 ms in one local run at concurrency four. Model spend was $0. This timing excludes CLI startup and is a single observation.

All 29 decisions came from rules. Of those, 26 selected an article directly and three directed the engineer to a child error. With the later status rule the same 29 rule decisions split 25 and four, all exact against the amended labels. No other decider ran, so accuracy for each other decider is undefined. Deferrals earn zero exact credit. A rule miss alone cannot establish that the KB lacks a relevant article.

### Five unresolved tickets

| Ticket | Reviewed outcome | Why the rules stopped |
| --- | --- | --- |
| INC-21889 | No match | A storage authorization failure differs from the SQL permission failure in KB-008. |
| INC-84115 | No match | An offline integration runtime lacks the database network symptoms of KB-015. |
| INC-18108 | No match | The secret was inaccessible. The snapshot has no article for that cause. |
| INC-85642 | No match | The duplicate key occurred on the watermark table. The other duplicate-key fixes target different tables. |
| INC-61993 | KB-026 | The report describes yard occupancy discrepancies across blocks without a pipeline error signature. |

## Review and freeze procedure

**Preserve the original review.** Retain all 64 answers privately. Exclude the [ten public regression cases](NEGATIVE_REGRESSIONS_HOLDOUT.md) by ID regardless of the reviewer’s decisions. Preserve the remaining 54 reviewed answers if independent. After validating the first export, provide a separate review of ten independently written replacements. Join by ticket ID, never by position. Require 54 retained plus ten newly reviewed cases, unique IDs, one reviewed label per ticket and no overlap before freezing. Keep raw exports and reviewer metadata private. Never score the original 64 as an independent set.

1. Keep the 50 Set 2 proposals separate from the human review export. Convert a complete export with `node --import tsx scripts/review-to-labels.ts eval/golden-set2-proposed.json hitl/aybi-set2-review.raw.jsonl out/set2-review/converted.json`. Verify the answers against the published labels locally. Keep raw exports and identifying metadata private. The public file uses reviewer role and date. The converter refuses to replace an existing file.
2. After independent authorship and human review, place the fresh tickets and labels at the paths in the protocol. Run `node --import tsx scripts/freeze.ts data`. The check compares IDs and normalized text with development, Set 2 and the ten retired cases. It reports counts and rejects overlap. The near-duplicate heuristic uses a Jaccard similarity of at least 0.8 on contiguous three-token sequences after removing header and URL lines. It can miss paraphrases.
3. Commit the data hashes. Select the API configuration after review. For automatic judging, set `MATCHER_MODEL` and `JUDGE_MODEL` to different qualified model IDs. For example, with tiers 1 and 3 use `OPENAI_AUTH=api ANTHROPIC_AUTH=api node --env-file=.env --import tsx scripts/freeze.ts config --tiers 1,3 --judge auto --matcher-model "$MATCHER_MODEL" --judge-model "$JUDGE_MODEL"`. For matcher-only scoring use `--judge off` and omit the judge model. Use the same environment override and evaluation flags for each subsequent run. The manifest excludes credentials.
4. Commit the completed manifest, run `node --import tsx scripts/freeze.ts verify`, then check dev and challenge at that revision. Use the same flags and authentication modes for one held-out evaluation. A mismatched freeze stops evaluation before model calls. A change informed by its result retires the set to regression use.

The [frozen settings](../eval/FREEZE.json) select rules first and OpenAI Luna only for deferrals. The 64 independently reviewed cases had zero ID and zero near-text overlaps with development, Set 2 or the retired fixtures. Private review files and row reports stay with the operator. Public CI checks the KB and settings. Full verification requires the private inputs. The optional decision-provider comparison requires both decision APIs.

## Distinct-model API comparison

The tests used the runtime from `08d4ed4`. Later batches ran at `0c51786` with the same runtime, prompts, data and thresholds. All ten smoke probes passed at low effort. Each of GPT-6 Luna, GPT-6.3 Astra, Claude Haiku 5.5, Claude Sonnet 5.6 and Claude Opus 5.6 returned the expected synthetic answer and confirmed its requested ID in both roles. The full ticket comparison uses Luna, Haiku and Sonnet. Astra and Opus were smoke-tested only in this round.

Use the 27-article snapshot, shared matcher prompt, 0.80 threshold, concurrency four and API authentication for both providers. Each pair runs independently with `--tiers 3` and `--tiers 1,3`. Tier 2 is disabled in this matrix. Select `--judge off` without a judge model for the baseline, or use `--judge auto` with a different model. For example, run Luna with Haiku as follows.

```sh
export OPENAI_AUTH=api ANTHROPIC_AUTH=api
npm run eval -- --tiers 3 --matcher-model openai/gpt-6-luna --judge auto --judge-model anthropic/claude-haiku-5-5
npm run resolve -- data/tickets-set2.json --offline-kb --out out/set2-luna-haiku.json --tiers 3 --matcher-model openai/gpt-6-luna --judge auto --judge-model anthropic/claude-haiku-5-5
```

The evaluator scores the 34 reviewed development tickets. The resolver saves Set 2 predictions without reading proposed answers. Human labels are required to score those predictions. All comparisons exclude the independent holdout.

Each row below represents two batches, 34 reviewed development tickets and 50 challenge tickets scored later. Exact results, false matches and paired judge effects use only the 34 reviewed cases. Failures are processing outcomes, including exhausted evidence checks. They count against exact accuracy. Model calls and estimated costs cover all 84 inputs in the row. Tier 1 decided 29 development tickets and 25 Set 2 tickets. The remaining 30 reached the matcher when rules were enabled.

Costs use the input, cached input and output token counts reported by the APIs. The standard short-context rates per million tokens were $0.10 / $0.01 / $0.50 for [GPT-6 Luna](https://developers.openai.com/api/docs/pricing) and [Claude Haiku 5.5](https://platform.claude.com/docs/en/about-claude/pricing), and $2 / $0.20 / $10 for Sonnet 5.6 on 2026-12-27. The uncached estimate prices the same tokens without read discounts. Provider caching varied across runs, so a lower observed price with a judge does not imply a cheaper judge policy. No prompt caching was explicitly configured.

### Matcher without rules

| Matcher | Judge | Dev exact | False matches | Failures dev / Set 2 | Matcher / judge calls | Judge fixes / regressions on dev | USD with cache reads | USD at uncached rates |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Luna | Off | 33/34 | 0 | 1 / 1 | 87 / 0 | — | 0.0366 | 0.0375 |
| Luna | Haiku | 34/34 | 0 | 0 / 1 | 86 / 18 | 0 / 0 | 0.0135 | 0.0409 |
| Luna | Sonnet | 34/34 | 0 | 0 / 2 | 87 / 12 | 0 / 0 | 0.0539 | 0.0816 |
| Haiku | Off | 31/34* | 0 | 3 / 6 | 87 / 0 | — | 0.0834 | 0.0834 |
| Haiku | Luna | 29/34 | 1 | 1 / 0 | 85 / 46 | 0 / 0 | 0.0858 | 0.0858 |
| Haiku | Sonnet | 26/34 | 0 | 0 / 0 | 84 / 64 | 0 / 2 | 0.3239 | 0.3239 |
| Sonnet | Off | 34/34 | 0 | 0 / 0 | 84 / 0 | — | 1.3520 | 1.3520 |

### Rules before matching

| Matcher | Judge | Dev exact | False matches | Failures dev / Set 2 | Matcher / judge calls | Judge fixes / regressions on dev | USD with cache reads | USD at uncached rates |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Luna | Off | 34/34 | 0 | 0 / 0 | 30 / 0 | — | 0.0129 | 0.0129 |
| Luna | Haiku | 34/34 | 0 | 0 / 0 | 30 / 14 | 0 / 0 | 0.0069 | 0.0164 |
| Luna | Sonnet | 34/34 | 0 | 0 / 0 | 31 / 12 | 0 / 0 | 0.0474 | 0.0573 |
| Haiku | Off | 34/34 | 0 | 0 / 1 | 30 / 0 | — | 0.0315 | 0.0315 |
| Haiku | Luna | 34/34 | 0 | 0 / 0 | 30 / 31 | 0 / 0 | 0.0339 | 0.0339 |
| Haiku | Sonnet | 34/34 | 0 | 0 / 0 | 30 / 38 | 0 / 0 | 0.1715 | 0.1715 |
| Sonnet | Off | 34/34 | 0 | 0 / 0 | 30 / 0 | — | 0.4905 | 0.4905 |

\* One Haiku matcher attempt on INC-61993 returned no model ID or usage. Exclude that development batch from model rankings. Its failed ticket remains in the denominator and the missing attempt is excluded from all token and cost sums.

### Cost and selection

Across [28 batches](api-comparison.csv), 1,176 ticket evaluations used 811 matcher calls and 235 judge calls. Recorded usage was 4,232,951 input tokens, including 837,274 cached, and 395,240 output tokens. Estimated spend was $0.0837 for OpenAI and $2.6599 for Anthropic, totaling $2.7436. At uncached input rates the same usage would cost $2.8189. These figures exclude smoke probes, the separate tier experiments and the unmetered attempt. They are estimates from reported tokens, not invoices. Batches overlapped, so elapsed times in the CSV include contention.

**Start with rules, Luna and judging off.** This combination cost about $0.013 across 84 inputs at uncached rates and produced no processing failures. All seven rules-first configurations reached 34/34 on development tickets. No judge improved a rules-first development decision in paired replay. Cached reads made the Luna and Haiku pair cheaper in this run, even though its uncached cost was higher. See the [subsequent Set 2 replay](#reviewed-set-2-baseline) before choosing a configuration.

### What changed on development tickets

Compare each automatic run against a [replay](#what-the-judge-changed) of its own verified candidates. A fresh matcher call can produce different quotes. Luna alone failed verification on INC-38140. Its separate runs with Haiku and Sonnet both scored 34/34, but neither judge corrected a ticket in replay.

| Haiku matcher with rules off | Observed errors |
|---|---|
| Judge off | INC-57931, INC-38140 and INC-61993 failed after evidence rejection. |
| Luna judge | INC-52445, INC-21265 and INC-16499 lost their evidence and ended in abstentions. INC-61993 failed verification. On INC-57931 the KB-006 evidence was rejected and Luna accepted KB-005. |
| Sonnet judge | Rejected evidence led to abstentions on INC-52445, INC-95319, INC-57931, INC-21265, INC-92657 and INC-16499. Sonnet also rejected correct low-confidence KB-009 wrapper matches on INC-76510 and INC-39260. Those two regressions were isolated by replay. |

### Separate OpenAI Decisions comparison

Run `npm run eval -- --compare tiers --tier2 openai --matcher-model openai/gpt-6-luna --judge auto --judge-model anthropic/claude-haiku-5-5` with both API modes set. These are additional independent runs on the same 34 development tickets. Luna handles classification through OpenAI Decisions. The chat roles are Luna for matching and Haiku for judging. Tier 1 decides unless marked as hints. Calls include repairs.

| Tiers | Exact | Deferred | Failed | False matches | Classifier / matcher / judge calls |
|---|---:|---:|---:|---:|---:|
| 1 | 29 | 5 | 0 | 0 | 0 / 0 / 0 |
| 2 | 12 | 21 | 0 | 1 | 34 / 0 / 0 |
| 3 | 34 | 0 | 0 | 0 | 0 / 34 / 5 |
| 1, 2 | 29 | 5 | 0 | 0 | 5 / 0 / 0 |
| 1, 3 | 34 | 0 | 0 | 0 | 0 / 5 / 3 |
| 2, 3 | 31 | 0 | 1 | 1 | 34 / 23 / 12 |
| 1, 2, 3 | 34 | 0 | 0 | 0 | 5 / 5 / 3 |
| 1, 3 with hints | 34 | 0 | 0 | 0 | 0 / 34 / 5 |
| 1, 2, 3 with hints | 33 | 0 | 0 | 0 | 34 / 22 / 13 |

In both the standalone check and the Tier 2 arm, the classifier decided 13 cases and got 12 right. INC-41544 went to KB-008 instead of KB-007. The same incorrect article appeared with tiers 2 and 3. That arm also exhausted evidence checks on INC-52445 and lost INC-76510 when the judge rejected a correct wrapper match. Replay showed the same judge regression on INC-76510 with all three tiers in hint mode.

With rules deciding first, the classifier deferred all five remaining tickets. Adding it to tiers 1 and 3 cost five extra calls with no accuracy gain. Keep it off for the cost comparison. The TypeSafe provider comparison and a new classifier threshold sweep remain outside this run.

## Reviewed Set 2 baseline

The [50 human-reviewed labels](../eval/golden-set2.md) confirmed every proposed status and article selection. The original Tier 1 rules at `ba233d6` decided 25 cases correctly and deferred 17 known cases and all eight unknowns. Set 2 informed rule design and remains a regression set.

We scored all 14 saved API batches from the [distinct-model comparison](#distinct-model-api-comparison) offline against the approved labels with the repository scorer. The [CSV](api-comparison.csv) now includes Set 2 scores. Judge corrections and regressions compare each judged batch against the same verified proposals with judging disabled. Independent runs can have different matcher responses.

| Matcher | Judge | Exact without rules | Exact with rules | Fixes / regressions without rules | Fixes / regressions with rules |
|---|---|---:|---:|---:|---:|
| Luna | Off | 48/50 | 50/50 | — | — |
| Luna | Haiku | 49/50 | 49/50 | 0 / 0 | 0 / 1 |
| Luna | Sonnet | 48/50 | 50/50 | 0 / 0 | 1 / 0 |
| Haiku | Off | 42/50 | 48/50 | — | — |
| Haiku | Luna | 45/50 | 47/50 | 1 / 1 | 1 / 1 |
| Haiku | Sonnet | 43/50 | 49/50 | 1 / 1 | 1 / 0 |
| Sonnet | Off | 48/50 | 49/50 | — | — |

With rules and Luna, the Haiku judge introduced an error on INC-44663. The Sonnet judge corrected INC-37544 in its own run. Luna alone and Luna with Sonnet both scored 50/50. At uncached rates across both datasets, those configurations cost about $0.013 and $0.057 respectively. Prefer Luna with judging off for now. The [frozen run](#frozen-api-evaluation) used Luna without judging.

## Tier 1 after the reviewed rule changes

The [reviewed regression tests](../tests/rules-reviewed.test.ts) exercise the real offline workflow against both datasets. R18 added one Set 2 decision and the eight other variants added eight more. The API tables above use the earlier rule set. No model was called for this replay.

| Dataset | Before | After | Incorrect decisions | Deferred known / unknown |
|---|---:|---:|---:|---:|
| Development | 29/34 | 29/34 | 0 | 1 / 4 |
| Set 2 | 25/50 | 34/50 | 0 | 8 / 8 |
| Combined | 54/84 | 63/84 | 0 | 9 / 12 |

This reduces the number of tickets reaching the next tier from 30 to 21 on these inputs. It does not measure end-to-end accuracy on unseen tickets. Run `npm run eval -- --tiers 1` and `npm run eval -- --set challenge --tiers 1` to reproduce both sets without provider credentials.
