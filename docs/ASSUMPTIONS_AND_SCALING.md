# Assumptions, Trade-offs & Scaling Cheat Sheet

One-page reference for the design assumptions behind `aybi-ticket-resolver` and how the architecture evolves when scale or requirements change. Grounded in the current dataset (**27 KB articles = 24.8 KB / ~6.2k tokens**; catalog of ID + title + category = **~620 tokens**; **34 sample tickets** = 26 `matched`, 4 `needs_child_error`, 4 `no_match`). See [DECISIONS.md](DECISIONS.md) for the full decision log.

---

## 1. Why no RAG? What happens at 10x and 100x?

| KB scale | Approximate size | Right strategy | Why |
|---|---|---|---|
| **1x (today)** — 27 articles | ~25 KB / ~6.2k tokens | **Full KB in cached prompt** | 100% recall, zero chunking/embedding drift, near-zero incremental cost with prompt caching. Retrieval here only adds a way to miss the right article. |
| **Crossover** — ~150–300 articles | ~150–300 KB / ~40–65k tokens | **Catalog-first routing + lexical filter** | Still fits in 200k context, but look-alike distractor errors ("lost in the middle") and cache-miss latency start hurting accuracy. |
| **10x** — ~270 articles | ~250 KB / ~62k tokens | **Metadata filter + Catalog routing (~6k tokens) + BM25** | Still **no naive vector RAG**. Narrow to top 10–20 candidate articles by platform/category, catalog pass, and exact error-code lexical match, then feed those full articles into the same matcher. |
| **100x** — ~2,700 articles | ~2.5 MB / ~620k tokens | **Metadata filter → Hybrid retrieval (BM25 + dense) → Reranker → Matcher** | Exceeds practical prompt budgets. Pure vector search blurs look-alike support errors (`401 expired token` vs `403 missing grant`), while BM25 nails exact error codes, stack traces, and tool names. |

**Key architectural property:** The matcher interface (`candidates[]` → quote check → judge) does not change. Retrieval swaps in cleanly upstream as a candidate selector.

---

## 2. Other Core Assumptions & "What If?" Answers

| Question | Current assumption | What if it changes? |
|---|---|---|
| **Why a fixed workflow instead of an autonomous agent?** | Every ticket arrives with its full text and follows one known path (parse → rules → classify → match → verify → judge → render). Fixed Mastra workflows are cheaper, deterministic, and testable step-by-step. | If tickets need live investigation (e.g. fetching child-run logs on `needs_child_error`, checking dbt/Airflow/Snowflake), keep the outer workflow deterministic and attach a bounded tool-calling step **only** on that branch. |
| **Aren't the 16 Tier-1 rules overfit to the 34 samples?** | Hand-written rules carry overfitting risk; mitigated by narrow patterns, guards, single-rule requirement (conflicts fall through to LLM), article-version checks, safety tests, and `--audit`. | Message drift causes a safe fallthrough to Tier 2/3, not a wrong match. At scale, mine human-confirmed production matches into candidate rules and auto-flag rules when their target KB article version changes. |
| **Why a quote verifier + independent Judge instead of one stronger model?** | Selection and verification fail differently. Code-level quote verification cheaply blocks hallucinated evidence; the Judge never sees matcher reasoning (no confirmation bias) and runs only on uncertain tickets. | To reduce correlated blind spots, use a different model family or stricter prompt for the Judge, and bias thresholds toward escalating uncertain cases (a confident wrong fix costs more than an escalation). |
| **Why copy resolution steps verbatim instead of adapting them?** | The KB is the reviewed source of truth; LLM-edited runbooks risk silently inventing wrong SQL, flags, or permissions. | If engineers want ticket-specific values (`pipeline_name`, `table`, `timestamp`), add structured quote-verified slot extraction alongside the verbatim runbook rather than free-generating steps. |
| **How do you trust thresholds on only 34 tickets (4 `no_match`, 4 `needs_child_error`)?** | Accuracy on the tuning set is optimistic by definition; tune on the 34 samples and report on a held-out synthetic set covering all 27 articles plus near-misses. | Launch in shadow / HITL review mode first (`hitl/` workflow), log human overrides as new ground truth, and alert on spikes in `no_match` or judge rejections — those spikes signal missing KB articles. |
| **What about wrapper errors or multi-root-cause tickets?** | Wrapper errors (`needs_child_error`) are driven by article metadata (`Orchestration` category + `wrapper-error` tag: KB-009, KB-016; KB-010 is an open product question). | New wrapper articles require no code changes. For multi-fault tickets, expose all judge-verified candidates above threshold instead of stopping at the first verified match. |
| **What changes for production (1,000+ tickets/day)?** | CLI batch tool; human acts on proposals (no auto-remediation). | Trigger via Jira/Zendesk/Linear webhook → queue keyed by `(ticket_id, kb_version)` for idempotency; Tier 1 handles repeats for $0, prompt caching cuts Tier 3 KB cost ~80–90%; scrub PII/secrets before LLM calls; structured output + quote check + verbatim KB steps limit prompt-injection blast radius. |
