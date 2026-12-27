# Evaluation results

**Independent score pending.** Development tickets informed the rules. Set 2 also influenced rule design. Neither estimates performance on unseen tickets. The [evaluation protocol](specs/08-evaluation.md) defines the metrics and the order of experiments.

## Anthropic API development runs

**All 34 reviewed development tickets matched their expected outcomes in the default run.** That includes 30 correct articles, three of which required a child error, and four correct abstentions. These tickets informed rule design. An independent estimate still requires the reviewed holdout.

### Qualification and setup

All six role checks passed with the API at low effort. The matcher returned the expected article and a verbatim evidence span. The judge confirmed that the article explained the ticket. Each response confirmed the requested model ID.

| Anthropic model ID | Matcher | Judge | Use |
| --- | --- | --- | --- |
| `claude-haiku-5-5` | Pass | Pass | Candidate |
| `claude-sonnet-5-6` | Pass | Pass | Existing default for both roles |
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

Wave 0080 accepts explicitly labelled subscription measurements under [decision D8](../plans/0080-data-and-freeze-wave-plan.md#decisions). These runs used the registered Mastra workflow with Claude Code handling the chat calls. The API baseline above exercises the Mastra agent integration. Compare models within the same transport. CLI timing includes process startup. Subscription cost and token totals were unavailable in the reports.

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

The shorter-quote run chose KB-015 for INC-84115, confusing an offline integration runtime with a database network error. The second version avoided that error but abstained on INC-61993, a yard-discrepancy report covered by KB-026. Neither variant is deployed. Before replacing the shared matcher instructions, repeat the comparison across models and check reviewed regression cases. A change to the verifier would require its own evaluation.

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

All 29 decisions came from rules. Of those, 26 selected an article directly and three directed the engineer to a child error. No other decider ran, so accuracy for each other decider is undefined. Deferrals earn zero exact credit. A rule miss alone cannot establish that the KB lacks a relevant article.

### Five unresolved tickets

| Ticket | Reviewed outcome | Why the rules stopped |
| --- | --- | --- |
| INC-21889 | No match | A storage authorization failure differs from the SQL permission failure in KB-008. |
| INC-84115 | No match | An offline integration runtime lacks the database network symptoms of KB-015. |
| INC-18108 | No match | The secret was inaccessible. The snapshot has no article for that cause. |
| INC-85642 | No match | The duplicate key occurred on the watermark table. The other duplicate-key fixes target different tables. |
| INC-61993 | KB-026 | The report describes yard occupancy discrepancies across blocks without a pipeline error signature. |

## Review and freeze procedure

1. Keep the 50 Set 2 proposals separate from the human review export. Convert a complete export with `node --import tsx scripts/review-to-labels.ts eval/golden-set2-proposed.json hitl/aybi-set2-review.raw.jsonl eval/golden-set2.json`. Check the reported changes and the review table before scoring. The converter refuses to replace an existing file.
2. After independent authorship and human review, place the fresh tickets and labels at the paths in the protocol. Run `node --import tsx scripts/freeze.ts data`. The check compares IDs and normalized text with development and Set 2. It reports counts and rejects overlap. The near-duplicate heuristic uses a Jaccard similarity of at least 0.8 on contiguous three-token sequences after removing header and URL lines. It can miss paraphrases.
3. Commit the data hashes. Freeze the selected transport, models, tiers, judge policy, concurrency, prompt fingerprints and thresholds. Run `node --env-file=.env --import tsx scripts/freeze.ts config` with the selected evaluation flags. For the Claude Code path use `ANTHROPIC_AUTH=subscription` and append `--local-subscription --tiers 1,3 --judge auto --matcher-model anthropic/claude-sonnet-5-6 --judge-model anthropic/claude-sonnet-5-6`. The freeze stores modes and model IDs without credentials.
4. Commit the completed manifest, run `node --import tsx scripts/freeze.ts verify`, then check dev and challenge at that revision. Use the same flags and authentication modes for one held-out evaluation. A mismatched freeze stops evaluation before model calls. A change informed by its result retires the set to regression use.

Human reviews, the final freeze and the single held-out run are pending. The optional decision-provider comparison requires both decision APIs.
