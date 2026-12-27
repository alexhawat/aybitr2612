# Required negative regressions: Set 2 no-match tickets

These eight Set 2 tickets have [human-confirmed `no_match` labels](../eval/golden-set2.json). Every one must continue to return `{ "kind": "none" }` from `evaluateRules` with all Tier 1 rules and the pinned KB in both `decide` and `hint` modes. A decision, hint, veto or conflict fails the regression.

Tier 1 alone renders these cases as `deferred`; it cannot conclude `no_match`. That conclusion belongs to the later model stages. Human review confirmed all 50 proposals in [PR #55](https://github.com/alexhawat/aybitr2612/pull/55).

The executable regression is `tests/rules-negative-set2.test.ts`. When generalizing a rule, add or retain a specific negative fixture for every distinction below. Do not weaken these tests to obtain a higher decision count.

## 1. INC-44663 — duplicate key in an audit table

**Context:** PROD, Daily Load  
**Final operation:** `Insert file audit`

```text
Sql error number: 2627.
Violation of PRIMARY KEY constraint 'PK_audit_FileRun'.
Cannot insert duplicate key in object 'audit.FileRun'.
The duplicate key value is (<UUID>, <FILE_NAME>).
```

**Tempting articles:** KB-005/R15, data mart duplicate hash; KB-006/R20, staging duplicate business key.

**Why neither matches:**

- R15 requires a `PK_dm_` constraint, a `dm.*` DIM/FACT object, and one hash. This is `audit.FileRun` with a UUID and filename.
- R20 requires a sink-side lake-to-staging/DWH copy and a staging constraint/table. This is an audit insert, not a staging copy.

**Required distinction:** Do not treat every SQL 2627 or every two-part key as a mart/staging duplicate. Neither data mart nor staging deduplication fixes duplicate file-audit records.

## 2. INC-12102 — permission denied on a data mart procedure

**Context:** TEST, Full Load  
**Final operation:** `Execute procedure`

```text
Sql error number: 229.
The EXECUTE permission was denied on the object
'udp_default_full_load_<ENTITY>_DIM_table',
database '<DATABASE>', schema 'dm'.
```

**Tempting articles:** KB-007/R02, missing generated full-load procedure; KB-008/R03, EXECUTE denied on the admin watermark procedure.

**Why neither matches:**

- R02 requires SQL 2812 and `Could not find stored procedure`. This procedure exists; SQL 229 says the caller lacks permission.
- R03 requires `udp_InsertWatermark` in schema `adm`. This is a generated data mart procedure in schema `dm`.

**Required distinction:** Procedure deployment and `adm` grants are the wrong fixes. This needs a data mart procedure-permission investigation or article.

## 3. INC-37544 — timeout waiting for an approval file

**Context:** PROD, Central MW Full Load  
**Final operation:** `Wait for approval file`

```text
Activity timed out after '7200' seconds while waiting for
'<TERMINAL>/control/<UUID>.approved'.
```

**Tempting articles:** KB-018/R08, Central full-upload source-query timeout; KB-017/R21, Central landing timeout/outage.

**Why neither matches:**

- R08 requires `Query source database timeout after '7200' seconds` in a full Central source-query context. No source query is reported here.
- R21 is scoped to landing/announce/wait-for-nonempty-file activity. `Wait for approval file` concerns an orchestration control signal, not a Central export.

**Required distinction:** A duration of 7200 seconds alone is not evidence of a slow source view. Upload-view optimization and Central availability checks do not fix a missing approval signal.

## 4. INC-44758 — yard overcount confined to one block

**Context:** PROD, yard stock reconciliation  
**Format:** human `Description`, no pipeline message

```text
At 07:00 on 2 December the warehouse shows 412 TEU more than TOS,
all in block <BLOCK>. Other blocks balance to the unit.
```

**Tempting article:** KB-026, yard volume lower than terminal reports. KB-026 deliberately has no Tier 1 rule.

**Why it does not match semantically:**

- KB-026 concerns warehouse quantities lower than terminal quantities; this is an overcount.
- KB-026 concerns a broad discrepancy across blocks; this is isolated to one block and all others reconcile.

**Required distinction:** Never decide KB-026 from `yard`, `TEU`, and `warehouse` keywords alone. Direction and scope are essential, and KB-026's full reload is not justified for this report.

## 5. INC-91361 — Oracle temporary tablespace exhausted

**Context:** PROD, source-table Full Load  
**Final operation:** `Copy data to Raw layer`

```text
Oracle.ManagedDataAccess.Client.OracleException
ORA-01652: unable to extend temp segment by 128 in tablespace TEMP
```

**Tempting article:** KB-019/R22, out-of-memory copying a large Oracle table.

**Why R22 does not match:** R22 requires both `System.OutOfMemoryException` and `Oracle.ManagedDataAccess` in a source-side full copy. This has the driver and copy context but no client OOM. The exhausted resource is server-side Oracle TEMP tablespace.

**Required distinction:** Oracle driver identity alone is insufficient. Adding integration-runtime memory, partitioning the client copy, or dropping LOB columns does not directly repair Oracle's inability to extend TEMP.

## 6. INC-16135 — expired API access token

**Context:** PROD, Data Lake Frequent  
**Final operation:** `GET <ENTITY> codes`

```text
Invoking endpoint failed with HttpStatusCode - '401 : Unauthorized'
{"error":"invalid_token",
 "error_description":"The access token expired"}
```

**Tempting article:** KB-022/R07, transient source API 502 Bad Gateway.

**Why R07 does not match:** R07 requires `HttpStatusCode - '502 : BadGateway'`. This is 401 Unauthorized with an expired token. A source-reference operation does not make every HTTP failure the same root cause.

**Required distinction:** Retrying a gateway failure is not a resolution for expired authentication. This needs token renewal, credential configuration, or identity-provider investigation.

## 7. INC-11482 — malformed delimited input row

**Context:** TEST, Partner File Load  
**Final operation:** `Copy delimited file to Raw`

```text
ErrorCode=DelimitedTextMoreColumnsThanDefined
Error found when processing file '<FILE_NAME>' at row number 418:
found more columns than expected column count: 12
```

**Tempting article:** KB-021/R23, source schema change causing a missing ODS column, is only superficially related through structure.

**Why R23 does not match:** R23 requires `Column '<name>' not found in any table` and an ODS-update operation. This is a file-reader error reporting excess fields in one delimited row, with no missing database column or ODS activity.

**Required distinction:** Updating ODS mappings does not repair malformed delimited content. Investigate quoting, delimiter escaping, source-file generation, and the identified row.

## 8. INC-41923 — SFTP host identity mismatch

**Context:** PROD, Nightly Archive  
**Final operation:** `Download SFTP file`

```text
ErrorCode=SftpInvalidHostKeyFingerprint
Host key fingerprint mismatch.
Expected fingerprint: <EXPECTED_HASH>.
Actual fingerprint: <ACTUAL_HASH>.
Host: <SFTP_HOST>.
```

**Tempting articles:** Hash placeholders can superficially evoke KB-005, while transport failures can evoke network articles. Neither is semantically close.

**Why no rule matches:** There is no primary-key violation, data mart table, duplicate row key, SQL network signature, source timeout, or covered SFTP failure. These hashes identify SSH host keys, not warehouse rows.

**Required distinction:** Never treat the word `hash` as data mart evidence. This transport-security failure requires verification of the expected host key, possible rotation, and protection against a wrong or intercepted endpoint.

## Required outcome summary

| Ticket | Closest tempting article(s) | Decisive difference |
|---|---|---|
| INC-44663 | KB-005, KB-006 | Audit table with UUID + filename, not mart/staging |
| INC-12102 | KB-007, KB-008 | Existing procedure lacks `dm` permission, not missing proc/`adm` grant |
| INC-37544 | KB-018, KB-017 | Approval-file wait, not source query or Central landing |
| INC-44758 | KB-026 | One-block overcount, not broad undercount |
| INC-91361 | KB-019 | Oracle TEMP tablespace, not client OOM |
| INC-16135 | KB-022 | 401 expired token, not transient 502 |
| INC-11482 | KB-021 | Malformed delimited row, not missing ODS column |
| INC-41923 | None | SFTP host verification absent from KB |

Any future PR that changes one of these outcomes must stop and obtain a newly reviewed label and rule decision. A more confident wrong answer is a regression, not improved coverage.
