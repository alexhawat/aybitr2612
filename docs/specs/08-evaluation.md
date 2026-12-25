# 08 Evaluation

How the workflow is scored, and how its thresholds are set without fooling ourselves.

## Data sets

| Set | File | Size | Used for |
| --- | --- | --- | --- |
| Dev | `evals/labels.json` | The 34 sample tickets | Writing rules, tuning thresholds |
| Held-out | `evals/synthetic.json` | About 64 tickets | Reporting only |

### Labels

One entry per ticket:

```json
{
  "ticketId": "INC-29772",
  "expected": "KB-011",
  "expectedStatus": "matched",
  "rationale": "Date value in a new format; the create-table step failed.",
  "alsoAcceptable": []
}
```

- `expected` is an article ID or `none`.
- `rationale` is required, one line. It matters most for `none` labels and for look-alike tickets.
- `alsoAcceptable` lists other defensible answers. It should be empty for almost all tickets; a ticket such as the integration-runtime-offline case (KB-015 or none) is the kind that may need it.

### Held-out set

Written by hand in the sample ticket format, and never used for tuning or for writing rules.

- Two reworded tickets for each of the 27 articles, with different entity names, environments and wrapper chains from the samples.
- About ten near-miss tickets with no article: errors that share words with an article but have a different root cause.
- Each synthetic ticket has a label and rationale like the dev set.

## Metrics

| Metric | Definition | Why |
| --- | --- | --- |
| Exact match | Result equals `expected`, or is in `alsoAcceptable` | Headline number |
| False-match rate | Share of tickets given a wrong article | The costly error |
| "None" recall | Share of `none` tickets reported as no known article | Judgment on unknown failures |
| Missed-match rate | Share of article tickets reported as no known article | The cheaper error |
| Share per tier | Tickets decided by rule, classifier, matcher, matcher and judge | Shows what each tier contributes |
| Per-tier accuracy | Exact match among tickets each tier decided | Finds the weak tier |
| Cost and latency | Model calls, tokens and seconds per ticket | Trade-off discussion |

All metrics are reported for the dev set and the held-out set separately. The held-out numbers are the ones quoted in the design document.

## Threshold tuning

Thresholds: `classifier.minProbability`, `classifier.minGap`, `matcher.minConfidence`. Stored per provider in `evals/thresholds.json`.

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
