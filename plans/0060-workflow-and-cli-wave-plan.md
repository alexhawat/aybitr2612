---
id: 0060
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/ARCHITECTURE.md
depends_on: [0010, 0020, 0030, 0040, 0050]
parallel_with: []
---

# Workflows and the resolve command — wave plan

**Status:** [PR #40](https://github.com/alexhawat/aybitr2612/pull/40) into `test`. DONE. Offline and live checks passed. Live verification in [PR #44](https://github.com/alexhawat/aybitr2612/pull/44) into `test`.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `732847621b43ce503e176d614e395596027bfe41` · **Branch:** `wave/0060-workflow-and-cli` · one worktree, one PR into `test`
**Source:** ARCHITECTURE §Workflow boundaries, §Implementation map, §Data handling; spec 07 §Tier selection, §Exit codes; spec 04 §Classifier as the last tier; spec 06 §Measurements and audit
**Owner agents:** `wave-plan-executor` · `test-creator` (W1, `W2.R`–`W4.R`) · `wave-verifier` (WV)
**Live gates:** `chat-key` (owner: operator, required: one Anthropic or OpenAI key for the end-to-end run in WV) · `decision-key` (owner: operator, optional)

## Execution record

- W0 confirmed the merged loader, parser, rules, classifier, tier 3 and output exports. Baseline CI passed all 309 tests. The installed Mastra declarations expose schema-based `createWorkflow`, condition-step pairs for `.branch` and numeric concurrency for `.foreach`.
- W1 at `e773b04` reproduced 35 expected failures across single-ticket (13), batch (5), CLI (13) and audit (4) tests. The marker guard applies at final CI, after each group has been activated.
- W2 at `4b508d3` routes one row through its enabled tiers and isolates invalid input from processing. The tests exercise all seven plans, including 29 decisions and five deferrals on the reviewed tickets with rules alone.

- W2 follow-up `8422d8a` forwards cancellation to the shared API call and rejects substituted model IDs. The production paths previously discarded the retry signal and accepted an unrelated served model. Added regression tests for both roles.
- W3 at `d84a736` bounds per-row concurrency, restores the input error type after Mastra serialization, collects by position and starts audits only after primary completion.
- W4 at `10e136e` loads environment defaults, verifies local subscriptions only on request, writes paired output and separates audit failures from primary results.
- Offline verification at `dbcb10477c86d2a29bf69a8b216b08334fcca107` passed 349 tests, lint, formatting, typecheck and the coverage gate. With credentials absent, rules selected 29 of 34 development rows and 25 of 50 Set 2 rows, deferring the rest. No model calls were made. Missing input and an unknown flag both exited 2. Local evidence is under `out/evidence/0060-workflow-and-cli/`.

## Docs touched

- ARCHITECTURE, specs 04, 06, 07 (read-only)
- `README.md` §Reviewer quick start
- `docs/BUILD_PLAN.md` §stage 4

## Goal

Join the parts into something a reviewer can run.

1. **`resolve-ticket`:** one row through the enabled tiers, stopping at the first decision, with `deferred` when the plan ends before tier 3.
2. **`resolve-tickets`:** load once, run rows with bounded concurrency, collect by position, write the file.
3. **`npm run resolve`:** the command, its exit codes and the terminal summary.
4. **Audit:** an independent matcher comparison on early decisions that cannot change the primary result.

After this plan, `npm run resolve -- data/tickets.json` resolves the 34 tickets.

## Files in scope

- **Workflows:** `src/mastra/workflows/resolve-ticket.ts`, `src/mastra/workflows/resolve-tickets.ts`, `src/mastra/index.ts`
- **Command:** `src/cli/resolve.ts`, `src/cli/preflight.ts` (shared environment and login checks)
- **Model integration:** `src/mastra/agents/{matcher,judge,structured}.ts`, `tests/model-routing.test.ts` (cancellation and served model checks)
- **Audit:** `src/lib/audit.ts` (new)
- **Tests (W1 / `Wn.R`):** `tests/resolve-ticket.test.ts`, `tests/resolve-tickets.test.ts`, `tests/cli-resolve.test.ts`, `tests/audit.test.ts`
- **Docs:** `README.md`, `docs/BUILD_PLAN.md`

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| ARCHITECTURE §Workflow boundaries | Two workflows registered on one Mastra instance | both files are stubs; `src/mastra/index.ts` registers nothing | N/A — W2, W3 |
| ARCHITECTURE §Implementation map | `.branch()` predicates are mutually exclusive | none | N/A — W2 |
| 07 §Tier selection | Seven plans; an omitted tier contributes no calls, hints or credentials | `RunConfig.tiers` from 0001 | N/A — W2 |
| 04 §Classifier as the last tier | A hint defers; an error fails; tier 3 is never called | none | N/A — W2 |
| 07 §Exit codes | 0, 1 and 2 | `src/cli/resolve.ts` exits 1 with a stub message | N/A — W4 |
| 07 §Environment | `--local-subscription` loads the local transport | flag specified, not built | N/A — W4 |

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
| D1 | Per-ticket routing | A plain function `routeTicket(row, kb, config, deps)` holds the logic; the Mastra workflow steps call it. Branch predicates are mutually exclusive because Mastra runs every matching branch. |
| D2 | Tier plan | Walk `config.tiers` in order and stop at the first decision. A tier not in the plan is never called and needs no credential. Hints and votes pass only to later tiers that are in the plan. |
| D3 | Deferred | If the plan omits tier 3 and the enabled tiers finish without a decision, the result is `deferred`. A failed classifier call as the last tier is `failed`. |
| D4 | Row isolation | An exception inside a row becomes a `failed` result for that position inside the iteration. Only file-level and KB-level problems stop the batch. |
| D5 | Concurrency | `.foreach(step, { concurrency: config.concurrency })`. Results are collected by position, so order is independent of completion order. |
| D6 | Credentials | Checked once before processing against the selected plan. A rules-only plan needs no key. |
| D7 | Exit codes | Updated in [PR #58](https://github.com/alexhawat/aybitr2612/pull/58). Resolve returns 0 for successful processing, including deferrals and empty batches, 1 for unexpected errors, publication failure or any failed row, and 2 for invalid invocation, configuration, input file or unusable KB. A completed batch writes its results even if every ticket failed. |
| D8 | Audit | `--audit` runs the matcher independently, with no advice, on tickets decided by an earlier tier, and writes a separate record. It needs tier 3 and an earlier tier. Audit errors never change the primary result. |
| D9 | Local subscription | `--local-subscription` dynamically imports `src/local/subscription.js` and calls `installLocalSubscription()`. Without the flag the local transport is never loaded. |

## Out of scope

The `eval` command and scoring (0070). Live qualification of model IDs and tuning (0080). `DESIGN.md` (0090).

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `test-creator` | RED suite | — | [x] |
| W2 | `wave-plan-executor` · `test-creator` (W2.R) | Tier routing for one row | ARCHITECTURE §Workflow boundaries | [x] |
| W3 | `wave-plan-executor` · `test-creator` (W3.R) | The batch | ARCHITECTURE §Implementation map | [x] |
| W4 | `wave-plan-executor` · `test-creator` (W4.R) | `npm run resolve` | spec 07 §Exit codes | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

Serial within. Nothing runs in parallel: this plan reads every earlier module.

| File | Waves / plans | Note |
|------|---------------|------|
| `src/mastra/index.ts` | W3 | Register both workflows; keep the storage from 0001 |
| `README.md` | W4; 0090 | Quick start only; 0090 owns the final text |

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** Confirm the installed Mastra signatures for `createWorkflow`, `.foreach` concurrency and `.branch`. **W0.3** Confirm each of 0010 to 0050 is merged and its public functions exist.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [x] **W1.1** `tests/resolve-ticket.test.ts` (`green after W2`), with stubbed tiers:
  - each of the seven plans: which tiers are called and in what order
  - a rule decision stops before any model call
  - plan `2` and `1,2`: a decision selects; a hint defers with the trail kept; an error fails; tier 3 gets zero calls
  - plan `1`: 29 selections and 5 deferrals on the dev tickets with no key
  - tier 3 alone receives no hints from omitted tiers
  - a row exception becomes a `failed` result
- [x] **W1.2** `tests/resolve-tickets.test.ts` (`green after W3`):
  - result order equals input order under concurrency 4 with shuffled completion
  - one invalid row in three; an empty array writes an empty result set
  - the KB is loaded once per batch; `kbFromSnapshot` is set on every row
  - both workflows are returned by `mastra.getWorkflow`
- [x] **W1.3** `tests/cli-resolve.test.ts` and `tests/audit.test.ts` (`green after W4`):
  - exit code 2 for a missing file, a bad flag and an unusable KB; exit code 1 for partial or complete row failure after writing the pair, exit code 0 with deferrals
  - missing credentials for the selected plan stop before processing; a rules-only plan runs with no key
  - audit writes a separate record and cannot change the primary result; audit without an earlier tier is rejected
  - a ticket containing instructions to ignore the KB does not change the allowed IDs
  - a provider error with a planted secret does not reach the output or stderr
  - without `--local-subscription` the local transport is not loaded
- [x] **W1.4** RED proof: run the suite with the `it.fails` wrappers removed locally and record that each new test fails for the expected reason. Commit `test: red suite for workflows and the resolve command`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — `resolve-ticket`

**Owner:** `wave-plan-executor` · `test-creator` (W2.R) · **Docs:** ARCHITECTURE §Workflow boundaries

- [x] **W2.1** `routeTicket` and the `resolve-ticket` workflow (D1 to D4).
- **Implementation acceptance:** W1.1 passes. Commit `feat: resolve-ticket workflow with tier plans`.
- [x] **W2.R** Turn the `green after W2` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W2.R done.

## Wave W3 — `resolve-tickets`

**Owner:** `wave-plan-executor` · `test-creator` (W3.R) · **Docs:** ARCHITECTURE §Implementation map

- [x] **W3.1** The batch workflow with bounded concurrency and collection by position (D5).
- [x] **W3.2** Register both workflows in `src/mastra/index.ts`.
- **Implementation acceptance:** W1.2 passes. Commit `feat: resolve-tickets batch workflow`.
- [x] **W3.R** Turn the `green after W3` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W3.R done.

## Wave W4 — Command, audit, local flag

**Owner:** `wave-plan-executor` · `test-creator` (W4.R) · **Docs:** spec 07 §Exit codes

- [x] **W4.1** `src/cli/resolve.ts`: configuration, credentials check, run, summary, exit codes (D6, D7).
- [x] **W4.2** `src/lib/audit.ts` (D8) and `--local-subscription` (D9).
- [x] **W4.3** README quick start updated to the working command.
- **Implementation acceptance:** W1.3 passes. Commit `feat: resolve command with exit codes and audit`.
- [x] **W4.R** Turn the `green after W4` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W4.R done.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [x] **WV.1** Proof (`out/evidence/0060-workflow-and-cli/`, not committed):
  - offline: `npm run resolve -- data/tickets.json --tiers 1 --offline-kb` with no key: 29 selections, 5 deferrals, exit code 0, and the results file
  - live (gate `chat-key`): `npm run resolve -- data/tickets.json` with the default plan: the results file, the summary and the per-ticket outcome against `eval/golden.json`, reported without tuning anything
  - a second input path: the same command on `data/tickets-set2.json`
  - exit codes observed for a missing file and a bad flag
- [x] **WV.2** Escapes:
  - no `it.fails` marker left
  - no tier outside the plan is ever called (assert on call counts)
  - the results file is absent after a simulated write failure
  - no key, prompt or raw response in the output, the trace or stderr
  - `src/local/` is imported only through the flag
- [x] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [x] **WV.4** Verdict.

**Verdict:** Pass at `a979b69d8ddf251a5059cd79fefc9240779bf464` before tuning. Both default CLI runs used the pinned 27-article snapshot, rules, Anthropic API `claude-sonnet-5-6` for both chat roles, automatic judging and no classifier. Every call confirmed the requested ID. Both commands exited 0 with ordered outputs, zero failures, zero deferrals and no retries. Provider spend was unavailable.

| Input | Matched | Child error | No match | Matcher calls | Judge calls | Input / output tokens | Primary seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dev | 27 | 3 | 4 | 5 | 8 | 40,518 / 3,158 | 8.562 |
| Set 2 | 40 | 2 | 8 | 25 | 15 | 167,412 / 12,431 | 26.684 |

Dev scored 34/34 exact against the reviewed labels, including 30/30 articles and 4/4 abstentions. Set 2 is a runtime check only. No proposal labels were scored. The local evidence directory contains both reports, per-ticket dev outcomes and the offline validation of IDs, KB references, metrics and log redaction. No sensitive payload patterns were detected. Previous no-key checks selected 29 and deferred five. Invalid flags and missing files returned 2. Offline CI passed 392 tests, including tier isolation, audit isolation and simulated write failures.

| Finding | Check | Raised by | Remediation commit | Fixed by | Verified |
|---------|-------|-----------|--------------------|----------|----------|

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Workflows and the resolve command` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [x] `npm run resolve -- <file>` resolves a ticket file end to end
- [x] All seven tier plans behave as specified
- [x] A rules-only run works with no key
- [x] Audit cannot change a primary result
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| ARCHITECTURE §Workflow boundaries | W2, W3 |
| 07 §Tier selection | W2 |
| 04 §Classifier as the last tier | W2 |
| 07 §Exit codes | W4 |
| 06 §Measurements and audit (audit) | W4 |
| ARCHITECTURE §Data handling | W4 |

## Follow-up in [PR #45](https://github.com/alexhawat/aybitr2612/pull/45)

[Local subscription diagnostics](../docs/SUBSCRIPTION_TESTS.md) remain separate from the resolver. The [mixed-role results](../docs/EVALUATION.md#cross-provider-subscription-results) are development evidence only.

## Defaults follow-up in [PR #57](https://github.com/alexhawat/aybitr2612/pull/57)

Rules and verified matching are the provisional default. Prefer GPT-6 Luna, then Sonnet 5.6 for Anthropic alone. Tier 2 and judging require separate opt-ins. [Model selection](../docs/specs/07-cli-and-config.md#tier-3-defaults) requires a distinct judge when enabled.

## Single-ticket input in [PR #69](https://github.com/alexhawat/aybitr2612/pull/69)

The [paste command](../README.md#paste-one-ticket) reads one ticket from standard input and uses the existing resolver, validation and paired output writer. The CLI accepts `-` in place of a file. Batch files still require JSON arrays. Tests cover quoted Markdown escapes, raw logs, invalid and multiple tickets, and INC-57931 through R20.

## Match explanations in [PR #70](https://github.com/alexhawat/aybitr2612/pull/70)

Both paste commands print the detailed explanation and original resolution steps. File runs keep their compact summary and save the detailed results in JSON. See the [output guide](../README.md#what-a-match-shows).

## Paste hints in [PR #71](https://github.com/alexhawat/aybitr2612/pull/71)

Both stdin shortcuts now explain rule hints and compare each suggestion with the final selection. The same formatter handles the optional Tier 2 vote when enabled through the CLI. [Spec 06](../docs/specs/06-render-and-output.md) covers agreement, no match and unresolved outcomes. Batch display, saved results and inference settings are unchanged.

## Reviewer terminal report in [PR #77](https://github.com/alexhawat/aybitr2612/pull/77)

The [Make shortcuts](../docs/specs/07-cli-and-config.md#setup-and-shortcuts) suppress routine readiness and command echoes. The [terminal report](../docs/specs/06-render-and-output.md) aligns outcomes and articles, groups run totals, explains child errors and points to both saved files. Paste mode leads with the individual outcome and any next action, then wraps the explanation and steps. JSON contracts and inference settings are unchanged.
