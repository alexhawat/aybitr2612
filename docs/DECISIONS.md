# Decision log

Each decision with the alternatives considered and the reason. This feeds the "decisions made" part of the final design document.

## D1. A fixed workflow, not a free agent

- **Decision.** Every ticket follows the same ordered steps in a Mastra workflow.
- **Alternative.** One agent with tools that decides when to search the knowledge base.
- **Why.** The path is known in advance. A workflow is cheaper, repeatable and testable step by step. Models are used only where code cannot decide.

## D2. All articles in the prompt, no retrieval

- **Decision.** The matcher sees every article. No embeddings, no vector store.
- **Alternative.** Retrieve the top few articles by similarity first.
- **Why.** 27 articles are about 25 KB. Retrieval would only add a way to miss the right article. It becomes worth adding at a few hundred articles; the matcher's interface would not change.

## D3. Hand-written rules as tier 1

- **Decision.** Sixteen exact-pattern rules decide the certain cases with no model call.
- **Alternative.** Match on the articles' own `error_signatures`; or use no rules.
- **Why.** The signatures are descriptive labels, not error text, so they cannot be matched mechanically. Rules give deterministic, free answers for failures already seen.
- **Risk.** Rules are fitted to the sample tickets. Mitigations: narrow patterns, guards, the single-rule requirement, the article version check, a build-failing safety test and `--audit`.

## D4. Tier 2 runs on any decision-model provider

- **Decision.** The classifier is on by default and runs on OpenAI, TypeSafe or Anthropic, chosen from the available key.
- **Alternative.** Jev only, off by default (the original plan).
- **Why.** The brief asks for Anthropic or OpenAI models so reviewers can run the project. Both expose decision models, so the tier no longer needs a TypeSafe key.
- **Consequence.** Thresholds are per provider. Anthropic returns no choice probabilities, so there it gives hints only.

## D5. One choice question for tier 2, with the per-article form as an experiment

- **Decision.** Ask "which article explains this failure" as one choice over the article IDs plus `none`.
- **Alternative.** One yes/no question per article in the same call.
- **Why.** The single choice is simpler and has one threshold pair. The per-article form may handle "no article" and look-alike articles better, but that is unmeasured. It is a named comparison in the evaluation and is adopted only on evidence.

## D6. The classifier never decides "none"

- **Decision.** A `none` or low-confidence answer passes to the matcher.
- **Alternative.** Let a confident `none` end the ticket.
- **Why.** A decision model gives no reasoning. "No known article" is an escalation to a person and deserves an explanation and a second look.

## D7. The matcher returns ranked candidates, and the judge checks each

- **Decision.** Up to three candidates with evidence, even when the answer is `none`. The judge checks them in order.
- **Alternative.** One answer; the judge confirms or the ticket escalates (the original plan).
- **Why.** In the original plan a `none` reached the judge with no article to judge, and a rejected match had no second option.

## D8. The judge verifies, it does not choose

- **Decision.** The judge answers one yes/no question about one article and does not see the matcher's reasoning.
- **Alternative.** A second matcher whose answer is compared with the first.
- **Why.** A narrow question is easier to answer well and gives an independent view. Running it only on uncertain tickets keeps cost low.

## D9. Evidence must be a quote from the ticket

- **Decision.** Code checks that the matcher's evidence appears in the ticket text, after normalising whitespace and quotes.
- **Alternative.** Trust the model's reasoning.
- **Why.** It is a cheap, deterministic check against invented detail. Normalisation avoids rejecting valid quotes over formatting. A minimum length stops a single common word from passing.

## D10. Resolution steps are copied, never generated

- **Decision.** The result's steps come from the article unchanged.
- **Alternative.** Let the model adapt the steps to the ticket.
- **Why.** The knowledge base is the source of truth. A generated fix could be wrong in a way nobody reviews.

## D11. `needs_child_error` is decided by the ticket, not the article

- **Decision.** A matched ticket gets `needs_child_error` when its message is a pure wrapper: nothing but "an inner activity failed", with no error of its own (`wrapperOnly`). In the samples that is the three KB-009 tickets.
- **Alternatives.** Use the article's `wrapper-error` tag (would include KB-010 and KB-016); use the tag plus an `Orchestration` category (would include KB-016); keep a fixed list of article IDs.
- **Why.** The label review settled it: INC-38140 (KB-016) and INC-26226 (KB-010) are `matched`, and only the KB-009 tickets are `needs_child_error`. The difference is in the ticket. KB-016 and KB-010 tickets carry a real message that names what failed and what to open next, and their articles give a concrete action. A KB-009 ticket says nothing beyond "something inside failed", so the diagnosis cannot start without the child run. No article field separates KB-009 from KB-016, so an article-based test could not reproduce the labels.

## D12. One bad ticket does not stop the batch

- **Decision.** A ticket that cannot be parsed or processed gets a `failed` result.
- **Alternative.** Fail the whole run loudly.
- **Why.** Reviewers may test with tickets in a slightly different shape. A bad input file as a whole still stops the run.

## D13. Thresholds tuned on the samples, reported on held-out tickets

- **Decision.** Tune on the 34 sample tickets; report on a separate synthetic set covering every article plus near-misses.
- **Alternative.** Tune and report on the same 34.
- **Why.** The rules and thresholds are both fitted to the samples, so accuracy on them is optimistic.

## D14. No automatic fixes, no deployment

- **Decision.** The tool proposes; a person acts. It runs locally from the command line.
- **Why.** The brief asks for runnable code and a proposal, not a hosted service. Production triggering is one paragraph in the design document.
