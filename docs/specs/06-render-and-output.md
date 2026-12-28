# 06 Render and output

Render is deterministic. Use the primary trail and the KB version loaded for this run. [01](01-data-contracts.md) defines the fields and [05](05-matcher-verify-judge.md) decides the final candidate, decider and confidence for the model path.

## Status and next action

Apply the first matching row. A selection needs the child error when the parsed `flags.wrapperOnly` is set **or** the selected article is child-diagnostic. Rendering and result validation share one helper, [`requiresChildError`](../../src/lib/child-diagnostic.ts), so they cannot disagree.

An article is child-diagnostic when its resolution steps send the engineer to the child run for the real error and then back to the knowledge base, and it offers no fix of its own. The reviewed list is KB-009 and KB-016. KB-010 is not on it: it lists its own fixes per cause. The list is reviewed like a tier 1 rule. A new article renders as `matched` until someone checks it against this criterion and adds its ID to the list, with a test.

| Condition | Status | `action` |
| --- | --- | --- |
| Processing failed, including an inconclusive required judge check with no acceptance | `failed` | Give a specific recovery step, such as retrying the unavailable check |
| Article selected for a pure wrapper, or a child-diagnostic article selected | `needs_child_error` | Open the failed child run and run the resolver on its underlying error |
| Any other article selected | `matched` | Omit except for the notes below |
| Selected tiers exhausted without a decision and tier 3 omitted | `deferred` | Run with tier 3 enabled or request manual review |
| Tier 3 successfully concluded that no article fits | `no_match` | For a pure wrapper, obtain the child error and resubmit. Otherwise escalate for engineering review and possible KB coverage |

For a matched KB-010, copy the first resolution step into `action` to direct the reader to the compute output. KB-016 needs no note: it always carries the child-run action above. For a KB-017 timeout in `Wait for non-empty file`, use the step that checks whether the export was written (step 3 in the snapshot). Omit the note if the corresponding step no longer exists.

## Field provenance

- Both article statuses carry the selected article's ID, title and complete ordered `resolution_steps` array unchanged as `resolutionSteps`. Only these statuses get a fix.
- Rules give the primary rule ID and the raw evidence span defined in [03](03-rules.md). Rule explanations carry named expression matches and guard checks. Classifier decisions report the top probability and omit evidence because the classifier supplies scores only. On the matcher path use the **final selected** verified candidate's original ticket span and reasoning, including when a later candidate wins. Never emit blank evidence.
- For a rule or classifier, use the article title as the summary. When available, append a dash and up to 200 characters from the first nonblank line of the inner error, falling back to the description. Use the matcher's factual summary when its answer stands. If the judge changes it, use the selected title for an acceptance. For a rejection, use “No candidate explained this ticket.”
- Only a `no_match` with an explicit rejection gets `nearest`. Use the first rejected ID in verified order, its KB title and the judge's reason. For example, INC-84115 can cite KB-015 as rejected because the runtime itself was offline. A dropped quote or timed-out check cannot supply a rejection.
- For `deferred`, summarize why the selected tiers stopped. In JSON keep rule hits and classifier hints in the trail only. Set `lowConfidence: false`. A failed final classifier call is a processing failure.
- For `failed`, summarize the failed stage and store a sanitized cause in `error`. Omit `decidedBy` and any selected or nearest article. Preserve completed trail entries, including unsuccessful checks. Use `lowConfidence: false` unless [05](05-matcher-verify-judge.md) sets it. Set `kbFromSnapshot` from the run source on every row.

## Results file

Write one result per input position in order, even for invalid elements or repeated IDs. The run records the effective `judgePolicy` and `tiers` array per [07](07-cli-and-config.md#tier-selection), UTC start time, input path, KB source and size, and provider-qualified model IDs in `run.models` (`null` for disabled or unavailable roles). Count every status, only rows with a decider, and every low-confidence flag. List duplicate IDs in first-seen order with all one-based positions. Use zero counts and empty lists for an empty batch.

Complete example for the input `[{}]` with `--tiers 1 --offline-kb`:

```json
{
  "run": {
    "tiers": [1],
    "judgePolicy": "off",
    "generationId": "f2d205b7-c19e-405a-9767-a5c87dce8f59",
    "startedAt": "2026-12-25T10:00:00Z",
    "ticketsFile": "invalid-row.json",
    "kbSource": "snapshot",
    "kbArticleCount": 27,
    "models": { "classifier": null, "matcher": null, "judge": null }
  },
  "summary": {
    "total": 1,
    "byStatus": { "matched": 0, "needs_child_error": 0, "no_match": 0, "deferred": 0, "failed": 1 },
    "byDecider": { "rule": 0, "classifier": 0, "matcher": 0, "matcher+judge": 0 },
    "lowConfidence": 0,
    "modelCalls": 0,
    "duplicateIds": []
  },
  "results": [{
    "ticketId": "ticket-1",
    "status": "failed",
    "summary": "The input row failed validation.",
    "error": "Missing ticket_info",
    "action": "Supply a nonblank ticket_info string and retry.",
    "flags": { "lowConfidence": false, "kbFromSnapshot": true },
    "trail": {}
  }]
}
```

With `judgePolicy: "off"`, set `run.models.judge` to null. No judge calls, costs or timing entries may appear. For an enabled judge record the configured model even if no ticket reaches it.

Validate the output and measurements together before publication. Reject either destination if it would replace an input. Create missing parent directories. Write both files to owner-only temporary files in the destination directory and close both before publishing either. Remove temporary files on a handled failure.

## Measurements and audit

Append `.metrics.json` to the full output path. Each publication generates a UUID shared by `run.generationId` in the primary and `generationId` in its sidecar. Reject mismatches, including a missing ID on only one side. Check `startedAt` and input path as well. Legacy pairs and in-memory records can omit both IDs.

An exclusive `<out>.publish` directory prevents concurrent writers to the same output. Keep a hard link to any existing primary at `<out>.publish/previous`. If the filesystem cannot create that link, fail before replacing either destination. Rename the primary, then the metrics. A failed second rename restores the old primary or removes the new one on first publication. Report a write failure in either case.

The renames are individually atomic. Readers can observe different generations between them and must retry or reject the pair. A process crash or failed rollback can leave the publication directory in place. After confirming the writer has stopped, compare the primary and backup with the metrics. Restore a matching backup if necessary, or rerun to a fresh destination if no pair matches. Clear the stale lock only after recovery. Systems requiring an atomic switch for readers should publish a generation directory through a single atomic pointer change.

- Record `startedAt`, `ticketsFile`, `elapsedMs` (wall time), `auditMs` and `rows`. Each row has `position`, `ticketId`, `primaryMs`, `calls` and optional `audit`. Each logical call records `purpose` (primary or audit), `stage`, `provider`, `modelId`, `elapsedMs` including retries, `attempts`, `inputTokens` and `outputTokens` summed across attempts. Use null for unknown token totals. Report totals separately by purpose. `summary.modelCalls` counts primary logical calls including repairs and failed calls. Transport retries increase attempts only.
- With `--audit`, compare each rule or classifier decision with an independent matcher answer on the same ticket and KB, without hints, prior answers or judge input. Reuse an existing response only for identical model, prompt, settings and input. Apply the same structure, evidence and repair checks as [05](05-matcher-verify-judge.md). Compare the resulting matcher answer (including `none`) before judging. An article answer that lost its own evidence is an audit error. Record `decidedBy`, `articleId`, `matcherAnswer` and `agrees` in the audit object. Replace the last two fields with `error` if no usable response. Exclude errors from disagreement rates. Tickets already decided through the matcher and failed rows need no comparison.
- Run comparisons after primary processing. Audit never changes the primary results, counters or exit status because of a model error. Keep audit elapsed time and calls separate, counting a reused response only once.

For inference and evaluation, measure primary wall time (`primaryElapsedMs`) from batch load through ordered result assembly, excluding audit and file writes. Measure per-ticket `primaryMs` from worker start to primary result, excluding queue wait. Report elapsed time per executed stage in `stageMs`, including rules. Omit skipped stages. Concurrent stage and ticket times are not additive measures of batch wall time.

For tier 3 record authentication mode, requested effort (`low`), requested model and confirmed model ID (null if unavailable). Include CLI startup time. Subscription calls consume plan allowance. Record their `costUsd` as null unless actual incremental charges are known. Never use API list prices as subscription spend. Keep API and subscription subtotals separate and mark incomplete totals unknown.

Use a versioned rate table supplied by the deployment for each provider and model, recording the effective version in the metrics file. For each billed API attempt use the provider-reported USD cost if available, otherwise calculate input and output tokens × their respective USD rates per million ÷ 1,000,000. Record the pricing source, model, effective date and any distinct cached-token rates. The commands use the dated list prices in [prices.ts](../../src/lib/prices.ts), including cache reads and writes. Leave the cost unknown for a request larger than the listed rates cover, and for decision models, which report no cached or written tokens. Count retries, repairs and judging. Missing usage or required rates makes the affected cost unknown (`null`). Report known subtotals separately. Zero model calls cost $0. Store `costUsd` per logical call, per row and per purpose, separating audit spend. These figures exclude local compute and KB hosting.

For file input show the batch size, rounded elapsed time, KB source and article count once per run. Align columns with spaces sized to the displayed values. Each row gives the input position, ticket ID, readable outcome, article and decider including any rule ID. Use a dash for absent fields. Put low confidence warnings and failure causes directly under the affected row. Keep duplicate positions visible.

Show nonzero outcome and decider counts. Report model calls, extra attempts when present, token usage and cost availability. Omit unused audit sections. For audits separate primary and audit timing, usage, disagreements and errors. For batches with child errors, explain how to retrieve the underlying error. Resolve prints the saved report and metrics paths after publication. Preserve machine-readable statuses, counts, flags and full timing precision in the files.

For standard input replace the table and counts with a single heading containing the ticket ID, outcome and decision source when available. Follow with the selected article ID and title, any next action, Evidence, Reasoning, optional Hints and the numbered Resolution. Wrap prose at word boundaries with hanging indents for bullets and step numbers. Keep timing, KB source, usage and paths in the footer. Display each rule condition and its original excerpt where available. Print the final verified matcher quote and rationale for chat selections. Label the accepted judge verdict separately. For a classifier selection state that only scores were supplied. Without a selection show the summary, optional rejected alternative and next action. Escape terminal controls in displayed values without altering JSON. File-based commands retain the compact display.

For standard input, show **Hints** only for `kind: hint` in the primary trail. Place it after the action and explanation when present, before any resolution. Derive the display from the recorded result without changing JSON, votes, routing or usage.

- Tier 1 lists every rule ID, target ID and all recorded [reasons](03-rules.md#evaluation) in order. Mark missing articles as diagnostic only. If a hit has no reason of its own, explain that another hit blocked the decision.
- Tier 2 lists provider/model, only the [first choice](04-classifier.md), its probability when present and the recorded reason. A skipped or errored classifier supplies no hint.
- Compare each suggestion with the **final** ID for `matched` and `needs_child_error`, including a judge's alternative. Only `none` agrees with `no_match`. For `deferred` and `failed`, state that no final decision exists. Agreement refers to article selection alone.

## Required tests

- Validate the complete example and fixtures for the other four statuses. Assert exact KB steps, no fix on failure or abstention, and correct action for all three special articles.
- Check KB-009 wrappers INC-76510, INC-39260 and INC-92238, the KB-016 parent INC-38140 (`needs_child_error`), the named failure INC-26226 (`matched`), a wrapper with no fit, and INC-16328 with a real leaf error.
- For KB-009 and KB-016, check every selection route (rule, classifier, matcher, matcher with judge) on a ticket that is not a pure wrapper: each gives `needs_child_error` with the action. An article added at run time with similar steps stays `matched`.
- Switch from a rejected first article to a second one and check its title, reasoning and original quote including curly quotes, CRLF and repeated spaces. Cover missing evidence, guard-only rules, description-only summaries, late failures and abstentions with and without a rejection.
- Force out-of-order completion, duplicates, an invalid row and an empty batch. Reconcile all totals and positions. Simulate a write failure with an existing valid output.
- Verify that deferrals count toward total inputs but never toward deciders or failures. Check stage timings under concurrency, cached pricing, missing rates and retry costs.
- Compare audit on and off with fixed primary responses. Check hint isolation, disagreement, missing key, timeout, reuse, retry accounting and unknown token counts.
- Check stdin hint agreement against a judge alternative and final `none`. Cover multiple rule reasons, missing articles, absent probabilities, failure and deferral. Omit the section for a direct decision without hints and for file input.
