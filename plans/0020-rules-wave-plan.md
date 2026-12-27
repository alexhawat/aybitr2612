---
id: 0020
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/specs/03-rules.md
depends_on: [0001, 0010]
parallel_with: [0030, 0040, 0050]
---

# Tier 1: rule engine and rule table — wave plan

**Status:** DONE · [PR #36](https://github.com/alexhawat/aybitr2612/pull/36) into `test`.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `ae3d51e7a9973d9eb246eee1d31d71d34f69f9b9` · **Branch:** `wave/0020-rules` · one worktree, one PR into `test`
**Source:** spec 03 (all), spec 01 §RuleOutcome, `docs/APPENDIX-RULES.md` (background)
**Owner agents:** `wave-plan-executor` · `test-creator` (W1, `W2.R`–`W4.R`) · `wave-verifier` (WV)
**Live gates:** none

## Execution record

- Baseline CI passed after [load and parse PR #33](https://github.com/alexhawat/aybitr2612/pull/33). All 24 article dates match the reviewed snapshot. The table stores those dates as literals.
- W1 proved 31 failing tests against the empty table and stub engine. At W1, W2 and W3 the final marker check rejected 31, 27 and 14 temporary expected failures respectively. Lint, formatting, types and the wrapped test suite passed at each step. W4 removed all markers.
- The engine supplies no outcome or votes in off mode. With the local KB-028 added, the heartbeat symptom produces no hit and R01 still selects KB-003. Plan 0060 owns the downstream routing and model call assertions for these cases.

### R18 follow-up in [PR #56](https://github.com/alexhawat/aybitr2612/pull/56)

A Fetch ancestor can include a failing target logging step. R18 now requires an explicit source marker or a [source-specific final operation](../docs/specs/03-rules.md#rule-table). Sink and category vetoes still apply. The regression tests cover INC-88374, INC-52132 and INC-94959 and reject the synthetic `Fetch source table` → `Log Pipeline Start` counterexample.

### Reviewed Set 2 follow-up in [PR #60](https://github.com/alexhawat/aybitr2612/pull/60)

R02, R08, R11, R13, R14, R20, R21 and R23 now recognize the [documented variants](../docs/specs/03-rules.md#rule-table). The [offline resolver regression](../tests/rules-reviewed.test.ts) checks all 84 reviewed inputs against the snapshot with no model calls. All 29 development decisions and 34 Set 2 decisions match the reviewed status and article. The 12 unknowns and nine cases for KB-013, KB-026 or KB-027 defer. Both sets informed the rules.

### Guard inventory

| Rule | Guard | Rule | Guard |
| --- | --- | --- | --- |
| R01 | Expressions only | R13 | Last Central MW fail step |
| R02 | Expressions only | R14 | Pure wrapper, bare or named Switch under ForEach |
| R03 | Expressions only | R15 | Expressions only |
| R04 | Expressions only | R16 | Full, raw copy, duration and empty tail |
| R05 | create_table | R17 | Target-side SQL failure, Sink or named step, no Source |
| R06 | Expressions only | R18 | Source or source-specific last step, no Sink |
| R07 | Fetch or reference, no Central, announce, landing or upload | R19 | No additional positive SQL number or inner code |
| R08 | Central full upload, no Sink | R20 | Lake-to-staging or DWH copy, no Source, anonymized key check |
| R09 | create_table | R21 | Central landing step or direct announcement child |
| R10 | No steps | R22 | Source, no Sink, Full and copy |
| R11 | Central validation failure or rejected rows | R23 | ODS update or apply changes step |
| R12 | Expressions only | R24 | Expressions only |

## Docs touched

- Spec 03 (read-only)
- `docs/APPENDIX-RULES.md` (read-only)
- `docs/BUILD_PLAN.md` §stage 7

## Goal

A rule selects a current article with no model call when at least two independent signals agree.

1. **Engine:** evaluate every rule, record every hit with its reasons, apply the article version check, the category veto and the conflict check, and honour the three modes (`decide`, `hint`, `off`).
2. **Table:** the 24 rules R01 to R24 exactly as specified, with the shared guards.
3. **Regression lock:** on the 34 reviewed tickets the rules decide exactly the 29 expected IDs with the expected rule and article, and never a wrong one.

## Files in scope

- **Rules:** `src/lib/rules.ts` (data), `src/lib/rule-guards.ts` (new: Full, Source, Sink, Fetch, Central)
- **Engine:** `src/lib/rule-engine.ts`
- **Tests (W1 / `Wn.R`):** `tests/rule-engine.test.ts`, `tests/rules.test.ts`, `tests/rules-regression.test.ts`
- **Docs:** `docs/BUILD_PLAN.md`

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| 03 §Evaluation | All hits recorded in rule order with all reasons; decide only when every hit names one article and has no reason | `src/lib/rule-engine.ts` `evaluateRules` throws NotImplemented | N/A — W2 |
| 03 §Evaluation | Evidence is the contiguous `rawText` span from the earliest to the latest required match | none | N/A — W2 |
| 03 §Rule table | 24 rules with expressions and guards | `src/lib/rules.ts` exports an empty array | N/A — W3, W4 |
| 03 §Required tests | The dev decision set is locked to 29 IDs | none | N/A — W4 |
| 03 §Rule table | KB-013, KB-026 and KB-027 have no rule | none | by design |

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
| D1 | Rules are data | Each entry: `id`, `articleId`, `articleLastUpdated` (pinned from the reviewed snapshot, never from the live response), `all` (regular expressions on `innermostError`), optional `guard`, optional `categoryAreas`. |
| D2 | Shared guards | `Full`, `Source`, `Sink`, `Fetch` and `Central` are named functions in `src/lib/rule-guards.ts`, defined once as in spec 03 §Rule table. A guard with an absent required field fails. |
| D3 | Reasons | Collected per hit in the spec order: `article_missing` or `article_changed`, `category_mismatch`, `conflict`, `rules_disabled`. A hit can carry several. |
| D4 | Modes | `off` skips evaluation and omits `trail.rules`. `hint` evaluates and marks every hit `rules_disabled`. `decide` decides only on one article with empty reasons. |
| D5 | Votes | Downstream votes are the distinct article IDs still in the KB, including stale or vetoed ones. Missing IDs stay in diagnostics. |
| D6 | Evidence | Earliest match of each required expression, then the original span from the earliest start to the latest end, using source offsets so whitespace and line endings survive. R14 quotes the terminal wrapper sentence; R16 quotes the duration line. |
| D7 | Category veto | Only R04, R06, R07, R18, R22 and R23 declare areas. A default or missing category never blocks a rule. |
| D8 | Challenge set | Check all 50 reviewed labels. [PR #62](https://github.com/alexhawat/aybitr2612/pull/62) binds the [eight negative regressions](../docs/NEGATIVE_REGRESSIONS_SET2.md) from [PR #61](https://github.com/alexhawat/aybitr2612/pull/61) to the reviewed answers in both rule modes. |

## Out of scope

The classifier and matcher (0030, 0040). Routing a rule decision to a result (0060). Changing any rule: a rule that looks wrong is a finding against spec 03.

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `test-creator` | RED suite | — | [x] |
| W2 | `wave-plan-executor` · `test-creator` (W2.R) | Hits, reasons, modes, evidence | spec 03 §Evaluation | [x] |
| W3 | `wave-plan-executor` · `test-creator` (W3.R) | First half of the table | spec 03 §Rule table | [x] |
| W4 | `wave-plan-executor` · `test-creator` (W4.R) | Second half and the locked decision set | spec 03 §Rule table, §Required tests | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

Serial within. Runs in parallel with 0030, 0040 and 0050.

| File | Waves / plans | Note |
|------|---------------|------|
| `src/lib/rules.ts` | W3, W4 | Two waves add rows to one array; W4 only appends |

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** Re-read spec 03 and list the 24 rules with their guard names. **W0.3** Confirm each pinned `last_updated` against `data/kb-articles.json`.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [x] **W1.1** `tests/rule-engine.test.ts` (`green after W2`), with two or three toy rules:
  - zero hits gives `none`; one clean hit gives `decided` with the rule ID and evidence
  - agreeing hits in reverse order still pick the lowest rule ID
  - conflicting IDs, a missing article, a changed version, and a veto with a conflict at once
  - each mode; in `off` no outcome is produced
  - evidence is a non-blank literal span of `rawText`
- [x] **W1.2** `tests/rules.test.ts` (`green after W3` for R01 to R12, `green after W4` for R13 to R24):
  - for each rule: a positive fixture, each alternative, and removal of each required signal
  - synthetic positives for R18, R22, R23 and R24
  - R16 at both inclusive bounds and the adjacent seconds
  - the named negatives in spec 03: R02 custom procedure, R03 other `adm` object, R08 incremental, R11 non-key column and zero count, R07 Central announce 502, R20 audit and watermark tables, R22 sink side, R19 non-zero error
- [x] **W1.3** `tests/rules-regression.test.ts` (`green after W4`):
  - on `eval/golden.json`: no wrong decision; the decided set is exactly the 34 IDs minus INC-21889, INC-84115, INC-18108, INC-85642 and INC-61993
  - the primary rule ID per expected article
  - R14 selects the three KB-009 wrappers; INC-16328 selects R17; INC-38140 and INC-26226 stay rule decisions for KB-016 and KB-010 (the status of INC-38140 is `needs_child_error` since 2026-12-27, set at render time, not by the rule)
  - INC-84115 yields no hit; a matching R18 ticket with an integration-runtime category yields a vetoed hint
- [x] **W1.4** RED proof: run the suite with the `it.fails` wrappers removed locally and record that each new test fails for the expected reason. Commit `test: red suite for the rule engine and table`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — Engine

**Owner:** `wave-plan-executor` · `test-creator` (W2.R) · **Docs:** spec 03 §Evaluation

- [x] **W2.1** `evaluateRules(ticket, rules, kb, mode)` (D3 to D6).
- [x] **W2.2** `src/lib/rule-guards.ts` (D2).
- **Implementation acceptance:** W1.1 passes. Commit `feat: rule engine with hits, reasons and modes`.
- [x] **W2.R** Turn the `green after W2` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W2.R done.

## Wave W3 — Rules R01 to R12

**Owner:** `wave-plan-executor` · `test-creator` (W3.R) · **Docs:** spec 03 §Rule table

- [x] **W3.1** Add R01 to R12 with pins (D1, D7).
- **Implementation acceptance:** the R01 to R12 tests pass. Commit `feat: rules R01 to R12`.
- [x] **W3.R** Turn the `green after W3` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W3.R done.

## Wave W4 — Rules R13 to R24 and the regression lock

**Owner:** `wave-plan-executor` · `test-creator` (W4.R) · **Docs:** spec 03 §Rule table, §Required tests

- [x] **W4.1** Add R13 to R24.
- [x] **W4.2** Run the challenge set and record the result (D8).
- **Implementation acceptance:** the R13 to R24 tests and the regression test pass. Commit `feat: rules R13 to R24 and the dev regression lock`.
- [x] **W4.R** Turn the `green after W4` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W4.R done.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [x] **WV.1** Proof (`out/evidence/0020-rules/`, not committed):
  - per-ticket table for the 34 reviewed tickets: hits, reasons, outcome, expected label
  - the same table for the 50 challenge tickets, with any decision that contradicts a reviewed label highlighted
  - a run with `--rules off` semantics showing no outcome is produced
- [x] **WV.2** Escapes:
  - no `it.fails` marker left
  - no rule pin is read from a live response
  - every decision carries non-blank evidence found in `rawText`
  - no rule exists for KB-013, KB-026 or KB-027
  - the holdout path is not read
- [x] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [x] **WV.4** Verdict.

**Verdict:** Pass at `b4992588e5b12741b4ed0f21f3c3dcf4a16cc76a`. All 256 tests passed. Rules selected the expected article on the 29 locked development tickets and left five open. On the challenge set, 25 of 50 tickets had decisions and none contradicted the unreviewed proposals. This count is informational. Every decision carried a nonblank literal span, and off mode yielded no outcome on all 84 rows. No rule targets KB-013, KB-026 or KB-027. The verifier used only the development and challenge sets. Local tables are in `out/evidence/0020-rules/`. No outstanding rule differences were found.

| Finding | Check | Raised by | Remediation commit | Fixed by | Verified |
|---------|-------|-----------|--------------------|----------|----------|

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Tier 1 rule engine and rule table` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [x] 24 rules implemented as data with shared guards
- [x] Exactly the 29 expected dev tickets are decided, none wrongly
- [x] All three modes work
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| 03 §Evaluation | W2 |
| 03 §Rule table | W3, W4 |
| 03 §Required tests | W1, W4 |
| 01 §RuleOutcome | W2 |

## Match explanations in [PR #70](https://github.com/alexhawat/aybitr2612/pull/70)

All 24 rules supply deterministic explanations, named matches and guard checks. Across the 84 public cases, decisions, hints, original evidence spans and disabled outcomes match the preceding implementation. See the [output guide](../README.md#what-a-match-shows).
