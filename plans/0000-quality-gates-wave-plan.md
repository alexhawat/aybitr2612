---
id: 0000
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/ARCHITECTURE.md
depends_on: []
parallel_with: []
---

# Quality gates: lint and size limits, CI, the test branch, mergeCraft review — wave plan

**Status:** DONE. Built, promoted to `main` and enforced: both rulesets are active and mergeCraft passes reviews (pull requests 21 to 27). Differences from the plan are in "Findings during execution".
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `main` @ `<sha recorded by W0.1>` · **Branch:** `wave/0000-quality-gates` · one worktree, one PR, retargeted to `test` once W4 creates it (D17)
**Source:** ARCHITECTURE §Implementation map ("keep network and model calls outside the parser, rule engine, policy, verification, rendering and scorer"); the reference setup in `mycodefactory1` `scripts/repo_go_public_templates/` (`workflows/ci.yml`, `workflows/mergecraft.yml`, `protect-main.json`)
**Owner agents:** `wave-plan-executor` · `test-creator` (W1, `W2.R`–`W4.R`) · `wave-verifier` (WV)
**Live gates:** `repo-admin` (owner: operator, required: admin rights to create rulesets and add a secret) · `mergecraft-setup` (owner: operator, required: the `ANTHROPIC_API_KEY` repository secret and the full mergeCraft workflow from `alexhawat/my-ci`) · `github-plan` (owner: operator, required for enforcement: rulesets on a private repository need a paid GitHub plan)

## Docs touched

- `CONTRIBUTING.md` (new: branch flow, checks, limits and how to request an exemption)
- `README.md` §Development
- `plans/README.md` §Branch flow
- `docs/BUILD_PLAN.md` (one line)

## Goal

Today nothing checks a pull request automatically, and nothing limits file or function size. This plan adds the checks and the branch flow that every later plan uses.

1. **Code checks:** ESLint with size and complexity limits, Prettier, test coverage with a threshold, and a rule that keeps the pure modules pure.
2. **A `test` branch:** every work pull request targets `test`. Only `test` may be merged into `main`.
3. **Two CI workflows:** a fast one for pull requests into `test`, and a stricter one for `test` into `main`.
4. **mergeCraft as reviewer:** an automated review on every pull request into `test`, required before merge.

No resolver behaviour changes.

## Files in scope

- **Lint and format:** `eslint.config.js` (new), `.prettierrc.json` (new), `.prettierignore` (new)
- **Coverage:** `vitest.config.ts`, `coverage-baseline.json` (new: the ratchet)
- **Scripts:** `package.json` (`lint`, `format`, `format:check`, `coverage`, `ci`), `scripts/ci/check-source-branch.ts`, `scripts/ci/check-markers.ts`, `scripts/ci/check-coverage-ratchet.ts` (all new)
- **CI:** `.github/workflows/ci-test.yml`, `.github/workflows/ci-main.yml`, `.github/workflows/mergecraft.yml` (all new)
- **Repository rules:** `.github/rulesets/protect-test.json`, `.github/rulesets/protect-main.json` (new), `.github/PULL_REQUEST_TEMPLATE.md` (new)
- **Tests (W1 / `Wn.R`):** `tests/quality-gates.test.ts`, `tests/fixtures/lint/` (new: small files that break one limit each)
- **Docs:** `CONTRIBUTING.md`, `README.md`, `plans/README.md`, `docs/BUILD_PLAN.md`
- **Existing source:** only the edits needed to pass the new checks

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| ARCHITECTURE §Implementation map | Pure modules make no network or model calls | one hand-written test scans imports of `src/local/` | Partial — W2 replaces it with a lint rule and widens it |
| Wave plan convention 1 | `npm run ci` is the single local check | `package.json` has `test` and `typecheck` only | Drift — W2 |
| Wave plan convention 2 | No `it.fails` marker may reach a pull request | nothing checks it | N/A — W3 |
| `plans/README.md` | Plans branch from `test`; only `test` reaches `main` | there is no `test` branch; pull requests go straight to `main` | Drift — W4 |
| Reference `protect-main.json` | Required checks `CI gate` and `mergeCraft review` | no rulesets, no workflows | N/A — W3, W4 |
| none | File and function size limits | none; `src/lib/schemas.ts` is 396 lines | N/A — W2 |

## Global conventions

1. **Project commands.** Until W2 lands, "ci" is `npm test` plus `npm run typecheck`. From W2 on it is `npm run ci` (D7).
2. **Tests first.** W1 writes the failing tests as vitest `it.fails('<name> [green after Wn]', ...)`, so ci stays green while they are red. `Wn.R` turns each into a plain `it` and closes the wave.
3. **Commit per wave, push in Final.** The pull request targets `test`. Only `test` is promoted to `main` (D8).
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
| D1 | Linter | ESLint flat config with `typescript-eslint` (type-aware, recommended set). No blanket disables. A single-line disable needs a reason in the same comment. |
| D2 | Size and complexity limits | As errors on `src/`: `max-lines` 300 per file (blank lines and comments skipped), `max-lines-per-function` 60, `complexity` 12, `max-depth` 3, `max-params` 4, `max-nested-callbacks` 3. W0 measures the current code against them first. |
| D3 | Exemptions | Listed in `eslint.config.js` with a reason, never by inline disable: `src/lib/schemas.ts` (one file of contracts by design) and `src/lib/rules.ts` (the rule table is data) are exempt from `max-lines`. Test files are exempt from `max-lines-per-function` and `max-lines`. A new exemption needs a line in `CONTRIBUTING.md`. |
| D4 | Import boundaries | `no-restricted-imports` by folder: files in `src/lib` may not import `@mastra/*`, `ai`, `@ai-sdk/*`, `node:http`, `node:https`, `node:child_process` or anything under `src/local/` or `src/mastra/`. `src/lib/kb.ts` and `src/lib/kb-server.ts` are the two listed exceptions. Nothing outside `src/local/` and `scripts/` may import `src/local/` statically. This replaces the hand-written scan in `tests/local-subscription.test.ts`. |
| D5 | Formatting | Prettier with the repository defaults (single quotes, trailing commas, width 110). `format:check` runs in CI; `format` fixes locally. The first run reformats existing files in one commit of its own so later diffs stay readable. |
| D6 | Coverage | Vitest with the V8 provider. A ratchet, not a fixed number: `coverage-baseline.json` stores the line and branch percentages for `src/lib/**`. CI fails if either drops. Each plan's Final raises the baseline to the measured value. Target by the end of plan 0060: 90% lines on `src/lib/**`. Stub files that only throw are excluded until their plan lands. |
| D7 | `npm run ci` | Runs, in order: `lint`, `format:check`, `typecheck`, `coverage` (which runs the tests), `check-markers`, `check-coverage-ratchet`. It needs no network and no credentials. |
| D8 | Branch flow | `main` is what gets submitted. `test` is the integration branch. Work branches (`wave/NNNN-name`, `claude/*`, `codex/*`) open pull requests into `test`. A pull request into `main` is accepted only from `test`. |
| D9 | Merge methods | Into `test`: squash. `test` into `main`: a merge commit only. A squash into `main` would make `test` and `main` diverge after every promotion. |
| D10 | CI for `test` | `.github/workflows/ci-test.yml`, on pull requests into `test` and pushes to `test`. Jobs: `checks` (`npm ci`, then `npm run ci`), `workflows` (actionlint). A final job named **`CI gate`** passes only if every job passed. Target: under five minutes. |
| D11 | CI for `main` | `.github/workflows/ci-main.yml`, on pull requests into `main` and pushes to `main`. Everything in the `test` workflow, plus: `source-branch` (fails unless the head branch is `test`), `secrets` (gitleaks over the pull request range), `fresh-clone` (a clean checkout, `npm ci`, and the rules-only run `npm run resolve -- data/tickets.json --tiers 1 --offline-kb` once plan 0060 has landed; until then it runs `npm test` from the clean checkout), `docs-links` (every relative link in `README.md`, `docs/` and `plans/` resolves), `audit` (`npm audit --omit=dev` at high severity). A final job named **`Release gate`** passes only if every job passed. |
| D12 | Source-branch guard | `scripts/ci/check-source-branch.ts` reads the pull request head and base from the event. For base `main` it accepts head `test` from this repository only, never a fork. It is a required check, because GitHub has no built-in rule for the source branch. |
| D13 | mergeCraft | `.github/workflows/mergecraft.yml`, on pull requests into `test` (opened, synchronize, reopened, ready for review; drafts and Dependabot skipped). The job is named **`mergeCraft review`** and is a required check on `test`. It needs the `ANTHROPIC_API_KEY` repository secret. The workflow body is the hardened one from `alexhawat/my-ci`; until the operator supplies it, the starter placeholder from the reference templates fails with a clear message. |
| D14 | mergeCraft on `main` | Not run on `test` into `main`. Every commit reaching `main` has already passed it on `test`, and the source-branch guard guarantees that. This avoids paying for a second review of the same changes. Revisit if `test` is ever pushed to directly. |
| D15 | Rulesets | Kept in the tree and applied through the API. `protect-test`: pull request required, squash only, threads resolved, required checks `CI gate` and `mergeCraft review`, no deletion, no force push. `protect-main`: pull request required, merge commit only, required checks `Release gate` and `Merge source (test only)`, no deletion, no force push. Bypass: repository admin, through a pull request only. Apply each ruleset after its checks have reported once, as in the reference. |
| D16 | Secrets in CI | CI never receives a model provider key except `ANTHROPIC_API_KEY` in the mergeCraft job. The resolver tests stay offline. Workflows use `permissions: {}` at the top and grant per job; third-party actions are pinned by commit SHA. |
| D17 | Bootstrap | This plan branches from `main`. W4 creates `test` from `main`, this plan's pull request targets `test`, and the first promotion pull request (`test` into `main`) is the proof that the flow works. From then on every plan bases on `test`. |

## Findings during execution

Recorded while executing this plan. Where one differs from a decision above, the finding is what was built.

| # | Finding | Effect |
|---|---------|--------|
| F1 | `typescript-eslint` supports TypeScript below 6.1 only; the repository was on 7.1. | TypeScript is pinned to 6.0. The typecheck and all tests pass unchanged. |
| F2 | The existing code broke the limits in three places: `src/lib/kb-server.ts` (complexity 13), `src/lib/kb.ts` (depth 4), `src/local/subscription.ts` (complexity 13). | Each was split into smaller functions with no behaviour change. No exemption was needed beyond the two in D3. |
| F3 | `alexhawat/my-ci` already has a `merge-source.yml` workflow with the check `Merge source (test only)`. | D12 is implemented by that workflow, copied verbatim, in place of a script. The required check on `main` is named `Merge source (test only)`, not `source-branch`. |
| F4 | The real mergeCraft workflow waits for check-runs whose names start with `CI (`. | Every CI job is named `CI (...)`. The gate jobs keep the names `CI gate` and `Release gate`. |
| F5 | The mergeCraft workflow uses `pull_request_target`, so GitHub reads it from the default branch. | It starts reviewing only after it reaches `main`. Without `ANTHROPIC_API_KEY` it fails on purpose, so `mergeCraft review` must not be made a required check before the secret exists. |
| F6 | The mergeCraft workflow, its fallback script and its hash-locked requirements were copied from `alexhawat/my-ci` with one change: the reviewed base branch is `test`. | Not run here. It depends on the `alexhawat/mergeCraft` action being usable from this private repository. |
| F7 | Stub modules are not excluded from coverage (D6). | The ratchet starts from the measured baseline, 79.82% lines and 86.84% branches of `src/lib`, so excluding them was unnecessary. |
| F8 | A regular expression in a code span looked like a link to the link checker. | The checker ignores code spans and fenced blocks. |
| F10 | After the first promotion, `main` holds a merge commit that `test` lacks, so a rule requiring an up-to-date head on `main` would block every later promotion. | `protect-main` does not require an up-to-date head. `protect-test` still does. |
| F11 | On its first run mergeCraft failed before reviewing: `git fetch` could not authenticate. The workflow comes from a public repository and persists no checkout credential; this repository is private. | The two fetches in `mergecraft.yml` authenticate for one command each with the job token. Takes effect once the fix is on `main`. |
| F12 | With the fetch fixed, mergeCraft reviewed a pull request and found nothing, but concluded `neutral`. With no `.mergecraft/config.yaml` it treats every `pull_request_target` run as untrusted, an untrusted run can only conclude `neutral`, and the workflow counts `neutral` as blocking. | `.mergecraft/config.yaml` is added, copied from `alexhawat/my-ci`: `trust.selfReview: full`, with push, shell, approve and auto-merge disabled. It is read from `main`. Fork pull requests stay untrusted. |
| F9 | The build session's GitHub connection refuses ruleset writes. | The repository owner applied both rulesets with the commands in `CONTRIBUTING.md`. Both are active. |

## Out of scope

Any resolver behaviour. Dependabot, CodeQL and release automation. Making the repository public. Deleting old branches (operator).

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `test-creator` | RED suite | — | [x] |
| W2 | `wave-plan-executor` · `test-creator` (W2.R) | Local checks and `npm run ci` | `CONTRIBUTING.md` | [x] |
| W3 | `wave-plan-executor` · `test-creator` (W3.R) | `ci-test.yml`, `ci-main.yml`, guard scripts | `CONTRIBUTING.md` | [x] |
| W4 | `wave-plan-executor` · `test-creator` (W4.R) · operator (gates) | The `test` branch, mergeCraft and rulesets | `CONTRIBUTING.md`, `plans/README.md` | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

Serial within. Nothing runs in parallel: every other plan depends on this one.

| File | Waves / plans | Note |
|------|---------------|------|
| `package.json` | W2 | Scripts and dev dependencies only |
| `vitest.config.ts` | W2 | Coverage settings only |
| every file under `src/` and `tests/` | W2 | One formatting commit, then only fixes needed to pass lint |

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `main`, record the SHA, `npm test` and `npm run typecheck` green.
- [x] **W0.2** Install the lint, format and coverage packages. Run the D2 limits over `src/` without failing the build and record every violation by file. Record current coverage for `src/lib/**`.
- [x] **W0.3** Resolve and record the commit SHA for each third-party action to be used.
- [x] **W0.4** Gates: confirm admin rights (`repo-admin`), whether rulesets can be enforced on this private repository (`github-plan`), and whether the mergeCraft workflow and secret are available (`mergecraft-setup`). Record each as open or closed, with no secret value.

**Acceptance:** violations and coverage measured; action SHAs recorded; each gate recorded as open or closed.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [x] **W1.1** `tests/quality-gates.test.ts` (`green after W2`), running ESLint through its API on `tests/fixtures/lint/`:
  - a 61-line function, a 301-line file, complexity 13, depth 4 and five parameters are each reported, and the 60, 300, 12, 3 and 4 cases are not
  - a file placed under `src/lib` that imports `@mastra/core`, `node:child_process` or `src/local/` is reported; `src/lib/kb.ts` importing `node:fs` is not
  - a resolver file importing `src/local/` statically is reported; a dynamic import is not
  - an inline `eslint-disable` without a reason is reported
  - the coverage ratchet fails when a percentage drops and passes when it rises or holds
- [x] **W1.2** `tests/quality-gates.test.ts` (`green after W3`):
  - `check-source-branch`: base `main` with head `test` passes; any other head fails; a fork named `test` fails; base `test` always passes
  - `check-markers`: a file containing `it.fails(` with `green after` is reported; a plain `it.fails` without the marker text is not
  - both CI workflow files parse; `ci-test.yml` ends in a job named `CI gate` and `ci-main.yml` in `Release gate`; each gate needs every other job
  - `ci-main.yml` contains the `source-branch`, `secrets`, `fresh-clone`, `docs-links` and `audit` jobs; `ci-test.yml` does not
  - every `uses:` in the workflows is pinned to a 40-character SHA; top-level `permissions` is empty
- [x] **W1.3** `tests/quality-gates.test.ts` (`green after W4`):
  - `protect-test.json` requires `CI gate` and `mergeCraft review` and allows squash only
  - `protect-main.json` requires `Release gate` and `Merge source (test only)` and allows a merge commit only
  - both rulesets forbid deletion and force push
  - `mergecraft.yml` targets `test`, names its job `mergeCraft review`, and skips drafts
- [x] **W1.4** RED proof: run the suite with the `it.fails` wrappers removed locally and record that each new test fails for the expected reason. Commit `test: red suite for quality gates`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — Lint, format, coverage

**Owner:** `wave-plan-executor` · `test-creator` (W2.R) · **Docs:** `CONTRIBUTING.md`

- [x] **W2.1** `eslint.config.js` with D1 to D4; `.prettierrc.json`; the coverage settings and the ratchet script (D6).
- [x] **W2.2** One commit that only reformats existing files (D5). Then fix lint findings, or add a reasoned exemption (D3). No behaviour changes.
- [x] **W2.3** `npm run ci` (D7). Remove the hand-written import scan now covered by D4.
- **Implementation acceptance:** W1.1 passes and `npm run ci` is green. Commit `chore: lint with size limits, formatting and coverage ratchet`.
- [x] **W2.R** Turn the `green after W2` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W2.R done.

## Wave W3 — CI workflows

**Owner:** `wave-plan-executor` · `test-creator` (W3.R) · **Docs:** `CONTRIBUTING.md`

- [x] **W3.1** `scripts/ci/check-markers.ts`. The source-branch guard is `merge-source.yml`, not a script (finding F3).
- [x] **W3.2** `.github/workflows/ci-test.yml` (D10) and `.github/workflows/ci-main.yml` (D11), with D16.
- [x] **W3.3** `.github/PULL_REQUEST_TEMPLATE.md` with the sections What changed, Checked, Not verified.
- **Implementation acceptance:** W1.2 passes. Commit `ci: separate workflows for test and main`.
- [x] **W3.R** Turn the `green after W3` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W3.R done.

## Wave W4 — Branch flow, mergeCraft, rulesets

**Owner:** `wave-plan-executor` · `test-creator` (W4.R) · operator (gates) · **Docs:** `CONTRIBUTING.md`, `plans/README.md`

- [x] **W4.1** `.github/rulesets/protect-test.json` and `protect-main.json` (D15); `.github/workflows/mergecraft.yml` (D13): the full workflow if the `mergecraft-setup` gate is open, otherwise the placeholder.
- [x] **W4.2** Create `test` from `main` and push it (D17). Retarget this plan's pull request to `test`.
- [x] **W4.3** Write `CONTRIBUTING.md`: the branch flow, the two CI workflows, the limits, and how to request an exemption. Update `README.md` §Development.
- [x] **W4.4** Done by the repository owner (finding F9). Gate `repo-admin`: after `CI gate` has reported once on `test`, apply `protect-test`. After `Release gate` has reported once on a `test` into `main` pull request, apply `protect-main`. If the `github-plan` gate is closed, record that the rules are in the tree but not enforced, and say what is unprotected.
- **Implementation acceptance:** W1.3 passes. Commit `ci: test branch flow, mergeCraft review and rulesets`.
- [x] **W4.R** Turn the `green after W4` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W4.R done; `test` exists; rulesets applied or the gap recorded.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

Run by the session that built the plan, not by a separate verifier. Evidence is the pull requests and their check runs.

- [x] **WV.1** Proof:
  - [ ] A pull request into `test` with a 61-line function fails `CI gate` on lint. **Not shown live.** Covered by unit tests in `tests/quality-gates.test.ts`, which run in `CI gate`.
  - [x] A pull request into `test` that passes: `CI gate` green and a mergeCraft review with decision `success` on the trusted tier (pull request 27).
  - [x] A pull request from a work branch straight into `main`: `Merge source (test only)` failed and GitHub reported the merge as blocked (pull request 28, closed unmerged).
  - [x] A `test` into `main` promotion: `Release gate` and `Merge source (test only)` green, merged with a merge commit (pull requests 22, 24, 26).
  - [ ] A direct push to `main` and to `test` is rejected. **Not tested**, to avoid pushing to a protected branch if the rule did not hold. Both rulesets are active with a pull request required.
  - [x] Run times: about one minute for the `test` workflow and under two for the `main` workflow.
- [x] **WV.2** Escapes:
  - [x] No red-test marker left; `npm run check:markers` enforces it.
  - [x] No inline `eslint-disable`; no rule turned off globally.
  - [x] No resolver behaviour changed: the 72 earlier tests pass, apart from the removed import scan. Three functions were split to meet the limits (finding F2).
  - [x] No secret value in any workflow, log or evidence; every action pinned by commit.
  - [x] `test` and `main` held the same tree after each promotion.
- [x] **WV.3** Differences from the plan are listed as findings F1 to F12.
- [x] **WV.4** Verdict.

**Verdict:** `pass` at `main` 1dd5dea (pull request 26), with the two unticked proofs above as known gaps.

| Finding | Check | Raised by | Remediation commit | Fixed by | Verified |
|---------|-------|-----------|--------------------|----------|----------|
| F11: mergeCraft fetch fails on a private repository | first live run, pull request 23 | build session | e67b39f (#23) | authenticated fetches | mergeCraft authenticated on pull request 25 |
| F12: mergeCraft concludes `neutral` without a config | pull request 25 | build session | 3b317a1 (#25) | `.mergecraft/config.yaml` | decision `success` on pull request 27 |
| F10: up-to-date rule on `main` would block promotions | after pull request 22 | build session | e67b39f (#23) | `protect-main` not strict | promotions 24 and 26 merged |

Upstream report for F11: `alexhawat/mergeCraft` issue 2050.

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Quality gates: lint limits, CI for test and main, mergeCraft review` into `test`; `CI gate` must pass, and `mergeCraft review` if the `mergecraft-setup` gate is open. Then open the first `test` into `main` promotion pull request; `Release gate` and `Merge source (test only)` must pass. **F.6** Close out.

**Acceptance:** ci green; the plan's pull request is open against `test` and the promotion pull request against `main`.

## Success criteria

- [x] `npm run ci` runs lint with size limits, format check, typecheck, tests and the coverage ratchet
- [x] Pull requests into `test` are checked by `CI gate` and reviewed by mergeCraft
- [x] Only `test` can be merged into `main`, checked by `Release gate` and `Merge source (test only)`
- [x] The two branches have different CI workflows
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| ARCHITECTURE §Implementation map (pure modules) | W2 (D4) |
| Size and complexity limits | W2 (D2, D3) |
| Coverage | W2 (D6) |
| Branch flow: all pull requests into `test` | W4 (D8, D17) |
| Only `test` into `main` | W3 (D12), W4 (D15) |
| Different CI for `test` and `main` | W3 (D10, D11) |
| mergeCraft as reviewer | W4 (D13, D14) |

## Offline release checks in [PR #59](https://github.com/alexhawat/aybitr2612/pull/59)

The fresh-clone job runs the rules-only offline resolver after the locked install and tests. The `src/lib` ratchet remains the gate. The optional `coverage:all` command reports coverage for all of `src` separately. The development dependency override is scoped to the glob implementation used by Archiver. Check both the runtime and full audits when refreshing the lockfile.

## Manual and promotion reviews in [PR #80](https://github.com/alexhawat/aybitr2612/pull/80)

[Review controls](../CONTRIBUTING.md#review) cover automatic reviews for both branches and owner dispatch by PR number. Pin DeepSeek Flash through OpenCode Go on main. Keep the existing test chain. Require an attributed verdict and complete coverage for a fresh approval, and reject a stale head. The existing branch protection settings are unchanged.

### Promotion checks in [PR #83](https://github.com/alexhawat/aybitr2612/pull/83)

DeepSeek reviewed all 31 hunks on [PR #82](https://github.com/alexhawat/aybitr2612/pull/82) but exceeded the default token ceiling. Ask for focused context reads and allow a 3M token target only for main reviews. Keep the existing cost limit, timeout, coverage and verdict checks. Exercise the final live-PR guard and show all five outcome paths in the diagram.
