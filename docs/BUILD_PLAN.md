# Build plan

The order to build in, with a check that says each stage is done. Each stage leaves the project runnable.

## Before any code

| Item | Why it blocks |
| --- | --- |
| Add the 34 sample tickets as `data/tickets.json` | The parser, the rule table and every label depend on the real text |
| Add the brief, or its requirements, to the repository | So the specs can be checked against it |
| Record the knowledge base endpoint as `KB_URL` in `.env.example` | The loader needs it; the snapshot is the fallback |
| Confirm the provisional parts of specs 01, 02 and 03 against the tickets | They were written from the overview, not the data |

## Stages

| Stage | Build | Done when |
| --- | --- | --- |
| 0. Scaffold | `package.json`, TypeScript, test runner, Mastra instance, local storage | `npm test` runs; `npm run dev` opens Studio |
| 1. Contracts | Zod schemas from spec 01 | Schema tests pass; all 27 snapshot articles validate |
| 2. Load and parse | Spec 02 | Parser tests pass on real ticket fixtures; all 34 tickets parse without error |
| 3. Labels | `evals/labels.json` with rationale for all 34 | Every ticket has a label; look-alikes and "none" cases are explained |
| 4. End to end, matcher only | Matcher, verify, render, `resolve` command | `npm run resolve -- data/tickets.json` writes a result for every ticket |
| 5. Evaluation | `eval` command, exact-match scorer, metrics | A scored table for the dev set exists |
| 6. Judge | Ranked candidates, judge procedure | Procedure tests pass; "none" accuracy on the dev set is reported |
| 7. Rules | Rule engine and table from spec 03 | Rule tests pass, including the safety test against labels |
| 8. Classifier | Tier 2 from spec 04, provider selection | Mock-model tests pass; one real run per available provider |
| 9. Held-out set | `evals/synthetic.json` | Held-out metrics reported; thresholds tuned on dev only |
| 10. Comparisons | The five named comparisons | One table each |
| 11. Documents | `DESIGN.md`, final `README.md` | A fresh clone runs in four steps |

## Why this order

- **Stage 4 before rules and classifier.** The matcher path alone produces a complete answer for every ticket. The submission is runnable from that point, and the later tiers are measured improvements, not prerequisites.
- **Labels before evaluation, evaluation before the extra tiers.** Each tier is then justified by a number.
- **Held-out set after the rules are written.** It must not influence them.

## Open items to settle while building

- Whether the reviewers' OpenAI key can use the decision model. If not, the Anthropic path is the fallback and tier 2 gives hints only.
- Whether a decision call limits the number of questions, for the per-article experiment. The provider documents state token limits only.
- Exact chat model IDs for the matcher and judge, against the installed model registry.
- The exact test for a truncated ticket message.
