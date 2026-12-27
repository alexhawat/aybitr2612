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
    Judge when needed               |
         |                          |
         └───────────→ Render from KB
                             |
                  Ordered results + usage
```

## Three tickets through the workflow

**An empty error with a useful duration.** INC-52445 describes a full table copy that ran for almost a week. The leaf error ends without an explanation. The combination of the operation, duration and empty error tail matches the timeout signature in KB-024. The rule stops the search and the engineer gets the article’s troubleshooting steps. An empty message by itself would be weak evidence.

**A parent reporting failure.** INC-76510 reports that a Switch activity failed. The wrapper omits the underlying child error. The resolver selects KB-009 with `needs_child_error`. Reporting the parent as the root cause would leave the engineer working on the wrong pipeline.

**A misleading duplicate key.** INC-85642 has a familiar SQL error on the watermark table. The duplicate-key articles describe other tables. Rules alone return `deferred`. With chat enabled the matcher can examine the catalogue and propose an abstention. The reviewed outcome is `no_match`. A timeout or invalid model response is a processing failure and cannot establish that the KB lacks an answer.

## Why this design

**A fixed Mastra workflow controls the search.** A free-running agent could choose tools dynamically, but a bounded path makes it possible to account for every input and trace how each decision was made. The batch validates the KB once, runs ticket workflows concurrently and restores input order. Malformed rows keep their place. The trade-off is that an unfamiliar failure cannot trigger an open-ended investigation.

**Read the small catalogue in full.** With 27 articles, the matcher can compare similar causes directly. A retrieval index would save prompt space as the KB grows, at the risk of dropping the right cause before comparison. The matcher sees symptoms and root causes. Code looks up the chosen ID and copies the resolution steps. This prevents a generated command from slipping into the instructions, though an outdated article can still give outdated advice.

**Spend model calls where the earlier stages are uncertain.** Narrow rules handle stable signatures cheaply. A classifier can choose an article if the score and margin are strong enough. Ambiguous choices can guide the matcher without controlling it. Every early decision also removes an opportunity for correction. The optional audit compares earlier decisions with independent matcher answers without changing the primary result.

**Separate evidence from judgment.** Structured output limits the shape of the answer. Code checks quoted evidence against the ticket and allows a single shared repair for malformed output or unusable evidence. A genuine quote can still support the wrong cause. The conditional judge independently checks candidate causes in order. Checking every candidate would add latency and cost, and a second model can reject a correct answer. The evaluation command can replay the unjudged decision on the same verified candidates to isolate that effect.

## Evidence and limits

**Independent evaluation is pending.** Rules were written using the development tickets. On those 34 tickets the rules-only run made 29 decisions, all correct, and deferred five. That is 85.29% exact accuracy over all inputs. One deferral had a known article and four required abstention. Set 2 also influenced rule design. The [evaluation appendix](docs/EVALUATION.md) explains every deferral and distinguishes measured results from planned experiments.

The next decision is whether model calls recover missed cases without adding false matches. Measure independent runs on development data, examine disagreements, and compare latency and spend alongside exact accuracy. Freeze the selected configuration and independently reviewed inputs before the final test. Any changes informed by that result require a fresh holdout.
