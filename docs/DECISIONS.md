# Decision log

These entries record why the design evolved. The [specifications](specs/README.md) own the current rules and acceptance tests.

## D1. Fixed workflow

A ticket follows a predictable order of checks. Mastra workflows let us test each branch and bound model use. An agent choosing its own tools would introduce extra routing decisions without a clear benefit here.

## D2. Give the matcher the complete catalogue

The 27-article snapshot fits comfortably in a prompt with the current ticket examples. Retrieval can exclude the right article before matching starts. Reconsider retrieval if context limits, measured latency or cost require it.

## D3. Use guarded rules for recognisable failures

Article signatures often describe an error in different words from the driver. Match diagnostic text plus independent context, then check article versions and vetoes. [Spec 03](specs/03-rules.md) defines how several rules can support the same article. A false positive bypasses later checks, so ambiguous cases should continue.

Two synthetic cases changed the rules. INC-37025 exposed a Central announcement returning the same 502 as a source API. INC-88871 showed that a validation message can report zero NULLs before describing invalid codes. Both belong in regression tests. An offline runtime in INC-84115 also illustrates why a useful preliminary check in KB-015 does not establish a network outage.

## D4. Support a single reviewer key

A single OpenAI or Anthropic account can run the chat path. Tier 2 uses native decision probabilities from OpenAI or Jev. [Provider selection](specs/07-cli-and-config.md#tier-2-credentials) keeps decision API charges separate from chat subscriptions and requires explicit opt-in for either classifier. The [OpenAI Decisions trial](EVALUATION.md#separate-openai-decisions-comparison) added five calls after rules without resolving any deferrals.

## D5. Start with one choice

One choice among the article IDs and `none` gives a single ranking. Independent yes/no questions would require a policy for multiple positive answers. [Spec 08](specs/08-evaluation.md) separates experiments from the final measurement.

## D6. Reserve a conclusive no-match for tier 3

A classifier supplies a choice with limited explanation. When an operator disables tier 3, a deferral makes the cost of incomplete coverage visible. A proposed `none` should get a second reading before the engineer is told the KB has no answer.

## D7. Preserve alternatives

A single proposed article leaves no fallback when evidence fails. Ranked candidates let the verifier remove unsupported claims and give the judge a bounded set to check, including plausible alternatives to `none`.

## D8. Ask the judge about a single cause

The default keeps the judge off because [paired replay](EVALUATION.md#distinct-model-api-comparison) found no improvements after rules on development data. Opt in with `--judge auto` for uncertain cases or `--judge always` for all verified lists. The judge must be a different model from the matcher. Checking every eligible answer also reveals whether reviewing confident matches helps. Showing one candidate without the matcher's rationale reduces anchoring. Code controls the order and stops at acceptance. A provider outage gives no evidence against an article, so record it separately from rejection.

## D9. Ground evidence in the input

Whitespace and quotation marks can change in a model response. Compare normalised text and map matches back to the original span for review. A quote establishes that text exists. It cannot prove the proposed cause on its own.

## D10. Copy resolution steps

Generating a tailored fix risks adding actions outside the approved article. Returning the article's steps unchanged makes the proposal auditable.

## D11. Detect a wrapper from ticket evidence or a child-diagnostic article

Several articles share wrapper tags. A result is `needs_child_error` when the ticket is a pure wrapper, or when the selected article is child-diagnostic: its steps send the engineer to the child run for the real error and back to the knowledge base, and it offers no fix of its own. KB-009 and KB-016 qualify. KB-010 does not, because it lists its own fixes per cause, so INC-26226 stays `matched`.

The 2026-12-26 review had changed INC-38140 (KB-016) to `matched` because the message identifies the failed middleware run. On 2026-12-27 the owner reversed that, after the independent run returned `matched` for all four tickets that needed a child error. The reversal and the matching Set 2 change (INC-99832) are recorded in [label amendments](../eval/label-amendments.json); the raw review is unchanged. The list is reviewed like a rule: a new article renders as `matched` until someone adds it. [Worked examples](PROJECT_OVERVIEW.md) explain the distinction.

## D12. Isolate row failures

A malformed row should not lose results for other tickets. Input position preserves ordering even if identifiers are missing or repeated. Batch-level validation still protects against an unusable file or KB.

## D13. Separate development from final reporting

Rules were built against the original examples and revised after seeing Set 2. Neither provides an independent estimate of generalisation. Freeze the workflow before scoring a fresh reviewed holdout. Report the limits of synthetic data alongside the results.

## D14. Keep a person responsible for execution

The assignment calls for a runnable proposal tool. Automatic execution would require approvals, access controls and recovery procedures outside the brief.

## D15. Keep the subscription path outside the resolver

Reviewers run Mastra agents with an API key. An explicit local option lets Claude Code or Codex handle the chat calls inside the same registered workflow. The optional transport lives in `src/local/` and loads only at a local entry point. [Wave 0080 D8](../plans/0080-data-and-freeze-wave-plan.md#decisions) accepts labelled CLI measurements for development comparisons and tuning. Keep each comparison on one transport per provider, record how each role was accessed and require API authentication before the final test. CLI latency and subscription usage cannot establish API performance or spend. The experimental [ChatGPT launcher](SUBSCRIPTION_TESTS.md) explicitly selects a subscription-only model for diagnostics. A missing served ID excludes the result from rankings and frozen selection. See [07](specs/07-cli-and-config.md#environment-and-provider-selection).
