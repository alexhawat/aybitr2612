# Build plan

The order to build in, with a check that says each stage is done. Each stage leaves the project runnable.

## Before any code

| Item | State |
| --- | --- |
| Sample tickets in `data/tickets.json` | Done |
| Brief in `assignment/` | Done |
| Knowledge base endpoint in `.env.example` | Done |
| Specs 01, 02, 03 and 08 checked against the tickets and labels | Done |
| Labels confirmed by a person through the `hitl/` review | Open |

## Stages

| Stage | Build | Done when |
| --- | --- | --- |
| 0. Scaffold (done, except storage) | `package.json`, TypeScript, test runner, Mastra instance, local storage | `npm test` runs; `npm run dev` opens Studio |
| 1. Contracts (done) | Zod schemas from spec 01 | Schema tests pass; all 27 snapshot articles validate |
| 2. Load and parse | Spec 02 | Parser tests pass on real ticket fixtures; all 34 tickets parse without error |
| 3. Labels | Review `eval/expected.json` through the `hitl/` workflow | Every label carries `reviewed_by` and `reviewed_at` |
| 4. End to end, matcher only | Matcher, verify, render, `resolve` command | `npm run resolve -- data/tickets.json` writes a result for every ticket |
| 5. Evaluation | `eval` command, exact-match scorer, metrics | A scored table for the dev set exists |
| 6. Judge | Ranked candidates, judge procedure | Procedure tests pass; "none" accuracy on the dev set is reported |
| 7. Rules | Rule engine and table from spec 03 | Rule tests pass, including the safety test against labels |
| 8. Classifier | Tier 2 from spec 04, provider selection | Mock-model tests pass; one real run per available provider |
| 9. Held-out set | `eval/synthetic.json` | Held-out metrics reported; thresholds tuned on dev only |
| 10. Comparisons | The five named comparisons | One table each |
| 11. Documents | `DESIGN.md` of a few pages at most, final `README.md` | A fresh clone runs in four steps; the design document covers the solution end to end and the decisions, including how articles are retrieved |

## Why this order

- **Stage 4 before rules and classifier.** The matcher path alone produces a complete answer for every ticket. The submission is runnable from that point, and the later tiers are measured improvements, not prerequisites.
- **Labels before evaluation, evaluation before the extra tiers.** Each tier is then justified by a number.
- **Held-out set after the rules are written.** It must not influence them.

## Open items to settle while building

- Whether the reviewers' OpenAI key can use the decision model. If not, the Anthropic path is the fallback and tier 2 gives hints only.
- Whether a decision call limits the number of questions, for the per-article experiment. The provider documents state token limits only.
- Exact chat model IDs for the matcher and judge, against the installed model registry.
- **KB-010 status (open, owner's call).** The specs currently follow the labels and report KB-010 as `matched`. The alternative is `needs_child_error`, like KB-009 and KB-016, since all three carry the `wrapper-error` tag. Changing it means one line in spec 06, decision D11 and the label for INC-26226.
