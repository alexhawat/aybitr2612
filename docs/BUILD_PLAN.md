# Build plan

The [numbered specs](specs/README.md) are acceptance criteria. The [wave plans](../plans/README.md) break the remaining work into ordered, test-first plans, one per pull request. Checks, limits and the branch flow are in [CONTRIBUTING.md](../CONTRIBUTING.md). Stage numbers also identify the work referenced in the current stubs.

## Current checkout

- **Stage 0, scaffold.** TypeScript, Mastra registration point and offline schema tests exist. Local trace storage and workflow registration remain open.
- **Stage 1, contracts.** Initial Zod schemas exist. Before wiring consumers, align them with [01](specs/01-data-contracts.md). Add complete rule hits, verification routes, per-candidate judge outcomes, result consistency checks, the `deferred` status, tier plans, duplicate reporting, cost and timing measurements and threshold overrides. Update the typed stubs together with their schemas. Replace the boolean rule switch with the three modes and remove the inactive decision-judge option.
- **Stage 2, KB loading.** The loader and [local server](../README.md#test-a-new-kb-article-locally) work. The classifier question and matcher schema accept newly loaded IDs. Ticket parsing, CLI integration and end-to-end routing remain open.
- **Stages 4 and 6, agent calls.** Explicit native structured output, Zod validation and [five-model smoke tests](../README.md#live-model-smoke-tests) with the API path are available. A local-only subscription path sits in `src/local/`, outside the resolver; the `--local-subscription` flag for `resolve` and `eval` is not built yet. Live qualification, verification policy and workflow integration remain open.
- **Stage 3, original labels.** [Original review](../eval/golden.md) complete. The [Set 2 proposals](../eval/golden-set2-proposed.md) still require independent human review.

The resolver and evaluator currently exit with code 1. The checks below describe future milestones.

## Remaining milestones

| Stage | Acceptance check |
| --- | --- |
| 2. Load and parse | Run [02](specs/02-load-and-parse.md) against all original tickets, malformed rows and stubbed KB responses. Verify positions and raw text survive. |
| 4. Matcher path | Register the two workflows. Run the [quick start](../README.md#reviewer-quick-start) with each chat provider separately, pin working model IDs and verify a second input path. Exercise result writing and usage accounting. |
| 5. Scoring | Pass the [scorer fixtures](specs/08-evaluation.md) without a provider. Record a development baseline with explicit disabled stages, including processing failures. |
| 6. Judge | Implement every [verification and judge outcome](specs/05-matcher-verify-judge.md). Add conditional and always-on checks alongside matcher-only inference. Run the [judge comparison](specs/08-evaluation.md#judge-comparison) and explain changes in accuracy, spend and elapsed time. |
| 7. Rules | Implement [03](specs/03-rules.md), including the exact dev membership test, independent negatives, mode isolation, version checks and conflicts. Verify no-key operation. |
| 8. Classifier | Run the [mock classifier tests](specs/04-classifier.md), provider selection matrix and one live smoke test per available provider. Check every tier plan in inference and evaluation, including classifier-only deferrals and unsupported models. |
| 9. Data preparation | Review Set 2 and preserve the original proposals. Prepare a separate reviewed holdout with restricted access during development. Verify ID joins and record dataset versions. |
| 10. Comparison and freeze | Compare [matcher and judge models](specs/08-evaluation.md#model-comparison) and tier configurations on dev before tuning the selected models. Run regression checks, freeze the selected configuration and only then score the holdout. Keep detailed tables and failure analyses in an evaluation appendix. |
| 11. Submission | Verify the README from a fresh clone. Write a short `DESIGN.md` covering the end-to-end solution, measured trade-offs, alternatives and limitations as requested in the [brief](../assignment/senior-ai-engineer-assignment.md). |

## Stage 4 baseline

Use `--tiers 3 --judge off` with full evidence verification and the shared repair budget. Preserve this configuration as the standalone baseline after stage 6. Until judging is implemented, mark enabled policies as unsupported and label stage 5 measurements as matcher-only.

Optional experiments in [08](specs/08-evaluation.md) follow a working one-key path. They do not block the submission.
