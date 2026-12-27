# AYBI Resolver — Review Findings and Implementation Brief

**Repository:** https://github.com/alexhawat/aybitr2612  
**Base branch:** `test`  
**Reviewed revision:** `ba233d66fc071a919e62bea7a2f4c7b059c1a6df`  
**Review date:** 2026-12-27  
**Purpose:** Give a coding agent enough context to implement the review safely, run the required checks, push a feature branch, and open a pull request into `test`.

---

## 1. Agent instructions

Implement the changes in this document, not merely describe them.

1. Start from the current `origin/test` branch.
2. Create a branch named `fix/review-rules-and-runtime-safety`.
3. Read the existing specifications and tests before editing. Preserve the architecture unless a change below explicitly requires otherwise.
4. Make small, reviewable commits: runtime safety, Tier 1 rules, tests, and documentation may be separate commits.
5. Do not change `data/kb-articles.json` merely to make rules pass. Its 27 articles and revision pins were verified as consistent.
6. Do not invent human labels, a holdout set, or live-model results.
7. Do not make paid/subscription model calls unless the owner explicitly supplies credentials and asks for them. All required acceptance tests must work offline.
8. Do not weaken matcher evidence verification, judge failure handling, KB validation, or result schemas.
9. Run the complete offline acceptance suite in section 12.
10. Push only the feature branch and open a PR into `test`. Do not push directly to `main` or `test`, merge the PR, or change branch protections.
11. In the PR body, report actual test results and any item not completed. Request human review; previous PR history contains automated reviews but no human approvals.

Suggested commands:

```bash
git checkout test
git pull --ff-only origin test
git checkout -b fix/review-rules-and-runtime-safety
npm ci
```

After implementation and verification:

```bash
git push -u origin fix/review-rules-and-runtime-safety
gh pr create --base test --head fix/review-rules-and-runtime-safety
```

---

## 2. Review baseline

The submission satisfies the assignment’s core requirements:

- It uses real Mastra workflows and agents.
- It supports Anthropic and OpenAI models.
- It accepts new ticket JSON and configurable KB input.
- It provides a concise design document.
- It copies resolution steps from the selected KB article rather than generating commands.
- It distinguishes `matched`, `needs_child_error`, `no_match`, `deferred`, and `failed`.
- It has bounded concurrency, retries, timeouts, cancellation, row isolation, ordered output, structured-output checks, and evidence validation.

Locally verified at the reviewed revision:

- 36 test files and 413 tests passed.
- TypeScript, ESLint, Prettier, marker, link, and coverage-ratchet checks passed.
- The rules-only resolver produced 29 decisions and 5 deferrals on the original 34 tickets.
- Offline evaluation reproduced 29/34 exact and 29/29 decision accuracy.
- Published `src/lib` line coverage was 98.14%; extending coverage to all `src/**/*.ts` produced 91.98% lines.
- Production dependencies had no reported vulnerabilities. The complete tree had four moderate development-only advisories through Mastra/archiver/minimatch.
- The live KB endpoint and snapshot both contained 27 identical articles when checked during review.

No release-blocking offline crash was found. The main problems are unsafe defaults, operational semantics, and overfitted Tier 1 rules.

### Pull-request state

All 54 PRs were inspected:

- 52 merged.
- #15 was closed unmerged because it was split into #16–18.
- #28 was an intentional branch-protection test and was closed unmerged.
- No open PRs remained.
- `test` is the documented review branch. At review time `main` was one commit behind, differing in documentation and a configuration comment rather than runtime behavior.

---

## 3. Evaluation limitations that must remain explicit

These are not excuses to avoid code fixes; they are constraints on claims.

- The original 34 tickets informed rule design.
- The 50 Set 2 tickets also informed rule design.
- `eval/golden-set2-proposed.json` contains proposed labels, not final independent human labels.
- `eval/golden-set2.json`, held-out tickets, and held-out labels do not exist at the reviewed revision.
- Therefore 34/34 development results do not establish generalization.
- Set 2 comparisons in this document use the proposed labels only as regression targets.

Do not describe benchmark results as independent validation. Keep the existing honest caveats in `DESIGN.md` and `docs/EVALUATION.md`.

The strongest measured cost/coverage candidate was rules → GPT-6 Luna → judge off. On development data it reached 34/34 and had no processing failures across the 34 development and 50 Set 2 inputs. Set 2 correctness remains unreviewed. Judging showed both corrections and regressions and did not improve rules-first decisions in the final paired API replay.

---

# PART A — Runtime and configuration fixes

## 4. Disable Tier 2 as an implicit default

### Problem

With an OpenAI key present, Tier 2 currently defaults to `auto`. A confident classifier decision stops the workflow before matcher evidence verification or judging.

Relevant files:

- `src/lib/config.ts`
- `src/mastra/workflows/resolve-ticket.ts`
- `src/mastra/classifiers/article-classifier.ts`
- `src/lib/policy/classifier.ts`

This has already caused a recorded false match: OpenAI Decisions selected KB-008 instead of KB-007 for INC-41544. Tier 2 alone scored 12/34 exact. Adding it between rules and matcher added calls without improving the rules-first result.

### Required behavior

1. A normal `npm run resolve -- data/tickets.json` must not enable Tier 2 merely because `OPENAI_API_KEY` exists.
2. Explicit user selection must continue to work:
   - `--tier2 openai`
   - `--tier2 typesafe`
   - an explicit tier plan containing Tier 2, with valid provider configuration
3. Preserve configuration validation and useful errors for conflicting flags.
4. Do not remove the classifier implementation or its tests.
5. Update `.env.example`, `README.md`, relevant specifications, and configuration tests so they no longer claim that an OpenAI key automatically enables decisions.
6. Add a regression test proving that an OpenAI key alone leaves Tier 2 disabled.

Preferred design: distinguish an implicit default from an explicit `--tiers`/`--tier2` request. Do not implement this in a way that makes explicit Tier 2 plans impossible.

## 5. Make the provisional low-cost chat path explicit

### Required behavior

1. Document this reviewer command as the provisional development choice:

```bash
npm run resolve -- data/tickets.json \
  --tier2 off \
  --judge off \
  --matcher-model openai/gpt-6-luna
```

2. For Anthropic-only use, document rules → Sonnet → judge off as the safest recorded Anthropic candidate.
3. Make judge-off the default unless the user explicitly requests `--judge auto` or `--judge always`.
4. When both providers are available and no matcher override is supplied, prefer `openai/gpt-6-luna`; when only Anthropic is available, retain Sonnet as the fallback.
5. Preserve explicit matcher/judge model overrides and served-model verification.
6. Update model-routing/configuration tests and all affected documentation.
7. Describe this as a provisional development selection, not a holdout-validated production ranking.

## 6. Fail automation when any row fails

### Problem

`src/cli/resolve.ts` currently returns nonzero only when every ticket fails. A batch with 33 successes and 1 failure exits 0. The results are written correctly, but schedulers can treat a partially failed run as successful.

### Required behavior

1. Continue writing all results and metrics before choosing the exit code.
2. Return exit code 1 when one or more rows have `status === "failed"`.
3. Return exit code 0 only when there are no failed rows and all other existing success conditions hold.
4. Preserve exit code 2 for configuration/input errors and existing behavior for wholly invalid invocations.
5. Update `tests/cli-resolve.test.ts`, CLI specifications, and README.
6. Add explicit tests for:
   - all rows successful;
   - one failed row among successful rows;
   - all rows failed;
   - empty input array;
   - output still exists and is valid when the exit code is 1 because of row failures.

## 7. Keep result and metrics generations consistent

### Problem

`src/lib/results.ts` atomically replaces each file separately, but renames the primary results before the sidecar. A sidecar failure can leave new results beside stale metrics.

### Required behavior

1. Write and close both temporary files before publishing either output.
2. If publishing the second file fails, restore the first file to its previous generation or otherwise prevent mixed generations.
3. Preserve input-overwrite protection, file permissions, output validation, and same-directory rename behavior.
4. Add failure-injection tests covering:
   - failure while creating/writing either temporary file;
   - failure while publishing the metrics sidecar;
   - no orphan temporary files after failure;
   - previous valid results and metrics remain a matching pair after failure.
5. Document that a directory/generation swap is preferable if a truly atomic multi-file publication design is introduced. Do not claim two ordinary renames are intrinsically atomic as a pair.

## 8. Coverage, dependencies, and CI clarity

1. Keep the existing `src/lib` coverage ratchet.
2. Add a separate informational whole-`src` coverage report or make the reported scope explicit in README/CI output. Do not present `src/lib` coverage as whole-application coverage.
3. Strengthen the fresh-clone CI check so it runs the offline CLI, not only `npm test`:

```bash
npm run resolve -- data/tickets.json --tiers 1 --offline-kb
```

4. Keep dependency auditing. Production audit must remain clean.
5. Investigate the four moderate development-only advisories and update the lockfile only if the normal locked install and all checks still pass. Do not use a blind breaking `npm audit fix --force`.
6. Do not add a build script solely for appearances; the CLI currently runs through `tsx` and TypeScript is checked with `tsc --noEmit`.

---

# PART B — KB and Tier 1 rule fixes

## 9. Verified KB and current replay baseline

### KB integrity

- 27 articles.
- 24 rules for 24 distinct articles.
- Every `articleLastUpdated` pin matches the KB snapshot.
- Articles without rules: KB-013, KB-026, KB-027.
- No KB pin mismatch was found.

Relevant implementation files:

- `src/lib/rules.ts`
- `src/lib/rule-guards.ts`
- `src/lib/rule-engine.ts`
- `src/lib/parse.ts`
- `tests/rules.test.ts`
- `tests/rules-regression.test.ts`
- `tests/rules-spec-table.test.ts`
- `docs/specs/03-rules.md`
- `docs/APPENDIX-RULES.md`

### Current Tier 1 replay

| Dataset | Tickets with known article | Correct decisions | Wrong decisions | Known articles missed | No-match tickets incorrectly decided |
|---|---:|---:|---:|---:|---:|
| Original 34 | 30 | 29 | 0 | 1 | 0/4 |
| Set 2 proposed labels | 42 | 25 | 0 | 17 | 0/8 |
| Combined | 72 | 54 | 0 | 18 | 0/12 |

Current observed decision precision is 54/54, but known-article decision coverage is only 54/72 = 75%.

Nine Set 2 misses have low-risk fixes. Eight remaining Set 2 misses should stay model-handled, along with KB-026 INC-61993 in the original set.

## 10. Implement these nine targeted rule generalizations

Do not broadly replace every exact guard with fuzzy matching. Make the smallest changes that recognize equivalent logging formats and operation names while retaining the article-specific signals.

### R02 / KB-007 — accept SqlClient numeric formatting

**Observed miss:** INC-33439.

Current R02 accepts `Sql error number: 2812` but not `SqlErrorNumber=2812`.

Required change:

- Accept both numeric formats, using the same boundary-safe style as R19/R20.
- Keep the generated data mart dimension procedure signature unchanged.
- Do not accept arbitrary missing procedures or custom `full_load` names.

### R08 / KB-018 — recognize Central MW full upload context

**Observed miss:** INC-33362.

Current `Central()` requires exact `Upload entity to Central`; the ticket uses `Central MW Full Load` and `Upload visit history Full`.

Required change:

- Accept an unambiguous Central MW/Central upload context for R08.
- Retain the exact 7200-second source-query timeout, full-load semantics, and sink exclusion.
- Do not match incremental/delta uploads or unrelated 7200-second waits such as INC-37544.
- Avoid globally loosening `Central()` without replaying every dependent rule. A local/helper context predicate is acceptable.

### R11 / KB-012 — recognize equivalent Central validation steps

**Observed miss:** INC-57726.

Current requirements are exact `Upload entity to Central` and final `Validation failed`. The Set 2 ticket has Central MW parents and ends at `Reject invalid rows`.

Required change:

- Accept clear Central MW/upload validation context and equivalent terminal validation steps such as `Reject invalid rows`.
- Retain a positive NULL count and key-column requirement.
- Continue rejecting zero counts and non-key columns.
- Add support for common key names ending in `_ID` and `_REF`, not only `_KEY` and the existing placeholders.
- Add positive tests for `VISIT_ID` and `VISIT_REF` under valid Central validation guards.
- Add negative tests for `COMMENT_TEXT`, zero counts, and non-Central validation.
- Do not accept every arbitrary column name as a key.

### R13 / KB-016 — accept equivalent child-run pointers

**Observed miss:** INC-99832.

Current expression only accepts lowercase `see the Central MW child pipeline run for details`.

Required change:

- Make the pointer case-insensitive.
- Permit `See child pipeline run <UUID> for details` and optional `Central MW` wording.
- Retain the final `Fail - Central MW … Load` guard.
- Do not turn every generic child-pipeline failure into KB-016.

### R14 / KB-009 — accept named Switch activities

**Observed miss:** INC-49426.

Current final-step guard is exactly `Switch`; the ticket has `Switch source type`.

Required change:

- Replace exact equality with a guarded prefix such as `/^Switch\b/`.
- Retain `wrapperOnly` and a ForEach ancestor.
- Do not match when any underlying child error is present.
- Preserve `needs_child_error` rendering.

### R18 / KB-015 — fix both strictness and the source/target ambiguity

**Observed miss:** INC-94959 (`Read source schema`).  
**Confirmed false-match path:** any ancestor named `fetch` can currently establish source context even when the leaf is `Log Pipeline Start` against a target SQL database.

Current `Fetch()` uses `targetChain.some(...)`, which is too weak to establish the failing side.

Required change:

1. Always reject explicit sink-side failures.
2. Accept explicit `Failure happened on 'Source' side`.
3. Without an explicit source marker, require the **leaf operation itself** to be source-specific, for example:
   - `Read source schema`;
   - `Lookup … source`;
   - `Fetch …`;
   - `Copy data to Raw layer`;
   - an equivalent clearly source-bound operation.
4. Do not allow an arbitrary Fetch ancestor to establish the source side.
5. Retain the network-related/instance-specific error signature and category veto.
6. Add this exact negative regression shape:

```text
Operation on target Fetch source table failed:
Operation on target Log Pipeline Start failed:
Cannot connect to SQL Database.
A network-related or instance-specific error occurred ...
```

Expected Tier 1 outcome: no R18 decision.

Also add positive regressions for INC-88374, INC-52132, and INC-94959.

### R20 / KB-006 — recognize equivalent lake-to-staging copies and placeholders

**Observed miss:** INC-55643.

Current rule requires exact `Copy data from Data Lake to DWH` and rejects `(<TERMINAL>, <VISIT_ID>)` as a duplicate key.

Required change:

- Accept equivalent operation names such as `Copy Data Lake to staging` while retaining lake-to-staging/DWH semantics.
- Accept general uppercase placeholders for the second business-key component, including `<VISIT_ID>`.
- Preserve sink side, SQL 2627, staging constraint/table, two-part readable business key, and source exclusion.
- Preserve the special anonymized `<SCHEMA>.<ENTITY>` consistency guard already present in the implementation.
- Continue rejecting `adm.Watermark`, `audit.FileRun`, data mart hashes, and single-hash duplicates.

### R21 / KB-017 — recognize announce operations below the named parent

**Observed miss:** INC-37025.

`Send file and Announce` is an ancestor while the final operation is `POST announcement`; Central context is expressed by `Central MW Daily Load` rather than the exact current helper.

Required change:

- Accept the named landing/announce operation in the appropriate leaf vicinity, not only when it is the final chain element.
- Accept clear Central MW context for this rule.
- Retain the timeout or service-unavailable signature and landing/announce/wait scope.
- Ensure R07 continues to avoid selecting KB-022 for this Central 502.
- Preserve the operational note for `Wait for non-empty file` timeouts.
- Continue excluding unrelated service outages and approval-file timeouts.

### R23 / KB-021 — recognize equivalent ODS update operations

**Observed miss:** INC-22193 (`Apply changes to ODS`).

Required change:

- Accept both `Update ODS table` and `Apply changes to ODS`.
- Retain the exact `Column '…' not found in any table` signature and source-category veto.
- Do not turn every missing-column error in every pipeline into KB-021.

## 11. Rules and articles to leave strict

Do not loosen these merely to improve counts:

| Rule/article | Reason |
|---|---|
| R01 / KB-003 | 40197 plus 1104/8645 separates resource limits from generic SQL failures. |
| R03 / KB-008 | Exact watermark procedure and `adm` schema prevent the dm-procedure near miss. |
| R04 / KB-020 | Vendor plus SQL1109N/DLL signature is specific. |
| R05 / KB-001 | Staging path plus `create_table` is the article’s scope. |
| R06 / KB-002 | Flight SQL plus Deadline Exceeded is strong evidence. |
| R07 / KB-022 | Central/upload exclusion prevents the known INC-37025 false match. |
| R09 / KB-011 | Date-parse signature plus staging `create_table` is appropriate. |
| R10 / KB-025 | Exact bare error and no operation chain are essential. |
| R12 / KB-010 | Terminated transform plus run-output pointer is specific. |
| R15 / KB-005 | Data mart constraint/table plus one hash is appropriately narrow; the closing quote prevents FACTORY-like suffix false positives. |
| R16 / KB-024 | Empty error alone is unsafe; full raw copy and approximately seven days are essential. |
| R17 / KB-014 | Target-side guards and two availability messages distinguish it from source network errors. |
| R19 / KB-004 | Positive SQL/inner-code exclusions preserve specific-capacity matches such as INC-15485. |
| R22 / KB-019 | Oracle driver, OOM, full copy, and source-side requirements passed all three Set 2 examples. |
| R24 / KB-023 | Both catalog-conflict signals passed all three Set 2 examples. |

### Keep KB-013 model-handled for now

Set 2 proposed-label misses: INC-44368, INC-41195, INC-75732, INC-88871.

A future deterministic rule may be possible using a positive invalid-value count, an allowed/expected list, and Central validation context. Do not add it in this change set: obtain human label review and negative variants first.

### Keep KB-026 model-handled

Misses: INC-61993 and INC-16261.

The distinction requires semantic understanding: warehouse lower than TOS, across blocks, rather than an overcount or a one-block discrepancy. INC-44758 must remain a negative. A keyword rule would be unsafe because the fix includes a full reload.

### Keep KB-027 model-handled

Misses: INC-47216, INC-49314, INC-47532.

These are human descriptions/view fragments, not stable pipeline signatures. A keyword rule could confuse missing source moves with missing view aggregation.

## 12. Required Tier 1 acceptance results

A prototype of the nine targeted changes, with the R18 source/target tightening, was replayed during review without modifying repository source.

It produced:

| Dataset | Current decisions | Required decisions after fixes | Wrong decisions allowed |
|---|---:|---:|---:|
| Original 34 | 29 | 29 | 0 |
| Set 2 proposed labels | 25 | 34 | 0 |
| Combined | 54 | 63 | 0 |

After implementation, verify this independently through the real resolver and direct rule tests.

The only remaining known-article deferrals should be:

- Original: INC-61993 / KB-026.
- Set 2 KB-013: INC-44368, INC-41195, INC-75732, INC-88871.
- Set 2 KB-026: INC-16261.
- Set 2 KB-027: INC-47216, INC-49314, INC-47532.

All 12 labelled no-match tickets across the two sets must remain undecided by Tier 1. No current correct decision may change article or status.

Add a maintained Set 2 rule regression suite. Do not rely only on the 34-ticket test.

---

# PART C — Documentation corrections and delivery

## 13. Documentation updates

Update all affected documents, including as applicable:

- `README.md`
- `DESIGN.md`
- `.env.example`
- `docs/EVALUATION.md`
- `docs/ARCHITECTURE.md`
- `docs/DECISIONS.md`
- `docs/specs/03-rules.md`
- `docs/specs/04-classifier.md`
- `docs/specs/05-matcher-verify-judge.md`
- `docs/specs/06-render-and-output.md`
- `docs/specs/07-cli-and-config.md`
- `docs/APPENDIX-RULES.md`
- `CONTRIBUTING.md` and CI documentation if the fresh-clone gate changes

Correct the appendix claim that Tier 1 decides every sample ticket with an article except INC-61993. That was false for Set 2, where 17 known-article cases deferred before these fixes.

Keep clear distinctions among:

- reviewed development labels;
- Set 2 proposed labels;
- live API results;
- subscription diagnostics;
- replay results;
- independent holdout evaluation, which remains pending.

Do not claim that code coverage, PR count, automated approvals, or development accuracy substitutes for independent evaluation.

## 14. Full verification commands

Run from the repository root:

```bash
npm ci
npm test
npm run typecheck
npm run lint
npm run format:check
npm run check:markers
npm run check:links
npm run coverage
npm run check:coverage
npm audit --omit=dev
```

Run both offline batches:

```bash
npm run resolve -- data/tickets.json \
  --tiers 1 --offline-kb --out out/review-dev-rules.json

npm run resolve -- data/tickets-set2.json \
  --tiers 1 --offline-kb --out out/review-set2-rules.json
```

Expected rules-only summaries:

- Development: 29 decisions, 5 deferrals, 0 failed, 0 wrong decisions.
- Set 2 after fixes: 34 decisions, 16 deferrals, 0 failed, 0 wrong decisions against proposed labels.

The 16 Set 2 deferrals consist of eight known-article model-only cases and eight no-match cases.

Also verify the new configuration behavior without making model calls by using unit/integration tests with mocked providers:

- OpenAI key alone does not implicitly enable Tier 2.
- Explicit Tier 2 still works.
- Default judge policy is off.
- Explicit judge auto/always still works.
- Luna is preferred when both providers are configured; Sonnet remains the Anthropic-only fallback.
- One failed row produces exit code 1 after valid output is written.

Finally run:

```bash
git diff --check
git status --short
```

Review the complete diff for accidental KB, dataset, label, credential, or output-file changes. Do not commit `.env`, `out`, `coverage`, `node_modules`, or private model reports.

## 15. PR acceptance checklist

The PR is ready only when:

- [ ] Tier 2 is opt-in, with explicit selection still functional.
- [ ] Judge-off is the default and model-selection documentation matches behavior.
- [ ] Any failed row produces a nonzero resolver exit code after output is saved.
- [ ] Results/metrics write-failure tests prevent mixed generations.
- [ ] All nine targeted Tier 1 generalizations are implemented.
- [ ] R18’s Fetch-ancestor false-match path is closed.
- [ ] R11 supports `_ID`/`_REF` with non-key negatives.
- [ ] Original development decisions remain exactly 29/29 correct.
- [ ] Set 2 decisions become exactly 34/34 correct against proposed labels.
- [ ] No labelled no-match ticket receives a Tier 1 decision.
- [ ] KB-013, KB-026, and KB-027 remain model-handled.
- [ ] KB articles and revision pins are unchanged unless separately justified.
- [ ] All offline checks pass.
- [ ] Documentation no longer overstates Set 2 coverage or evaluation independence.
- [ ] No secrets, outputs, or private evaluation artifacts are committed.
- [ ] PR targets `test`, includes actual commands/results, and requests human review.

## 16. Explicit non-goals for this PR

- No new independent holdout may be fabricated.
- No final Set 2 human labels may be inferred from predictions.
- No new automatic rules for KB-013, KB-026, or KB-027.
- No open-ended agent investigation or generated resolution commands.
- No direct pushes or merges to protected branches.
- No paid live-model benchmark is required for this code-review fix set.
- No broad fuzzy matching rewrite of Tier 1.
- No weakening of evidence, abstention, or failure semantics to increase decision counts.

---

# Appendix A — Required Set 2 negative regressions

The eight Set 2 proposed `no_match` tickets are mandatory negative regressions for every Tier 1 change. Their complete error excerpts, tempting article matches, root-cause distinctions, and explanations are maintained in [Set 2 negative regressions](NEGATIVE_REGRESSIONS_SET2.md).

| Ticket | Closest tempting article(s) | Required distinction |
|---|---|---|
| INC-44663 | KB-005, KB-006 | Audit table with UUID + filename, not a mart/staging duplicate |
| INC-12102 | KB-007, KB-008 | Existing procedure lacks `dm` permission, not missing procedure/`adm` grant |
| INC-37544 | KB-018, KB-017 | Approval-file wait, not source query or Central landing timeout |
| INC-44758 | KB-026 | One-block overcount, not broad undercount |
| INC-91361 | KB-019 | Oracle TEMP tablespace exhaustion, not client OOM |
| INC-16135 | KB-022 | 401 expired token, not transient 502 |
| INC-11482 | KB-021 | Malformed delimited row, not missing ODS column |
| INC-41923 | None | SFTP host verification is absent from the KB |

`tests/rules-negative-set2.test.ts` executes all eight against every Tier 1 rule and requires exactly `{ "kind": "none" }`. A hint, veto, conflict, or decision is not an acceptable substitute. With Tier 1 alone these tickets defer; only a later model stage may conclude `no_match`.

These labels are proposed pending human review. Do not weaken a negative test to increase rule coverage. Any future change to these outcomes requires a newly reviewed label and an explicit rule decision.

---

# Appendix B — Required holdout negative regressions

The ten proposed `no_match` tickets from the supplied 64-ticket holdout review source are also mandatory negative regressions. Their complete error excerpts, tempting article matches, root-cause distinctions, and explanations are maintained in [holdout negative regressions](NEGATIVE_REGRESSIONS_HOLDOUT.md).

| Ticket | Closest tempting article(s) | Required distinction |
|---|---|---|
| HOLD-0003 | KB-004, KB-005 | Deadlock, not dropped connection or duplicate hash |
| HOLD-0018 | KB-001, KB-008 | Storage write denial with folder absent, not folder collision/SQL grant |
| HOLD-0019 | KB-005 | Missing foreign-key parent, not duplicate hash |
| HOLD-0022 | KB-012, KB-013 | Text length, with key and enum checks passed |
| HOLD-0025 | KB-022 | HTTP 429 quota exhaustion, not transient 502 |
| HOLD-0030 | KB-019, KB-021 | Invalid Oracle synonym, not client OOM/missing ODS column |
| HOLD-0033 | KB-009, KB-011 | Known numeric overflow, not opaque wrapper/date parse |
| HOLD-0045 | KB-014, KB-008 | Expired SQL password, not availability/procedure permission |
| HOLD-0047 | KB-026 | Localized duplicate-mapping overcount, not broad undercount |
| HOLD-0063 | KB-017 | Expired Central token, not landing-service outage |

`tests/rules-negative-holdout.test.ts` executes all ten against every Tier 1 rule in both decision and hint modes and requires exactly `{ "kind": "none" }`. A hint, veto, conflict, or decision is not acceptable. Tier 1 alone defers these tickets; only a later model stage may conclude `no_match`.

These labels are proposed pending human review. Because these examples have now informed implementation work, they are regression cases and must be excluded from any future claim of independent holdout scoring. The complete 64-ticket source remains outside this PR; only the ten focused negative fixtures are included. Do not weaken a negative test to increase rule coverage. Any future change to these outcomes requires a newly reviewed label and an explicit rule decision.
