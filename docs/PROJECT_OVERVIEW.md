# What the resolver should do

An engineer receives a failed pipeline ticket. The resolver should identify the failure, point to a relevant article and show the steps the engineer can take. If the knowledge base has no answer, the result should explain the gap. A processing failure must remain distinguishable from a successful search that found no answer.

The examples below come from the [reviewed labels](../eval/golden.md). They describe expected behaviour. See the [build plan](BUILD_PLAN.md) for implementation status.

## Same database error, different fixes

Three tickets report a duplicate key. The target object and key shape determine whether a known fix applies.

| Ticket | Decisive detail | Expected response |
| --- | --- | --- |
| INC-92657 | The data mart fact table rejects a single hash. | KB-005. Find which source rows produced the same hash. |
| INC-57931 | A lake-to-warehouse staging copy rejects a terminal and a readable business key. | KB-006. Check for multiple versions in one extract. |
| INC-85642 | The duplicated key is a pipeline and timestamp in `adm.Watermark`. | `no_match`. Neither duplicate-key article addresses logging a pipeline start. |

## How much does a wrapper tell us?

In INC-16328 the loop reports a failed child, but the message continues with a SQL routing timeout. The engineer can use KB-014. INC-76510 stops at a repeated inner-activity failure. KB-009 tells the engineer how to find the missing error, so the status is `needs_child_error`.

INC-38140 names the failed Central middleware run and says the data mart still ran. KB-016 explains that deliberate parent failure and identifies what to rerun, but its first step is to open the child run and get the actual error. The status is `needs_child_error`, as for KB-009. It was reviewed as `matched` on 2026-12-26 and changed on 2026-12-27 ([decision D11](DECISIONS.md)).

## No error text

INC-52445 reaches a raw full-copy step and stops after 601,605 seconds. The empty error plus the nearly seven-day duration support KB-024. INC-61993 has no message at all. The description reports a warehouse undercount across yard blocks, which points to KB-026. A parser that discarded the description would lose the decisive evidence.

See the [architecture](ARCHITECTURE.md) for how the workflow handles these cases and the [specifications](specs/README.md) for test requirements.
