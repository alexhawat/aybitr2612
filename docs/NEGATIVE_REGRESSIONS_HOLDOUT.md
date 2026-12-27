# Required negative regressions: holdout no-match tickets

[PR #61](https://github.com/alexhawat/aybitr2612/pull/61) exposed ten proposed `no_match` cases from the original 64-ticket review. These ten are permanent regression cases regardless of the eventual review answers. The [data freeze](../scripts/freeze.ts) rejects their IDs and checks for matching or near-duplicate text even under new IDs. See the [replacement procedure](EVALUATION.md#review-and-freeze-procedure).

Every case must return exactly `{ "kind": "none" }` from `evaluateRules` with all Tier 1 rules and the pinned KB, in both `decide` and `hint` modes. Zero rule hits is required; a hint, veto, conflict, or decision is a regression. Tier 1 alone defers these tickets and cannot conclude `no_match`.

The executable regression is `tests/rules-negative-holdout.test.ts`, using the ten focused fixtures in `tests/fixtures/holdout-negatives.ts`. The complete holdout source is intentionally not copied into this PR. Do not weaken these tests to increase decision counts.

## 1. HOLD-0003 — deadlock during a data mart update

```text
SQL 1205. Transaction was deadlocked on lock resources with another process
and chosen as victim during update dm.DIM_Item.
```

**Tempting articles:** KB-004/R19, generic dropped SQL connection; KB-005/R15, duplicate data mart hash.

**Why neither matches:** SQL 1205 identifies a deadlock victim. It is not KB-004's `A severe error occurred` with SQL error number 0, and there is no SQL 2627, primary-key violation, or duplicate hash for KB-005. A `dm.*` object name alone does not make every write failure a duplicate-hash problem.

**Required distinction:** Investigate blocking, transaction ordering, retry policy, and the competing process. Do not prescribe data mart deduplication or a transient dropped-connection rerun without evidence.

## 2. HOLD-0018 — storage write authorization denied

```text
CREATE TABLE lake.stage.driver_shift failed.
Storage returned 403 AuthorizationPermissionMismatch on WriteBlob.
Folder absent. Identity has read access only.
```

**Tempting articles:** KB-001/R05, existing staging folder; KB-008/R03, admin procedure permission.

**Why neither matches:** KB-001 requires an existing leftover staging folder and `Folder already exists`; this folder is explicitly absent. The error is object-storage `WriteBlob` authorization, not SQL 229 on `adm.udp_InsertWatermark`.

**Required distinction:** Repair storage write authorization. Deleting a leftover folder or granting SQL `EXECUTE` does not resolve this error.

## 3. HOLD-0019 — foreign-key violation in a fact load

```text
Insert into dm.FACT_Fuel failed with SQL 547 FOREIGN KEY FK_Fuel_Engine.
Engine 817 absent from parent dimension.
```

**Tempting article:** KB-005/R15, duplicate data mart hash.

**Why it does not match:** SQL 547 and `FOREIGN KEY` describe a missing parent dimension member. KB-005 requires a primary-key violation involving a duplicate hash. The remedy is to restore or map the missing parent, not to deduplicate existing rows.

**Required distinction:** Investigate dimension-loading order, missing source references, and referential mapping. Never treat every data mart constraint failure as a duplicate hash.

## 4. HOLD-0022 — Central text field exceeds its length limit

```text
Preflight rejected DriverNote length 322, maximum 255 characters.
Key and enum checks passed.
```

**Tempting articles:** KB-012/R11, NULL Central key values; KB-013, values outside an allowed list.

**Why neither matches:** This is a text-length violation, not a NULL key. The explicit `enum checks passed` excludes KB-013's allowed-list failure. There is no positive NULL count or unexpected classification value.

**Required distinction:** Investigate source-field constraints, truncation policy, or the Central field contract. This is not a child-error wrapper because the actual validation failure is already supplied.

## 5. HOLD-0025 — source API quota exhausted

```text
GET /reference/holidays returned 429 Too Many Requests, Retry-After 120.
Daily call allowance exhausted.
```

**Tempting article:** KB-022/R07, transient source API 502 Bad Gateway.

**Why it does not match:** HTTP 429 means throttling or quota exhaustion; KB-022 requires 502 Bad Gateway. The stated daily allowance exhaustion is not a transient upstream gateway response, and an immediate rerun could reproduce the throttling.

**Required distinction:** Respect `Retry-After`; reduce or batch requests, reschedule, or request a higher quota. A shared REST/reference context does not make all HTTP failures equivalent.

## 6. HOLD-0030 — Oracle synonym points to a retired schema

```text
Source command failed: ORA-00942 table or view does not exist.
CLAIM_LINES synonym still resolves to retired schema.
```

**Tempting articles:** KB-019/R22, Oracle client out-of-memory; KB-021/R23, missing ODS column after a source schema change.

**Why neither matches:** There is no `System.OutOfMemoryException` or Oracle managed-driver memory failure. ORA-00942 concerns a missing or inaccessible table/view, here caused by an invalid synonym, rather than KB-021's missing column during an ODS update.

**Required distinction:** Correct or redeploy the synonym/schema reference and verify object privileges. Increasing integration-runtime memory or changing an ODS column mapping does not address the stated cause.

## 7. HOLD-0033 — numeric precision overflow with a known child error

```text
ForEach > Switch > Copy to staging > sink SQL 8115.
Arithmetic overflow converting 145003.12 to numeric(7,2).
```

**Tempting articles:** KB-009/R14, generic ForEach/Switch wrapper; KB-011/R09, staging date conversion.

**Why neither matches:** KB-009 applies only when the parent has no underlying error; this ticket explicitly supplies SQL 8115 arithmetic overflow. KB-011 concerns strict date/timestamp parsing, not numeric precision. The value has six integer digits, while `numeric(7,2)` permits five.

**Required distinction:** Correct the destination precision or investigate invalid source magnitude. This is `no_match`, not `needs_child_error`: the child failure is known but has no KB article.

## 8. HOLD-0045 — expired SQL login password

```text
Connect to target SQL Database failed with 18456.
Login failed for user dock_sender, password expired.
Same host accepts reporting login.
```

**Tempting articles:** KB-014/R17, target SQL availability; KB-008/R03, database permission.

**Why neither matches:** SQL 18456 and the expired password identify authentication failure. KB-014 requires `is not currently available` or `Server provided routing information, but timeout already expired`, with correctly configured credentials. Another login works on the same host, supporting a credential-specific problem. KB-008 concerns `EXECUTE` permission on the admin watermark procedure, not login failure.

**Required distinction:** Rotate the password, update the linked-service credential, and address credential lifecycle management. A target connection phrase alone is not evidence of database unavailability.

## 9. HOLD-0047 — localized yard overcount from duplicate mappings

```text
Warehouse shows exactly twice the terminal TEU for block RF7 alone.
Crosswalk has two active entries for RF7 and the join produces two rows per unit.
```

**Tempting article:** KB-026, warehouse yard volume lower than the terminal reports. KB-026 deliberately has no Tier 1 rule.

**Why it does not match semantically:** The direction is reversed: warehouse volume is higher, not lower. The discrepancy is confined to one block, unlike KB-026's broad discrepancy across blocks. Duplicate crosswalk rows causing join multiplication are demonstrated, rather than KB-026's incremental watermark dropping updated positions.

**Required distinction:** Fix crosswalk active-record uniqueness and join behavior. KB-026's full reload would not remove the duplicate mapping causing this overcount. Never decide from `yard`, `TEU`, and `warehouse` keywords alone.

## 10. HOLD-0063 — expired Central bearer token

```text
POST landing/announce returned HTTP 401 invalid_token.
Access token expired at 04:01 UTC and renewal was disabled.
```

**Tempting article:** KB-017/R21, Central landing endpoint unavailable.

**Why it does not match:** The operation resembles KB-017, but the failure is 401 authentication, not `The service is unavailable` or a wait timeout. The token is explicitly expired and renewal disabled, so checking Central service health and rerunning cannot repair authentication. KB-022 is also irrelevant because it concerns source-side 502 responses.

**Required distinction:** Renew the bearer token, restore token renewal, and verify Central credential configuration. The same activity name does not make authentication failure a service outage.

## Required outcome summary

| Ticket | Closest tempting article(s) | Decisive difference |
|---|---|---|
| HOLD-0003 | KB-004, KB-005 | Deadlock, not dropped connection or duplicate hash |
| HOLD-0018 | KB-001, KB-008 | Storage write denial with folder absent, not folder collision/SQL grant |
| HOLD-0019 | KB-005 | Missing foreign-key parent, not duplicate hash |
| HOLD-0022 | KB-012, KB-013 | Text length, with key and enum checks passed |
| HOLD-0025 | KB-022 | HTTP 429 quota exhaustion, not transient 502 |
| HOLD-0030 | KB-019, KB-021 | Invalid Oracle synonym, not client OOM/missing ODS column |
| HOLD-0033 | KB-009, KB-011 | Known numeric overflow, not opaque wrapper/date parse |
| HOLD-0045 | KB-014, KB-008 | Expired SQL password, not availability/procedure permission |
| HOLD-0047 | KB-026 | Localized duplicate-mapping overcount, not broad undercount |
| HOLD-0063 | KB-017 | Expired Central token, not landing-service outage |

Any future PR that changes one of these outcomes must stop and obtain a newly reviewed label and rule decision. A more confident wrong answer is a regression, not improved coverage.
