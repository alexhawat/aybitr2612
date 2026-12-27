# Wave plans

One plan per branch and pull request. Each plan lists its waves, the tests written first, and a verify gate. The specs in `docs/specs/` define behaviour; these plans define the order of work.

| Plan | Scope | Spec | Depends on | Can run alongside | Status |
|------|-------|------|------------|-------------------|--------|
| [0000](0000-quality-gates-wave-plan.md) | Quality gates: lint and size limits, CI, the test branch, mergeCraft review | `docs/ARCHITECTURE.md` | — | — | DONE |
| [0001](0001-foundation-wave-plan.md) | Foundation: contracts, configuration, shared utilities | `docs/specs/01-data-contracts.md` | 0000 | — | DONE |
| [0010](0010-load-and-parse-wave-plan.md) | Load and parse: ticket file, IDs, deterministic parser | `docs/specs/02-load-and-parse.md` | 0001 | 0050 | DONE |
| [0020](0020-rules-wave-plan.md) | Tier 1: rule engine and rule table | `docs/specs/03-rules.md` | 0001, 0010 | 0030, 0040, 0050 | DONE |
| [0030](0030-classifier-wave-plan.md) | Tier 2: decision-model classifier | `docs/specs/04-classifier.md` | 0001, 0010 | 0020, 0040, 0050 | DONE |
| [0040](0040-matcher-verify-judge-wave-plan.md) | Tier 3: matcher, verification and judge | `docs/specs/05-matcher-verify-judge.md` | 0001, 0010 | 0020, 0030, 0050 | DONE |
| [0050](0050-render-and-output-wave-plan.md) | Render and output: statuses, results file, measurements | `docs/specs/06-render-and-output.md` | 0001 | 0010, 0020, 0030, 0040 | DONE |
| [0060](0060-workflow-and-cli-wave-plan.md) | Workflows and the resolve command | `docs/ARCHITECTURE.md` | 0010, 0020, 0030, 0040, 0050 | — | DONE |
| [0070](0070-evaluation-wave-plan.md) | Evaluation: scorer, eval command, tuning, comparisons | `docs/specs/08-evaluation.md` | 0060 | — | DONE |
| [0080](0080-data-and-freeze-wave-plan.md) | Data, live qualification and freeze | `docs/specs/08-evaluation.md` | 0070 | — | DONE · [subscription trials](https://github.com/alexhawat/aybitr2612/pull/45) and [distinct-model API tests](https://github.com/alexhawat/aybitr2612/pull/54), [freeze](https://github.com/alexhawat/aybitr2612/pull/64) and [PR #65](https://github.com/alexhawat/aybitr2612/pull/65) for independent results |
| [0090](0090-submission-wave-plan.md) | Submission: design document, README, repository hygiene | `docs/BUILD_PLAN.md` | 0080 | — | DONE · [PR #67](https://github.com/alexhawat/aybitr2612/pull/67) verified the one-key quick start and offline examples |

## Order

```
0000 quality gates (lint limits, CI, test branch, mergeCraft)
  v
0001 foundation
  ├─ 0010 load and parse ──┬─ 0020 rules ───────────────┐
  │                        ├─ 0030 classifier ──────────┤
  │                        └─ 0040 matcher, verify, judge┤
  └─ 0050 render and output ─────────────────────────────┤
                                                         v
                                              0060 workflows and resolve command
                                                         v
                                              0070 evaluation
                                                         v
                                              0080 data, live qualification, freeze
                                                         v
                                              0090 submission
```

- 0020, 0030, 0040 and 0050 touch separate files and can run in parallel once 0010 is merged (0050 needs only 0001).
- From 0060 on the plans are serial.
- The tool first resolves tickets end to end at the end of 0060.

## Branch flow

```
work branch (wave/NNNN-name)  --pull request, squash-->  test  --pull request, merge commit-->  main
```

| Pull request into | CI workflow | Required checks | Reviewer |
|------|------|------|------|
| `test` | `ci-test.yml` (fast) | `CI gate`, `mergeCraft review` | mergeCraft |
| `main` (from `test` only) | `ci-main.yml` (stricter) | `Release gate`, `Merge source (test only)` | none; already reviewed on `test` |

Plan 0000 set this up. Both rulesets in `.github/rulesets/` are active.

## Live gates

| Gate | Needed by | Owner | What it is |
|------|-----------|-------|------------|
| `repo-admin` | 0000 | operator | Admin rights to create rulesets and add a secret |
| `mergecraft-setup` | 0000 | operator | The `ANTHROPIC_API_KEY` repository secret and the mergeCraft workflow from `alexhawat/my-ci` |
| `github-plan` | 0000 | operator | A GitHub plan that enforces rulesets on a private repository |
| `chat-key` | 0060 (WV), 0080, optional in 0040 | operator | Anthropic or OpenAI API key for final scoring. Subscription runs are development evidence only under D8. |
| `decision-key` | optional in 0030, 0060, 0080 | operator | An OpenAI Decisions or TypeSafe key for tier 2 |
| `label-review` | 0080 | operator | Review of the 50 set-2 label proposals |
| `holdout-author` | 0080 | operator | An independent writer and reviewer for the holdout |
| `fresh-clone` | 0090 | operator | A run of the README on a clean machine |
| `submit` | 0090 | operator | The decision to send |

## Roles

- `wave-plan-executor` does the implementation waves.
- `test-creator` writes the failing tests in W1 and turns them green-marked in each `Wn.R`.
- `wave-verifier` runs the verify gate and writes the verdict against a commit SHA.

[PR #44](https://github.com/alexhawat/aybitr2612/pull/44) records the completed 0060 live checks. [PR #46](https://github.com/alexhawat/aybitr2612/pull/46) adds the local token option used for the 0080 subscription runs.
