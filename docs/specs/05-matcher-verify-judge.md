# 05 Matcher, verify, judge (tier 3)

Tier 3 handles every ticket the first two tiers did not decide. It always produces a final answer.

## Matcher (LLM)

A Mastra agent on an Anthropic or OpenAI chat model, called with structured output.

### Input

- The parsed ticket, including `rawText` and the category, marked as the default best guess when it is one.
- All fetched articles: ID, title, category, symptoms, root cause. Resolution steps are left out; the matcher does not need them.
- Hints from tiers 1 and 2, labelled as hints that may be wrong.

With this few articles everything fits in one prompt, so there is no retrieval step to miss the right one.

### Output

`MatcherOutput` as in [01](01-data-contracts.md): `answer`, `confidence`, up to three ranked `candidates` each with `evidence` and `reasoning`, and a one-sentence `summary`.

### Instructions, in substance

- Match on root cause, not on shared words. Several tickets look alike and need different articles.
- `evidence` must be copied character for character from the ticket.
- Answer `none` when no article's root cause fits. "No known article" is a correct answer.
- Still list the closest candidates when answering `none`, so they can be checked.
- A wrapper message with no underlying error matches the wrapper article, not a guess at the hidden cause.
- Do not write resolution steps.
- An informative ticket category is evidence about the failing component. The default category is not evidence.

### Model settings

- `answer` and each candidate's `articleId` are enums built at run time from the fetched IDs, plus `none` for `answer`.
- The article block is identical across tickets, so it goes first in the prompt to benefit from prompt caching.
- One retry when the output fails validation. After that the ticket is `failed`.

## Verify (code)

Checks the matcher's output and decides the route.

### Checks

1. Every `articleId` exists in the fetched set.
2. Each candidate's `evidence` is found in the ticket's `rawText` after normalisation. A candidate that fails is dropped.
3. Hint agreement: if tier 1 or tier 2 left a hint and `answer` is a different article, add reason `hint_disagreement`.
4. Confidence: if `confidence` is below `matcher.minConfidence`, add reason `low_confidence`.
5. If `answer` is `none`, add reason `none`.
6. If the `answer` candidate itself was dropped in check 2, add reason `evidence_rejected`.

### Normalisation for the evidence check

Applied to both the quote and the ticket text:

- Collapse every run of whitespace, including line breaks, to one space, and trim.
- Replace curly quotes with straight quotes.
- Compare case-sensitively.

The quote must be at least 12 characters after normalisation, so a single common word cannot pass.

### Route

| Reasons | Route |
| --- | --- |
| None | `render`, decided by `matcher` |
| Any | `judge` |

## Judge (LLM)

A second Mastra agent, on the other provider when both keys are set. It verifies; it does not choose.

### Question

For one ticket and one article: "Does this article's root cause explain this ticket's failure?" It returns `explains` (true or false) and a one-sentence `reason`.

The judge sees the parsed ticket and the single article's symptoms and root cause. It does not see the matcher's reasoning, so its view is independent.

### Procedure

The judge checks the verified candidates in order and stops at the first it accepts.

| Matcher answer | Judge result | Final result | Decided by | Low confidence |
| --- | --- | --- | --- | --- |
| Article X | Accepts X | X | `matcher+judge` | No |
| Article X | Rejects X, accepts a later candidate Y | Y | `matcher+judge` | Yes |
| Article X | Rejects all | No known article | `matcher+judge` | No |
| `none` | Rejects all, or no candidates | No known article | `matcher+judge` | No |
| `none` | Accepts candidate Y | Y | `matcher+judge` | Yes |

- At most three judge calls per ticket.
- If a judge call fails after retries, that candidate counts as not confirmed and the result is marked low confidence.

### Optional: decision model as judge

The judge's question is a yes/no decision, so it can be asked as a `boolean` classifier question on a provider that returns calibrated probabilities. This is a configuration option (`JUDGE_MODE=decision`), off by default, compared in the evaluation.

## Required tests

Verify and the judge procedure are code and are tested with stubbed model outputs.

- Evidence with different line breaks and curly quotes passes the check.
- Evidence not in the ticket is rejected, and the candidate is dropped.
- Evidence shorter than 12 characters is rejected.
- Clean output routes to `render`.
- Each of the four reasons routes to `judge`.
- Each row of the procedure table yields the stated result and flag.
- A failing judge call marks the result low confidence and does not fail the ticket.
