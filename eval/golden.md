# Golden set: 34 reviewed ticket labels

Source: `hitl/aybi-ground-truth-review.raw.jsonl`, the review of the proposed labels in `eval/expected.json`. Reviewed by Alex on 2026-12-26.

- **Total:** 34
- **matched:** 26
- **needs_child_error:** 4
- **no_match:** 4
- **Changed in review:** 1 (INC-38140: `needs_child_error` to `matched`)
- **Amended after review:** 1 (INC-38140 back to `needs_child_error` on 2026-12-27, under the child-diagnostic policy; see [label amendments](label-amendments.json))

| # | Ticket | Status | Article | Changed | Notes |
|---:|---|---|---|---|---|
| 1 | `INC-52445` | `matched` | KB-024 |  | Subtle match: empty error tail combined with ~7-day duration on full table copy matches KB-024's 7-day activity timeout. |
| 2 | `INC-29772` | `matched` | KB-011 |  | Exact match to KB-011 ('04-OCT-26' is even cited in KB-011 symptoms). |
| 3 | `INC-61750` | `matched` | KB-022 |  | Transient 502 Bad Gateway on reference-entity REST fetch. |
| 4 | `INC-95319` | `matched` | KB-003 |  | Azure SQL resource limit (40197 / code 1104 = data/log file full) on TEST. |
| 5 | `INC-16328` | `matched` | KB-014 |  | Not KB-009: although wrapped in ForEach, the actual leaf SQL connectivity error is present and matches KB-014. |
| 6 | `INC-19494` | `matched` | KB-001 |  | Noisy Category 'Other > Other' should be ignored; exact staging folder collision match. |
| 7 | `INC-80239` | `matched` | KB-020 |  | Broken/missing IBM DB2 CLI driver DLL on self-hosted integration runtime. |
| 8 | `INC-22337` | `matched` | KB-001 |  | Leftover staging folder from prior interrupted run. |
| 9 | `INC-57931` | `matched` | KB-006 |  | SQL 2627 lookalike #1: readable business key on Data Lake → DWH staging sink (KB-006), not a dm.* hash key (KB-005) or adm.Watermark (no_match). |
| 10 | `INC-86387` | `matched` | KB-002 |  | Transient source Flight SQL endpoint timeout during evening incremental window. |
| 11 | `INC-17602` | `matched` | KB-011 |  | Zero-date string in staging view; '0000-00-00 00:00:00' is explicitly cited in KB-011. |
| 12 | `INC-76510` | `needs_child_error` | KB-009 |  | Wrapper error only — root cause is in the child activity run inside Switch; flag that child run error is required. |
| 13 | `INC-38140` | `needs_child_error` | KB-016 | Yes, then amended | Deliberate parent fail-at-the-end wrapper; root cause is in the Central MW child pipeline run. |
| 14 | `INC-14914` | `matched` | KB-008 |  | Missing EXECUTE grant on adm.udp_InsertWatermark. |
| 15 | `INC-21265` | `matched` | KB-004 |  | Dropped SQL connection (error number 0) while querying upload view for Central. |
| 16 | `INC-66838` | `matched` | KB-002 |  | Transient source Flight SQL timeout during evening load window. |
| 17 | `INC-64810` | `matched` | KB-025 |  | Transient orchestration platform error. |
| 18 | `INC-19156` | `matched` | KB-004 |  | Transient Azure SQL connection drop during staging-to-vault load. |
| 19 | `INC-41544` | `matched` | KB-007 |  | Missing generated full-load stored procedure on both PROD and TEST. |
| 20 | `INC-21889` | `no_match` | — |  | Abstain case: ADLS Gen2 RBAC/ACL permission error is not covered by any of the 27 KB articles (KB-008 is SQL 229 on adm schema only). |
| 21 | `INC-82226` | `matched` | KB-018 |  | Exact 2-hour (7200s) source view timeout on Central full upload. |
| 22 | `INC-65642` | `matched` | KB-017 |  | Matches KB-017 symptom: 'Wait for non-empty file' activity timing out on Central upload. |
| 23 | `INC-17747` | `matched` | KB-012 |  | Unmapped reference dimension rows causing NULL key columns in Central upload view. |
| 24 | `INC-84115` | `no_match` | — |  | Abstain case: offline/unregistered SHIR is not covered by any KB article (do not confuse with KB-015 on-prem DB network error). |
| 25 | `INC-26226` | `matched` | KB-010 |  | Matches KB-010 directly; resolution requires inspecting the linked compute job run output for schema/quota/OOM cause. |
| 26 | `INC-39260` | `needs_child_error` | KB-009 |  | Wrapper error only — child activity error inside Switch is required to diagnose root cause. |
| 27 | `INC-92657` | `matched` | KB-005 |  | SQL 2627 lookalike #2: duplicate hash key on dm.* FACT table → KB-005. |
| 28 | `INC-92238` | `needs_child_error` | KB-009 |  | Wrapper error only — child activity error inside Switch is required to diagnose root cause. |
| 29 | `INC-86414` | `matched` | KB-001 |  | Leftover staging folder from prior interrupted run. |
| 30 | `INC-18108` | `no_match` | — |  | Abstain case: expired/disabled Key Vault secret is not covered by any of the 27 KB articles. |
| 31 | `INC-85642` | `no_match` | — |  | Abstain case + SQL 2627 lookalike #3: duplicate key on adm.Watermark (not dm.* hash key KB-005, not staging sink business key KB-006, not SQL 229 permission KB-008). |
| 32 | `INC-86748` | `matched` | KB-003 |  | Azure SQL resource limit (40197 / code 1104 = data/log file full) on TEST. |
| 33 | `INC-61993` | `matched` | KB-026 |  | No pipeline error message; matches KB-026 symptoms (yard occupancy TEU lower across all blocks, no block/size pattern). |
| 34 | `INC-16499` | `matched` | KB-005 |  | SQL 2627 lookalike #2: duplicate hash key on dm.* DIM table → KB-005. |
