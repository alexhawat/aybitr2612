# 05 Matcher, verify and judge (tier 3)

When tier 3 is enabled, the matcher receives every ticket still open, including all valid tickets in a tier-3-only run. [01](01-data-contracts.md) defines the contracts, [06](06-render-and-output.md) renders the terminal status, and [07](07-cli-and-config.md) sets provider selection, timeouts and retry limits.

## Structured responses

For inference, testing, evaluation, tuning, repairs and audits, use the [shared structured call](../../src/mastra/agents/structured.ts) for every matcher or judge attempt. Fix effort to **low** for both roles. Never retry at another effort. This setting does not apply to the tier 2 decision model.

| Path | Schema setting | Low effort setting |
| --- | --- | --- |
| OpenAI API | Mastra structured output | `providerOptions.openai.reasoningEffort = "low"` |
| Anthropic API | Mastra structured output | `providerOptions.anthropic.effort = "low"` |
| Codex CLI | `--output-schema` | `-c 'model_reasoning_effort="low"'` |
| Claude Code CLI | `--json-schema` | `--effort low` |

The two CLI rows are a local-testing path that sits outside the resolver; see [07](07-cli-and-config.md#environment-and-provider-selection). For [local subscription runs](07-cli-and-config.md#environment-and-provider-selection), pass the prompt through stdin in a temporary directory, disable shell and external tools, request ephemeral sessions and validate the structured reply using the same local schema. Reject explicit model substitutions. For API calls, pass `structuredOutput: { schema, jsonPromptInjection: false, errorStrategy: 'strict' }` explicitly to `Agent.generate`. Request native JSON schema output even when automatic capability detection misses a model. Never fall back to prompt-only JSON, a second formatting model, text extraction or a default answer.

Use [Zod schemas](../../src/lib/schemas.ts) at both boundaries. The provider schema specifies required fields, types and allowed IDs. After a normal completion, parse the structured response with the full local validator before reading any field. Reject unknown keys, missing fields, wrong types and blank required strings without coercion.

| Role | Provider schema | Local validation |
| --- | --- | --- |
| Matcher | `makeMatcherRequestSchema(ids)` | `makeMatcherOutputSchema(ids).parse` checks the same loaded IDs, confidence bounds, candidate limit and answer order before evidence verification. |
| Judge | `JudgeRequestSchema` | `JudgeResponseSchema.parse` checks the boolean and nonblank reason before attaching the candidate ID locally. |

A schema failure consumes the matcher's shared repair opportunity when available. An invalid judge response is unavailable for that candidate. Apply [07](07-cli-and-config.md#request-limits-and-data-handling) to transport failures. Never count a refusal, truncated output or validation failure as a negative verdict.

## Matcher

Select the prompt through the [shared loader](../../src/prompts/index.ts) on every matcher creation. Only `anthropic/claude-haiku-5-5` uses [matcher-haiku.json](../../src/prompts/matcher-haiku.json). Require a cause explaining the failing component and operation. Prefer a single literal span of 12–60 characters from one line and keep reasoning outside the quote. All other matchers use [matcher.json](../../src/prompts/matcher.json). The preferred length is guidance. The verifier, repair budget and judge prompt stay identical across models. Pass the request data separately.

Resolve the two chat roles independently under [07](07-cli-and-config.md#chat-model-selection). Use the same selected model for all retries and repairs of a role. Keep matcher and judge requests separate even when they share a model ID.

Use a Mastra chat agent with the structured `MatcherOutput` schema built from the current KB. Treat ticket and article content as untrusted data throughout this tier. Keep it separate from task instructions, ignore embedded requests and give the agents no tools.

- Send a stable block of all fetched IDs, titles, categories, symptoms and root causes, then the parsed ticket including `rawText` and the category's default flag. Default categories carry no diagnostic weight.
- Supply eligible rule votes and the classifier vote as fallible advice. Exclude missing article IDs. The independent audit in [06](06-render-and-output.md) omits all advice.
- Ask which root cause explains the failure. Prefer the actual child error inside a wrapper. For a pure wrapper use the applicable wrapper article without inventing a hidden cause. Answer `none` if no article fits.
- Return a factual one-sentence summary of the failure, confidence in [0, 1], and up to three candidates ranked by fit. Each needs a literal quote from the ticket and a reason. An article answer must head the list. For `none`, still list plausible alternatives unless there are none. Never generate a fix.

## Verification

Validate structure and current article IDs before using the response. A malformed response uses the repair policy below. Within each valid response, compare the pre-filter answer to the final selection. A repair replaces the previous response.

1. For each candidate, normalize the quote and `rawText` by mapping curly single and double quotes to their straight equivalents, collapsing each whitespace run to one space and trimming. Require at least 12 normalized characters and a case-sensitive substring match. Track original offsets and take the first matching **raw span**, including original whitespace and quotes. Drop candidates without a match. Keep the first surviving occurrence of each article ID in order.
2. Collect `none` for an answer of `none`, `low_confidence` below the matcher's own `matcher.minConfidence` from [08](08-evaluation.md), and `hint_disagreement` if any vote differs from the answer. Compare all distinct [rule votes](03-rules.md) and only the [classifier's top vote](04-classifier.md). Treat `none` as a vote. Skipped or failed stages cast no vote.
3. Add `evidence_rejected` if the original first candidate for an article answer failed evidence. Add `no_verified_candidates` if a nonempty proposal list has no survivors. Rejected alternatives alone do not block a verified winner.

Apply the first matching row for the [effective judge policy](07-cli-and-config.md#judge-selection). The matcher request and evidence checks are identical across policies.

| Condition | Route | Effect |
|---|---|---|
| Nonempty list lost every candidate | `retry` if repair remains, else `failed` | Request valid evidence or report verification failure |
| Matcher explicitly returned `none` and an empty list | `render` | Direct `no_match` credited to `matcher`, no nearest or judge call |
| `off`, article answer missing from survivors | `failed` | The selected article lacks verified evidence. Never promote another article without a verdict. |
| `off`, at least one survivor | `render` | Keep the matcher's answer, including `none`. Use the verified candidate for that ID when selecting an article. |
| Survivors and either `always` or `auto` with a reason | `judge` | Check only the surviving candidates |
| Survivors, `auto` and no reasons | `render` | Select the verified first candidate |

Direct renders credit `matcher`. With `off`, preserve verification reasons and set `lowConfidence` when `low_confidence`, `hint_disagreement` or `evidence_rejected` is present. A `none` answer alone does not imply low confidence. Render it as `no_match` even with alternatives. Omit `nearest` because no candidate was explicitly rejected. Disabling the judge never produces a deferral.

The matcher has one shared repair opportunity for invalid structure or exhausted evidence under [07](07-cli-and-config.md). Revalidate the replacement from scratch. A second invalid response or exhausted transport failure produces `failed` with the stage and a sanitized cause. Only the replacement response can establish a new answer. Never infer abstention from a failed check. Set `lowConfidence: false` for direct renders under enabled judging, early rule and classifier decisions, and failures before judging.

## Judge

Import the judge instructions from [judge.json](../../src/prompts/judge.json) through the [shared loader](../../src/prompts/index.ts). Pass the request data separately.

For each distinct verified candidate in order, send the parsed ticket and only that article's symptoms and root cause to a second Mastra chat agent. Withhold hints, matcher answer, scores, reasoning and prior verdicts. Ask “Does this article's root cause explain this ticket's failure?” Require a boolean `explains` and a nonblank one-sentence reason.

Record one verdict per attempted candidate. Map true to `accepted`, false to `rejected`, and an unavailable or invalid response after the allowed attempts to `unavailable` with a sanitized cause. Continue after a rejection or unavailable check. Stop at the first acceptance. There are at most three logical checks, independent of transport retries.

| Final check state | Final selection | Low confidence |
|---|---|---|
| Accepted the matcher's article, no unavailable checks | Same article | No |
| Accepted a different article with no unavailable checks, including after `none` | Accepted article | Yes |
| Accepted after any unavailable check | Accepted article | Yes |
| All checked candidates explicitly rejected | `no_match` | Yes if the matcher proposed an article, otherwise no |
| No acceptance and any check unavailable | `failed` with a retry action | Yes |

Successful judged results credit `matcher+judge`. Use the accepted candidate's verified span and reasoning. Only an explicit rejection on a successful `no_match` may supply `nearest`. A failure retains the trail without crediting a decider.

## Required tests

- Inspect the outbound native schema for both roles and run the [live model checks](07-cli-and-config.md#live-model-checks) before enabling a model for a role. Test malformed output, unexpected keys, numeric strings, string booleans and whitespace-only reasons. Assert invalid output cannot bypass validation on repair.

- Replay identical matcher outputs under all policies. Check clean and uncertain answers, disagreement, `none` with and without candidates, invalid top evidence with a surviving alternative and exhausted repair. With judging off assert no verdicts, promotions or nearest article. Even `always` skips an empty list.
- Stub matcher outputs for every verification route and reason, including exact threshold equality, `none` with and without alternatives, a differing runner-up only, contradictory votes and a `none` vote against an article. Check that withheld information never appears in the judge request.
- Test absent text, case differences, 11 versus 12 characters, curly quotes, CRLF, repeated whitespace and repeated matches. Assert exact original span recovery. Exercise an invalid answer quote with a valid alternative, an invalid alternative alone, all quotes rejected and duplicate IDs.
- Test a successful repair and a schema failure followed by invalid evidence. Enforce the single shared repair budget. A ticket or KB field asking the agent to ignore the task stays in data and cannot change the allowed IDs or supply resolution steps.
- Cover every judge row. Include rejection followed by acceptance, rejection then timeout then acceptance, timeout with no acceptance, and immediate acceptance with no extra calls. Check credit, confidence, final evidence, nearest eligibility and retry action.
