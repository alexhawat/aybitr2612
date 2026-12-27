---
id: 0090
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/BUILD_PLAN.md
depends_on: [0080]
parallel_with: []
---

# Submission: design document, README, repository hygiene — wave plan

**Status:** Complete · [PR #43](https://github.com/alexhawat/aybitr2612/pull/43) into `test`. Design and offline instructions ready. [PR #65](https://github.com/alexhawat/aybitr2612/pull/65) added the [frozen results](../docs/EVALUATION.md#frozen-api-evaluation). [PR #67](https://github.com/alexhawat/aybitr2612/pull/67) records the one-key verification. Release and submission remain operator decisions.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `7d3b4abf6c00b20419e487f90ba2bf962ed9516a` · **Branch:** `wave/0090-submission` · one worktree, one PR into `test`
**Source:** the brief (`assignment/senior-ai-engineer-assignment.md`) §Requirements, §The design document, §What to submit; BUILD_PLAN stage 11
**Owner agents:** `wave-plan-executor` · `wave-verifier` (WV)
**Live gates:** `fresh-clone` (owner: operator, required: run the README on a machine that has never seen the repo) · `submit` (owner: operator, required: the decision to send it)

## Docs touched

- `DESIGN.md` (new)
- `README.md`
- `docs/BUILD_PLAN.md`

## Goal

Hand in something the reviewers can run and read.

1. **`DESIGN.md`:** high level, a few pages at most, covering how it works end to end and the decisions and trade-offs, including how articles are retrieved. The brief says it is read as carefully as the code.
2. **README:** a quick start that works from a fresh clone with one provider key, and how to point the tool at new tickets.
3. **Hygiene:** nothing in the repository that should not be sent.

## Files in scope

- **Docs:** `DESIGN.md` (new), `README.md`, `docs/BUILD_PLAN.md`
- **Hygiene:** `assignment/senior-ai-engineer-assignment.md` (header only), `.gitignore`, `.env.example`

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| Brief §The design document | A few pages at most: the solution end to end, the decisions and trade-offs, the alternatives, for example how articles are retrieved | [Design](../DESIGN.md) and [evaluation](../docs/EVALUATION.md) | N/A — W1 |
| Brief §It runs, and it works | Reviewers run it themselves | [Reviewer quick start](../README.md#reviewer-quick-start) passed at `9ef4256` | W2 |
| Brief §We may test with our own data | Easy to point at new tickets | `npm run resolve -- <file>` from 0060 | W2 confirms |
| Brief §Built with Mastra | Anthropic or OpenAI models | API path uses Mastra; the subscription path is isolated in `src/local/` | W3 confirms it is clearly marked or removed |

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
| D1 | Length | `DESIGN.md` is at most four pages. Detail stays in `docs/` and is linked, not repeated. |
| D2 | Structure | 1 What it does, in one paragraph and one diagram. 2 How a ticket flows, with two or three real tickets. 3 Decisions and trade-offs, each with the alternative considered: fixed workflow against a free agent; all articles in the prompt against retrieval; rules, classifier and LLM in tiers; evidence checked in code; the judge; steps copied, never generated. 4 Results, with the measured numbers from `docs/EVALUATION.md` and their limits. 5 What it does not do and what would come next. |
| D3 | Honest numbers | Quote the holdout result as the headline, with the dev and challenge numbers labelled as development results. State that the rules were written from the dev tickets. |
| D4 | Quick start | Four steps: clone, `npm ci`, copy `.env.example` and add one key, `npm run resolve -- data/tickets.json`. It names the Node version and says a rules-only run needs no key. |
| D5 | Subscription path | Decide once, in W3: keep `src/local/` clearly marked as local testing, or remove it from the submitted branch. Either way the README must not present it as a way to run the tool. |
| D6 | Personal details | Remove the sender name, the email message ID and the local path from the header of `assignment/senior-ai-engineer-assignment.md`. Keep the brief text. |
| D7 | Branches | List stale remote branches for the operator to delete. Deleting them is the operator's action. |
| D8 | Final promotion | After this plan merges into `test`, open the `test` to `main` pull request. `Release gate` must pass. The operator merges it and submits `main`. |

## Out of scope

Any change to behaviour, rules, prompts or thresholds. Anything found here that needs one is a finding and a new plan.

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `wave-plan-executor` | `DESIGN.md` | `DESIGN.md` | [x] |
| W2 | `wave-plan-executor` · operator (gate `fresh-clone`) | README and fresh-clone run | `README.md` | [x] |
| W3 | `wave-plan-executor` | Repository hygiene | — | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

Serial.

| File | Waves / plans | Note |
|------|---------------|------|
| `README.md` | W2 | Final text |

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** Re-read the brief and list each requirement with where the repository meets it. **W0.3** Confirm `docs/EVALUATION.md` has the frozen results.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

The baseline was refreshed at `9ef4256`, the merge of [PR #66](https://github.com/alexhawat/aybitr2612/pull/66). Its CI gate and mergeCraft passed. The [frozen results](../docs/EVALUATION.md#frozen-api-evaluation) are available. The local requirements table maps the brief to the workflow, both CLI examples, the design and the release decision.

## Wave W1 — Design document

**Owner:** `wave-plan-executor` · **Docs:** `DESIGN.md`

- [x] **W1.1** Draft `DESIGN.md` to the structure in D2, within the length in D1.
- [x] **W1.2** Check every number against `docs/EVALUATION.md` and every claim against the code at this SHA.
- [x] **W1.3** Commit `docs: design document`.

**Acceptance:** `DESIGN.md` exists, is at most four pages, and every number traces to a report.

## Wave W2 — README

[PR #66](https://github.com/alexhawat/aybitr2612/pull/66) adds the [new-ticket CLI walkthrough](../README.md#resolve-new-tickets-from-the-cli) and groups [environment settings](../.env.example) by purpose. The example defaults to the snapshot and keeps automatic Luna or Sonnet selection. The walkthrough uses an ignored input path and preserves existing credentials.

**Owner:** `wave-plan-executor` · operator (gate `fresh-clone`) · **Docs:** `README.md`

- [x] **W2.1** Rewrite the quick start (D4) and the "your own tickets" section.
- [x] **W2.2** Operator runs the four steps on a clean machine with one key and reports the output.
- [x] **W2.3** Fix anything the fresh run exposed. Commit `docs: final README`.

[PR #68](https://github.com/alexhawat/aybitr2612/pull/68) adds [Make shortcuts](../README.md#quick-start-with-make) alongside the verified npm commands. In a separate Node 22 container, repeated setup preserved an existing environment file. The new-ticket example matched KB-025 via R10, both offline evaluations passed, the KB server returned 27 articles and `make ci` passed. The input remains a single JSON array.

[PR #69](https://github.com/alexhawat/aybitr2612/pull/69) adds [single-ticket input](../README.md#paste-one-ticket). The interactive terminal test used Enter and Ctrl+D. Both Make targets also accepted an escaped INC-57931 on standard input and returned KB-006 with zero model calls.

### One-key verification at 9ef4256

The operator requested a fresh-clone check. A disposable Linux container (`node:22-bookworm`, Node 22.24.0, npm 10.9.9) started with no host mounts, checkout, project dependencies or credentials. The public clone and `npm ci` succeeded. The only credential added to a copy of `.env.example` was the OpenAI API key. Both live commands used the bundled KB.

| README path | Observed result |
|---|---|
| Reviewer sample | 34/34 exact against the reviewed development labels. 27 matched, three needed child errors and four had no match. Tier 1 decided 29. Five confirmed Luna API calls handled the rest. No classifier, judge or failed rows. |
| New tickets | OPS-17 matched KB-025 through R10 with no model calls. |
| Both commands without credentials, Tier 1 only | Sample produced 29 decisions and five deferrals. OPS-17 still matched KB-025. |

The ordered sample IDs matched the reviewed labels. Both live output files had generation IDs matching their metrics files. This was a reproduction check on development data. The independent holdout was not rerun. No CLI or README correction was needed.

**Wave acceptance:** the fresh-clone run produced a results file with no step missing from the README.

## Wave W3 — Hygiene

**Owner:** `wave-plan-executor`

- [x] **W3.1** Apply D5 and D6.
- [x] **W3.2** Search the tree for keys, tokens, personal names and local paths. Confirm `out/`, `.env` and local stores are ignored.
- [x] **W3.3** List stale branches for the operator (D7). Commit `chore: repository hygiene for submission`.

**Wave acceptance:** nothing personal or secret is in the tree; the subscription path is marked or removed.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [x] **WV.1** Proof (`out/evidence/0090-submission/`, not committed):
  - the page count of `DESIGN.md`
  - the operator's fresh-clone output
  - the result of the secret and personal-detail search
  - a table of each brief requirement against where it is met
- [x] **WV.2** Escapes:
  - no number in `DESIGN.md` is absent from `docs/EVALUATION.md`
  - no behaviour changed in this plan (the diff touches docs and hygiene files only)
  - the README does not present the subscription path as a way to run the tool
  - no key or personal detail in the tree
- [x] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [x] **WV.4** Verdict.

**Verdict at `9ef4256`** — Pass. With credentials removed, `npm run ci` passed all 466 tests across 39 files in the clean container. Relative links resolved. The plain-text print of the current design spans three pages. The [evaluation appendix](../docs/EVALUATION.md) supports its results. The reviewer walkthrough uses the API, with local CLI diagnostics linked separately for development.

The tracked-source scan found no matches for the tested credential, personal email, sender name and local-path patterns. The ignored environment, output and local database paths were verified. The private evidence directory `out/evidence/0090-submission/verified-9ef4256/` contains the logs, print check, brief mapping and merged-branch inventory. The temporary key file and container were removed. No branch was deleted or submission sent.

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Submission: design document, README and hygiene` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [x] `DESIGN.md` covers the solution and the trade-offs in a few pages
- [x] A fresh clone runs with one key in four steps
- [x] The repository is clean to send
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| Brief §A short design document | W1 |
| Brief §It runs, and it works | W2 |
| Brief §We may test with our own data | W2 |
| Brief §Built with Mastra | W3 |
| BUILD_PLAN stage 11 | W1 to W3 |

## Follow-up in [PR #45](https://github.com/alexhawat/aybitr2612/pull/45)

Under [wave 0080 D8](0080-data-and-freeze-wave-plan.md#decisions), labelled Claude Code subscription results qualify for development comparisons only. Identify the transport with each result. Keep the reviewer walkthrough on the default API path. The independent API run at `19d2d09` scored 60/64 after human review. Only this run estimates independent accuracy.

The design records the experimental Haiku matcher and the [evaluation appendix](../docs/EVALUATION.md#subscription-reruns) distinguishes unconfirmed ChatGPT diagnostics from qualified model results. The [six mixed subscription runs](../docs/EVALUATION.md#cross-provider-subscription-results) are development checks only. The perfect ChatGPT and Opus run matched its judge-off replay.

## Reviewer terminal report in [PR #77](https://github.com/alexhawat/aybitr2612/pull/77)

The [Make shortcuts](../docs/specs/07-cli-and-config.md#setup-and-shortcuts) suppress routine readiness and command echoes. The [terminal report](../docs/specs/06-render-and-output.md) aligns outcomes and articles, groups run totals, explains child errors and points to both saved files. Paste mode leads with the individual outcome and any next action, then wraps the explanation and steps. JSON contracts and inference settings are unchanged.
