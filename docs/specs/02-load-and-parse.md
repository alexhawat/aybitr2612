# 02 Load and parse

Target behavior for the loader and parser. [01](01-data-contracts.md) defines the records. The [KB loader](../../src/lib/kb.ts) is implemented. The [parser](../../src/lib/parse.ts) handles both file and pasted tickets.

## Load

### Tickets

With `resolve -- -`, the [stdin adapter](../../src/lib/pasted-ticket.ts) converts one multiline ticket or a quoted JSON string to `ticket_info` at position 1. Strip one terminal line ending from plain text. Decode standard JSON first. If decoding fails, allow copied Markdown escapes before `:`, `_`, `<` and `>` inside the quoted string. Reject blank input, invalid quoted strings, JSON arrays or objects and multiple ticket headers before inference. ID resolution follows the same rules as file input.

Read a CLI file path as a JSON array. An unreadable file, invalid JSON or a non-array root ends the run with exit code 2. An empty array yields zero results.

Validate each element separately. Keep the **one-based input position** through processing and emit one result per position in input order. An invalid element, including a blank `ticket_info`, gets a `failed` result with ID `ticket-<position>`. Skip processing that element and continue.

Resolve IDs on valid elements in this order.

1. The token in a first line matching `^Ticket\s+(\S+)$` after trimming the line.
2. The trimmed optional raw `id`.
3. `ticket-<position>`.

Process every occurrence of a repeated ID, including collisions with fallback IDs. Report each repeated ID and **all** its positions in [summary.duplicateIds](06-render-and-output.md) in first-seen order. [Evaluation](08-evaluation.md) requires unique IDs for joining labels.

### Knowledge base

Load one complete article set for the batch. Validate each source as a unit against [01](01-data-contracts.md).

1. With `--offline-kb` or no configured `KB_URL`, go straight to the snapshot.
2. Otherwise send an unauthenticated GET to `KB_URL`. Apply the [request limits and retry policy](07-cli-and-config.md#request-limits-and-data-handling). Use a valid 2xx JSON response as `source: "endpoint"`.
3. On exhausted retries, other unsuccessful responses, malformed JSON or invalid articles, load [the snapshot](../../data/kb-articles.json) as `source: "snapshot"`. If the required snapshot is unreadable or invalid, stop with exit code 2.

Set `flags.kbFromSnapshot` on every result, including failures, according to the source actually used. Do not mix articles across sources. Offline KB selection affects only article fetching.

### Local article server

[Start the test server](../../README.md#test-a-new-kb-article-locally) on `127.0.0.1` with the validated snapshot. Keep additions in memory until restart. The server ignores `KB_URL`. Both operations use `/api/v1/articles` without authentication.

- GET returns the full array in insertion order. Each inference batch sees a fixed set. An addition becomes visible on the next fetch.
- POST accepts one complete [Article](01-data-contracts.md#inputs) with a caller-supplied ID. Return 201 with the stored article. Reject malformed JSON (400), duplicate IDs (409), bodies over 64 KiB (413), media types other than JSON (415) and invalid articles (422) without changing the set.

## Parse

Parsing is deterministic and uses no model. It must return a record for any string, even an empty string passed directly to the parser. Keep `rawText` identical to `ticket_info`. On a working copy convert CRLF and lone CR to LF. Preserve placeholders such as `<HASH>` literally.

### Blocks and headers

Recognize `Message:` and `Description:` on their own trimmed lines, case-sensitively. The first `Description:` ends the message and starts the description through end of input. Its presence sets `hasDescription` even if the body is empty. The first `Message:` before it starts the message. Trim block boundaries, keeping interior line breaks.

Read headers only before either block. A structured ticket has a ticket header, a recognized labelled header, a run URL or a block marker. For a structured ticket without `Message:`, use an empty message. For unstructured text without any such marker, use the whole trimmed string as the message with null header fields and the resolved ID from the raw object or position.

| Part | Present in [34 samples](../../data/tickets.json) | Extraction |
| --- | ---: | --- |
| `Ticket <id>`, title, run URL | 34 | The title is the line immediately after the ID line, or the first nonblank line if the ID line is missing. A blank, URL, label or marker in that slot yields null. Ignore the URL. |
| `Job name`, `Type`, `Environment`, `Status` | 34 | Read job name and environment. Type and status are recognized but unused. |
| `Start`, `End`, `Duration` | 29 | Validate local calendar times in `YYYY-MM-DD HH:mm:ss` and preserve them without assigning a timezone. Use the supplied nonnegative integer seconds, with no inference from the times. |
| `Category` | 10 | Seven defaults and three informative categories. Extract as below. |
| `Message:` | 33 | Strip only leading wrappers as below. |
| `Description:` | 2 | Keep free text separately, including any label-like lines in it. |

For a labelled header, take the first exact `Label:` at the start of a trimmed line and trim the value. Missing, empty or unreadable optional values become null.

### Category

Keep the full value in `category`. For `Area > Kind (rule: name)`, extract `categoryArea` before ` > ` and `categoryRule` from the suffix, dropping a trailing `, best guess`. A bare area such as `Data quality` stays whole with a null rule. Set `defaultCategory` when the category is missing, the area is `Other` or the rule is `default`.

[Rules](03-rules.md) may use an informative area as a veto. For default categories the [classifier](04-classifier.md) receives null and the [matcher](05-matcher-verify-judge.md) retains the category with the default flag.

### Innermost error

Remove a trailing `Please see attachment for flow details.` and trim again. Repeatedly remove either prefix from the start of the remaining message, appending capture group 1 to `targetChain` in outermost-first order. Stop at the first nonmatch, leaving any later quoted wrapper untouched.

| Form | Pattern |
| --- | --- |
| Operation | `^Operation on target (.+?) failed:\s*` |
| Inner activity | `^Activity failed because an inner activity failed; Inner activity name: (.+?), Error:\s*` |

- Trim the remainder. If it equals `Activity failed because an inner activity failed`, set `wrapperOnly` true and `innermostError` to the empty string. Otherwise set `wrapperOnly` false and keep the remainder as `innermostError`.
- Set `emptyError` exactly when `innermostError` is empty. A chain ending at `failed:` can therefore have `emptyError` true and `wrapperOnly` false.
- Set `truncated` if the cleaned message before wrapper removal contains `'Type=` and does not end in a single quote. This heuristic alone cannot decide a match.

## Required tests

Use local fixtures and stubbed HTTP responses.

- Reject bad files and non-array roots. Test an empty array, invalid middle element, blank ticket, both ID sources, a missing ID line with a title, repeated IDs and a fallback collision. Verify order and duplicate positions.
- Verify valid live data, timeout and retry count, a successful retry, malformed or invalid live data, invalid required snapshot, and zero GETs for offline or unset URL. Check snapshot flags on successes and failures.
- Parse all 34 samples with the correct IDs. Check seven steps and the `FUNCTION ERROR` leaf on INC-29772, a bare platform message on INC-64810, and the separated description on INC-41544.
- Check INC-52445 (601605 seconds, empty tail, no pure wrapper), INC-76510 (pure wrapper ending in `Switch`) and INC-16328 (inner step `Truncate Staging Table` with a SQL error).
- Check INC-61993 (description only, null job and timings, bare category), INC-84115 (`Integration runtime`, `ir_offline`), INC-19494 (default rule and attachment suffix), and a missing category.
- Flag INC-57931 and INC-21265 as truncated. Keep a closed exception followed by blank lines and a description unflagged. Repeat with CRLF and verify unchanged `rawText`.
- Test empty and bare text directly, malformed timestamps, negative durations, a quoted wrapper inside an error and labels inside a description. In a SQL exception, the inline fragment `Error Message:` must not start a new message block.
