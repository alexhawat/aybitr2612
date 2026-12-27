---
id: 0070
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/specs/08-evaluation.md
depends_on: [0060]
parallel_with: []
---

# Evaluation: scorer, eval command, tuning, comparisons — wave plan

**Status:** DONE · [PR #41](https://github.com/alexhawat/aybitr2612/pull/41) into `test`.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `1aa60cf3dee0c3b81e4c727f2b29774d914596eb` · **Branch:** `wave/0070-evaluation` · one worktree, one PR into `test`
**Source:** spec 08 (all), spec 07 §Commands and flags (eval), spec 06 §Measurements and audit
**Owner agents:** `wave-plan-executor` · `test-creator` (W1, `W2.R`–`W4.R`) · `wave-verifier` (WV)
**Live gates:** none (every test uses stubbed models; live runs belong to 0080)

## Docs touched

- Spec 08 (read-only)
- `docs/BUILD_PLAN.md` §stage 5

## Goal

Measure the resolver without fooling ourselves.

1. **Scorer:** exact match, article accuracy, false-match rate and the other metrics, as code with no model.
2. **`npm run eval`:** score a set through the registered workflow with `runEvals`.
3. **Tuning:** the dev-only threshold sweep with its gates.
4. **Comparisons:** `tiers`, `judge`, `models`, `providers` and `audit`, each with its own report.

Everything here is tested with stubbed models. Running it against real models is plan 0080.

## Files in scope

- **Scoring:** `src/lib/scoring.ts` (new)
- **Evaluation:** `src/lib/eval/datasets.ts`, `src/lib/eval/tune.ts`, `src/lib/eval/compare.ts`, `src/lib/eval/report.ts` (all new)
- **Command:** `src/cli/eval.ts`
- **Tests (W1 / `Wn.R`):** `tests/scoring.test.ts`, `tests/eval-datasets.test.ts`, `tests/eval-tune.test.ts`, `tests/eval-compare.test.ts`
- **Integration:** `src/lib/config.ts` exports the classifier model IDs. `src/lib/tier3.ts` and `src/mastra/workflows/resolve-ticket.ts` preserve the first valid matcher answer before repair. Comparison helpers live in `src/lib/eval/comparison-tables.ts` and `src/lib/eval/judge-replay.ts`.
- **Verification:** `tests/fixtures/predictions.ts`, `tests/eval-cli.test.ts`, `tests/tier3.test.ts`. Root the dataset ignore in `.prettierignore` so evaluation source receives formatting checks.
- **Docs:** `README.md`, `plans/README.md`, `docs/BUILD_PLAN.md`

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| 08 §Datasets and independence | Three sets; labels need `reviewed_by` and `reviewed_at`; proposals are never scored | `eval/golden.json` exists; `eval/golden-set2.json` and the holdout do not | N/A — W2; missing sets stop with a named error |
| 08 §Scoring | Scorer pseudo-code and the metric table | none | N/A — W2 |
| 08 §Dev-only selection | The grid, the gates and the tie-breaks | none | N/A — W3 |
| 08 §Comparisons | Five named comparisons with controls and reports | none | N/A — W4 |
| ARCHITECTURE §Implementation map | `runEvals` receives the workflow from `mastra.getWorkflow` | `src/cli/eval.ts` exits 1 with a stub message | N/A — W2 |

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

## Decisions

| # | Topic | Decision |
|---|-------|----------|
| D1 | Scorer | Exactly the spec pseudo-code: wrong status is false; `no_match` is correct only with no article; otherwise the article must be in the acceptable list. `deferred` and `failed` earn no exact credit and are not correct abstentions. |
| D2 | Metrics | Every rate is reported as numerator and denominator, with N/A for a zero denominator. |
| D3 | Datasets | A set is loaded only if its tickets, labels and review fields are all present. Otherwise the command names the set and stops with exit code 2. One set is never substituted for another. Labels never enter a workflow input. |
| D4 | Joining | Inputs, labels and results are joined one to one by ticket ID. Missing, extra, duplicate or unknown IDs are rejected. |
| D5 | Report record | Each report stores the source revision, file hashes for tickets, labels, KB and thresholds, prompt versions, resolved models, modes and concurrency. |
| D6 | Tuning | `--tune` fixes rules to `off`, sweeps the grid in spec 08, applies the gates (zero false matches, zero failed rows, at least 27 of 30 article selections), picks by the stated tie-breaks, rechecks with normal rules, and writes only the tuned overrides atomically. If nothing qualifies the file is unchanged and the exit code is 1. |
| D7 | Comparisons | Each arm runs independently on identical inputs with unrelated settings fixed. Results never update the threshold file. Application-level response reuse across arms is disabled. |
| D8 | Judge replay | On a judged run, replay the `off` policy in code on each identical pre-judge result with no new model call, and report corrections and regressions separately from the live timings. |

## Out of scope

Any live model run, the set-2 review, the holdout and the freeze (0080). The design document (0090).

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `test-creator` | RED suite | — | [x] |
| W2 | `wave-plan-executor` · `test-creator` (W2.R) | Score one set | spec 08 §Datasets, §Scoring | [x] |
| W3 | `wave-plan-executor` · `test-creator` (W3.R) | `--tune` | spec 08 §Dev-only selection | [x] |
| W4 | `wave-plan-executor` · `test-creator` (W4.R) | `--compare` | spec 08 §Comparisons | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

Serial within.

| File | Waves / plans | Note |
|------|---------------|------|
| `eval/thresholds.json` | W3; 0080 | Written only by `--tune` |

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** Confirm the installed `runEvals` signature and how a workflow target is passed. **W0.3** List spec 08 §Required tests as test names.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

Baseline CI passed. Offline evaluation proceeded after #40 merged, with the separate live checks still pending. Mastra requires at least one scorer. The registered batch workflow receives only the tickets path and configuration. The scorer closes over the reviewed labels and computes exact accuracy from the batch output.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [x] **W1.1** `tests/scoring.test.ts` and `tests/eval-datasets.test.ts` (`green after W2`):
  - the reviewed dev labels replayed as predictions score 34 of 34; all abstentions score 4 of 34; all failures score 0 of 34
  - a rejected nearest article; a second acceptable ID; a wrong wrapper status with the right ID; a wrong selection on an unknown; empty metric slices
  - missing, unreviewed, duplicate, extra and unknown IDs rejected; shuffled labels joined correctly
  - a missing set is named and never replaced by dev; labels never reach a model input
- [x] **W1.2** `tests/eval-tune.test.ts` (`green after W3`):
  - stage-specific lookup with mixed providers and two models on one provider
  - equal scores resolved by the tie-breaks; a failed recheck; no feasible grid point
  - disabled stages held fixed; unrelated overrides unchanged; an atomic write failure leaves the file intact
- [x] **W1.3** `tests/eval-compare.test.ts` (`green after W4`), with a fixed clock and stubbed prices:
  - all seven tier rows plus the two hint variants; a rules-only run with 29 selections and five deferrals
  - an all-hint classifier run with zero coverage and independently scored choices
  - a matcher-only sweep, a fixed matcher with two judges and a 2 by 2 matrix: order, fixed counterpart, common threshold, role accounting
  - judge comparison for both enabled policies: a correction, a regression, an unchanged result, a timeout, and a batch with no eligible candidates
  - signed differences, unknown costs, and no extra requests for the paired replay
  - audit errors cannot change the primary score
- [x] **W1.4** RED proof: run the suite with the `it.fails` wrappers removed locally and record that each new test fails for the expected reason. Commit `test: red suite for evaluation`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — Scorer, datasets, eval command

**Owner:** `wave-plan-executor` · `test-creator` (W2.R) · **Docs:** spec 08 §Datasets, §Scoring

- [x] **W2.1** `src/lib/scoring.ts` (D1, D2).
- [x] **W2.2** `src/lib/eval/datasets.ts` (D3, D4) and `src/cli/eval.ts` running `runEvals` on the registered workflow.
- [x] **W2.3** `src/lib/eval/report.ts` with the run record (D5).
- **Implementation acceptance:** W1.1 passes. Commit `feat: scorer and the eval command`.
- [x] **W2.R** Turn the `green after W2` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W2.R done.

## Wave W3 — Threshold tuning

**Owner:** `wave-plan-executor` · `test-creator` (W3.R) · **Docs:** spec 08 §Dev-only selection

- [x] **W3.1** `src/lib/eval/tune.ts` (D6).
- **Implementation acceptance:** W1.2 passes. Commit `feat: dev-only threshold tuning`.
- [x] **W3.R** Turn the `green after W3` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W3.R done.

## Wave W4 — Comparisons

**Owner:** `wave-plan-executor` · `test-creator` (W4.R) · **Docs:** spec 08 §Comparisons

- [x] **W4.1** `src/lib/eval/compare.ts` for `tiers`, `judge`, `models`, `providers` and `audit` (D7, D8).
- [x] **W4.2** Report tables per spec 08.
- **Implementation acceptance:** W1.3 passes. Commit `feat: evaluation comparisons and reports`.
- [x] **W4.R** Turn the `green after W4` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W4.R done.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [x] **WV.1** Proof (`out/evidence/0070-evaluation/`, not committed):
  - `npm run eval -- --tiers 1` on dev with no key: 29 selections, 5 deferrals, the metric table
  - the three replay scores: 34 of 34, 4 of 34 and 0 of 34
  - `npm run eval -- --set challenge` stops with the named missing-labels error
  - one comparison report produced from stubbed models, to show the table layout
- [x] **WV.2** Escapes:
  - no `it.fails` marker left
  - no label field reaches a workflow or model input
  - `eval/thresholds.json` is unchanged by any comparison
  - the holdout path is read only by the dataset loader and only when asked for by name
  - proposal files are never scored
- [x] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [x] **WV.4** Verdict.

**Verdict:** Pass on `d80f5dd237d9fffa9178b72cd8ac6947ba2f2aba`. Full offline CI passed 381 tests. Rules selected 29 of 34 development tickets, deferred five and made zero calls. Replay scores were 34/34, 4/34 and 0/34. The challenge set stopped with exit 2 naming the missing reviewed labels. All five comparisons used stubs, with no change to thresholds. Evidence under `out/evidence/0070-evaluation/` includes the CLI logs, replay scores and stub comparison tables.

Temporary expected failures were verified with focused test runs. The repository marker check intentionally rejects intermediate red suites, so full CI ran after activation. No live model or holdout evaluation was performed.

| Finding | Check | Raised by | Remediation commit | Fixed by | Verified |
|---------|-------|-----------|--------------------|----------|----------|
| Classifier provenance and scoreless tuning points | Prompt digest and variable grid tests | Independent review | d80f5dd | Evaluation | Local CI |

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Evaluation: scorer, eval command, tuning and comparisons` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [x] The scorer matches the spec pseudo-code
- [x] `npm run eval` scores dev through the registered workflow
- [x] Tuning and all five comparisons run with stubbed models
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| 08 §Datasets and independence | W2 |
| 08 §Scoring | W2 |
| 08 §Thresholds, §Dev-only selection | W3 |
| 08 §Comparisons and its subsections | W4 |
| 07 §Commands and flags (eval) | W2 |

## Follow-up in [PR #45](https://github.com/alexhawat/aybitr2612/pull/45)

Reports and freezes record [shared prompt hashes](../src/prompts/versions.ts). All matchers use 0.80. The [cross-provider comparison](../docs/EVALUATION.md#cross-provider-subscription-results) excludes unconfirmed models from rankings. Frozen scoring requires API authentication.

## API follow-up in [PR #54](https://github.com/alexhawat/aybitr2612/pull/54)

The nine tier configurations ran on the reviewed development set. Set 2 resolver outputs are saved separately for scoring after human review. See the [API comparison](../docs/EVALUATION.md#distinct-model-api-comparison).

## Defaults follow-up in [PR #57](https://github.com/alexhawat/aybitr2612/pull/57)

Judge comparisons require `--judge auto` or `--judge always`. Tuning requires `--judge auto`. All comparison arms and frozen configurations must use distinct matcher and judge IDs when judging is enabled. See [model comparisons](../docs/specs/08-evaluation.md#model-comparison).
