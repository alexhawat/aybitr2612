---
id: 0040
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/specs/05-matcher-verify-judge.md
depends_on: [0001, 0010]
parallel_with: [0020, 0030, 0050]
---

# Tier 3: matcher, verification and judge — wave plan

**Status:** DONE · [PR #38](https://github.com/alexhawat/aybitr2612/pull/38) into `test`.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `ae3d51e7a9973d9eb246eee1d31d71d34f69f9b9` · **Branch:** `wave/0040-matcher-verify-judge` · one worktree, one PR into `test`
**Source:** spec 05 (all), spec 01 §MatcherOutput, §VerifyOutcome, §JudgeOutcome, spec 07 §Judge selection, §Request limits
**Owner agents:** `wave-plan-executor` · `test-creator` (W1, `W2.R`–`W4.R`) · `wave-verifier` (WV)
**Live gates:** `chat-key` (owner: operator, optional: one Anthropic or OpenAI key for a live smoke in WV)

## Execution record

- W0 started on the green parser revision. The shared transport already requests native strict schemas, low effort on both API providers, one step, zero SDK retries, a 30-second timeout and local validation after normal completion. Existing tests inspect both roles for all five model IDs. The judge request already selects only the ticket, symptoms and root cause.
- W1 reproduced 19 failures without wrappers before implementing the missing functions (`3f55f30`). Intermediate CI runs ended at the marker guard with 19, 16 and 10 markers respectively. All markers are removed at W4.R.
- W2 restored the first exact raw span through normalization and offset tracking in `b5e335f`. Tests in `0935b58` cover quote conversion, whitespace, case and character counts.
- W3 implemented votes, evidence filtering and policy routing in `61ce8a6` with the policy matrix activated in `4d303ac`.
- W4 implemented judge ordering, failure handling and the shared repair budget in `535f559`. Tests in `223aa1e` verify withheld data, matcher-only audit, malformed replies, refusals, timeouts, final credit and confidence. The single-line parameter exemption preserves D8's five-argument public interface. The workflow supplies callers bound to the shared structured transport in 0060.
- WV produced `routes.md` and `judges.md` in the ignored `out/evidence/0040-matcher-verify-judge/` directory. Nine routing cases and seven ordered judge scenarios passed. After offline verification, the live smoke used Anthropic `claude-sonnet-5-6` for both roles with judging always enabled. INC-84115 had two explicit rejections and INC-85642 had three. Both ended in no match. Sanitized outputs are in the same local directory in `live.json`. This smoke does not replace plan 0080 qualification.

## Docs touched

- Spec 05 (read-only)
- `docs/BUILD_PLAN.md` §stages 4 and 6

## Goal

Tier 3 handles every ticket still open and is the only tier that can conclude "no match".

1. **Matcher request:** all articles, the parsed ticket, and rule and classifier votes as fallible advice.
2. **Verification in code:** each quote must be found in the ticket; the route is chosen from the judge policy, the surviving candidates and the reasons.
3. **Judge:** one yes or no per candidate, in order, with rejected, accepted and unavailable kept apart.
4. **Repair:** one shared extra matcher call for an invalid response or the loss of every candidate.

The matcher and judge agents already exist. This plan adds the code around them.

## Files in scope

- **Evidence:** `src/lib/normalize.ts`
- **Verification:** `src/lib/verify.ts`
- **Judge policy:** `src/lib/policy/judge.ts`
- **Orchestration:** `src/lib/tier3.ts` (new: pure, model callers injected)
- **Agents (prompt input only):** `src/mastra/agents/matcher.ts`, `src/mastra/agents/judge.ts`
- **Tests (W1 / `Wn.R`):** `tests/normalize.test.ts`, `tests/verify.test.ts`, `tests/judge-policy.test.ts`, `tests/tier3.test.ts`
- **Docs:** `docs/BUILD_PLAN.md`

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| 05 §Verification step 1 | Normalise quotes and whitespace, require 12 characters, recover the original span | `src/lib/normalize.ts` throws NotImplemented | N/A — W2 |
| 05 §Verification steps 2 and 3 | Reasons `none`, `low_confidence`, `hint_disagreement`, `evidence_rejected`, `no_verified_candidates` | `src/lib/verify.ts` throws NotImplemented | N/A — W3 |
| 05 §Verification table | Six routing rows by policy | none | N/A — W3 |
| 05 §Judge | Ordered checks, three outcomes, credit and confidence | `resolveWithJudge` throws NotImplemented | N/A — W4 |
| 05 §Structured responses | One shared structured call; effort low | `src/mastra/agents/structured.ts` | matches; W0 confirms |
| 05 §Matcher | Advice excludes missing article IDs; the default category flag is sent | `requestMatch` takes `advice` untyped | W4 types and builds it |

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
| D1 | Normalisation | Map curly single and double quotes to straight ones, collapse each whitespace run to one space, trim. Keep an offset map so a match in normalised text maps back to the first matching original span, with its original whitespace and quotes. |
| D2 | Evidence check | At least 12 normalised characters and a case-sensitive substring match. A candidate without a match is dropped. Keep the first surviving occurrence of each article ID. |
| D3 | Reasons | `none`; `low_confidence` below the matcher threshold; `hint_disagreement` if any vote differs from the answer (all distinct rule votes and the classifier top vote; `none` is a vote; skipped or failed stages cast none); `evidence_rejected`; `no_verified_candidates`. |
| D4 | Routing | Apply the first matching row of the spec table for the effective policy. With `off`, never promote another article and never defer. An explicit `none` with an empty list renders directly as `no_match`. |
| D5 | Repair | One additional matcher call per ticket, shared between an invalid structure and the loss of every candidate. The replacement is validated from scratch and replaces the previous response. A second failure is `failed`. |
| D6 | Judge order | Check surviving candidates in order and stop at the first acceptance. An unavailable check is not a rejection. At most three judge calls. |
| D7 | Outcome | `resolveWithJudge` returns the final article or none, the decider (`matcher` or `matcher+judge`), `lowConfidence`, the final evidence and reasoning, and whether a `nearest` is eligible. An inconclusive required check with no acceptance is `failed`. |
| D8 | Orchestration | `runTier3(ticket, kb, advice, config, deps)` in `src/lib/tier3.ts` takes the model callers as `deps`, so every route is tested with stubbed outputs and no network. |
| D9 | Untrusted text | Ticket and article text stays in the data part of the request. It cannot change the allowed IDs or supply resolution steps. |

## Out of scope

Rendering the result (0050). Tier routing and deferral (0060). Model comparison and the judge experiment (0070, 0080). Changing the prompts beyond what spec 05 §Matcher requires: prompt quality is measured in 0080.

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `test-creator` | RED suite | — | [x] |
| W2 | `wave-plan-executor` · `test-creator` (W2.R) | Normalisation and span recovery | spec 05 §Verification | [x] |
| W3 | `wave-plan-executor` · `test-creator` (W3.R) | Reasons and routes | spec 05 §Verification | [x] |
| W4 | `wave-plan-executor` · `test-creator` (W4.R) | The judge procedure and `runTier3` | spec 05 §Judge | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

Serial within. Runs in parallel with 0020, 0030 and 0050.

| File | Waves / plans | Note |
|------|---------------|------|
| `src/lib/policy/judge.ts` | W4 | Owned by this plan |
| `src/mastra/agents/matcher.ts` | W4 | Input typing only; the prompt text changes only if spec 05 §Matcher requires it |

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** Confirm `src/mastra/agents/structured.ts` against spec 05 §Structured responses. **W0.3** Read spec 05 §Judge and §Required tests in full and list every table row as a test name.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [x] **W1.1** `tests/normalize.test.ts` (`green after W2`):
  - absent text; case differences; 11 against 12 characters
  - curly quotes, CRLF, repeated whitespace, repeated matches
  - exact original span recovery in each case
- [x] **W1.2** `tests/verify.test.ts` (`green after W3`):
  - every route and reason from stubbed matcher outputs, including exact threshold equality
  - `none` with and without alternatives; a differing runner-up only; contradictory votes; a `none` vote against an article
  - an invalid answer quote with a valid alternative; an invalid alternative alone; all quotes rejected; duplicate IDs
  - identical matcher outputs replayed under `off`, `auto` and `always`; with `off` no verdicts, promotions or nearest
- [x] **W1.3** `tests/judge-policy.test.ts` and `tests/tier3.test.ts` (`green after W4`):
  - every judge row: immediate acceptance with no extra calls; rejection then acceptance; rejection, timeout, acceptance; timeout with no acceptance
  - credit, confidence, final evidence, nearest eligibility and the retry action
  - a successful repair; a schema failure followed by invalid evidence; the single shared repair budget
  - withheld information never appears in the judge request
  - a ticket or KB field asking the agent to ignore the task stays in data
- [x] **W1.4** RED proof: run the suite with the `it.fails` wrappers removed locally and record that each new test fails for the expected reason. Commit `test: red suite for tier 3`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — Evidence

**Owner:** `wave-plan-executor` · `test-creator` (W2.R) · **Docs:** spec 05 §Verification

- [x] **W2.1** `normalizeText`, `findEvidenceSpan` and `evidenceIsInTicket` (D1, D2).
- **Implementation acceptance:** W1.1 passes. Commit `feat: evidence normalisation with original span recovery`.
- [x] **W2.R** Turn the `green after W2` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W2.R done.

## Wave W3 — Verification

**Owner:** `wave-plan-executor` · `test-creator` (W3.R) · **Docs:** spec 05 §Verification

- [x] **W3.1** `verifyMatcherOutput` (D3, D4).
- **Implementation acceptance:** W1.2 passes. Commit `feat: matcher verification and routing`.
- [x] **W3.R** Turn the `green after W3` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W3.R done.

## Wave W4 — Judge, repair and orchestration

**Owner:** `wave-plan-executor` · `test-creator` (W4.R) · **Docs:** spec 05 §Judge

- [x] **W4.1** `resolveWithJudge` in `src/lib/policy/judge.ts` (D6, D7).
- [x] **W4.2** `runTier3` with the repair budget (D5, D8) and typed advice (D9).
- **Implementation acceptance:** W1.3 passes. Commit `feat: judge procedure, repair and tier 3 orchestration`.
- [x] **W4.R** Turn the `green after W4` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W4.R done.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [x] **WV.1** Proof (`out/evidence/0040-matcher-verify-judge/`, not committed):
  - a route table: for each row of the spec verification table, the stubbed input and the observed route
  - a judge table: for each row of the spec judge table, the calls made and the outcome
  - if the `chat-key` gate is open: `runTier3` on INC-84115 and INC-85642 with the live matcher and judge, with the outputs recorded; otherwise recorded as not run
- [x] **WV.2** Escapes:
  - no `it.fails` marker left
  - a refusal, truncation or validation failure is never counted as a rejection
  - no code path promotes an article without a verdict when the judge is off
  - `src/lib/tier3.ts` imports no Mastra module
  - the judge request never contains the matcher reasoning
- [x] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [x] **WV.4** Verdict.

**Verdict:** PASS at `223aa1ee5abc6c535f0a5e5e32294a664e52b10e`. All 247 offline tests passed in `npm run ci` with 97.75% line and 97.98% branch coverage. No red markers, Mastra imports in the orchestrator or unresolved offline findings. Refusals, truncation and validation failures produce unavailable verdicts. The disabled judge never promotes an alternative.

| Finding | Check | Raised by | Remediation commit | Fixed by | Verified |
|---------|-------|-----------|--------------------|----------|----------|

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Tier 3: verification, judge procedure and repair` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [x] Evidence is checked against the ticket and restored to the original span
- [x] Every route in the verification table is implemented
- [x] The judge distinguishes accepted, rejected and unavailable
- [x] One shared repair call is enforced
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| 05 §Structured responses | W0.2 |
| 05 §Matcher | W4 |
| 05 §Verification | W2, W3 |
| 05 §Judge | W4 |
| 01 §VerifyOutcome, §JudgeOutcome | W3, W4 |
| 07 §Judge selection | W3 |

## Follow-up in [PR #45](https://github.com/alexhawat/aybitr2612/pull/45)

All matchers import [matcher.json](../src/prompts/matcher.json) and all judges import [judge.json](../src/prompts/judge.json). The [Haiku experiment](../docs/EVALUATION.md#haiku-evidence-experiments) remains outside runtime selection.

## API follow-up in [PR #54](https://github.com/alexhawat/aybitr2612/pull/54)

Both OpenAI and all three Claude models passed live API checks in both roles. The new comparison pins distinct matcher and judge IDs when judging is enabled. See the [API comparison](../docs/EVALUATION.md#distinct-model-api-comparison).
