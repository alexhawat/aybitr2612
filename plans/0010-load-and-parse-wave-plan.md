---
id: 0010
prd: assignment/senior-ai-engineer-assignment.md
spec: docs/specs/02-load-and-parse.md
depends_on: [0001]
parallel_with: [0050]
---

# Load and parse: ticket file, IDs, deterministic parser — wave plan

**Status:** DONE · [PR #33](https://github.com/alexhawat/aybi-ticket-resolver/pull/33) into `test`.
**Plan storage:** committed (`plans/`; index in `plans/README.md`)
**Date:** 2026-12-26
**Base:** `test` @ `de0d0c8e81fd288672c95fac6021522d065be291` · **Branch:** `wave/0010-load-and-parse` · one worktree, one PR into `test`
**Source:** spec 02 (all), spec 01 §ParsedTicket
**Owner agents:** `wave-plan-executor` · `test-creator` (W1, `W2.R`–`W4.R`) · `wave-verifier` (WV)
**Live gates:** none

## Execution record

- Baseline CI at the merge of [foundation PR #32](https://github.com/alexhawat/aybi-ticket-resolver/pull/32) passed all 203 tests.
- W0 found no KB loading changes needed. The existing loader retries transient failures and replaces the whole source on fallback. Additional spec 02 regression checks cover timeouts while reading the body, successful retry, permanent failures, malformed JSON, bypass and unusable snapshots. The loader reports the source. It does not log the fallback reason, which spec 02 does not require.
- During development the final marker check rejects temporary expected failures. The full check runs again once the last markers are removed.

## Docs touched

- Spec 02 (read-only)
- `docs/BUILD_PLAN.md` §stage 2

## Goal

Turn the input file into ordered, validated rows and each row's text into a `ParsedTicket`.

1. **Ticket file loader:** read the file, keep each row's one-based position, resolve its ID, and report repeated IDs.
2. **Parser:** headers, category, message and description blocks, the wrapper chain, the innermost error and the five flags. It uses no model and returns a record for any string.

The knowledge base loader already works; this plan only confirms it against the spec.

## Files in scope

- **Loader:** `src/lib/tickets.ts` (new)
- **Parser:** `src/lib/parse.ts`
- **KB (reconcile only):** `src/lib/kb.ts`
- **Tests (W1 / `Wn.R`):** `tests/tickets.test.ts`, `tests/parse.test.ts`, `tests/kb.test.ts` (spec 02 KB reconciliation)
- **Docs:** `docs/BUILD_PLAN.md`

## Docs ↔ code reconciliation

| Doc § | Documented behaviour | Live code anchor | Drift? |
|-------|----------------------|------------------|--------|
| 02 §Tickets | Unreadable file, invalid JSON or a non-array root ends the run with exit code 2; an invalid element becomes a `failed` row | none | N/A — W2 |
| 02 §Tickets | ID from the first line, then the raw `id`, then `ticket-<position>`; repeated IDs reported with all positions | none | N/A — W2 |
| 02 §Blocks and headers | `Message:` and `Description:` on their own lines; headers read only before either block | `src/lib/parse.ts` throws NotImplemented | N/A — W3 |
| 02 §Category | Area, rule name and the default flag | none | N/A — W3 |
| 02 §Innermost error | Two wrapper forms removed from the start; `wrapperOnly`, `emptyError`, `truncated` | none | N/A — W4 |
| 02 §Knowledge base | 10 s per attempt, two retries, snapshot fallback, no mixing of sources | `src/lib/kb.ts` `loadArticles` | W0 confirms; the fallback reason is not logged (finding) |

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
| D1 | File errors | `loadTickets(path)` throws `InputError` for file-level problems; the command maps it to exit code 2. An empty array returns zero rows. |
| D2 | Rows | Each row is `{ position, raw }` or `{ position, error }`. Processing skips error rows; the renderer turns them into `failed` results with the ID `ticket-<position>`. |
| D3 | ID resolution | First line matching `^Ticket\s+(\S+)$` after trimming, then the trimmed raw `id`, then `ticket-<position>`. `findDuplicateIds` returns `{ ticketId, positions }` in first-seen order. |
| D4 | Line endings | Parse a working copy with CRLF and lone CR converted to LF. `rawText` stays byte-identical to `ticket_info`. |
| D5 | Blocks | The first `Description:` line ends the message. The first `Message:` before it starts the message. `Error Message:` inside a SQL exception is not a block marker, because markers must be a whole trimmed line. |
| D6 | Timings | `Start` and `End` must be `YYYY-MM-DD HH:mm:ss` and are kept as written. `Duration` is the supplied non-negative integer; it is never computed from the times. |
| D7 | Wrapper removal | Strip a trailing `Please see attachment for flow details.`, then remove either wrapper pattern from the start until neither matches. A wrapper quoted later in the text is left alone. |
| D8 | Flags | `wrapperOnly` when the remainder is exactly the wrapper sentence; `emptyError` exactly when `innermostError` is empty; `truncated` when the cleaned message contains `'Type=` and does not end in a single quote. |
| D9 | Never throws | `parseTicket` returns a record for any string, including the empty string. Unstructured text becomes the whole message with null headers. |

## Out of scope

Rules that read the parsed ticket (0020). Turning error rows into results (0050). Calling the loaders from a command (0060).

## Wave checklist

| Wave | Owner | Scope | Docs | Status |
|------|-------|-------|------|--------|
| W0 | `wave-plan-executor` | Baseline and inventory | — | [x] |
| W1 | `test-creator` | RED suite | — | [x] |
| W2 | `wave-plan-executor` · `test-creator` (W2.R) | File reading, positions, IDs, duplicates | spec 02 §Tickets | [x] |
| W3 | `wave-plan-executor` · `test-creator` (W3.R) | Structured fields | spec 02 §Blocks and headers, §Category | [x] |
| W4 | `wave-plan-executor` · `test-creator` (W4.R) | Wrapper chain and flags | spec 02 §Innermost error | [x] |
| WV | `wave-verifier` | Runtime proof and escape checks | — | [x] |
| Final | `wave-plan-executor` | ci, push, PR | `plans/README.md` | [x] |

## Execution order & parallelism

Serial within. Runs in parallel with 0050, which touches no file here.

## Wave W0 — Baseline & inventory

**Owner:** `wave-plan-executor`

- [x] **W0.1** Fetch `test`, record the SHA, ci green. **W0.2** Confirm `src/lib/kb.ts` against spec 02 §Knowledge base and record any drift.

**Acceptance:** baseline recorded; open questions answered or raised as findings.

## Wave W1 — RED suite

**Owner:** `test-creator`

- [x] **W1.1** `tests/tickets.test.ts` (`green after W2`):
  - bad file and non-array root raise `InputError`; an empty array yields zero rows
  - an invalid middle element and a blank ticket become error rows; order is kept
  - both ID sources; a missing ID line with a title; repeated IDs and a fallback collision with all positions
- [x] **W1.2** `tests/parse.test.ts` (`green after W3`):
  - all 34 samples and all 50 challenge tickets parse with the correct IDs
  - INC-41544: the description is separated from the message
  - INC-61993: description only, null job and timings, bare category `Data quality`
  - INC-84115: area `Integration runtime`, rule `ir_offline`; INC-19494: default rule; a ticket with no category
  - malformed timestamps and a negative duration become null
  - labels inside a description are not read as headers; `Error Message:` does not start a block
  - CRLF input gives the same fields and an unchanged `rawText`
- [x] **W1.3** `tests/parse.test.ts` (`green after W4`):
  - INC-29772: seven steps and the `FUNCTION ERROR` leaf
  - INC-64810: a bare platform message with an empty chain
  - INC-52445: 601605 seconds, empty tail, not a pure wrapper
  - INC-76510: pure wrapper ending in `Switch`
  - INC-16328: inner step `Truncate Staging Table` with the SQL error kept
  - INC-19494: the attachment sentence is removed
  - INC-57931 and INC-21265 flagged truncated; a closed exception followed by a description is not
  - empty and bare text return a record; a quoted wrapper inside an error is untouched
- [x] **W1.4** RED proof: run the suite with the `it.fails` wrappers removed locally and record that each new test fails for the expected reason. Commit `test: red suite for load and parse`.

**Acceptance:** RED proven; committed; ci green.

## Wave W2 — Ticket file loader

**Owner:** `wave-plan-executor` · `test-creator` (W2.R) · **Docs:** spec 02 §Tickets

- [x] **W2.1** `loadTickets`, `resolveTicketId`, `findDuplicateIds` in `src/lib/tickets.ts` (D1 to D3).
- **Implementation acceptance:** W1.1 passes. Commit `feat: ticket file loader with positions and ID resolution`.
- [x] **W2.R** Turn the `green after W2` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W2.R done.

## Wave W3 — Headers, blocks and category

**Owner:** `wave-plan-executor` · `test-creator` (W3.R) · **Docs:** spec 02 §Blocks and headers, §Category

- [x] **W3.1** Block and header extraction (D4 to D6).
- [x] **W3.2** Category parsing into area, rule and the default flag.
- **Implementation acceptance:** the `green after W3` tests pass. Commit `feat: parse ticket headers, blocks and category`.
- [x] **W3.R** Turn the `green after W3` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W3.R done.

## Wave W4 — Innermost error and flags

**Owner:** `wave-plan-executor` · `test-creator` (W4.R) · **Docs:** spec 02 §Innermost error

- [x] **W4.1** Wrapper removal and `targetChain` (D7).
- [x] **W4.2** The flags (D8) and the never-throws guarantee (D9).
- **Implementation acceptance:** the `green after W4` tests pass. Commit `feat: extract the innermost error and ticket flags`.
- [x] **W4.R** Turn the `green after W4` tests into plain `it`. ci green. Commit.

**Wave acceptance:** W4.R done.

## Wave WV — Verify gate

**Owner:** `wave-verifier`

- [x] **WV.1** Proof (`out/evidence/0010-load-and-parse/`, not committed):
  - a table for all 84 tickets: ID, chain length, first 60 characters of the innermost error, and the five flags
  - the three INC fixtures from W1.3 printed in full as parsed records
  - `rawText` compared byte for byte with `ticket_info` for every ticket
- [x] **WV.2** Escapes:
  - no `it.fails` marker left
  - `src/lib/parse.ts` and `src/lib/tickets.ts` import nothing but schemas
  - the parser was fuzzed with 1,000 random strings without throwing
  - the holdout path is not read
- [x] **WV.3** Read the diff against the specs named in Source; list every difference as a finding.
- [x] **WV.4** Verdict.

**Verdict:** Pass at `57310c927508dbeeb745b8e5f3b2b9bb5953ec2b` with the import exception below. W1 demonstrated five loader and thirteen parser failures. All 224 tests now pass with 96.25% line and 98.37% branch coverage. Verified IDs and exact text for 84 inputs and schema validity for 1,000 seeded random strings. Evidence is under `out/evidence/0010-load-and-parse/`. No holdout or model access.

| Finding | Check | Raised by | Remediation commit | Fixed by | Verified |
|---------|-------|-----------|--------------------|----------|----------|
| WV.2 conflicts with D1 file reading and D3 shared ID resolution. The loader imports Node's file reader and the parser imports only schemas and the shared ID resolver. Parsing performs no I/O. | WV.2 | Executor | 7eecd8f, 78ed318 | Executor | Inspected imports |

**Acceptance:** `pass` against a verified SHA.

## Final wave — CI gate, push & PR

**Owner:** `wave-plan-executor` · **Docs:** `plans/README.md`, `docs/BUILD_PLAN.md`

- [x] **F.1** WV `pass`. **F.2** ci green. **F.3** Mark this plan DONE in `plans/README.md` and update the matching stage in `docs/BUILD_PLAN.md`. Commit.
- [x] **F.4** Scope check: the diff touches only "Files in scope" and "Docs touched". Push. **F.5** PR `Load and parse tickets` into `test`; `CI gate` and `mergeCraft review` must pass. **F.6** Close out.

**Acceptance:** ci green; PR open against `test`.

## Success criteria

- [x] Every sample and challenge ticket parses with the right ID
- [x] The innermost error and flags match the spec fixtures
- [x] File-level errors and bad rows are told apart
- [x] WV `pass`; PR open

## Traceability

| Spec item | Waves |
|-----------|-------|
| 02 §Tickets | W2 |
| 02 §Blocks and headers, §Category | W3 |
| 02 §Innermost error | W4 |
| 02 §Knowledge base | W0.2 |
| 01 §ParsedTicket | W3, W4 |
