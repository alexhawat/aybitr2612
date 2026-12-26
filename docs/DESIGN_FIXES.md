# Fixes to the initial design

Notes on `docs/PROJECT_OVERVIEW.md` (pull request 1). The three-tier design stays as it is. These are five changes to apply to it, plus one experiment.

Status: notes. The fixes are applied in [ARCHITECTURE.md](ARCHITECTURE.md) and the [specs](specs/README.md), where the rules are checked against the 34 sample tickets.

## 1. Make the tier 2 provider configurable

Applies to: step 4, "Tier 2: Jev classifier".

- **Problem.** The tier is off by default because the reviewers may not have a TypeSafe key.
- **Finding.** Mastra's `Classifier` takes any decision model. The OpenAI and Anthropic providers each expose one through `decisionModel()`, so the same classifier code runs on their keys.
- **Change.** Add a `DECISION_PROVIDER` setting, picked automatically from whichever key is present. Tier 2 is then on for the reviewers.

| Provider | Model | Notes |
| --- | --- | --- |
| TypeSafe | `jev-1.16.0` | Pinned long-term support release; returns probabilities |
| OpenAI | `gpt-6-luna` | Native decision API; returns probabilities |
| Anthropic | `claude-haiku-4-5-20251001` | No choice probabilities; yes/no estimates are not calibrated |

- **Consequence.** Thresholds are per provider. On Anthropic there is no probability gap to test, so tier 2 should only pass hints to tier 3 and never decide.
- **Also answered.** The open question "does `Classifier` accept a choice list built at runtime": yes, by passing the questions to `decide()` per call inside a normal step. The `.classifier()` workflow step needs questions fixed in the constructor.
- **Limits.** Jev accepts up to 255 options per choice and 64k tokens per request; 28 options and a 25 KB knowledge base fit.

## 2. Give the judge a defined job on `none`

Applies to: steps 5 to 7 (matcher, verify, judge).

- **Problem.** Every `none` goes to the judge, but the judge's question is "does this article's root cause explain this ticket?" and a `none` has no article. A rejected match also escalates at once, with no second candidate.
- **Change.** The matcher returns up to three ranked candidates, each with its own evidence quote, even when its answer is `none`.
- **Judge on a match.** Check the first candidate. If rejected, check the next. Escalate only when all are rejected.
- **Judge on `none`.** Check each candidate. If the judge accepts one, the result is that article, marked as a matcher and judge disagreement. If it accepts none, the result is "no known article".

## 3. Hold out data for thresholds

Applies to: step 4 (probability threshold and gap), step 6 (confidence threshold), "Evaluation".

- **Problem.** The thresholds are tuned on the same 34 tickets the rules were written from, so the reported accuracy would be optimistic.
- **Change.** Tune on the 34 tickets. Report on a separate synthetic set: two reworded tickets for each of the 27 articles, plus about ten near-miss tickets with no article. The current plan covers only six articles.
- **Change.** Add a one-line rationale to every label, especially the "no article" ones.

## 4. Harden two checks

Applies to: step 1 (load), step 6 (verify).

- **Evidence check.** Compare the quote and the ticket after collapsing whitespace and unifying quote characters. A strict substring match would reject valid answers over formatting.
- **Malformed tickets.** A ticket that fails validation gets its own failed result with the parse error. It does not stop the batch.

## 5. Re-read two rules

Applies to: step 3, the rule table.

- **R15 (`PK_dm_` to KB-005).** Fires on any data mart key violation. KB-005 is specifically about a duplicate hash key. Add a guard that the duplicate value is a single hash (the sample tickets show the placeholder `<HASH>`), or let tier 3 decide.
- **R14 (`Inner activity name: Switch` with no further error).** "No further error" is a negative condition. Define it exactly (for example: the innermost error is empty after stripping the wrapper prefixes) and test it.

The other 14 rules stay, and every rule now needs at least two independent signals; the exact expressions are in [specs/03](specs/03-rules.md). All 16 still need the check against the real tickets that the plan already lists.

## One example label to revisit

The plan gives INC-84115 (integration runtime offline) as a clear "no known article", rejecting KB-015. KB-015's first resolution step is "Confirm the self-hosted integration runtime is online". `eval/expected.json` now labels it `no_match` with that rationale: an offline runtime is not the on-premises network error KB-015 describes.

## Experiment, not a design change

Try a second way of asking the tier 2 question and compare it in the evaluation: one yes/no question per article in a single call, in place of one choice over 28 options. It may handle "no article" and look-alike articles better. Adopt it only if the held-out numbers say so.
