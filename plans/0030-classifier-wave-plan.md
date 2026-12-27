---
id: 0030
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/specs/04-classifier.md
depends_on: [0001, 0010]
parallel_with: [0020, 0040, 0050]
---

# Tier 2: decision-model classifier — wave plan

**Status:** DONE · [PR #37](https://github.com/alexhawat/aybitr2612/pull/37) into `test`.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `ae3d51e7a9973d9eb246eee1d31d71d34f69f9b9` · **Branch:** `wave/0030-classifier` · one worktree, one PR into `test`
**Source:** spec 04 (all), spec 01 §ClassifierOutcome, spec 07 §Tier 2 credentials, §Request limits, spec 08 §Thresholds
**Owner agents:** `wave-plan-executor` · `test-creator` (W1, `W2.R`–`W3.R`) · `wave-verifier` (WV)
**Live gates:** `decision-key` (owner: operator, optional: an OpenAI or TypeSafe key for one live call in WV)

## Docs touched

- Spec 04 (read-only)
- `docs/BUILD_PLAN.md` §stage 8

## Goal

A Mastra `Classifier` asks one typed question and either selects an article or passes a hint on.

1. **Request:** the exact state fields, one `choice` question with every loaded article plus `none`, on OpenAI Decisions or TypeSafe Jev.
2. **Validation and routing:** the five ordered cases in spec 04, with inclusive thresholds and rule votes as vetoes.

A `none` answer or a hint never concludes "no match".

## Files in scope

- **Classifier:** `src/mastra/classifiers/article-classifier.ts`
- **Policy:** `src/lib/policy/classifier.ts`
- **Dependencies:** `package.json` (decision-model provider packages, if missing)
- **Tests (W1 / `Wn.R`):** `tests/classifier.test.ts`, `tests/classifier-policy.test.ts`
- **Docs:** `docs/BUILD_PLAN.md`

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| 04 §Request | State holds only the listed fields; `category` is null when it is the default | `buildClassifierState` throws NotImplemented | N/A — W2 |
| 04 §Request | One `choice` question named `article` with all IDs plus `none` | `buildArticleQuestion` exists | W0 confirms wording and the `none` text |
| 04 §Request | Called as `classifier.decide({ state, questions })` inside a step | `classifyTicket` throws NotImplemented | N/A — W2 |
| 04 §Validate and route | Five ordered cases | `src/lib/policy/classifier.ts` skeleton from 0001 | N/A — W3 |
| 04 §Request | Model IDs are candidates pending live verification | none | open until 0080 |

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
| D1 | Providers | Only `openai` and `typesafe`. The factory is chosen from `RunConfig.tier2`. A chat model is never substituted, and self-reported confidence is never treated as a probability. |
| D2 | State | Exactly `title`, `jobName`, `environment`, `durationSeconds`, `targetChain`, `innermostError`, `description`, `category`, and the flags `emptyError`, `wrapperOnly`, `truncated`. Rule hints are not sent. |
| D3 | Over-limit question | If the full question exceeds the provider limit, return `error` and continue. Never drop options. |
| D4 | Validation order | 1 disabled, failed, refused or malformed gives `skipped` or `error` with no vote. 2 a choice without scores gives a hint with a null probability. 3 scores must be a complete map, finite, in [0, 1], summing to 1 within 1e-6, with a unique maximum equal to the choice. 4 and 5 as in D5. |
| D5 | Decision | Requires a validated distribution, an article as winner, probability at least `minProbability`, a lead of at least `minGap` (both inclusive, `none` included in the ranking), and every rule vote agreeing. |
| D6 | Votes | Only `top[0]` votes, including when it is `none`. Runners-up are context. Errors and skips cast no vote and keep the rule advice. |
| D7 | Calls | One logical call per ticket through `withRetries` from 0001. Refusals and authentication errors are not retried. |
| D8 | Last tier | What happens when tier 2 is the final tier (`deferred` on a hint, `failed` on an error) is routing and belongs to 0060. This plan returns the outcome only. |

## Out of scope

Rule evaluation (0020). The matcher (0040). Deferral and failure routing (0060). Threshold tuning and provider comparison (0070, 0080).

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `test-creator` | RED suite | — | [x] |
| W2 | `wave-plan-executor` · `test-creator` (W2.R) | State, question, provider call | spec 04 §Request | [x] |
| W3 | `wave-plan-executor` · `test-creator` (W3.R) | The five cases | spec 04 §Validate and route | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

Serial within. Runs in parallel with 0020, 0040 and 0050.

| File | Waves / plans | Note |
|------|---------------|------|
| `src/lib/policy/classifier.ts` | W3 | Owned by this plan; 0040 owns `policy/judge.ts` |
| `package.json` | W2; 0040 | Append dependencies only |

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** Check which decision-model provider packages are installed and whether the Mastra `Classifier` accepts per-call questions in the installed version. **W0.3** Confirm `buildArticleQuestion` against spec 04.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [x] **W1.1** `tests/classifier.test.ts` (`green after W2`), with mock decision models:
  - the request carries exactly the state fields; a default category is sent as null; an informative one is kept
  - the request holds every KB option plus `none` and no rule advice
  - a description-only ticket (INC-61993) keeps its description in the request
  - a ticket asking for a specific answer cannot change the question or the options
  - a thrown, refused or unsupported call returns `error`
- [x] **W1.2** `tests/classifier-policy.test.ts` (`green after W3`):
  - malformed scores, unknown choice, missing or extra options, a tie, and a winner that differs from the choice are errors
  - a choice without probabilities from each provider gives one hint with a null probability
  - `none` winning; `none` second; no votes; agreeing votes; conflicting votes; a missing article kept for diagnostics only
  - equality at both thresholds with scores 0.75 and 0.25 and thresholds 0.75 and 0.50 decides; raising either alone gives a hint
  - errors keep the rule votes
- [x] **W1.3** The yard-report matrix in spec 04 §Required tests (`green after W2`):
  - INC-61993 and INC-16261: the description reaches the request
  - INC-44758 and the three synthetic variants: the changed direction or scope reaches the request
- [x] **W1.4** RED proof: run the suite with the `it.fails` wrappers removed locally and record that each new test fails for the expected reason. Commit `test: red suite for the classifier`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — Request

**Owner:** `wave-plan-executor` · `test-creator` (W2.R) · **Docs:** spec 04 §Request

- [x] **W2.1** `buildClassifierState` (D2) and the provider factory (D1).
- [x] **W2.2** `classifyTicket` calling `classifier.decide` through `withRetries` (D3, D7).
- **Implementation acceptance:** W1.1 and W1.3 pass. Commit `feat: classifier request on OpenAI Decisions and Jev`.
- [x] **W2.R** Turn the `green after W2` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W2.R done.

## Wave W3 — Validate and route

**Owner:** `wave-plan-executor` · `test-creator` (W3.R) · **Docs:** spec 04 §Validate and route

- [x] **W3.1** `decideFromClassifier(answer, ruleVotes, thresholds)` in `src/lib/policy/classifier.ts` (D4 to D6).
- **Implementation acceptance:** W1.2 passes. Commit `feat: classifier validation and decision policy`.
- [x] **W3.R** Turn the `green after W3` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W3.R done.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [x] **WV.1** Proof (`out/evidence/0030-classifier/`, not committed):
  - the exact request body for INC-16328 and INC-61993 from the mock
  - the outcome for each row of the validation table
  - if the `decision-key` gate is open: one live call on INC-16328 with the returned choice and probabilities; otherwise recorded as not run
- [x] **WV.2** Escapes:
  - no `it.fails` marker left
  - no chat model is used as a classifier anywhere
  - rule advice never appears in a request
  - a `none` outcome is never mapped to `no_match` in this plan
  - no key appears in any log or evidence file
- [x] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [x] **WV.4** Verdict.

**Verdict:** Offline pass at `4b6316f42afe24d892cf911ae1615091ef9c70b4`.

- W0 confirmed the existing question and escape wording match spec 04. Mastra supports per-call questions, signals and zero SDK retries. The two missing decision providers are now locked at OpenAI 4.0.145 and TypeSafe 3.0.59.
- W1 reproduced 12 failures against the original stubs before marking them as expected. The marker gate rejects intermediate RED markers by design. Focused tests ran during the waves, followed by full CI with all markers removed.
- WV passed all 238 offline tests including 14 classifier checks. Coverage reached 96.67% of lines and 98.32% of branches. The mock request bodies for INC-16328 and INC-61993, validation outcomes and CI output are local under `out/evidence/0030-classifier/`.
- Reviewed the diff against specs 01, 04, 07 and 08. Native factories alone receive the fixed question. Rule votes stay in policy. A winning `none` is a hint. No secrets appeared in evidence.
- The optional live call was skipped because the decision-key gate was closed. Model IDs remain provisional until 0080. Plan 0060 owns workflow routing and terminal deferrals.

| Finding | Check | Raised by | Remediation commit | Fixed by | Verified |
|---------|-------|-----------|--------------------|----------|----------|
| Provider packages missing at baseline | W0.2 | Executor | `592e743` including the npm lockfile | Executor | Offline |
| The final reply after a retry has known usage even when aggregate usage is unknown | WV.3 | Verifier | `4b6316f` | Executor | Retry test |

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Tier 2 classifier` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [x] The request matches spec 04 exactly
- [x] All five validation cases are implemented and tested
- [x] Thresholds are inclusive and rule votes can veto
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| 04 §Request | W2 |
| 04 §Validate and route | W3 |
| 04 §Classifier as the last tier | out of scope, 0060 |
| 01 §ClassifierOutcome | W3 |
| 07 §Request limits | W2 |

## Follow-up in [PR #45](https://github.com/alexhawat/aybitr2612/pull/45)

The classifier imports its instructions and fallback criterion from [classifier.json](../src/prompts/classifier.json).

## API follow-up in [PR #54](https://github.com/alexhawat/aybitr2612/pull/54)

OpenAI Decisions made 13 decisions on 34 development tickets, with 12 correct and 21 deferrals. The TypeSafe comparison remains open. See the [API comparison](../docs/EVALUATION.md#distinct-model-api-comparison).
