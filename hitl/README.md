# Set 2 human review

The 50 Set 2 tickets are a challenge set. The proposals are starting points for review. Keep them separate from the 34 development answers and the independent holdout.

1. In HITL → Sources, upload the prepared local file `out/set2-review/aybi-set2-hitl-source.json` once. It contains the workflow and all 50 items. Expect 50 inserted and zero rejected on first import. Check the source is `aybi-set2-review` and the workflow is `aybi-set2-ticket-label` version 1. The original workflow has different ticket-specific defaults.
2. In Work, read each ticket, confirm or change the status, article selection and notes, then use **Submit and next**. Resolve any flags or skips.
3. In Stats, verify 50 answered and zero remaining, skipped or flagged. In the export panel **below the table**, select **Raw** and **JSONL**. The header export produces a different format.
4. Save the download as `hitl/aybi-set2-review.raw.jsonl`. Keep the original raw file intact. Use a single export from one workflow for the entire batch.
5. From the repository root create `out/set2-review/` if needed, run the following command and check the reported changes against your review before committing any labels. Keep the export private. Only publish confirmed answers with the reviewer role and date.

```sh
node --import tsx scripts/review-to-labels.ts eval/golden-set2-proposed.json hitl/aybi-set2-review.raw.jsonl out/set2-review/converted.json
```

The converter refuses incomplete batches, duplicate tickets, mixed workflows and overwrites. An export from the standalone offline Set 2 page uses the original workflow ID and is accepted separately.
