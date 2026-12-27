---
id: 0080
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/specs/08-evaluation.md
depends_on: [0070]
parallel_with: []
---

# Data, live qualification and freeze — wave plan

**Status:** Complete · [PR #42](https://github.com/alexhawat/aybitr2612/pull/42) into `test`. Review conversion, overlap checks and freeze tooling ready. Anthropic role qualification and development baseline passed. Development comparisons and tuning are complete for the available providers. Holdout review and the configuration freeze are complete. [PR #65](https://github.com/alexhawat/aybitr2612/pull/65) records the [single holdout score](../docs/EVALUATION.md#frozen-api-evaluation). API follow-up in [PR #54](https://github.com/alexhawat/aybitr2612/pull/54). Earlier results in [PR #45](https://github.com/alexhawat/aybitr2612/pull/45) into `test`.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `8c0d05fb18ec5171df98f1cbce2e330ace0f77f1` · **Branch:** `wave/0080-data-and-freeze` · one worktree, one PR into `test`
**Source:** spec 08 §Datasets and independence, §Dev-only selection, §Comparisons; spec 07 §Live model checks, §Tier 3 defaults; BUILD_PLAN stages 9 and 10
**Owner agents:** `wave-plan-executor` · `test-creator` (W1) · `wave-verifier` (WV)
**Live gates:** `label-review` (owner: operator, required: review the 50 set-2 proposals) · `holdout-author` (owner: operator, required: an independent writer and reviewer for the holdout) · `chat-key` (owner: operator, required: an Anthropic or OpenAI key) · `decision-key` (owner: operator, optional: OpenAI Decisions or TypeSafe)

## Docs touched

- Spec 08 (read-only)
- `docs/EVALUATION.md` (new: the evaluation appendix with results)
- `eval/golden-set2.json`, `eval/golden-set2.md` (new, from the review)
- `docs/BUILD_PLAN.md` §stages 9 and 10

## Goal

Produce the numbers the design document will quote, on data that can be trusted.

1. **Set 2 becomes reviewed labels.** The 50 proposals are reviewed by a person and stored as `eval/golden-set2.json`.
2. **A fresh holdout exists.** Written and reviewed independently, never used for development, frozen by content hash.
3. **Models are qualified live.** The candidate model IDs are checked against real providers and the working ones pinned.
4. **Comparisons and tuning run on dev.** Then the configuration is frozen.
5. **The holdout is scored once.**

This plan is mostly operation, not code.

## Files in scope

- **Data:** `eval/golden-set2.json`, `eval/golden-set2.md`, `data/tickets-heldout.json`, `eval/golden-heldout.json`, `eval/FREEZE.json` (new: content hashes and the frozen configuration)
- **Scripts:** `scripts/freeze.ts` (overlap counts and two-stage freeze), `scripts/review-to-labels.ts` (new: raw review file to label file)
- **Configuration:** `src/lib/config.ts` (pinned default model IDs only), `eval/thresholds.json` (written by `--tune` only)
- **Tests (W1):** `tests/review-to-labels.test.ts`, `tests/freeze.test.ts`
- **Docs:** `docs/EVALUATION.md`, `docs/BUILD_PLAN.md`, `docs/frozen-results.json`, evaluation spec, README, design and wave status

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| 08 §Datasets | `challenge` needs `eval/golden-set2.json` with review fields | reviewed labels published in PR #55 | N/A — W2 (gate `label-review`) |
| 08 §Datasets | A fresh holdout, about two cases per article plus about ten unknown causes, frozen by hash | 64 reviewed cases, hashes in PR #64 | N/A — W3 (gate `holdout-author`) |
| 04 §Request, 07 §Tier 3 defaults | Model IDs are candidates pending live verification | Anthropic and OpenAI qualified in both chat roles | W4 |
| 08 §Dev-only selection | Thresholds tuned on dev only | defaults 0.90, 0.50, 0.80 | N/A — W5 |
| BUILD_PLAN stage 10 | Freeze the configuration, then score the holdout | scored once at `19d2d09` | N/A — W6 |

## Global conventions

1. **Project commands.** `npm run ci` (lint, format check, typecheck, tests with coverage; offline, no credentials), as set up by plan 0000. Green is "ci" in this plan.
2. **Tests first.** W1 writes the failing tests as vitest `it.fails('<name> [green after Wn]', ...)`, so ci stays green while they are red. `Wn.R` turns each into a plain `it` and closes the wave.
3. **Commit per wave, push in Final.** The pull request targets `test`. Only `test` is promoted to `main` (plan 0000).
4. **Honour the specs.** Where a spec and the code differ, the spec wins. Record the drift as a finding; do not edit a spec to fit the code.
5. **No behaviour-changing deletion without a replacement test.**
6. **Gates block.** A wave does not start until the previous wave's acceptance holds.
7. **Decisions win** over wave text when they differ.
8. **Repo-root-relative paths.**
9. **Verdicts are bound to a revision.** The verifier records the commit SHA it checked.
10. **No network in tests.** Model and HTTP responses are stubbed (AI SDK mock models, fake `fetch`).
11. **Pure modules stay pure.** Nothing in `src/lib` imports Mastra, the network or `src/local/`, except `src/lib/kb.ts`.
12. **Ticket and KB text is data.** Never log keys, prompts, raw responses or request headers.
13. **The holdout is closed.** Once `data/tickets-heldout.json` exists, no development wave reads it or its labels.

## Follow-up scope for PR #45

The approved D8 revision and prompt extraction cover `scripts/freeze.ts`, `src/lib/eval/freeze.ts`, `src/cli/eval.ts`, `src/prompts/`, the Mastra classifier and agents, and the freeze, evaluation CLI and prompt tests. At `bf0621c` the effective instructions and classifier fallback matched their original bytes. Reports and freezes now fingerprint that text. See specs 04, 05, 07 and 08, the architecture, decisions, design and evaluation documents, and the related wave notes.

## Decisions

| # | Topic | Decision |
|---|-------|----------|
| D1 | Review ingest | `scripts/review-to-labels.ts` converts a raw review file (the format of `hitl/aybi-ground-truth-review.raw.jsonl`) into a label file with `reviewed_by` and `reviewed_at`, keeps the proposal fields when a label changed, and fails on a missing or duplicate ID. The first golden set is reproduced byte for byte as its test. |
| D2 | Holdout authorship | The holdout is written by an agent or person who has not seen `docs/specs/03-rules.md`, `src/` or the challenge set, and its labels are reviewed by a person. This session does not read it. Check IDs and near-duplicate text against dev, challenge and all ten retired fixtures. |
| D3 | Freeze by hash | `eval/FREEZE.json` records SHA-256 hashes of the holdout tickets, labels and KB snapshot, plus prompt fingerprints, authentication modes, concurrency, frozen tiers, models, judge policy and thresholds. `tests/freeze.test.ts` fails if a frozen file changes. |
| D4 | Live qualification | Run `npm run smoke:models` for the available providers. Pin only model IDs that return a confirmed model ID and valid structured output. An unconfirmed ID is excluded from rankings and recorded. |
| D5 | Order of experiments | Dev baseline with defaults; `--compare tiers`; `--compare judge`; `--compare models` if two or more models are available; `--compare providers` only with both decision keys; then `--tune`. Each report is kept. |
| D6 | Effort setting | Spec 05 fixes effort to low. If a comparison shows low effort costs accuracy on the look-alike tickets, record it as a finding against the spec; do not change the setting inside this plan. |
| D7 | One holdout score | After the freeze, score the holdout exactly once. If its result changes any rule, prompt, model or threshold, the holdout is retired to regression use and a new one is needed. That is recorded, not hidden. |
| D8 | Subscription results | Revised after [review of #45](https://github.com/alexhawat/aybitr2612/pull/45#issuecomment-8120069651). Accept labelled subscription runs for development comparisons and tuning only. Keep API evidence and cost separate. Require the API path for the final freeze and held-out scoring. |

### Local subscription testing

[PR #46](https://github.com/alexhawat/aybitr2612/pull/46) into `test` adds optional setup-token support to the local Claude Code adapter. Keep `CLAUDE_CODE_OAUTH_TOKEN` in the ignored `.env` with `ANTHROPIC_AUTH=subscription`. For a local chat-only run use `npm run eval -- --local-subscription --tiers 1,3`. The smoke script reads exported variables, so use `ANTHROPIC_AUTH=subscription node --env-file=.env --import tsx scripts/smoke-models.ts anthropic` to load the file explicitly. Both commands consume subscription usage. D8 still applies.

## Out of scope

Retain Sonnet 5.6 at 0.80. Reconsider the Haiku prompt and threshold only after repeated comparisons on separate reviewed development tickets that did not inform the rules. Never tune on the holdout.

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `test-creator` | RED suite | — | [x] |
| W2 | `wave-plan-executor` · operator (gate `label-review`) | Set 2 review to labels | `eval/golden-set2.md` | [x] |
| W3 | operator (gate `holdout-author`) · `wave-plan-executor` (freeze only) | Fresh holdout and freeze file | — | [x] |
| W4 | `wave-plan-executor` (gate `chat-key`) | Live qualification and dev baseline | `docs/EVALUATION.md` | [x] |
| W5 | `wave-plan-executor` (gates `chat-key`, optional `decision-key`) | Comparisons and tuning | `docs/EVALUATION.md` | [x] |
| W6 | `wave-plan-executor` | Freeze and score the holdout once | `docs/EVALUATION.md` | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

W2 and W3 are complete. W4 and W5 used development data only and proceeded in order while review was pending. W6 requires all four preceding steps.

| File | Waves / plans | Note |
|------|---------------|------|
| `eval/thresholds.json` | W5 | Written only by `--tune` |
| `src/lib/config.ts` | W4 | The default model table only |

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** Confirm which gates are open and record the owner and date for each. **W0.3** Record the providers and keys available, without recording any key.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

At initial verification on 2026-12-27, baseline CI passed and both review gates were open. Only Anthropic chat credentials were available. The operator authorized the live Anthropic development experiments while human review was pending. No decision key was available then. W2 has since closed the Set 2 gate.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [x] **W1.1** `tests/review-to-labels.test.ts` (`green after W2`):
  - the first raw review file reproduces `eval/golden.json`
  - a missing ID, a duplicate ID and an unanswered item fail
  - a changed label keeps its proposal fields
- [x] **W1.2** `tests/freeze.test.ts` (`green after W3`):
  - a changed frozen file fails the hash check
  - the freeze file lists tickets, labels, KB, tiers, models, judge policy and thresholds
- [x] **W1.3** RED proof. Commit `test: red suite for review ingest and freeze`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — Set 2 labels

**Owner:** `wave-plan-executor` · operator (gate `label-review`) · **Docs:** `eval/golden-set2.md`

- [x] **W2.1** `scripts/review-to-labels.ts` (D1). W1.1 passes; turn it green.
- [x] **W2.2** Operator reviews the 50 proposals with the [Set 2 HITL workflow](../hitl/README.md) from [PR #49](https://github.com/alexhawat/aybitr2612/pull/49) and retains the export privately. Publish reviewer role and date only to protect session metadata.
- [x] **W2.3** Generate `eval/golden-set2.json` and `eval/golden-set2.md`. Report how many labels changed and which.
- [x] **W2.4** `npm run eval -- --set challenge --tiers 1` runs. Commit `eval: reviewed labels for the challenge set`.

[PR #55](https://github.com/alexhawat/aybitr2612/pull/55) recorded the [review](../eval/golden-set2.md), which confirmed all 50 proposals. Before rule changes, 25 of 50 cases were decided correctly and 25 deferred.

**Wave acceptance:** the challenge set loads and scores; every label has review fields.

## Wave W3 — Holdout

**Owner:** operator (gate `holdout-author`) · `wave-plan-executor` (freeze only)

[PR #61](https://github.com/alexhawat/aybitr2612/pull/61) retired ten exposed cases. [PR #63](https://github.com/alexhawat/aybitr2612/pull/63) guards the data freeze against their IDs and normalized text. [PR #64](https://github.com/alexhawat/aybitr2612/pull/64) published the [freeze](../eval/FREEZE.json). The two exports provided 54 retained answers and ten independent replacements. Across 64 rows, ID and near-text overlap counts were both zero. Operator files remain private. Public CI verifies the public inputs and configuration, while the operator verifies all three hashes.

- [x] **W3.1** Operator supplies `data/tickets-heldout.json` and reviewed `eval/golden-heldout.json` per D2. The executor does not open them.
- [x] **W3.2** Run the overlap check by script and record only its counts.
- [x] **W3.3** Write the data hashes into `eval/FREEZE.json` (D3). `tests/freeze.test.ts` data checks pass. Commit `eval: add the holdout and its content hashes`.

**Wave acceptance:** the holdout exists, is hashed, and has not been read by a development wave.

## Wave W4 — Live qualification

**Owner:** `wave-plan-executor` (gate `chat-key`) · **Docs:** `docs/EVALUATION.md`

- [x] **W4.1** `npm run smoke:models` for each available provider (D4). Pin the confirmed IDs in `src/lib/config.ts`.
- [x] **W4.2** Dev baseline: `npm run eval` with defaults. Record every metric, cost and latency.
- [x] **W4.3** Explain every wrong result on dev in `docs/EVALUATION.md`, one line each. Commit `eval: pin model IDs and record the dev baseline`.

**Wave acceptance:** working model IDs are pinned; a dev baseline is recorded with each error explained.

At `a979b69`, the Anthropic subset of the smoke suite confirmed all three pinned IDs as matcher and judge. The existing Sonnet default scored 34/34 exact on reviewed dev, with zero wrong results to explain. The classifier was inactive. The operator approved these development checks ahead of the independent review gates.

## Wave W5 — Comparisons and tuning

**Owner:** `wave-plan-executor` (gates `chat-key`, optional `decision-key`) · **Docs:** `docs/EVALUATION.md`

- [x] **W5.1** Run the comparisons in the order of D5. Keep each report.
- [x] **W5.2** `npm run eval -- --tune`. If no configuration qualifies, keep the defaults and say so.
- [x] **W5.3** Record findings, including D6. Commit `eval: comparison reports and tuned thresholds`.

The API baseline, available tier subset and judge comparison passed. Exclude the interrupted API model comparison. The [subscription comparison and tuning](../docs/EVALUATION.md#claude-code-subscription-results) used [PR #46](https://github.com/alexhawat/aybitr2612/pull/46) at `399a61c`. Sonnet 5.6 and Opus 5.6 scored 34/34, Haiku 5.5 scored 26/34. Retain Sonnet at 0.80 after the low-effort sweep and rules recheck. The approved follow-up at `9b95d2a` tested the second experiment for Haiku matching. See [subscription reruns](../docs/EVALUATION.md#subscription-reruns) for the three standalone matchers, judge checks and tier coverage. The rerun scored 33/34 for Haiku alone and 34/34 for Sonnet and Opus alone. All nine Claude pairs ran, as did judge off versus auto and always, rules, hints and audit. Tuning with Sonnet judging tested 0.70 only for Haiku, with 34/34 on the trial and the rules recheck. A fresh tier 3 run using the saved override scored 33/34. Live tier 2 was deferred for these subscription trials. ChatGPT checks use the [local launcher](../docs/SUBSCRIPTION_TESTS.md). The paced diagnostic reached all 34 tickets, judged 32 and scored 30/34. The off-policy replay scored 31/34. Unconfirmed model IDs cannot qualify. No holdout data was accessed.

**W5 cross-provider follow-up in [PR #45](https://github.com/alexhawat/aybitr2612/pull/45).** At `3f75af6` with the PR #46 adapter, all six [mixed subscription configurations](../docs/EVALUATION.md#cross-provider-subscription-results) completed 34 development tickets each with tier 3 alone, automatic judging and a shared 0.80 threshold. ChatGPT judging scored 33/34 with each Claude matcher and introduced the same false match on INC-84115. With ChatGPT matching, Haiku, Sonnet and Opus judging scored 33/34, 32/34 and 34/34 respectively. The three off-policy replays had the same exact counts as their enabled runs. Missing Codex served IDs exclude these diagnostics from selection. Defaults and freeze status remain unchanged.

**Wave acceptance:** each available comparison has a report; thresholds are tuned or the defaults are justified.

### API follow-up in [PR #54](https://github.com/alexhawat/aybitr2612/pull/54)

All five pinned chat models passed separate matcher and judge smoke checks. The [API comparison](../docs/EVALUATION.md#distinct-model-api-comparison) uses seven configurations with and without Tier 1. Whenever judging is enabled, explicitly select a different model from the matcher. Apply this selection rule to the final configuration too. [PR #57](https://github.com/alexhawat/aybitr2612/pull/57) enforces distinct IDs and disables judging by default. The original comparison preceded the configuration freeze.

The separate nine-way dev comparison used OpenAI Decisions, Luna matching and automatic Haiku judging. The [reviewed Set 2 baseline](../docs/EVALUATION.md#reviewed-set-2-baseline) uses the saved predictions. [PR #56](https://github.com/alexhawat/aybitr2612/pull/56) and [PR #60](https://github.com/alexhawat/aybitr2612/pull/60) subsequently raised [offline Tier 1 coverage](../docs/EVALUATION.md#tier-1-after-the-reviewed-rule-changes) to 63/84. Recheck the configuration at the frozen revision. Do not rank incomplete model confirmations or use the holdout for tuning.

## Wave W6 — Freeze and holdout

**Owner:** `wave-plan-executor` · **Docs:** `docs/EVALUATION.md`

- [x] **W6.1** Follow the [evaluation appendix](../docs/EVALUATION.md) with the selected API settings. Write the frozen configuration into `eval/FREEZE.json`. Commit `eval: freeze the configuration`.
- [x] **W6.2** Run the regression checks on dev and challenge at the frozen SHA with the same flags.
- [x] **W6.3** `npm run eval -- --set heldout` with the same flags once (D7). Record the result in `docs/EVALUATION.md` with its limits. Commit `eval: holdout result`.

[PR #64](https://github.com/alexhawat/aybitr2612/pull/64) merged before all three runs. All reports name `19d2d09`, the same prompt and KB hashes and the same API settings. Development scored 34/34 and Set 2 scored 49/50. The one independent evaluation scored 60/64. Private reports are retained under `out/holdout-review/independent-64/out/eval/`. Their [digests and aggregate metrics](../docs/frozen-results.json) permit verification without publishing cases.

**Wave acceptance:** the holdout was scored once at the frozen SHA and the result is recorded.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [x] **WV.1** Proof (`out/evidence/0080-data-and-freeze/`, not committed):
  - the review-ingest script reproducing `eval/golden.json` byte for byte
  - each smoke result with the confirmed model ID, and the list of excluded IDs
  - every report file, with the source revision and file hashes it records
  - the git log showing the freeze commit before the holdout score
- [x] **WV.2** Escapes:
  - no key in any committed file, report or log
  - no commit between the freeze and the holdout score touches rules, prompts, models or thresholds
  - the holdout files were not opened by any wave except the scoring run
  - no proposal file was scored
  - each result names its transport, and only the single frozen holdout score can be the headline
- [x] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [x] **WV.4** Verdict.

**Historical checkpoint:** Partial verification at `9795e27`. Ten original tests failed before implementation, then turned green. An additional regression exercise verifies that disabled stages are absent from the frozen model list. Replaying all 34 original reviews reproduced the tracked golden file byte for byte, including one changed label. Freeze and overlap tests used synthetic cases. The [appendix](../docs/EVALUATION.md) also covers subsequent live development runs. This early checkpoint preceded the final freeze.

**Verdict at `19d2d09`** — Pass for evaluation integrity. Public checks cover the KB, prompts and API configuration. The operator verified private hashes, unique joins and zero detected overlap. All 82 matcher calls confirmed the pinned model. No tuning or resolver changes followed scoring. The results PR publishes aggregates only.

| Finding | Evidence | Disposition |
|---|---|---|
| Wrapper status missed | 0/4 child-error recall despite correct articles | Investigate parsing separately with new development fixtures |
| False match on Set 2 | INC-37544 received KB-017 | Retain the regression result and the frozen model |
| Low rule coverage | 3/64 independent tickets decided by rules | Use observed matcher traffic in cost estimates |

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Reviewed data, live qualification, comparisons and freeze` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [x] The challenge set has reviewed labels
- [x] A fresh, hashed holdout exists
- [x] Working model IDs are pinned from live checks
- [x] Comparisons and tuning are recorded
- [x] The holdout was scored exactly once after the freeze
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| 08 §Datasets and independence | W2, W3 |
| 07 §Live model checks | W4 |
| 08 §Comparisons | W5 |
| 08 §Dev-only selection | W5 |
| BUILD_PLAN stages 9 and 10 | W2 to W6 |

## Local development diagnostics in [PR #50](https://github.com/alexhawat/aybitr2612/pull/50)

The [ChatGPT launcher](../scripts/chatgpt.ts) uses a subscription-only model for development. Keep the model ID and pacing under [local diagnostics](../src/local/diagnostics.ts). The attempt timeout includes pacing. Unconfirmed model IDs remain excluded from ranking. D8 requires API authentication for final scoring.
