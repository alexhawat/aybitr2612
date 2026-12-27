# 08 Evaluation

Score the registered Mastra workflow with `runEvals` and a deterministic code scorer. Keep labels and reviewer notes out of the workflow input. Only a separate qualitative review may assess prose.

## Datasets and independence

| Set | Ticket file | Scoring labels | Use |
| --- | --- | --- | --- |
| `dev` (default) | `data/tickets.json` | [eval/golden.json](../../eval/golden.json) | 34 reviewed examples for development, comparisons and tuning |
| `challenge` | `data/tickets-set2.json` | [reviewed Set 2 labels](../../eval/golden-set2.json) | 50 regression cases. Some already influenced rules |
| `heldout` | `data/tickets-heldout.json` | `eval/golden-heldout.json` | 64 independently reviewed tickets, private operator files |

The [original review](../../hitl/aybi-ground-truth-review.raw.jsonl) is the provenance for dev. A status decision made after a review is recorded in [label amendments](../../eval/label-amendments.json) and applied on top by `applyAmendments` in `scripts/review-to-labels.ts`; the raw review and the proposals are never edited. An amendment may only switch between `matched` and `needs_child_error`. The Set 2 export stays private. Publish the confirmed labels with reviewer role and review date only. [Set 2 proposals](../../eval/golden-set2-proposed.json) are for review only. Never substitute them for approved labels. Require `reviewed_by` and `reviewed_at` on each scored label. If either file or approval is missing, name the affected set and stop before scoring. `all` requires all three sets. Always report each separately.

For the fresh holdout, target two independently written cases per article plus about ten unknown causes, including near-misses. Vary wording, entities, steps and environments. Check IDs and normalized text against development, challenge and [retired regression cases](../NEGATIVE_REGRESSIONS_HOLDOUT.md), review the labels independently, then freeze the input, labels and KB snapshot by content hash before running the final design. Use the [two-batch procedure](../EVALUATION.md#review-and-freeze-procedure) to preserve 54 independent reviews and collect ten new ones. Do not select rules, prompts, models or thresholds using holdout results. If those results inform a change, retire that set to regression use and obtain a new final test.

Validate the [01](01-data-contracts.md) contracts and require nonempty evaluation sets, unique ticket IDs and a one-to-one join of inputs, labels and results by ticket ID. Reject extra, missing or duplicate rows and unknown article IDs. Preserve input order for reporting. Each label has a nonblank `ticket_id`, an `expected_status` of `matched`, `needs_child_error` or `no_match`, and an `expected_article_ids` list of unique loaded IDs. The list is empty exactly for `no_match`. Keep `evidence`, `notes` and review history for people. Never score proposal fields.

### Frozen settings and prompt provenance

The [frozen run](../EVALUATION.md#frozen-api-evaluation) used tiers 1 and 3, rules in `decide`, API matcher `openai/gpt-6-luna`, confidence 0.80, concurrency 4, classifier and judge off. The independent set was scored once. Its four correct article selections with the wrong wrapper status count as exact failures. Use dev and challenge for routine regressions.

[Wave 0080 D8](../../plans/0080-data-and-freeze-wave-plan.md#decisions) permits labelled subscription results for development comparisons and tuning. Final scoring requires API authentication for every active model and rejects `--local-subscription`.

Fingerprint [the static role prompts](../ARCHITECTURE.md#prompt-files) with SHA-256 over UTF-8. For matcher and judge, hash the exact joined instructions. For the classifier, hash the JSON serialization of the ordered pair of instructions and `none` criterion. The separate KB hash covers dynamic choices. Include all three digests in reports and the frozen configuration.

Before any inference for `heldout` or `all`, require a complete freeze matching the loaded holdout hashes, active tiers, rules mode, models, role authentication modes, subscription flag, concurrency, judge policy, thresholds and prompt versions. A missing or mismatched freeze is a configuration error. Keep credentials out of the manifest. Publish [the manifest](../../eval/FREEZE.json) and aggregate metrics only. Public CI checks the KB hash, prompt versions, thresholds and pinned settings. The operator verifies both private hashes before scoring. The evaluated configuration uses Tier 1 decisions, then `openai/gpt-6-luna` over the API at 0.80 with concurrency four. Tier 2 and the judge are off.

The [frozen report](../EVALUATION.md#frozen-api-evaluation) closes the single independent run at `19d2d09`. Preserve the exact status requirement independently of article acceptance. Include child-error recall and per-stage case counts when interpreting the result. A new experiment informed by these findings requires fresh independent cases. Public [aggregate counts](../frozen-results.json) retain each metric’s numerator and denominator. A zero denominator means unavailable.

## Scoring

```text
if result.status != label.expected_status: return false
if result.status == "no_match": return result.articleId is absent
return result.articleId in label.expected_article_ids
```

Only `matched` and `needs_child_error` select an article. Ignore `nearest`. A wrong wrapper status with a correct ID loses exact credit but keeps article credit. A `deferred` or `failed` result earns no exact credit. Neither is a correct abstention. Report numerator and denominator for every rate, using N/A when the denominator is zero.

| Metric | Numerator | Denominator |
| --- | --- | --- |
| Exact match | Correct by the scorer above | All tickets |
| Article accuracy | Selected an acceptable ID | Labels expecting an article |
| False-match rate | Selected an ID outside the acceptable list, including any selection on an unknown | All tickets |
| Missed-match rate | Returned `no_match` on an article-bearing label | Labels expecting an article |
| No-match recall | Correct `no_match` results | Labels expecting no match |
| Decision coverage | Rows with a decider, including conclusive `no_match` | All tickets |
| Deferral rate | `deferred` results | All tickets |
| Failure rate | `failed` results | All tickets |
| Decider share | Results credited to the decider | All tickets |
| Decider accuracy | Exact matches credited to the decider | Results credited to that decider |

Record the source revision, file hashes for tickets, labels, KB and thresholds, prompt versions, resolved models, modes and concurrency with each report. Include [06](06-render-and-output.md) usage and latency per ticket. Put detailed comparison tables and per-error explanations in an evaluation appendix. The design document needs only headline results, limitations and tradeoffs. Label development results clearly when a final score is unavailable.

## Thresholds

All matcher models currently share the 0.80 default. The [Haiku trial](../EVALUATION.md#haiku-confidence-tuning) does not activate an override.

Read [eval/thresholds.json](../../eval/thresholds.json). Except for the controlled matcher threshold in the [model comparison](#model-comparison), for each active stage independently, use the unique `overrides` entry matching `{stage, provider, modelId}`, otherwise `default[stage]`. Use the actual model ID within the named provider. The default must supply both classifier and matcher blocks. Each entry in the `overrides` array has `stage`, `provider`, `modelId` and `values`. Its `values` contains only that stage's complete threshold block, either `{minProbability, minGap}` for classifier or `{minConfidence}` for matcher. Require finite values in [0, 1]. Reject duplicate keys or invalid values. Treat the existing empty `providers` object as an empty `overrides` array. Remove the legacy field on the first successful write. Reject nonempty legacy maps that lack model identity.

### Dev-only selection

`npm run eval -- --tune --judge auto` fixes rules to `off` so all tickets reach the model path. With ordinary rules only one positive dev example reaches that path. Freeze the KB, prompts, providers and models for the sweep.

1. Form the Cartesian product of `classifier.minProbability` in {0.70, 0.80, 0.90, 0.95}, `classifier.minGap` in {0.30, 0.50, 0.80} and `matcher.minConfidence` in {0.70, 0.80, 0.90}. Include the current configuration as a baseline. Hold the classifier block fixed when disabled or hint-only. Reuse recorded responses only for identical request inputs and settings within the sweep.
2. Require zero false matches, zero failed rows and at least 90% article accuracy on dev (27 of 30 positives). These proposed gates apply only to threshold selection. Exclude configurations with unavailable model stages needed for tuning.
3. Maximize exact matches, then minimize primary logical model calls that the configuration would require without cross-configuration reuse. Break remaining ties by higher minimum probability, higher gap, then higher matcher confidence. Apply no untested margin.
4. Recheck the winner with normal rule decisions on dev under the same gates. The recheck is for workflow validation only. If no candidate qualifies or the recheck fails, leave the file unchanged and report why. Otherwise atomically update only the tuned stage/model overrides and retain all others.

## Comparisons

Apply the [same login selection](07-cli-and-config.md#environment-and-provider-selection) to tests, scoring and training runs. Training here means tuning thresholds on development data. No provider weights are updated. Pin low effort for every matcher and judge. Hold authentication mode fixed per provider across arms and label CLI versus API results. Exclude unconfirmed model IDs from model rankings and report unknown subscription costs under [06](06-render-and-output.md). Keep accuracy and timing available even when spend is unknown.

Use `npm run eval -- --compare <name>` on dev. Hold unrelated settings fixed, log each arm and keep comparison results out of the threshold file. Experiment settings take precedence over environment defaults. [07](07-cli-and-config.md) disallows conflicting explicit flags.

| Name | Controlled settings and comparison |
| --- | --- |
| `models` | Vary the matcher, judge or both using the [model comparison](#model-comparison) |
| `judge` | Compare tier 3 alone with judging off and enabled, as defined [below](#judge-comparison) |
| `tiers` | Run the seven [tier plans](07-cli-and-config.md#tier-selection) with normal rule decisions and a fixed classifier provider. Also compare rule hints in `1,3` and `1,2,3` to the corresponding rule-free runs |
| `providers` | Run `2,3` twice, once with OpenAI Decisions and once with Jev. Require `--tier2 typesafe` as opt-in to the comparison and both decision API keys. Keep tier 3 models, authentication and judge policy fixed |
| `audit` | Use the configured workflow with independent comparisons from [06](06-render-and-output.md). Report disagreements over completed comparisons, errors separately, and check both answers against labels |

Run `npm run eval -- --compare providers --tier2 typesafe` to compare the two decision APIs. This command authorizes both classifier calls, including when chat uses subscriptions. Preflight both keys and chat access before starting either arm. Report raw classifier accuracy, decision coverage and downstream calls alongside end-to-end accuracy, cost and timing.

### Tier comparison report

`npm run eval -- --compare tiers` runs each plan independently on the same ordered dev inputs, pinned KB, prompts, model IDs, thresholds and concurrency. Select the classifier with `--tier2` or the environment. Require an enabled classifier and a chat provider. Disable audit and application-level response reuse across plans. Record execution order and provider cache usage. Keep each plan’s results and measurements separate.

Print one row per plan and rule mode. Include input count, decisions, deferrals, failures, coverage, exact accuracy over all inputs and accuracy among decided rows. Show primary logical calls, attempts, token totals, total model USD, USD per input, primary batch seconds, throughput (inputs per primary second), mean and p50/p95 ticket milliseconds. Use [06](06-render-and-output.md#measurements-and-audit) timing and pricing conventions. Divide cost by all inputs, including deferrals and failures. Use nearest-rank percentiles. Unknown full costs remain unknown. Report how many tickets reached each tier and that tier’s cost and elapsed time per reached ticket.

An all-deferred run has zero coverage and N/A accuracy among decisions. For plan `2`, separately score the classifier's top choice from the trail, including hints. Count a correct article or a `none` choice on an expected unknown over **all** inputs. Missing choices count as incorrect. This measures raw prediction quality even when every ticket defers. It does not authorize a fix. For plan `3`, report the equivalent raw matcher metric.

For raw matcher comparisons score the first schema-valid answer before verification or judging, mapping `none` to no selection. Report acceptable-ID or correct-abstention counts over all tickets, counting missing answers as incorrect. Compare the raw answer to the final workflow selection using this same status-independent measure. Count processing failures as incorrect, even for unknown causes. Do not assign wrapper status to raw answers. Report full workflow scores alongside them. For audit comparisons use the evidence-checked answer defined in [06](06-render-and-output.md#measurements-and-audit) and report the same measure on completed pairs. Disagreement alone does not establish an error.

Defer two experiments until the single-key workflow runs. Compare one choice with one boolean question per article only after defining how to handle multiple positive answers. A decision-model judge needs a supported provider, calibrated threshold and rejection-reason policy. Neither experiment is a current CLI option.

### Judge comparison

Run `npm run eval -- --compare judge --judge auto` to compare `--tiers 3 --judge off` with `--tiers 3 --judge auto`. To measure checking every eligible answer, use `npm run eval -- --compare judge --judge always` instead. Neither arm uses rules, classifier hints or audit. Both use the same matcher, evidence validation, repair budget and status renderer. Score final results with the exact scorer, including failures. Raw matcher choice accuracy alone cannot measure this difference.

1. **Measure end to end.** Use two independent runs with the same dev inputs, order, KB, matcher settings, thresholds, pricing and concurrency. Use the timing and pricing fields from the [tier report](#tier-comparison-report). Disable cross-run response reuse. Only chat credentials are required. Record both policies, execution order and cache usage. Report the number of tickets judged, judge calls, retries, tokens, USD and judge-stage time separately. An enabled policy with zero checks must be visible.
2. **Report the difference.** Show both values and enabled minus off for exact accuracy in percentage points, false-match rate, failures, total USD, USD per input, primary batch seconds, mean and p50/p95 ticket milliseconds. Use N/A for a difference with an unknown operand. Compare actual wall clocks under concurrency. Summing judge durations does not measure added batch time.
3. **Isolate the decision effect.** On the enabled run, also replay the off policy in code on each identical pre-judge verification result, without new model calls. Include failures before judging in both scores. Report paired exact accuracy, counts and IDs of corrections and regressions, and changes between wrong answers. Separate this diagnostic from the independent live timings and costs. Live runs can differ because of matcher variability.

### Model comparison

Run `npm run eval -- --compare models` with the [model flags](07-cli-and-config.md#chat-model-selection). Use tier 3 alone on dev with the pinned snapshot, no hints and no audit. Choose one question per run.

| Question | Configuration | Interpretation |
| --- | --- | --- |
| Which matcher works best independently? | `--matcher-models` with `--judge off` | Score the verified matcher result, including abstentions and failures. |
| Which judge helps a fixed matcher? | `--matcher-model` with `--judge-models` | Use `--judge always` for maximum eligible coverage or `auto` for expected operating cost. |
| Which combination should we deploy? | Both lists, judging enabled | Run every pair from disjoint lists. A provider may appear on both sides. |

For example, this compares six combinations (three matchers × two judges) with the same conditional judge policy.

```sh
npm run eval -- --compare models --judge auto \
  --matcher-models openai/gpt-6.3-astra,anthropic/claude-sonnet-5-6,anthropic/claude-opus-5-6 \
  --judge-models openai/gpt-6-luna,anthropic/claude-haiku-5-5
```

Resolve each omitted active list to one model using [07](07-cli-and-config.md). Hold the judge fixed when varying only matchers. Judging defaults to off. With `--judge auto` or `--judge always`, choose a judge outside the entire matcher list. Reject any overlapping requested IDs before making calls. Keep list order, matcher outermost. For the [cross-provider subscription check](../SUBSCRIPTION_TESTS.md#cross-provider-comparisons), run two sweeps with one fixed role in each. Exclude an arm from rankings if either participating model lacks confirmation. Separate the effects of pacing, judge routing and fresh matcher responses from model accuracy. Before the first request, print the expanded pairs, policy, ticket count and maximum logical calls. Each pair runs once, with no automatic extra baseline. Run matcher-only separately for an unjudged baseline.

**Controls.** Run each configuration independently on identical inputs. Record the shared prompt hashes once per report. Keep schemas, repair budget, concurrency, timeout, pricing version and judge policy fixed. Use the same default matcher confidence threshold for every arm of this comparison, bypassing tuned overrides. Log effective generation settings, including reasoning effort, model revisions when available, cache usage and run order. Record any unavoidable provider differences. Disable application-level reuse across live runs. Record each run separately and never update thresholds. A normal single-model evaluation still uses its own configured thresholds.

**Report.** Produce one [tier report](#tier-comparison-report) row per pair with provider-qualified IDs, exact accuracy, false matches, failures, USD per input, total USD, primary wall time and mean/p50/p95 latency. Break down matcher and judge calls, retries, billed tokens, cost and elapsed time by role. Include the number of tickets reaching the judge and the number of candidate checks. Show signed differences from the first configuration, using percentage points for rates. Mark unavailable costs or differences as unknown. Report actual total experiment spend separately from each configuration's cost.

**Interpretation.** Compare pairs sharing one model to isolate the role changed. For every judged run use the [judge comparison](#judge-comparison) off-policy replay on its own matcher outputs to count corrections and regressions without extra calls. Report tickets where the pre-judge answers, verified candidate lists or routing differed between runs. On the subset with identical judge inputs and routing, show paired outcomes and sample size separately. If no checks ran, judge quality is unmeasured. Full-run differences include matcher variability. Never present them as a controlled judge-only effect.

## Required tests

- Exercise a matcher-only sweep, a fixed matcher with two judges and a 2 × 2 matrix. Assert deterministic order, fixed counterpart, no implicit provider changes, common threshold, independent calls and role-specific accounting. Test a zero-check arm, different candidate lists, missing price data, duplicate IDs and invalid list combinations.
- With a fixed clock and prices, exercise judge comparisons for both enabled policies. Include a correction, regression, unchanged result, timeout and a batch with no eligible candidates. Verify signed deltas, unknown costs, identical matcher inputs, no earlier tiers and no additional requests for the paired replay.
- Replay reviewed dev labels as predictions for 34/34 exact. All abstentions score 4/34 and all failures 0/34. Neither qualifies for tuning. Test a rejected nearest article, a second acceptable ID, a wrong wrapper status with the right ID, a wrong selection on an unknown, and empty metric slices.
- Reject missing, unreviewed, duplicate, extra and unknown IDs as applicable. Join shuffled labels correctly. Never silently substitute dev for another set. Never send labels to models.
- Check stage-specific lookup with mixed providers and two models on one provider. Check equal scores, a failed recheck, no feasible grid point, disabled stages, unchanged unrelated overrides and atomic write failure.
- Verify all seven plan rows, plus the two hint variants, on a fixed clock with stubbed prices. Check a rules-only run with 29 selections and five deferrals, an all-hint classifier with zero coverage and independently scored choices, and a tier-3-only run with zero upstream calls.
- Use conflicting rule and model fixtures to prove that tier 3 alone receives no hints, raw and judged metrics can differ, and audit errors cannot change the primary score. Keep the [rule regression test](03-rules.md) in the offline unit suite.
