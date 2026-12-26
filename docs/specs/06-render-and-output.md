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
| `needs_child_error` | An article was chosen and the ticket is a pure wrapper (see below) | "Open the child run and read the real error, then run the resolver on that error." |
| `no_match` | Matcher and judge found no fit | "Escalate to an engineer; candidate for a new knowledge base article." |
| `failed` | The ticket could not be processed | Names the cause, for example a missing API key |

- Status names follow `eval/golden.json`. `failed` is the one addition, for tickets that could not be processed.
- `needs_child_error` is decided by the ticket: an article was matched and `flags.wrapperOnly` is true, meaning the message is nothing but "an inner activity failed". The result still carries the article and its steps, plus a note that the diagnosis is incomplete until the child run is read.
- In the golden set that is the three KB-009 tickets (INC-76510, INC-39260, INC-92238).
- KB-016 (INC-38140) and KB-010 (INC-26226) are `matched`. Their tickets carry a real message that names what failed and what to open next. Each result gets a note taken from the article: open the child pipeline run, or read the job run output.
- A pure wrapper ticket that matches no article is `no_match`, with the same note.
- A KB-017 match on a "Wait for non-empty file" timeout carries a note that the article's third step decides between a Central outage and an empty export; see [03](03-rules.md).

## The nearest article on a `no_match`

A `no_match` result still helps the engineer when it names the closest article and why it does not apply. `nearest` is filled from the first candidate the judge rejected, with the judge's reason.

Example, INC-84115:

```json
{
  "ticketId": "INC-84115",
  "status": "no_match",
  "summary": "The self-hosted integration runtime is offline.",
  "nearest": {
    "articleId": "KB-015",
    "articleTitle": "Cannot reach the on-premises source database (network-related error)",
    "rejectedBecause": "KB-015 is a lost network path from the runtime to the terminal. Here the runtime itself is offline, which is fixable on our side."
  },
  "action": "Escalate to an engineer; candidate for a new knowledge base article."
}
```

The nearest article's resolution steps are not copied into the result, so a rejected article is never presented as the fix.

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
    "byStatus": { "matched": 0, "needs_child_error": 0, "no_match": 0, "failed": 0 },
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
- A matched ticket with `wrapperOnly` yields `needs_child_error` (the KB-009 tickets); INC-38140 (KB-016) and INC-26226 (KB-010) yield `matched`.
- Result order equals input order under concurrency.
- Summary counts equal the counts in `results`.
- A `no_match` result with a rejected candidate carries `nearest` and no resolution steps.
