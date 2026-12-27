# Assumptions, trade-offs and scaling

The [KB snapshot](../data/kb-articles.json) contains 27 articles. The [34 reviewed development tickets](../eval/golden.md) include 26 `matched`, 4 `needs_child_error` and 4 `no_match`. See the [decision log](DECISIONS.md) for the design rationale.

## How is context sent, and what does caching save?

Each matcher call is one request. The 27 article descriptions (ID, title, category, symptoms and root cause) come first and the ticket comes last. The article block is therefore identical on every call. Providers can cache an identical prefix and bill cached input at about a tenth of the normal rate.

We configure no prompt cache ourselves. In the [API comparisons](EVALUATION.md#distinct-model-api-comparison) some batches read over 90% of their input tokens from the provider's cache and others read none. Budget at uncached rates and treat cache reads as a saving, not a plan.

A call carries about 3,500 input tokens today, nearly all of it the article block.

## How far does sending every article go?

Sending all descriptions avoids losing the right article during retrieval. The matcher can still pick the wrong one. The larger sizes below are planning scenarios, not measurements. Test final accuracy, latency and cost on reviewed cases before changing the workflow.

| KB size | Candidate selection | Trade-off to check |
|---|---|---|
| 27 articles today | Send all descriptions. | Measure input tokens and errors between similar articles. |
| 135 to 270 articles (5× to 10×) | Still send all descriptions. At 10× a call is roughly 35,000 input tokens, about a third of a cent with GPT-6 Luna at list price before caching. | Watch accuracy between similar articles, and latency. |
| Beyond 10× | Put a keyword shortlist (BM25 with category hints) in front and pass the top 10 to 20 descriptions to the matcher. | Count correct articles the shortlist drops. |
| 2,700 articles (100×) | Combine keyword and vector retrieval, then rerank the candidates. | Test near misses such as expired credentials versus missing permissions. |

**A new article needs no rule.** It is offered to the matcher as soon as it is loaded, so its tickets skip Tier 1 and go straight to the model. Add a rule later, once real tickets show a stable signature and the rule has been reviewed. Existing rules are pinned to article versions and are not affected.

Keep candidate selection upstream of matching. Preserve the evidence checks, judge policy and verbatim rendering when comparing retrieval methods.

## When do Tier 2 and the judge earn their place?

Both are off by default because they did not help where they were tested. The judge was compared on the 84 development and Set 2 tickets, and the classifier on the 34 development tickets. Neither was run on the 64 independent tickets, which were scored once with rules and GPT-6 Luna only. A larger or real-world ticket set is where to test them again.

| Stage | Why it may help at scale | What it needs first |
|---|---|---|
| Tier 2 classifier | A decision model returns a score per article. Its threshold can be tuned on data and its answers are repeatable, so it could take routine cases from the matcher at lower cost. | Enough labelled tickets to set the threshold, and a comparison with a second decision provider. |
| Judge | A second model checking the first is worth its cost when wrong matches are expensive or volumes make spot checks impractical. | A ticket set large enough to show it fixes more answers than it breaks. In [paired replay](EVALUATION.md#what-the-judge-changed) it did both about equally. |

## What if requirements change?

| Question | Current design | Next check or change |
|---|---|---|
| Why a fixed workflow? | Each ticket arrives as text. Enabled stages run in order and can stop once they reach a decision. | If diagnosis needs live logs, add a bounded lookup for the relevant child run. |
| Can rules overfit? | Yes. In decide mode the [24 Tier 1 rules](specs/03-rules.md) require at least one hit, all hits pointing to the same article and no blocking reasons. Several rules may agree. Conflicts pass to the next enabled tier or defer. | On the [independent set](EVALUATION.md#frozen-api-evaluation) the rules decided 3 of 64 tickets, against 29 of 34 on the tickets they were written from. Treat them as a shortcut for known wording. Audit decisions on fresh cases and recheck article versions when the KB changes. |
| Why verify quotes and use a judge? | Code checks evidence against the ticket. The judge assesses a candidate without seeing the matcher’s reasoning. | Compare corrections, regressions and cost using [paired replay](EVALUATION.md#what-the-judge-changed). |
| Why copy resolution steps? | The reviewed article supplies the instructions. Rewriting can introduce unsafe commands or permissions. | Validate ticket-specific values before inserting them into reviewed templates. |
| Can we trust the threshold? | The development set contains only three wrapper cases and four abstentions. Its accuracy can overstate performance on new tickets. | Done once: the frozen configuration scored 60/64 on the independent set. A change informed by that result needs a fresh holdout. |
| What if the error is a wrapper? | For a selected article, [rendering](../src/lib/render.ts) chooses `needs_child_error` when the parsed `ticket.flags.wrapperOnly` flag is set or the article is child-diagnostic (KB-009, KB-016). R12 identifies a named compute failure. KB-010 renders as `matched` with an operational note. | For multiple independent faults, review how to present separate remedies before changing the single-answer policy. |
| What changes at 1,000 tickets a day? | The CLI produces proposals for people to act on. | Queue requests, deduplicate by ticket and KB version, and redact sensitive fields before inference. Respect provider rate limits with a queue in place of four parallel workers. Measure cache hits and actual savings before budgeting. |
