# Build plan

The [numbered specs](specs/README.md) are acceptance criteria. Stage numbers also identify the work referenced in the current stubs.

## Current checkout

- **Stage 0, scaffold.** TypeScript, Mastra registration point and offline schema tests exist. Local trace storage and workflow registration remain open.
- **Stage 1, contracts.** Initial Zod schemas exist. Before wiring consumers, align them with [01](specs/01-data-contracts.md). Add stricter KB validation, complete rule hits, verification routes, per-candidate judge outcomes, result consistency checks, the `deferred` status, tier plans, duplicate reporting, cost and timing measurements and threshold overrides. Update the typed stubs together with their schemas. Replace the boolean rule switch with the three modes and remove the inactive decision-judge option.
- **Stage 3, original labels.** [Original review](../eval/golden.md) complete. The [Set 2 proposals](../eval/golden-set2-proposed.md) still require independent human review.

The two CLI entry points currently exit with code 1. The checks below describe future milestones.

## Remaining milestones

| Stage | Acceptance check |
| --- | --- |
| 2. Load and parse | Run [02](specs/02-load-and-parse.md) against all original tickets, malformed rows and stubbed KB responses. Verify positions and raw text survive. |
| 4. Matcher path | Register the two workflows. Run the [quick start](../README.md#reviewer-quick-start) with each chat provider separately, pin working model IDs and verify a second input path. Exercise result writing and usage accounting. |
| 5. Scoring | Pass the [scorer fixtures](specs/08-evaluation.md) without a provider. Record a development baseline with explicit disabled stages, including processing failures. |
| 6. Judge | Implement every [verification and judge outcome](specs/05-matcher-verify-judge.md). Replace the temporary stage 4 path below. Rerun the development baseline and explain changed decisions. |
| 7. Rules | Implement [03](specs/03-rules.md), including the exact dev membership test, independent negatives, mode isolation, version checks and conflicts. Verify no-key operation. |
| 8. Classifier | Run the [mock classifier tests](specs/04-classifier.md), provider selection matrix and one live smoke test per available provider. Check every tier plan in inference and evaluation, including classifier-only deferrals and unsupported models. |
| 9. Data preparation | Review Set 2 and preserve the original proposals. Prepare a separate reviewed holdout with restricted access during development. Verify ID joins and record dataset versions. |
| 10. Comparison and freeze | Compare configurations and tune on dev. Run regression checks, freeze the selected configuration and only then score the holdout. Keep detailed tables and failure analyses in an evaluation appendix. |
| 11. Submission | Verify the README from a fresh clone. Write a short `DESIGN.md` covering the end-to-end solution, measured trade-offs, alternatives and limitations as requested in the [brief](../assignment/senior-ai-engineer-assignment.md). |

## Temporary stage 4 behaviour

Run with rules and classifier off until their stages land. Implement direct rendering and the shared repair budget first. For any route that requires a judge before stage 6, emit `failed` with the completed trail and an explicit “judge unavailable in this build” recovery action. Never claim that an unchecked candidate was rejected. Mark stage 5 measurements as partial and exclude them from final reporting.

Optional experiments in [08](specs/08-evaluation.md) follow a working one-key path. They do not block the submission.
