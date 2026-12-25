# 06 Render and output

## Render (code)

Builds the `TicketResult` from the trail. No model is used.

- `resolutionSteps` are copied from the chosen article unchanged. No model ever writes a fix.
- `articleTitle` is copied from the article.
- `summary` comes from the matcher when it ran. For rule and classifier decisions it is the article title followed by the first 200 characters of `innermostError`.
- `evidence` is the rule's matched text or the matcher's verified quote. Classifier decisions have none.

## Statuses

| Status | When | `action` |
| --- | --- | --- |
| `matched` | An article was chosen | None |
| `needs_child_error` | The chosen article has the `wrapper-error` tag | "Open the child run and read the real error, then run the resolver on that error." |
| `no_known_article` | Matcher and judge found no fit | "Escalate to an engineer; candidate for a new knowledge base article." |
| `failed` | The ticket could not be processed | Names the cause, for example a missing API key |

- `needs_child_error` still carries the article and its steps. The article's own guidance is to find the child error, so the honest output is the article plus a note that the diagnosis is incomplete.
- The `wrapper-error` tag is on KB-009, KB-010 and KB-016 in the current snapshot. Using the tag means a new wrapper article needs no code change.

## Output file

Written to `out/results.json`, or the path given with `--out`.

```json
{
  "run": {
    "startedAt": "2026-12-25T10:00:00Z",
    "ticketsFile": "data/tickets.json",
    "kbSource": "endpoint",
    "kbArticleCount": 27,
    "models": { "classifier": "openai/gpt-6-luna", "matcher": "...", "judge": "..." }
  },
  "summary": {
    "total": 34,
    "byStatus": { "matched": 0, "needs_child_error": 0, "no_known_article": 0, "failed": 0 },
    "byDecider": { "rule": 0, "classifier": 0, "matcher": 0, "matcher+judge": 0 },
    "lowConfidence": 0,
    "modelCalls": 0
  },
  "results": []
}
```

- Results are in the same order as the input tickets.
- The file is written once, at the end. A crash mid-run writes nothing partial.

## Terminal summary

One row per ticket, then totals.

| Column | Content |
| --- | --- |
| Ticket | ID |
| Status | As above |
| Article | ID, or a dash |
| Decided by | Tier, with the rule ID for rules |
| Note | `low confidence`, `snapshot KB`, or the failure cause |

Totals: tickets per status, tickets per tier, model calls, duration.

## Audit report

With `--audit`, an extra section lists every ticket where the matcher disagrees with a rule or classifier decision: ticket, deciding tier, its article, and the matcher's answer. The normal results are unchanged.

## Required tests

- A matched result carries the article's steps exactly.
- An article tagged `wrapper-error` yields `needs_child_error`.
- Result order equals input order under concurrency.
- Summary counts equal the counts in `results`.
