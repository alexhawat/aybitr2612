# How the ticket resolver chooses a fix

The resolver reads a batch of failed pipeline tickets and proposes a knowledge base article for each incident it can explain. It gives the engineer the evidence and the article’s existing steps. If an error only identifies a failed child pipeline, the first useful action is to find that child’s error. If none of the articles explains the problem, the engineer needs an explicit abstention. The resolver never changes a pipeline.

```text
Tickets + validated KB
         |
    Parse one ticket
         |
    Signature rules ── confident ───┐
         |                          |
    Optional classifier ─ clear ───┤
         |                          |
    Matcher → evidence check        |
         |                          |
    Optional judge                  |
         |                          |
         └───────────→ Render from KB
                             |
                  Ordered results + usage
```

## Three tickets through the workflow

**An empty error with a useful duration.** INC-52445 describes a full table copy that ran for almost a week. The leaf error ends without an explanation. The combination of the operation, duration and empty error tail matches the timeout signature in KB-024. The rule stops the search and the engineer gets the article’s troubleshooting steps. An empty message by itself would be weak evidence.

**A parent reporting failure.** INC-76510 reports that a Switch activity failed. The wrapper omits the underlying child error. The resolver selects KB-009 with `needs_child_error`. Reporting the parent as the root cause would leave the engineer working on the wrong pipeline. The status comes from either of two facts: the parser saw only the literal wrapper sentence, or the selected article is one of the two reviewed child-diagnostic articles, KB-009 and KB-016, whose steps only send the engineer to the child run and back to the knowledge base. A new article of that kind renders as `matched` until it is reviewed and added to [that list](src/lib/child-diagnostic.ts).

**A misleading duplicate key.** INC-85642 has a familiar SQL error on the watermark table. The duplicate-key articles describe other tables. Rules alone return `deferred`. With chat enabled the matcher can examine the catalogue and propose an abstention. The reviewed outcome is `no_match`. A timeout or invalid model response is a processing failure and cannot establish that the KB lacks an answer.

## Why this design

**A fixed Mastra workflow controls the search.** A free-running agent could choose tools dynamically, but a bounded path makes it possible to account for every input and trace how each decision was made. The batch validates the KB once, runs ticket workflows concurrently and restores input order. Malformed rows keep their place. The trade-off is that an unfamiliar failure cannot trigger an open-ended investigation.

**Read the small catalogue in full.** With 27 articles, the matcher can compare similar causes directly. A retrieval index would save prompt space as the KB grows, at the risk of dropping the right cause before comparison. The matcher sees symptoms and root causes. Code looks up the chosen ID and copies the resolution steps. This prevents a generated command from slipping into the instructions, though an outdated article can still give outdated advice.

**Spend model calls where the earlier stages are uncertain.** Narrow rules handle stable signatures cheaply. A classifier can choose an article if the score and margin are strong enough. Ambiguous choices can guide the matcher without controlling it. Every early decision also removes an opportunity for correction. The optional audit compares earlier decisions with independent matcher answers without changing the primary result.

**Separate evidence from judgment.** Structured output limits the shape of the answer. Code checks quoted evidence against the ticket and allows a single shared repair for malformed output or unusable evidence. A genuine quote can still support the wrong cause. If enabled, a different model independently checks candidate causes in order. Checking every candidate would add latency and cost, and a second model can reject a correct answer. The evaluation command can replay the unjudged decision on the same verified candidates to isolate that effect.

## Evidence and limits

**The [independent API run](docs/EVALUATION.md#frozen-api-evaluation) scored 60/64 (93.75%).** Tier 1 decided three cases. Luna handled 61. All 54 article selections and ten abstentions were correct, but four pure wrappers were reported as matches without requesting the child error. At that revision only the parser's literal wrapper flag set the status. A later change also sets it from the selected article; that change has no independent score. These synthetic results suggest checking wrapper recognition and budgeting for more model calls than the development sets imply.

Rules were written using the development tickets. On those 34 tickets the rules-only run made 29 decisions, all correct, and deferred five. That is 85.29% exact accuracy over all inputs. One deferral had a known article and four required abstention. Set 2 also influenced rule design. After the [rule updates](docs/EVALUATION.md#tier-1-after-the-reviewed-rule-changes), Tier 1 decided 34 of its 50 tickets correctly and deferred 16. The [evaluation appendix](docs/EVALUATION.md) explains every deferral and distinguishes measured results from planned experiments.

**Rules followed by Luna with judging off is the frozen configuration.** In the [distinct-model API comparison](docs/EVALUATION.md#distinct-model-api-comparison), this path reached 34/34 with five matcher calls. Neither judge improved the development answers in replay. OpenAI Decisions deferred all five tickets left by the rules. The [reviewed Set 2 baseline](docs/EVALUATION.md#reviewed-set-2-baseline) scored 50/50 with rules and Luna alone. The frozen rerun scored 49/50 after one false match. In separate rules-first runs with Luna, Sonnet corrected one case and Haiku introduced one error in replay. Tier 2 and judging require opt-in. The resolver rejects matching and judging with the same model.

**The Anthropic API run recovered all five deferrals.** Rules with Sonnet 5.6 scored 34/34 with 13 calls. Chat alone used 43 calls for the same score. In a separate API comparison automatic judging added 4.656 seconds without changing an outcome. That small sample cannot establish how often checking helps on unfamiliar failures.

**The Claude Code subscription comparison supports Sonnet for Anthropic-only matching.** With rules and judging disabled, Sonnet and Opus both scored 34/34. Haiku scored 26/34 because eight quotations failed verification. Two short-quote experiments each reached 33/34, with different errors. The [experimental prompt](docs/experiments/matcher-haiku.json) requires a specific cause and short literal evidence. It scored 33/34 again with no false matches. All deployed models share the [original instructions](src/prompts/matcher.json). All use the same evidence checks. With Sonnet judging, Haiku at 0.70 scored 34/34 in tuning and in the rules-enabled recheck. A fresh tier 3 run scored 33/34 after Sonnet rejected one correct proposal. Sonnet stays at 0.80. All nine Claude matcher and judge pairs scored 33 or 34 out of 34 at the common comparison threshold. The paced ChatGPT diagnostic scored 30/34 with judging and 31/34 in a replay without judging. In [six mixed runs](docs/EVALUATION.md#cross-provider-subscription-results), ChatGPT judging turned the same correct abstention into a false match with all three Claude matchers. Claude judging left each ChatGPT batch’s exact count unchanged in replay. Codex omitted served IDs, so we excluded these results from ranking. These CLI timings include process startup and cannot predict API latency or billing.

The reviewer path still uses Mastra agents with an API key. Both paths use the same [role prompts](docs/ARCHITECTURE.md#prompt-files), workflow and deterministic scoring. The [manifest](eval/FREEZE.json) records the API settings and hashes used for the final test. Any changes informed by that result require a fresh holdout.
