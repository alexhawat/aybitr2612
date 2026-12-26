---
id: 0050
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/specs/06-render-and-output.md
depends_on: [0001]
parallel_with: [0010, 0020, 0030, 0040]
---

# Render and output: statuses, results file, measurements — wave plan

**Status:** Draft. Awaiting 0001 on `test`.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `<sha recorded by W0.1>` · **Branch:** `wave/0050-render-and-output` · one worktree, one PR into `test`
**Source:** spec 06 (all), spec 01 §TicketResult, §Files
**Owner agents:** `wave-plan-executor` · `test-creator` (W1, `W2.R`–`W3.R`) · `wave-verifier` (WV)
**Live gates:** none

## Docs touched

- Spec 06 (read-only)
- `docs/BUILD_PLAN.md` §stage 4

## Goal

Turn a finished trail into a result, and a batch of results into a file.

1. **Render:** the five statuses and their actions, with article fields copied from the same loaded KB. No model is involved.
2. **Results file:** one result per input position in order, run details, counts, duplicate IDs, written once.
3. **Measurements:** usage, timing and cost per ticket and per role, and the separate audit record.

## Files in scope

- **Render:** `src/lib/render.ts`
- **Output:** `src/lib/results.ts` (new), `src/lib/measurements.ts` (new)
- **Tests (W1 / `Wn.R`):** `tests/render.test.ts`, `tests/results.test.ts`, `tests/measurements.test.ts`
- **Docs:** `docs/BUILD_PLAN.md`

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| 06 §Status and next action | Five rows; the first matching row wins; a wrapper is `flags.wrapperOnly` | `src/lib/render.ts` throws NotImplemented | N/A — W2 |
| 06 §Status and next action | Notes for KB-010, KB-016 and the KB-017 wait timeout copied from the article step | none | N/A — W2 |
| 06 §Field provenance | Summary, evidence, nearest and flags per decider | none | N/A — W2 |
| 06 §Results file | One result per position; counts; duplicate IDs; run details | none | N/A — W3 |
| 06 §Measurements and audit | Usage, timing, cost; audit kept separate | none | N/A — W3 |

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
| D1 | Status order | `failed`, then `needs_child_error` for an article on a pure wrapper, then `matched`, then `deferred`, then `no_match`. The first matching row wins. |
| D2 | Article fields | ID, title and the complete ordered `resolution_steps` copied unchanged from the KB used for matching. Only the two article statuses carry them. |
| D3 | Operational notes | For a matched KB-010 or KB-016, copy the first resolution step into `action`. For a KB-017 timeout in `Wait for non-empty file`, use the step that checks the export. Omit the note if the step no longer exists. The article IDs are read from one small table, not scattered. |
| D4 | Summary | Rule or classifier: the article title, then a dash and up to 200 characters of the first non-blank line of the inner error, falling back to the description. Matcher: its summary when its answer stands; the selected title after a judge acceptance; "No candidate explained this ticket." after a rejection. |
| D5 | Nearest | Only on a `no_match` with an explicit rejection: the first rejected ID in verified order, its title and the judge reason. Never from a dropped quote or a timed-out check. Its steps are not copied. |
| D6 | Failure text | `error` holds a sanitised cause: no keys, headers, prompts or raw responses. `sanitize` is one function with its own tests, including a planted secret. |
| D7 | File write | Build the whole file in memory, write to a temporary file in the same folder, then rename. A crash leaves no partial file. The output path may not be an input path. |
| D8 | Measurements | W0 reads spec 06 §Measurements and audit and records the exact field list. Unknown costs stay unknown; they are never guessed. |

## Out of scope

Deciding which article wins (0020 to 0040). Calling render from a workflow (0060). Scoring results (0070).

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [ ] |
| W1 | `test-creator` | RED suite | — | [ ] |
| W2 | `wave-plan-executor` · `test-creator` (W2.R) | Statuses and provenance | spec 06 §Status and next action, §Field provenance | [ ] |
| W3 | `wave-plan-executor` · `test-creator` (W3.R) | File, summary, usage | spec 06 §Results file, §Measurements and audit | [ ] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [ ] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [ ] |

## Execution order & parallelism

Serial within. Runs in parallel with 0010, 0020, 0030 and 0040; it needs only the contracts from 0001.

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [ ] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** Read spec 06 §Results file and §Measurements and audit in full; record the field lists for D8. **W0.3** List spec 06 §Required tests as test names.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [ ] **W1.1** `tests/render.test.ts` (`green after W2`), from hand-built trails:
  - each status row; the order when two rows could apply
  - KB-009 on a pure wrapper gives `needs_child_error`; INC-38140 (KB-016) and INC-26226 (KB-010) give `matched` with the note
  - the KB-017 wait-timeout note; no note when the step is missing
  - a matched result carries the article steps exactly and in order
  - summary text for rule, classifier, matcher, judge acceptance and judge rejection
  - `nearest` only after an explicit rejection (INC-84115 citing KB-015); never with steps
  - a `deferred` result keeps the trail and has no decider, article or nearest
  - a `failed` result keeps completed trail entries; a planted secret is removed from `error`
- [ ] **W1.2** `tests/results.test.ts` and `tests/measurements.test.ts` (`green after W3`):
  - result order equals input order; an invalid element still gets a row
  - summary counts equal the counts in `results`; duplicate IDs with all positions
  - run details: tiers, judge policy, KB source, model IDs with null for disabled roles
  - a simulated crash leaves no partial file; an output path equal to the input is rejected
  - usage totals per role; an unknown price stays unknown
- [ ] **W1.3** RED proof: run the suite with the `it.fails` wrappers removed locally and record that each new test fails for the expected reason. Commit `test: red suite for render and output`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — Render

**Owner:** `wave-plan-executor` · `test-creator` (W2.R) · **Docs:** spec 06 §Status and next action, §Field provenance

- [ ] **W2.1** `renderResult`, `renderFailure`, `needsChildError` (D1 to D5).
- [ ] **W2.2** `sanitize` (D6).
- **Implementation acceptance:** W1.1 passes. Commit `feat: render ticket results`.
- [ ] **W2.R** Turn the `green after W2` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W2.R done.

## Wave W3 — Results file and measurements

**Owner:** `wave-plan-executor` · `test-creator` (W3.R) · **Docs:** spec 06 §Results file, §Measurements and audit

- [ ] **W3.1** `buildRunOutput`, `summarize`, `writeResults` in `src/lib/results.ts` (D7).
- [ ] **W3.2** `src/lib/measurements.ts` (D8) and `formatSummaryTable`.
- **Implementation acceptance:** W1.2 passes. Commit `feat: results file and measurements`.
- [ ] **W3.R** Turn the `green after W3` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W3.R done.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [ ] **WV.1** Proof (`out/evidence/0050-render-and-output/`, not committed):
  - one rendered result per status, as JSON
  - a results file built from five hand-made trails, with its summary
  - the terminal summary table for the same five
- [ ] **WV.2** Escapes:
  - no `it.fails` marker left
  - no model call in `src/lib/render.ts`
  - resolution steps are never altered or truncated
  - a rejected article never has its steps in the output
  - no key, header or raw response in any `error` field
- [ ] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [ ] **WV.4** Verdict.

**Verdict:** *(written by `wave-verifier`)*

| Finding | Check | Raised by | Remediation commit | Fixed by | Verified |
|---------|-------|-----------|--------------------|----------|----------|

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [ ] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [ ] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Render and output` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [ ] Five statuses render as specified
- [ ] Results are written atomically in input order
- [ ] Measurements are recorded without guessing costs
- [ ] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| 06 §Status and next action | W2 |
| 06 §Field provenance | W2 |
| 06 §Results file | W3 |
| 06 §Measurements and audit | W3 |
| 01 §TicketResult | W2 |
