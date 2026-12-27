---
id: 0001
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/specs/01-data-contracts.md
depends_on: [0000]
parallel_with: []
---

# Foundation: contracts, configuration, shared utilities — wave plan

**Status:** DONE · [PR #32](https://github.com/alexhawat/aybi-ticket-resolver/pull/32) into `test`.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `9fda13a4e80e1e12fcf6a6860d0679b154317c71` · **Branch:** `wave/0001-foundation` · one worktree, one PR into `test`
**Source:** spec 01 (all), spec 07 §Commands and flags, §Tier selection, §Judge selection, §Chat model selection, §Environment and provider selection, §Request limits; spec 08 §Thresholds; ARCHITECTURE §Data handling
**Owner agents:** `wave-plan-executor` · `test-creator` (W1, `W2.R`–`W4.R`) · `wave-verifier` (WV)
**Live gates:** none

## Execution record

- W0 ran `npm run ci` at the base revision. All 94 tests passed with 79.82% line and 86.84% branch coverage.
- The initial stubs belong to 0001 (parseResolveArgs, selectProviders), 0010 (parseTicket), 0020 (evaluateRules), 0030 (buildClassifierState, classifyTicket, decideFromClassifier), 0040 (normalizeText, evidenceIsInTicket, verifyMatcherOutput, resolveWithJudge) and 0050 (needsChildError, renderResult, renderFailure, summarize, formatSummaryTable).
- D9 retained the existing Mastra setup. The offline dry run for `@mastra/libsql` returned ENOTCACHED. Traces do not persist across runs.
- W1 at `f2fb345` reproduced 100 failures (8 contracts, 85 configuration, 2 thresholds, 5 retries). With the expected-failure wrappers, 97 other tests passed. The repository's marker check rejects these wrappers during development, so intermediate checks report that exception until W4.R. No CI rule was changed.

- W2.R at `49afecb` passed 110 tests with 92 expected failures. W3.R at `4828f00` passed 197 with five retry cases still marked. The configuration parser accepts an environment object. Loading the environment file, login verification, dataset checks and workflow integration belong to the CLI waves.
- The model registry uses provisional identifiers from spec 07 until 0080. No provider credentials are stored in the run configuration.

## Docs touched

- Specs 01, 07, 08 (read-only)
- `docs/BUILD_PLAN.md` §Current checkout (stages 0 and 1)
- `README.md` §Status

## Goal

Every later plan builds on three things that do not exist in their target form yet. This plan makes them real:

1. **Contracts** in `src/lib/schemas.ts` match spec 01: rule hits with reasons, the four verification routes, per-candidate judge outcomes, the `deferred` status, and the cross-field checks.
2. **Configuration**: flags and environment are parsed and validated once into an immutable run configuration (tier plan, rule mode, judge policy, models, providers, thresholds), with every rejection rule in spec 07.
3. **Shared utilities**: the retry and timeout wrapper, ticket fixtures for tests, and local trace storage.

No ticket is resolved by this plan.

## Files in scope

- **Contracts:** `src/lib/schemas.ts`
- **Configuration:** `src/lib/config.ts`, `src/lib/config-flags.ts` (argument validation split to respect the 300-line lint limit), `src/lib/thresholds.ts` (new), `eval/thresholds.json`
- **Utilities:** `src/lib/kb.ts` (W4.1), `src/lib/retry.ts` (new), `src/lib/policy/{classifier,judge}.ts` (new, empty typed skeletons), `src/lib/policy.ts` (re-exports only)
- **Mastra:** `src/mastra/index.ts` (storage)
- **Tests (W1 / `Wn.R`):** `tests/schemas.test.ts`, `tests/config.test.ts`, `tests/thresholds.test.ts`, `tests/retry.test.ts`, `tests/fixtures/tickets.ts` (new helper)
- **Docs:** `docs/BUILD_PLAN.md`, `README.md`

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| 01 §RuleOutcome | `hits` lists every matching rule with a `reasons` array; `decided` names its primary `ruleId` | `src/lib/schemas.ts` `RuleOutcomeSchema` has `hints` with one `reason` | Drift — W2 |
| 01 §VerifyOutcome | Routes `render`, `judge`, `retry`, `failed`; reason `no_verified_candidates` | `VerifyOutcomeSchema` has two routes and four reasons | Drift — W2 |
| 01 §JudgeOutcome | Per candidate `outcome` of `accepted`, `rejected` or `unavailable` | `JudgeVerdictSchema` has a boolean `explains` | Drift — W2 |
| 01 §TicketResult | Status `deferred`, with no decider or article | `ResultStatusSchema` has four statuses | Drift — W2 |
| 07 §Commands and flags | Flags, defaults and every rejection rule | `src/lib/config.ts` `parseResolveArgs` throws NotImplemented | N/A — W3 |
| 07 §Tier selection | Seven tier plans; contradictions rejected | none | N/A — W3 |
| 08 §Thresholds | `default` plus an `overrides` array keyed by stage, provider and model | `eval/thresholds.json` has `default` and a `providers` map | Drift — W3 |
| 07 §Request limits | 30 s per attempt, two retries at 1 s and 2 s, permanent errors not retried | `src/lib/kb.ts` has its own loop; nothing shared | N/A — W4 |
| ARCHITECTURE §Data handling | Tracing stays local | `src/mastra/index.ts` uses in-memory storage | Drift — W4 |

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
| D1 | Schema layout | One file, `src/lib/schemas.ts`. Every variant is a discriminated union so an invalid combination cannot be built. Relationship checks that need the ticket or the KB (evidence is a substring of `rawText`, the article exists) are separate `check*` functions, not schema refinements. |
| D2 | Argument parsing | Hand-written in `src/lib/config.ts`, no new dependency. `parseResolveArgs(argv, env)` and `parseEvalArgs(argv, env)` return a `RunConfig` or throw `ConfigError` (exit code 2). A flag wins over its environment variable; blank values count as absent. |
| D3 | `RunConfig` | Immutable: `tiers` (ordered array), `rulesMode`, `tier2` (resolved provider or null), `judgePolicy`, `matcherModel`, `judgeModel`, `concurrency`, `out`, `audit`, `offlineKb`, `kbUrl`. Resolved once per run and passed to both workflows. |
| D4 | Tier plan | `resolveTierPlan` implements spec 07 §Tier selection exactly: the seven forms, defaults without a list, and each rejection (for example `--tiers 2 --tier2 off`, hint mode with no later tier, audit without tier 3 and an earlier tier). |
| D5 | Chat defaults | Default model IDs per provider live in one table in `config.ts`, marked unconfirmed until plan 0080 runs the live checks. Never substitute a model silently. |
| D6 | Thresholds | `eval/thresholds.json` becomes `{ default: { classifier, matcher }, overrides: [{ stage, provider, modelId, values }] }`. `lookupThresholds(stage, provider, modelId)` returns the unique override or the default. Defaults stay 0.90, 0.50 and 0.80. |
| D7 | Retry wrapper | `withRetries(fn, { timeoutMs, signal })` in `src/lib/retry.ts`: at most two retries, waits of 1 s and 2 s, retries timeouts, connection failures, 408, 429 and 5xx only, cancels timed-out attempts, and reports the attempt count. The clock is injectable for tests. |
| D8 | Policy split | `src/lib/policy.ts` only re-exports. Plan 0030 owns `policy/classifier.ts` and plan 0040 owns `policy/judge.ts`, so the two can run in parallel. |
| D9 | Trace storage | W0 checks whether a file-backed Mastra store is installable offline. If yes, use it under `.mastra/`. If not, keep in-memory storage and record a finding; nothing else depends on it. |
| D10 | Fixtures | `tests/fixtures/tickets.ts` exposes `ticket(id)` and `label(id)` reading `data/tickets.json`, `data/tickets-set2.json` and `eval/golden.json`. It never reads the holdout. |

## Out of scope

Parsing ticket text (0010). Any tier logic (0020 to 0040). Rendering (0050). Workflows and commands (0060).

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `test-creator` | RED suite | — | [x] |
| W2 | `wave-plan-executor` · `test-creator` (W2.R) | Align schemas with spec 01 | spec 01 | [x] |
| W3 | `wave-plan-executor` · `test-creator` (W3.R) | Flags, tier plan, providers, thresholds | spec 07, spec 08 | [x] |
| W4 | `wave-plan-executor` · `test-creator` (W4.R) | Retry wrapper, policy split, storage, fixtures | — | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

Serial within. Nothing runs in parallel with this plan; every other plan depends on it.

| File | Waves / plans | Note |
|------|---------------|------|
| `src/lib/schemas.ts` | W2; read by all later plans | Later plans add no fields. A needed change is a finding against this plan |
| `src/lib/config.ts` | W3; 0060 wires it to the commands | Keep `RunConfig` stable |

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** List every `NotImplementedError` and which plan owns it. **W0.3** Check whether a file-backed Mastra store can be installed and record D9.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [x] **W1.1** `tests/schemas.test.ts` (`green after W2`), from spec 01 §Required tests:
  - every variant accepts a valid record and rejects one with a missing required field
  - rule decision with the wrong primary hit is rejected
  - verify route `retry` and `failed`, and reason `no_verified_candidates`, are accepted
  - judge verdicts: acceptance, explicit rejection, unavailable; duplicates and verdicts after acceptance are rejected
  - a `deferred` result with a classifier hint is valid; one carrying a fix, decider or nearest article is rejected
  - a coherent KB-009 wrapper result is valid; a mismatched title or steps is rejected
- [x] **W1.2** `tests/config.test.ts` (`green after W3`), from spec 07 §Required tests:
  - each of the seven tier plans resolves; the defaults without a list
  - contradictions rejected: `--tiers 2 --tier2 off`, `--tiers 3 --rules hint`, audit without an earlier tier
  - unknown, repeated and valueless flags rejected; both spellings of the rules option together rejected
  - judge policy: `off` without tier 3; explicit `auto` without tier 3 rejected
  - model selection: flag over environment; a judge model with `--judge off` rejected
  - provider selection matrix, including `--tier2 anthropic` rejected
  - an output path that overwrites the input rejected
- [x] **W1.3** `tests/thresholds.test.ts` (`green after W3`) and `tests/retry.test.ts` (`green after W4`):
  - stage, provider and model override beats the default; two models on one provider
  - retry on 429 then success; no retry on 401; a timeout cancels the attempt; attempts are counted
- [x] **W1.4** RED proof: run the suite with the `it.fails` wrappers removed locally and record that each new test fails for the expected reason. Commit `test: red suite for contracts and configuration`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — Contracts

**Owner:** `wave-plan-executor` · `test-creator` (W2.R) · **Docs:** spec 01

- [x] **W2.1** Rewrite `RuleOutcome`, `VerifyOutcome`, `JudgeOutcome` and `TicketResult` to spec 01 (D1). Add `deferred`.
- [x] **W2.2** Add the `check*` relationship functions. Update the existing tests that used the old shapes.
- [x] **W2.3** Update stubs that reference changed types so the typecheck stays clean.
- **Implementation acceptance:** W1.1 passes with the wrappers removed. Commit `feat: align data contracts with spec 01`.
- [x] **W2.R** Turn the `green after W2` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W2.R done.

## Wave W3 — Configuration and thresholds

**Owner:** `wave-plan-executor` · `test-creator` (W3.R) · **Docs:** spec 07, spec 08

- [x] **W3.1** `parseResolveArgs`, `parseEvalArgs`, `resolveTierPlan`, `selectProviders` (D2 to D5).
- [x] **W3.2** `src/lib/thresholds.ts` and the new `eval/thresholds.json` format (D6).
- **Implementation acceptance:** W1.2 and the thresholds tests pass. Commit `feat: run configuration and threshold lookup`.
- [x] **W3.R** Turn the `green after W3` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W3.R done.

## Wave W4 — Utilities

**Owner:** `wave-plan-executor` · `test-creator` (W4.R)

- [x] **W4.1** `src/lib/retry.ts` (D7). Use it in `src/lib/kb.ts` without changing behaviour.
- [x] **W4.2** Create the policy split (D8) and the fixtures helper (D10).
- [x] **W4.3** Trace storage per D9.
- **Implementation acceptance:** the retry tests pass and `tests/kb.test.ts` is unchanged and green. Commit `feat: shared retry wrapper and test fixtures`.
- [x] **W4.R** Turn the `green after W4` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W4.R done.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [x] **WV.1** Proof (`out/evidence/0001-foundation/`, not committed):
  - `npm test` and `npm run typecheck` output at the verified SHA
  - a table of each spec 01 contract against its schema name
  - a table of each spec 07 rejection rule against its test name
- [x] **WV.2** Escapes:
  - no `it.fails` or `green after` marker left
  - no module under `src/lib` imports Mastra or `src/local/`
  - `eval/thresholds.json` validates against the new schema
  - the holdout path appears nowhere in `tests/`
- [x] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [x] **WV.4** Verdict.

**Verdict:** Pass at `0150074a65f8550258dc63a41b58722e135b4a56`. All 202 tests passed. CI, separate typecheck, marker and boundary scans, threshold validation and diff checks passed. Coverage reached 95.33% of lines and 97.85% of branches. Logs and contract and rejection matrices are under `out/evidence/0001-foundation/`.

| Finding | Check | Raised by | Remediation commit | Fixed by | Verified |
|---------|-------|-----------|--------------------|----------|----------|
| No cached file store | D9 | W0 | Existing local setup retained | D9 fallback | Yes |
| Marker check blocks temporary expected failures | W1 | Executor | 0150074 | W4.R | Yes |
| Flag parsing needs a separate file for the lint limit | W3 | Executor | 67f19f3 | W3 | Yes |

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Foundation: contracts, configuration and shared utilities` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [x] Schemas match spec 01, including `deferred`
- [x] One validated `RunConfig` covers every flag and rejection in spec 07
- [x] Threshold lookup and the retry wrapper exist with tests
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| 01 all contracts | W2 |
| 07 §Commands and flags, §Tier selection, §Judge selection, §Chat model selection | W3 |
| 07 §Environment and provider selection | W3 |
| 08 §Thresholds (lookup only) | W3 |
| 07 §Request limits | W4 |
| ARCHITECTURE §Data handling (tracing) | W4 |
