# 02 Load and parse

## Load

### Tickets

- Read the file path given on the command line.
- The file must be a JSON array. If it is missing or not valid JSON, stop with a message and exit code 2.
- Validate each element against `RawTicket` on its own. An invalid element produces a `failed` result and the batch continues.
- Duplicate ticket IDs are processed once each and reported in the summary.

### Articles

- Fetch from `KB_URL` with a 10 second timeout and two retries.
- If `KB_URL` is unset, the fetch fails, or the response fails validation, use `data/kb-articles.json` and set `kbFromSnapshot` on every result.
- `--offline-kb` skips the fetch.
- If the snapshot also fails validation, stop with exit code 2.
- Articles are validated as a whole: a malformed knowledge base is not partly usable.

## Parse

Provisional: the field labels and wrapper format below come from the project overview. They must be confirmed against the sample tickets, and the parser's fixtures must be real ticket texts.

### Fields

- Job name, environment, start, end, duration and category are read from labelled lines in `ticket_info`.
- Every field is optional. A missing or unreadable field becomes null; it is never an error.
- The category line is kept as a weak hint. Most values are a default best guess.

### Innermost error

The key step. Ticket errors begin with a chain of prefixes of the form "Operation on target X failed:" that say where the pipeline was, not what went wrong.

- Collect each X into `targetChain`, outermost first.
- `innermostError` is the text after the last prefix, trimmed.
- If nothing follows the last prefix, `innermostError` is empty and `flags.emptyError` is true.
- If there is no prefix at all, `innermostError` is the whole error text.

### Flags

- `emptyError`: as above.
- `truncated`: the message ends mid-token or at a known length limit. The exact test is set once the tickets are available.
- `hasDescription`: the ticket has a free-text description besides the error.

### Rules for the parser

- Parsing must never throw on any string input. Unexpected input yields nulls, an empty chain and the whole text as `innermostError`.
- `rawText` is kept unchanged for the evidence check.
- No model is used.

## Required tests

- A ticket with a full wrapper chain yields the right `targetChain` and `innermostError`.
- A ticket that ends after the last "failed:" sets `emptyError`.
- A ticket with missing start, end, duration, category and job name parses with nulls.
- A ticket with no wrapper prefix keeps the whole error as `innermostError`.
- An empty string and a string of random text do not throw.
- Knowledge base fetch failure falls back to the snapshot and sets `kbFromSnapshot`.
- One invalid ticket in a file of three yields one `failed` result and two normal ones.
