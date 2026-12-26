# 02 Load and parse

Checked against the 34 tickets in `data/tickets.json`.

## Load

### Tickets

- Read the file path given on the command line.
- The file must be a JSON array of objects with a `ticket_info` string. If the file is missing or not valid JSON, stop with a message and exit code 2.
- Validate each element on its own. An invalid element produces a `failed` result and the batch continues.
- Duplicate ticket IDs are processed once each and reported in the summary.

### Articles

- Fetch from `KB_URL` with a 10 second timeout and two retries. The endpoint returns all articles as a JSON array, with no authentication.
- If the fetch fails or the response fails validation, use `data/kb-articles.json` and set `kbFromSnapshot` on every result.
- `--offline-kb` skips the fetch.
- If the snapshot also fails validation, stop with exit code 2.
- Articles are validated as a whole: a malformed knowledge base is not partly usable.

## Ticket format

A ticket is one text block. Example, shortened:

```
Ticket INC-29772
PROD - Daily Load

https://pipeline.com/runs/RUN-2139

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-04 19:30:01
End: 2026-10-04 22:03:32
Duration: 9211
Message:
Operation on target Raw Vault Load Frequent failed: Operation on target create_table failed: FUNCTION ERROR: Input text cannot be formatted to date ...
```

What varies across the 34 tickets:

| Part | Present in | Notes |
| --- | --- | --- |
| `Ticket <id>` first line | 34 | The only place the ID appears |
| Title, second line | 34 | For example `PROD - Daily Load` |
| Run link | 34 | |
| `Job name`, `Type`, `Environment`, `Status` | 34 | `Job name` can be empty |
| `Start`, `End`, `Duration` | 29 | `Duration` is in seconds |
| `Category` | 10 | Seven are the default `Other > Other (rule: default, best guess)`; three are informative |
| `Message:` | 33 | One ticket has no message at all |
| `Description:` | 2 | Free text; after the message, or in place of it |

Values such as `<ENTITY>`, `<HASH>` and `<SQL_SERVER>` are anonymisation placeholders. They are treated as literal text.

## Parse

### Header fields

- `id`: from the first line, `Ticket <id>`. If absent, use an `id` field on the raw object if there is one, else `ticket-<n>` by position.
- `title`: the second line.
- Labelled lines are read by label. Every field is optional; a missing, empty or unreadable value becomes null and is never an error.
- `category` is kept as written and split into parts; see below.

### Category

The category line is written by the ticket system's own categoriser. Its shape is `<Area> > <Kind> (rule: <name>)`, or a bare area.

| Value in the samples | Tickets | Informative |
| --- | --- | --- |
| `Other > Other (rule: default, best guess)` | 7 | No |
| `Source system > Unavailable (rule: source_unavailable)` | INC-66838 | Yes |
| `Integration runtime > Unavailable (rule: ir_offline)` | INC-84115 | Yes |
| `Data quality` | INC-61993 | Yes |

Parsed into:

- `categoryArea`: the text before ` > `, or the whole value when there is no ` > `.
- `categoryRule`: the name in `(rule: ...)`, without any trailing `, best guess`.
- `flags.defaultCategory`: true when the line is absent, or the rule is `default`, or the area is `Other`.

How it is used:

- **Rules:** as a veto on rules that declare category areas, never as one of a rule's two signals; see [03](03-rules.md).
- **Classifier and matcher:** passed in as part of the ticket, with a note when it is the default.

### Message and description

- `description` is the text after a `Description:` line, to the end.
- The message is the text after the `Message:` line, up to the `Description:` line if there is one.
- A ticket with no `Message:` line has an empty message.

### Innermost error

The key step. Messages begin with wrappers that say where the pipeline was, not what went wrong. Two wrapper forms are removed from the start of the message, repeatedly, in any order:

| Form | Regular expression | Added to `targetChain` |
| --- | --- | --- |
| Operation | `^Operation on target (.+?) failed:\s*` | Group 1 |
| Inner activity | `^Activity failed because an inner activity failed; Inner activity name: (.+?), Error: ` | Group 1 |

Both are anchored at the start of what remains, so a wrapper phrase quoted inside a real error is left alone.

Then:

- If what remains is exactly `Activity failed because an inner activity failed`, the ticket is a pure wrapper: `innermostError` is empty and `flags.wrapperOnly` is true.
- Otherwise `innermostError` is what remains, trimmed.
- A trailing `Please see attachment for flow details.` is removed from `innermostError`.

### Flags

| Flag | True when |
| --- | --- |
| `emptyError` | `innermostError` is empty |
| `wrapperOnly` | As above |
| `truncated` | The message contains a structured exception (`'Type=`) and does not end with a single quote. A weak hint only |
| `hasDescription` | The ticket has a `Description:` block |

### Rules for the parser

- Parsing must never throw on any string input. Unexpected input yields nulls, an empty chain and the whole message as `innermostError`.
- `rawText` is kept unchanged for the evidence check.
- No model is used.

## Required tests

Fixtures are real tickets from `data/tickets.json`.

- All 34 tickets parse without error and each yields its ID.
- INC-29772: seven chain entries; `innermostError` starts with `FUNCTION ERROR`.
- INC-52445: message ends after the last wrapper; `emptyError` is true, `wrapperOnly` is false, `durationSeconds` is 601605.
- INC-76510: `wrapperOnly` is true and the last chain entry is `Switch`.
- INC-16328: the inner-activity wrapper is removed; the last chain entry is `Truncate Staging Table` and the connection error remains.
- INC-41544: the description is separated from the message.
- INC-61993: no message, empty job name, no timings; `hasDescription` is true; `categoryArea` is `Data quality`.
- INC-84115: `categoryArea` is `Integration runtime`, `categoryRule` is `ir_offline`, `defaultCategory` is false.
- INC-19494: `categoryRule` is `default` and `defaultCategory` is true. A ticket with no category line also has `defaultCategory` true.
- INC-64810: no wrapper; the whole message is `innermostError`.
- INC-19494: the trailing attachment sentence is removed.
- INC-57931 and INC-21265: `truncated` is true.
- An empty string and a string of random text do not throw.
- Knowledge base fetch failure falls back to the snapshot and sets `kbFromSnapshot`.
- One invalid ticket in a file of three yields one `failed` result and two normal ones.
