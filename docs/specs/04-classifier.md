# 04 Classifier (tier 2)

Tier 2 defaults to off. When enabled as the first stage or after [03](03-rules.md) leaves a ticket open, a Mastra `Classifier` asks one typed question. It can select an article or, if enabled, pass the ticket to [05](05-matcher-verify-judge.md). See [07](07-cli-and-config.md) for provider selection, credentials and call limits.

## Request

Import the static question and `none` criterion from [classifier.json](../../src/prompts/classifier.json) through the [prompt loader](../../src/prompts/index.ts). Build the remaining options from the validated KB for the current batch.

Use one of the two native decision providers below. OpenAI Decisions ran on development tickets. Jev still awaits live verification.

| Selection | Decision model factory | Credential |
| --- | --- | --- |
| `--tier2 openai` | [`openai.decisionModel('gpt-6-luna')`](https://ai-sdk.dev/providers/ai-sdk-providers/openai) | `OPENAI_API_KEY` |
| `--tier2 typesafe` | [`typeSafeAi.decisionModel('jev-1.16.0')`](https://ai-sdk.dev/providers/ai-sdk-providers/typesafe-ai) | `TYPESAFE_AI_API_KEY` |

OpenAI uses the [Decisions API](https://developers.openai.com/api/docs/guides/decisions). Jev uses TypeSafe's own service. Codex and Claude Code subscription logins do not provide either API's native choice probabilities. Never substitute a chat completion, convert self-reported confidence into probabilities or pass CLI credentials to an API. A legitimate decision response without scores can still supply a hint under the rules below.

Use the selected factory and call `classifier.decide({ state, questions })` inside a workflow step. Build the options per run. Treat ticket and KB content as untrusted data and instruct the model to ignore instructions embedded in either.

- **State** contains only `title`, `jobName`, `environment`, `durationSeconds`, `targetChain`, `innermostError`, `description`, `category` and the flattened flags `emptyError`, `wrapperOnly`, `truncated`. Send `category: null` when `flags.defaultCategory` is true. Preserve descriptions even when there is no message. Rule hints are used in policy only.
- **Question** is a single `choice` named `article`. Ask “Which knowledge base article explains this pipeline failure?” Each fetched ID has a description containing its title, symptoms and root cause. Reserve `none` for no fit or insufficient information. If the complete question exceeds the provider limit, return `error` and continue to the matcher without dropping options.

## Validate and route

Use [ClassifierOutcome](01-data-contracts.md#classifieroutcome). Apply these cases in order.

1. When disabled or skipped by configuration, return `skipped`. A failed, refused, unsupported or malformed call returns `error` with a safe reason. Neither outcome supplies a classifier vote. Both preserve rule advice.
2. Require a returned choice from the offered IDs or `none`. For a choice without probabilities, return `hint` with exactly that choice and `probability: null`.
3. If scores are supplied, require a complete map with exactly the offered options, finite values in [0, 1], a sum within `1e-6` of 1, and a unique maximum matching the choice. Any violation, including a tie for first, is an `error`. Rank by decreasing score, breaking lower ties by option order. Retain the first three or fewer if fewer exist.
4. Only a validated probability distribution from the selected decision provider may authorize a decision. A decision requires **all** of the following.
   - The winner is an article. Include `none` when ranking and computing the gap.
   - Its probability meets `classifier.minProbability` and its lead over second place meets `classifier.minGap`. Both comparisons are inclusive. Resolve the classifier's own provider and model thresholds under [08](08-evaluation.md).
   - Every rule vote agrees with the winner. With no votes this condition passes. Different article votes from conflicting rules block an automatic decision.
5. Return `decided` with the winner if all checks pass. Otherwise return `hint` with the ranked choices and a reason. Only `top[0]` votes, including when it is `none`. Runners-up are diagnostic context. A `none` vote never establishes `no_match`.

## Classifier as the last tier

In plans `2` and `1,2`, keep the same thresholds and vetoes. A decision selects the article. A hint (including `none`, low scores or a choice-only provider) yields `deferred` with the ranked choices retained in the trail. An error yields `failed`. Never call the matcher or judge here.

## Required tests

Use mock decision models without network access. Behavioral comparisons on real model outputs belong to [08](08-evaluation.md).

- End at tier 2 with a decision, a low score, `none`, a choice without probabilities and an error. Verify that only the decision carries a fix and that tier 3 receives zero calls.
- Check the exact state fields, null default category, retained informative category, absence of rule advice from the request and all KB options plus `none`. A ticket that requests a specific answer cannot rewrite the question or option set.
- Cover disabled, refused, thrown and unsupported calls, malformed scores, unknown choices, missing or extra options, ties and incorrect winners. Check that errors preserve rule votes. Test a single probability-free choice from each provider. Reject chat-generated scores even if they sum to one.
- Test `none` winning, `none` second, no votes, agreeing votes, conflicting votes and a missing article recorded only for diagnostics. Test equality at both thresholds with scores 0.75 and 0.25 and thresholds 0.75 and 0.50. Raise either threshold alone to force a hint. With normalized scores a 0.90 winner already leads by at least 0.80.
- Use this direction and scope matrix for description-only regressions. For mocks, assert that the relevant description survives into the request. Measure the model's actual answers separately.

| Yard report | Fixture | Expected article behavior |
|---|---|---|
| Warehouse TEU lower across blocks and sizes | INC-61993, INC-16261 | KB-026 |
| Warehouse TEU higher in one block | INC-44758 | Exclude KB-026 |
| Warehouse TEU higher across all blocks | Synthetic variant of INC-16261 with only the direction reversed | Exclude KB-026 |
| Warehouse TEU lower in one block or one size only | Two synthetic variants of INC-16261 changing only scope | Exclude KB-026 |
