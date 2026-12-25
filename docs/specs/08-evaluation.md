# 08 Evaluation

How the workflow is scored, and how its thresholds are set without fooling ourselves.

## Data sets

| Set | File | Size | Used for |
| --- | --- | --- | --- |
| Dev | `eval/expected.json` | The 34 sample tickets | Writing rules, tuning thresholds |
| Held-out | `eval/synthetic.json` | About 64 tickets | Reporting only |

### Labels

`eval/expected.json` has one entry per ticket; `eval/expected.md` is the same as a table.

```json
{
  "ticket_id": "INC-29772",
  "expected_status": "matched",
  "expected_article_ids": ["KB-011"],
  "confidence": "high",
  "evidence": "...",
  "notes": "..."
}
```

- `expected_status` is `matched`, `needs_child_error` or `no_match`. The current set has 26, 4 and 4.
- `expected_article_ids` is a list. It is empty for `no_match`. A result is correct when its article is in the list.
- `notes` holds the rationale, which matters most for `no_match` and look-alike tickets.
- The labels are proposed and not yet confirmed by a person. The `hitl/` files define the review; confirmed labels carry `reviewed_by` and `reviewed_at`. The evaluation reports whether it ran on reviewed labels.

### Held-out set

Written by hand in the sample ticket format, and never used for tuning or for writing rules.

- Two reworded tickets for each of the 27 articles, with different entity names, environments and wrapper chains from the samples.
- About ten near-miss tickets with no article: errors that share words with an article but have a different root cause.
- Each synthetic ticket has a label in the same format as `eval/expected.json`.

## Metrics

| Metric | Definition | Why |
| --- | --- | --- |
| Exact match | Status equals `expected_status` and the article is in `expected_article_ids` | Headline number |
| Article match | The article is right, whatever the status | Separates matching from the wrapper judgment |
| False-match rate | Share of tickets given a wrong article | The costly error |
| "No match" recall | Share of `no_match` tickets reported as `no_match` | Judgment on unknown failures |
| Missed-match rate | Share of article tickets reported as `no_match` | The cheaper error |
| Share per tier | Tickets decided by rule, classifier, matcher, matcher and judge | Shows what each tier contributes |
| Per-tier accuracy | Exact match among tickets each tier decided | Finds the weak tier |
| Cost and latency | Model calls, tokens and seconds per ticket | Trade-off discussion |

All metrics are reported for the dev set and the held-out set separately. The held-out numbers are the ones quoted in the design document.

## Threshold tuning

Thresholds: `classifier.minProbability`, `classifier.minGap`, `matcher.minConfidence`. Stored per provider in `eval/thresholds.json`.

- `npm run eval -- --tune` sweeps each threshold on the dev set.
- Selection rule: the lowest thresholds with zero false matches on the dev set, then one step stricter as a margin.
- Thresholds are not transferable between providers.
- The held-out set is never used for tuning.

Until tuning has run, the defaults are strict: `minProbability` 0.90, `minGap` 0.50, `minConfidence` 0.80.

## Comparisons

Each is one command and one table in the design document.

| Name | Compares | Question answered |
| --- | --- | --- |
| `tiers` | Rules on and off, tier 2 on and off | What does each tier add in accuracy, cost and latency |
| `providers` | OpenAI, TypeSafe and Anthropic as classifier | Does the provider matter |
| `question` | One choice question against one yes/no question per article | Is the per-article form better; adopt only if so |
| `judge` | LLM judge against decision-model judge | Can the judge be a cheaper yes/no call |
| `audit` | Matcher against rule and classifier decisions | Do the early tiers ever disagree with the LLM |

## Mechanics

- Scoring uses Mastra's `runEvals` with the workflow taken from the `Mastra` instance and a code scorer for exact match.
- An LLM scorer is used only for the quality of `summary` and `reasoning`, never for correctness.
- The rule safety test in [03](03-rules.md) runs in `npm test`, not only in the evaluation.

## Acceptance targets

Proposed, to be confirmed once real numbers exist:

- No false match on the dev set.
- False-match rate on the held-out set reported honestly, with each case explained.
- Every result that is wrong on either set has a written cause in the design document.
