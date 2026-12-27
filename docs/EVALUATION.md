# Evaluation results

**Independent score pending.** Development tickets informed the rules. Set 2 also influenced rule design. Neither estimates performance on unseen tickets. The [evaluation protocol](specs/08-evaluation.md) defines the metrics and the order of experiments.

## Development baseline with rules only

Run `npm run eval -- --tiers 1` from the repository root. This uses the pinned 27-article snapshot, excludes the classifier and chat stages, and makes zero provider calls. The report in `out/eval/` records the source revision, file hashes, settings, per-ticket predictions and timings.

| Metric | Count | Rate |
| --- | ---: | ---: |
| Exact status and article | 29/34 | 85.29% |
| Correct article among known causes | 29/30 | 96.67% |
| False matches | 0/34 | 0% |
| Missed matches by explicit abstention | 0/30 | 0% |
| Correct abstentions | 0/4 | 0% |
| Decision coverage | 29/34 | 85.29% |
| Accuracy among decisions | 29/29 | 100% |
| Deferrals | 5/34 | 14.71% |
| Processing failures | 0/34 | 0% |

At `8c0d05f`, the primary batch took 17.96 ms in one local run at concurrency four. Model spend was $0. This timing excludes CLI startup and is a single observation.

All 29 decisions came from rules. Of those, 26 selected an article directly and three directed the engineer to a child error. No other decider ran, so accuracy for each other decider is undefined. Deferrals earn zero exact credit. A rule miss alone cannot establish that the KB lacks a relevant article.

### Five unresolved tickets

| Ticket | Reviewed outcome | Why the rules stopped |
| --- | --- | --- |
| INC-21889 | No match | A storage authorization failure differs from the SQL permission failure in KB-008. |
| INC-84115 | No match | An offline integration runtime lacks the database network symptoms of KB-015. |
| INC-18108 | No match | The secret was inaccessible. The snapshot has no article for that cause. |
| INC-85642 | No match | The duplicate key occurred on the watermark table. The other duplicate-key fixes target different tables. |
| INC-61993 | KB-026 | The report describes yard occupancy discrepancies across blocks without a pipeline error signature. |

## Review and freeze procedure

1. Keep the 50 Set 2 proposals separate from the human review export. Convert a complete export with `node --import tsx scripts/review-to-labels.ts eval/golden-set2-proposed.json hitl/aybi-set2-review.raw.jsonl eval/golden-set2.json`. Check the reported changes and the review table before scoring. The converter refuses to replace an existing file.
2. After independent authorship and human review, place the fresh tickets and labels at the paths in the protocol. Run `node --import tsx scripts/freeze.ts data`. The check compares IDs and normalized text with development and Set 2. It reports counts and rejects overlap. The near-duplicate heuristic uses a Jaccard similarity of at least 0.8 on contiguous three-token sequences after removing header and URL lines. It can miss paraphrases.
3. Commit the data hashes. Qualify available API models and record the default dev baseline, independent comparisons and threshold sweep before choosing the final configuration. Provider comparisons require both decision APIs. Candidate IDs remain provisional until the served ID and structured response are confirmed.
4. With the selected API settings exported, run `node --import tsx scripts/freeze.ts config` with the selected evaluation flags. Commit the manifest, run `node --import tsx scripts/freeze.ts verify`, then check dev and challenge at that revision. Use the same settings for one held-out evaluation. A change informed by its result retires the set to regression use.

The human reviews, provider experiments, final freeze and single held-out run are pending. No model ranking or threshold change follows from the rules-only measurements.
