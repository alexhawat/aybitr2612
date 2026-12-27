# Build plan

The [numbered specs](specs/README.md) are acceptance criteria. The [wave plans](../plans/README.md) break the remaining work into ordered, test-first plans, one per pull request. Checks, limits and the branch flow are in [CONTRIBUTING.md](../CONTRIBUTING.md). Stage numbers also identify the work referenced in the current stubs.

## Current checkout

- **Stage 0, scaffold.** TypeScript, Mastra registration and offline tests are in place. Trace persistence is deferred because the file-backed store was unavailable offline. Both workflows are registered.
- **Stage 1, contracts.** [Foundation](../plans/0001-foundation-wave-plan.md) defines the ticket, tier, verification, judge and result contracts, including deferrals and duplicate reporting. Shared configuration validates tier plans, model choices and provider settings. Thresholds support per-stage, per-provider and per-model overrides. Plan 0050 owns measurement records and plan 0060 connects the commands.
- **Stage 2, KB loading.** The loader and [local server](../README.md#test-a-new-kb-article-locally) work. The classifier question and matcher schema accept newly loaded IDs. The [ticket loader and parser](../plans/0010-load-and-parse-wave-plan.md) retain positions, duplicate IDs and original text. The CLI routes valid rows and retains failures in order.
- **Stages 4 and 6, agent calls.** Explicit native structured output, Zod validation and [five-model smoke tests](../README.md#live-model-smoke-tests) with the API path are available. A local-only subscription path sits in `src/local/`, outside the resolver; `resolve` activates it only with `--local-subscription`. [Tier 3](../plans/0040-matcher-verify-judge-wave-plan.md) verifies evidence, checks candidates in order and shares one matcher repair between invalid structure and exhausted evidence. Anthropic passed all six role checks. Both [ChatGPT subscription probes](SUBSCRIPTION_TESTS.md) returned valid output without served IDs. The [API role checks](EVALUATION.md#distinct-model-api-comparison) confirmed both OpenAI chat IDs in both roles.
- **Stage 3, original labels.** [Original review](../eval/golden.md) complete. The [Set 2 review](../eval/golden-set2.md) confirmed all 50 proposals.
- **Stage 5, scoring.** On the reviewed development set, `npm run eval -- --tiers 1` scored 29/34 exact with five deferrals, no false matches and no failures. Tiers 2 and 3 were disabled. The Anthropic API development baseline scored 34/34. Independent evaluation remains open.
- **Stage 8, classifier.** The [tier 2 classifier](../plans/0030-classifier-wave-plan.md) uses native OpenAI Decisions or TypeSafe Jev. Offline tests cover request fields, probability validation, thresholds and rule vetoes. OpenAI Decisions ran on the reviewed development set. TypeSafe Jev still needs a live key.

The [resolve command](../plans/0060-workflow-and-cli-wave-plan.md) passed both live Anthropic runs before tuning. It scored 34/34 on reviewed development tickets and processed all 50 Set 2 tickets without scoring them. The [evaluation command](../plans/0070-evaluation-wave-plan.md) scores reviewed datasets and supports dev-only tuning and comparisons.

## Remaining milestones

| Stage | Acceptance check |
| --- | --- |
| 2. Load and parse | Passed [02](specs/02-load-and-parse.md) for all 84 development and challenge tickets, malformed rows and stubbed KB responses. Verify positions and raw text survive. |
| 4. Matcher path | Register the two workflows. Run the [quick start](../README.md#reviewer-quick-start) with each chat provider separately, pin working model IDs and verify a second input path. Exercise result writing and usage accounting. |
| 5. Scoring | Pass the [scorer fixtures](specs/08-evaluation.md) without a provider. Record a development baseline with explicit disabled stages, including processing failures. |
| 6. Judge | Offline tests cover every [verification and judge outcome](specs/05-matcher-verify-judge.md) under disabled, conditional and always-on judging. The [live comparison](EVALUATION.md#what-the-comparisons-establish) measured no change in exact accuracy and 4.656 additional batch seconds. Spend was unavailable. |
| 7. Rules | Passed [03](specs/03-rules.md) offline with 24 rules, 29 correct decisions on 34 reviewed tickets and no incorrect decisions. Tests cover exact ticket membership, independent negatives, mode isolation, version checks and conflicts. The resolver uses these rules by default. |
| 8. Classifier | Run the [mock classifier tests](specs/04-classifier.md), provider selection matrix and one live smoke test per available provider. Check every tier plan in inference and evaluation, including classifier-only deferrals and unsupported models. |
| 9. Data preparation | [Review conversion and overlap checks](EVALUATION.md#review-and-freeze-procedure) pass offline. Set 2 labels and original proposals are stored separately. Verified 64 private reviews and recorded the [data hashes](../eval/FREEZE.json). |
| 10. Comparison and freeze | [Development results](EVALUATION.md) cover the Anthropic baseline, available tier subset and judge comparison. The freeze tooling is tested on synthetic inputs. The [subscription comparison](EVALUATION.md#claude-code-subscription-results) and tuning retained Sonnet 5.6 at 0.80. [Reruns](EVALUATION.md#subscription-reruns) cover the nine Claude pairs, both judge policies, audit, hints and an experimental Haiku threshold of 0.70. [Six mixed subscription runs](EVALUATION.md#cross-provider-subscription-results) completed on development data. The Codex model ID remains unconfirmed. The [frozen API evaluation](EVALUATION.md#frozen-api-evaluation) used rules followed by Luna alone at 0.80. Development scored 34/34 and Set 2 scored 49/50 before the single independent run scored 60/64. |
| 11. Submission | The [design](../DESIGN.md) covers the workflow, alternatives and development results. The [quick start](../README.md#reviewer-quick-start) passed in a [fresh Node 22 container](../plans/0090-submission-wave-plan.md#one-key-verification-at-9ef4256) with only an OpenAI key. Both offline examples passed without credentials. Release and submission remain operator decisions. |

## Stage 4 baseline

[Render and output](../plans/0050-render-and-output-wave-plan.md) now covers all five terminal statuses, KB field provenance, ordered results, atomic file replacement and measurement records. The workflow supplies timing, model usage and independent audit responses in plan 0060. Pricing requires deployment rates or provider-reported spend. Incomplete costs remain unknown.

Use `--tiers 3 --judge off` with full evidence verification and the shared repair budget. Preserve this configuration as the standalone baseline after stage 6. Label matcher-only measurements with the effective judge policy. Keep the matcher and judge models fixed across retries and repairs.

Optional experiments in [08](specs/08-evaluation.md) follow a working one-key path. They do not block the submission.
