# Appendix: why the rules are what they are

The exact rule table is in [specs/03](specs/03-rules.md). This appendix keeps the reasoning behind it: what each rule's signals are, why some articles have no rule, and the tickets that shaped the hard decisions. It is background for discussion, not a specification. Where the two differ, the specification wins.

The counts below refer to the 34 reviewed tickets in [eval/golden.json](../eval/golden.json) and the 50 [reviewed Set 2 tickets](../eval/golden-set2.json).

## What the two signals are, rule by rule

| Rule | Signals | Why the second one is needed |
| --- | --- | --- |
| R01 | Error 40197, inner code 1104 or 8645 | 40197 is a generic service error. Only these two inner codes mean a resource limit, which is what KB-003 covers |
| R02 | Error 2812 in either SQL or SqlClient format, a generated data mart dimension full-load procedure | KB-007 is about the generated full-load procedure, not any missing procedure. A custom procedure with `full_load` in its name does not count |
| R03 | Error 229, EXECUTE denied on `udp_InsertWatermark` in schema `adm` | KB-008 is about the admin watermark procedure. A denial on another `adm` object is a different case |
| R04 | `DB2` or `IBM`, and either `SQL1109N` or "database manager failed to load ... DLL" | Either the code or the sentence identifies the failure; the vendor name confirms the driver |
| R05 | Folder exists under `.staging.`, in the `create_table` step | KB-001 is a leftover staging folder hit by CREATE TABLE. A folder collision elsewhere is a different problem |
| R06 | Flight SQL connector, Deadline Exceeded | A deadline error from another connector is not this source timeout |
| R07 | Endpoint invocation with 502 BadGateway, in a source fetch and not in a Central upload | A 502 also comes back from Central's announce call, which is KB-017. The error text is the same; only the place differs |
| R08 | 7200 second source timeout, during a full upload to Central | KB-018 is the Central full upload. The same timeout on an incremental upload or another copy has another cause |
| R09 | Date format error, in the `create_table` step | KB-011 is the staging view's strict date parse |
| R10 | The whole error is this one sentence, and there is no step chain | KB-025 applies only when there is no activity-level error at all |
| R11 | A positive NULL count for a key column during Central validation, including `Reject invalid rows` | KB-012 is about NULL keys in Central upload validation. A NULL count on a non-key column, or a count of zero, does not count |
| R12 | Transform job terminated, "see run output" | Both phrases together identify the wrapper message KB-010 describes |
| R13 | Pointer to the child run, optionally with its UUID, from the `Fail - Central MW ... Load` step | KB-016 is this deliberate fail-at-the-end activity |
| R14 | Pure wrapper, innermost step `Switch` or a named Switch, inside a `ForEach` | See below |
| R15 | Data mart constraint, data mart table, a single hash as the duplicate | KB-005 is a duplicate hash key. A readable or multi-part key is a different case |
| R16 | No error text, about seven days long, a full-load raw copy | See below |
| R17 | "Cannot connect to SQL Database", with one of KB-014's two inner messages, on the target side | A bare "cannot connect" is not enough. The inner message identifies a short outage, and the step shows it is the target database, not a source |
| R18 | A network-related or instance-specific error with an explicit source marker or a source-specific failing step | KB-015 is the terminal's on-premises source being unreachable. The same driver message against the target database is a different case |
| R19 | "A severe error occurred", SQL error number 0, and no other error number or inner code | KB-004 is the generic dropped connection with no inner code. A severe error next to a real error code belongs to that code |
| R20 | Sink side, error 2627, a staging primary key and two readable key components in a lake-to-staging or lake-to-DWH copy | Three primary-key cases look alike: KB-005 (hash key in `dm`), KB-006 (this one), and the `adm.Watermark` case with no article |
| R21 | A timeout or "service is unavailable", in one of the two Central landing steps | "Activity timed out" alone could come from any activity; the two step names are the ones KB-017 lists |
| R22 | Out-of-memory exception, Oracle driver, on the source side of a full copy | An out-of-memory error elsewhere, such as the transform cluster or the sink, is a different case |
| R23 | Column not found in any table under `Update ODS table` or `Apply changes to ODS` | KB-021 is the ODS insert after a source schema change |
| R24 | "conflicting put-operation from commit", a reference conflict | The commit phrase is specific; the exception name confirms the catalog |

## Rules with no error text condition

Two rules cover failures whose signal is the absence of an error message.

- **R14 (KB-009).** The message is only the wrapper sentence, twice: `Activity failed because an inner activity failed; Inner activity name: Switch, Error: Activity failed because an inner activity failed`. The parser removes wrappers, records `Switch` as the last step and sets `wrapperOnly`. Nothing remains in `innermostError`, so the rule tests those parsed fields. INC-16328 has the same wrapper form around a real connection error; there `wrapperOnly` is false and the rule does not fire.
- **R16 (KB-024).** The message stops after the last step name. The signal is the combination: no error, a duration at the activity's seven-day limit (604800 seconds, with a margin of about 2.4 hours each side), the raw copy step, and a full load.

## R17 and R18: the two connection articles

- **R17 (KB-014).** Both inner messages are quoted in KB-014's symptoms. INC-16328 carries the second one, so the match is exact and it cannot be KB-015, whose error is a different driver message.
- **R18 (KB-015).** The expression accepts all three wordings:

| Text | Matches |
| --- | --- |
| `A network-related or instance-specific error occurred` | Yes |
| `A network-related error occurred` | Yes |
| `instance-specific error occurred` | Yes |
| `A severe error occurred on the current command` | No |

Set 2 exercises three source failures. INC-88374 has an explicit source marker. INC-52132 fails at `Lookup last change on source` and INC-94959 at `Read source schema`. When the source marker is absent, only the [last operation](specs/03-rules.md#rule-table) can establish source context. For example, a fetch pipeline may fail while logging to the target database at `Log Pipeline Start`. A fetch ancestor alone would wrongly send that case to KB-015. A sink marker always blocks R18.

If R17 and R18 both fire on one ticket, they name different articles, so neither decides and the ticket goes on with both as hints.

## R18 and INC-84115: why an offline runtime is not KB-015

INC-84115 is the near-miss for KB-015, and the expected result is `no_match`.

What the ticket says:

- Error: `UserErrorSelfHostedIntegrationRuntimeOffline`, "The self-hosted integration runtime '<IR_NAME>' is offline. Make sure the integration runtime is online and registered."
- Step: `Copy data to Raw layer`, in the full fetch of raw source data, on TEST.
- Duration: 41 seconds. It failed before any data moved.
- Category: `Integration runtime > Unavailable (rule: ir_offline)`.

Why KB-015 is close:

- It is the only article whose steps tell the engineer to check the runtime: its first step is "Confirm the self-hosted integration runtime is online."
- The failing step is a fetch from the source, as in KB-015.

Why it is not a match:

| | KB-015 | INC-84115 |
| --- | --- | --- |
| Error text | "A network-related or instance-specific error occurred" | "The self-hosted integration runtime is offline" |
| What is down | The network path from the runtime to the terminal: VPN, firewall, source restart | The runtime itself, on our side |
| Who fixes it | The terminal's IT; "not fixable from our side" | Us: start or re-register the runtime |
| Ticket category | Would be a `Source system` area | `Integration runtime > Unavailable` |

In KB-015 the runtime check is a precondition, not the subject. An engineer following KB-015 for this ticket would pass step 1 with the answer and then be sent to test the source host and contact the terminal's IT, for a problem on our own machine. One useful step and two misleading ones is a wrong resolution.

How the design handles it:

- **R18 does not fire**, for two independent reasons: the error text does not match, and the category veto blocks it. The veto matters for a ticket that has both an offline-runtime category and a network-related error in its text.
- **The matcher** should answer `none` and list KB-015 as its closest candidate.
- **The judge** should reject KB-015 on root cause.
- **The result** is `no_match` with KB-015 as the nearest article and the reason it was rejected; see [06](specs/06-render-and-output.md).

This is a judgment call, not a certainty. A reviewer could argue for KB-015 because of its first step. The ticket system giving this failure its own category, with no article in that category, supports `no_match` and makes it a candidate for a new article.

The other two articles that mention the runtime are further away: KB-020 (a driver fails to load, `SQL1109N`) and KB-019 (out-of-memory on a long Oracle copy).

## R07 and R11: two fixes found by the second ticket set

The second ticket set was written without sight of these rules. Running the rules on it gave one wrong decision and exposed one latent weakness. Both are fixed here.

| Rule | Ticket | What happened | Fix |
| --- | --- | --- | --- |
| R07 (KB-022) | INC-37025 | A 502 Bad Gateway from Central's announce call (`Send file and Announce`), which is KB-017. R07 fired on the 502 text alone and decided KB-022 | R07 now needs a `fetch` or `reference` step, and no Central, announce, landing or upload step |
| R11 (KB-012) | INC-88871 | The message says "Found 0x NULL values" and then reports invalid values, which is KB-013. R11's expression accepted a count of zero; it did not fire only because the step names differed | The count must be one or more |

The first R07 fix left INC-37025 undecided. R21 now recognizes its `POST announcement` step directly below `Send file and Announce` during a Central MW load. This selects KB-017 without accepting outages on unrelated children. INC-88871 still defers.

These two tickets drove a rule change, so they no longer count as independent tests of R07 and R11.

## R21 and INC-65642: what the match does and does not say

INC-65642's whole error is `Activity timed out`, in the step `Wait for non-empty file` of an upload to Central. KB-017's symptoms name exactly this: the upload fails in "Wait for non-empty file" when "the wait activity times out". So the article is the right one.

What the ticket cannot tell is the root cause. KB-017's own third step says: if the wait timed out but the Central service is up, check that the export file was written, because an empty export points to a source-side problem. So there are two possible causes behind the same ticket:

| Cause | How to tell | Covered by |
| --- | --- | --- |
| Central landing service down or slow | Central's status channel shows an incident | KB-017, steps 1 and 2 |
| The export file was empty or never written | The service is up and the file is missing or empty | KB-017, step 3, which redirects to the source side |

Nothing in the ticket text separates the two, so no rule or model can. The result therefore matches KB-017 and carries a note that step 3 decides between the causes. The rule is kept narrow so that "Activity timed out" in any other step never matches.

The rule follows KB-017's symptoms: the failing step is `Send file and Announce` or `Wait for non-empty file`, and the error is a timeout ("Activity timed out", or "times out") or the announce call's "The service is unavailable". Either error counts in either step. The immediate `POST announcement` child also counts for the announce step.

## Development tickets no rule decides

| Ticket | Expected | Why |
| --- | --- | --- |
| INC-21889 | No match | Storage permission error; no article |
| INC-84115 | No match | Integration runtime offline; no article |
| INC-18108 | No match | Key vault secret expired; no article |
| INC-85642 | No match | Duplicate key in `adm.Watermark`; excluded from R15 and R20 on purpose |
| INC-61993 | KB-026 | A user report in free text; see "KB-026: not a rule" below |

Tier 1 defers the four development and eight Set 2 `no_match` cases. They reach the models only when later tiers are enabled.

## Not rules, on purpose

- `2627` alone: it appears in three different cases.
- "Cannot connect" alone, without one of KB-014's inner messages.
- `inner activity failed` alone: it appears in INC-16328, which is KB-014.
- "Activity timed out" alone, without the Central upload step.

## Articles with no rule

Three of the 27 articles have no rule. Their tickets go to the models.

| Article | Title, shortened | Sample tickets | Why no rule |
| --- | --- | --- | --- |
| KB-013 | Central upload: value not in the allowed list | INC-44368, INC-41195, INC-75732, INC-88871 | Code-list validation varies across entities and may include a zero NULL count |
| KB-026 | Yard volume lower than the terminal reports | INC-61993, INC-16261 | Free-text reports are too weak for a deterministic rule, see below |
| KB-027 | Aggregated move counts are NULL | INC-47216, INC-49314, INC-47532 | A description or view fragment does not reliably distinguish missing source data from missing aggregation |

### KB-026: not a rule

A rule for KB-026 was tried and removed. It matched "yard occupancy" or "yard volume", "TEU" and a data quality category in the ticket's title and description, and it did fire on INC-61993. It is too weak to decide on its own:

- **It matches words, not meaning.** KB-026 is about yard volume that is *lower* in the data warehouse than the terminal reports, across all blocks, with no pattern by block or container size. A word match cannot test the direction or the "no pattern" part. A report that the volume is too high, or wrong in one block only, would use the same words and be a different problem.
- **The text is written by a person.** There is no fixed wording. "Yard occupancy", "yard inventory", "containers in the yard", "TEU count" all describe the same thing. Two reports cannot cover every phrasing.
- **A wrong match is costly here.** The fix is a full reload of the yard position entity.

This is a judgment about what a description means, which is what the later tiers are for:

- **Decision model (tier 2).** It can be asked directly. In the per-article form, the question for KB-026 is a yes/no: "Does the report say the yard volume or occupancy (TEU) in the data warehouse is lower than the terminal's own figures, across yard blocks?" A report with the volume too high should score low.
- **Matcher (tier 3).** It reads the description against KB-026's symptoms and must quote the evidence, for example "about 5000 TEUs are missing in the data warehouse".

Tests for the evaluation, not for the rule engine:

- INC-61993 is matched to KB-026 by a model.
- A synthetic report with the volume *higher* than the terminal's, or wrong in a single yard block, is not matched to KB-026.

## What the regression results mean

| Reviewed set | Tier 1 decisions | Known causes deferred | Unknown causes deferred |
|---|---:|---:|---:|
| Development (34) | 29 | 1 | 4 |
| Set 2 (50) | 34 | 8 | 8 |

Before the source-side and operation-name changes, Tier 1 decided 25 of the 50 Set 2 tickets. R18 added one decision and eight other variants added the remaining eight. The [offline replay](../tests/rules-reviewed.test.ts) verifies the article and status of each decision and the identity of every deferred case.

Both sets shaped the rules. These counts measure regression behavior. Use rules-off comparisons to study the matcher and reserve the independent holdout for the final frozen evaluation.

### Known cost of the stricter rules

Step names such as `create_table` and `Upload entity to Central` come from the sample tickets. A new ticket whose pipeline names its steps differently will not match and will go to the models. That is the intended trade.

