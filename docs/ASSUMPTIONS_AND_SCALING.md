# Assumptions, trade-offs and scaling

The [KB snapshot](../data/kb-articles.json) contains 27 articles. The [34 reviewed development tickets](../eval/golden.md) include 26 `matched`, 4 `needs_child_error` and 4 `no_match`. See the [decision log](DECISIONS.md) for the design rationale.

## When should we add retrieval?

Today the matcher sees each article’s ID, title, category, symptoms and root cause. Sending all 27 descriptions avoids losing the right article during retrieval. The matcher can still pick the wrong one. We configure no prompt cache. Initial Anthropic runs reported zero cached input tokens. Later [API comparisons](EVALUATION.md#distinct-model-api-comparison) recorded provider cache reads.

The larger sizes below are planning scenarios. Test candidate recall, final accuracy, latency and cost on reviewed cases before changing the workflow.

| KB size | Candidate selection | Trade-off to check |
|---|---|---|
| 27 articles today | Send all descriptions and budget for uncached input. | Measure input tokens and errors between similar articles. |
| Around 150 articles | Compare the full prompt with a shortlist based on titles, categories and exact error strings. | Count correct articles excluded by the shortlist. |
| 270 articles (10×) | Try BM25 keyword ranking with category hints and pass the top 10–20 descriptions to the matcher. | Check whether exact codes help when tickets use different wording. |
| 2,700 articles (100×) | Combine keyword and vector retrieval, then rerank the candidates. | Test near misses such as expired credentials versus missing permissions. |

Keep candidate selection upstream of matching. Preserve the evidence checks, judge policy and verbatim rendering when comparing retrieval methods.

## What if requirements change?

| Question | Current design | Next check or change |
|---|---|---|
| Why a fixed workflow? | Each ticket arrives as text. Enabled stages run in order and can stop once they reach a decision. | If diagnosis needs live logs, add a bounded lookup for the relevant child run. |
| Can rules overfit? | Yes. In decide mode the [24 Tier 1 rules](specs/03-rules.md) require at least one hit, all hits pointing to the same article and no blocking reasons. Several rules may agree. Conflicts pass to the next enabled tier or defer. | Audit decisions on fresh cases and recheck article versions when the KB changes. |
| Why verify quotes and use a judge? | Code checks evidence against the ticket. The judge assesses a candidate without seeing the matcher’s reasoning. | Compare corrections, regressions and cost using [paired replay](EVALUATION.md#what-the-judge-changed). |
| Why copy resolution steps? | The reviewed article supplies the instructions. Rewriting can introduce unsafe commands or permissions. | Validate ticket-specific values before inserting them into reviewed templates. |
| Can we trust the threshold? | The development set contains only three wrapper cases and four abstentions. Its accuracy can overstate performance on new tickets. | Review Set 2, freeze the selected configuration and score the independent holdout once. |
| What if the error is a wrapper? | For a selected article, [rendering](../src/lib/render.ts) chooses `needs_child_error` when the parsed `ticket.flags.wrapperOnly` flag is set or the article is child-diagnostic (KB-009, KB-016). R12 identifies a named compute failure. KB-010 renders as `matched` with an operational note. | For multiple independent faults, review how to present separate remedies before changing the single-answer policy. |
| What changes at 1,000 tickets a day? | The CLI produces proposals for people to act on. | Queue requests, deduplicate by ticket and KB version, and redact sensitive fields before inference. Trial prompt caching and measure cache hits and actual savings before budgeting. |
