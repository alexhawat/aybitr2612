# Set 2 proposed labels

50 tickets in input order. Each article count includes any cases that need a child error. The eight unmatched tickets have no article.

| Expected status | Tickets |
| --- | --- |
| matched | 40 |
| no_match | 8 |
| needs_child_error | 2 |

| Group | Tickets |
| --- | --- |
| A | 18 |
| B | 10 |
| C | 10 |
| D | 8 |
| E | 4 |

| Article | Title | Tickets |
| --- | --- | --- |
| KB-001 | Load fails because the staging folder already exists in the query engine | 1 |
| KB-002 | Source system query timeouts (Flight SQL 'Deadline Exceeded') | 1 |
| KB-003 | Target SQL database resource limit reached (error 40197 with code 1104 / 8645) | 2 |
| KB-004 | 'A severe error occurred on the current command' during SQL load steps | 1 |
| KB-005 | Duplicate hash key when loading a data mart dimension or fact | 1 |
| KB-006 | Duplicate business key when copying from data lake to staging | 1 |
| KB-007 | Full load fails: default full-load stored procedure not found | 1 |
| KB-008 | EXECUTE permission denied on the watermark procedure | 1 |
| KB-009 | Generic 'inner activity failed' in a ForEach/Switch loop | 2 |
| KB-010 | Transform layer job terminated ('Workload failed, see run output') | 1 |
| KB-011 | Date/timestamp values in the source cannot be parsed in the staging view | 1 |
| KB-012 | Central upload validation: NULL values in key columns | 1 |
| KB-013 | Central upload validation: values not in the allowed list | 4 |
| KB-014 | Cannot connect to the target SQL database (unavailable / login timeout) | 1 |
| KB-015 | Cannot reach the on-premises source database (network-related error) | 3 |
| KB-016 | Parent load reports 'Central MW child pipeline failed' | 1 |
| KB-017 | Central landing endpoint unavailable or not responding | 1 |
| KB-018 | Central full upload times out querying the source view (7200 s) | 1 |
| KB-019 | Out-of-memory when copying a large table from the Oracle source | 3 |
| KB-020 | IBM DB2 driver fails to load on the integration runtime (SQL1109N) | 1 |
| KB-021 | Column not found when updating the ODS table after a source schema change | 3 |
| KB-022 | Source API returns 502 Bad Gateway during reference data fetch | 1 |
| KB-023 | Catalog commit conflict when refreshing table metadata | 3 |
| KB-024 | Full table copy hangs for days and fails without an error message | 1 |
| KB-025 | 'InternalServerError executing request' with no further detail | 1 |
| KB-026 | Yard volume in the data warehouse is lower than the terminal reports | 1 |
| KB-027 | Aggregated move counts are NULL in a middleware view | 3 |

## Review priorities

**INC-47532** — Compare the view definition with the move fact to confirm that the aggregation is absent.

**INC-62673** — Check activity history for stalled throughput and the seven-day timeout.

**INC-81507** — Check regional service health or retry history to confirm a transient platform fault.

## Group A

| Ticket ID | Expected status | Expected articles | Evidence | Notes | Design note | Group |
| --- | --- | --- | --- | --- | --- | --- |
| INC-44368 | matched | KB-013 | `Value: 'RSH'. Allowed values: LOAD, DISCHARGE, SHIFT` | Central rejected a populated move code. The middleware needs a mapping to an accepted type. | Distinguish a code check from a missing key. | A |
| INC-88374 | matched | KB-015 | `The wait operation timed out.),Server=10.24.8.16` | The source connection times out at a private terminal address. Check the route from the runtime to SQL. | Use the connection side and host to distinguish an Azure target outage. | A |
| INC-30666 | matched | KB-019 | `System.OutOfMemoryException' was thrown.,Source=Oracle.ManagedDataAccess` | The Oracle reader ran out of memory during a full extract. Splitting the read limits buffering. | Localize memory pressure to the source driver. | A |
| INC-53800 | matched | KB-021 | `Column 'gate_lane' not found in any table` | The ODS insert still selects the old lane field after a rename. Update the source mapping. | Test an explicit field rename during ingestion. | A |
| INC-35884 | matched | KB-023 | `Key 'raw.TOS.<ENTITY>' has conflicting put-operation from commit <HASH>` | A competing catalog commit updated the same key during refresh. Retrying against the new head should work. | Recognize an optimistic concurrency failure from the catalog response. | A |
| INC-47216 | matched | KB-027 | `total_moves, discharge_moves and load_moves are NULL in the MW view` | The visit exists and its moves are in the fact table. The middleware lacks the visit totals. | Identify a missing aggregate from a user comparison alone. | A |
| INC-41195 | matched | KB-013 | `EquipmentClass must be one of [QC, RTG, TT, OTHER]. Received 'E-RTG'` | The new equipment class goes through unchanged and fails the Central enumeration check. | Check a nonempty hyphenated code in a full upload. | A |
| INC-94959 | matched | KB-015 | `No connection could be made because the target machine actively refused it.` | The terminal SQL listener refused the runtime connection before schema discovery. Check the source service and port. | Generic SQL Database wording also appears on source connections. | A |
| INC-23583 | matched | KB-019 | `Type=System.OutOfMemoryException,Message=Exception of type 'System.OutOfMemoryException' was thrown.,Source=Oracle.ManagedDataAccess` | The managed reader exhausts memory while streaming the archive. Range partitions would reduce each read. | Keep the driver identity visible in a clipped stack trace. | A |
| INC-22193 | matched | KB-021 | `Column 'old_visit_ref' not found in any table` | The ODS projection requests the retired visit reference. Reconcile it with the current field list. | Use the available fields when the activity has a different name. | A |
| INC-19380 | matched | KB-023 | `NessieReferenceConflictException: The following conflicts have been detected: Key 'lake.<SOURCE>.<SOURCE_TABLE>'` | Both runs published metadata for the same table together. Offset the refreshes if it recurs. | Separate a branch conflict from a duplicate row. | A |
| INC-49314 | matched | KB-027 | `CAST(NULL AS BIGINT) AS LoadMoves` | The view projects a constant NULL for a move measure that has source rows. It needs a per-visit aggregate. | Use a view excerpt from acceptance testing as evidence. | A |
| INC-75732 | matched | KB-013 | `[DIVERTED], expected one of [PLANNED, ACTIVE, CLOSED]` | The visit status falls outside the interface list. Confirm how Central wants diverted visits classified. | Recognize a domain violation reported as distinct values. | A |
| INC-52132 | matched | KB-015 | `A socket operation was attempted to an unreachable network.),Server=192.168.42.7` | The runtime lost its route to the terminal subnet during the lookup. Restore the tunnel before retrying. | A watermark read can fail before the source receives a query. | A |
| INC-52029 | matched | KB-019 | `Type=System.OutOfMemoryException,Message=Insufficient memory to continue the execution of the program.,Source=Oracle.ManagedDataAccess` | The full Oracle read exceeds runtime memory with the CLOB included. Excluding that field is a direct test. | Distinguish client memory exhaustion from a server resource code. | A |
| INC-23751 | matched | KB-021 | `Column 'iso_size_type' not found in any table` | The insert uses the former source spelling. Align the ODS projection with the new export. | A partial SQL statement still identifies the failing layer. | A |
| INC-70566 | matched | KB-023 | `Key 'staging.<SOURCE>.<ENTITY>' has conflicting put-operation from commit <HASH>` | A concurrent writer changed the catalog version for the staging key. Retrying the commit addresses the conflict. | A staging path alone does not establish a leftover directory. | A |
| INC-47532 | matched | KB-027 | `all three move counters come through as NULL before we send the file` | The move detail exists but the outbound view lacks all three totals. Verify the view definition since the report alone cannot prove placeholders. | Locate the first missing values upstream of the dashboard. | A |

## Group B

| Ticket ID | Expected status | Expected articles | Evidence | Notes | Design note | Group |
| --- | --- | --- | --- | --- | --- | --- |
| INC-15439 | matched | KB-002 | `[Flight SQL] (100) Flight returned timeout error, with message: Deadline Exceeded` | The source Flight endpoint missed its deadline while reading metadata. A retry succeeded without configuration changes. | Move the timeout from watermark retrieval to schema discovery. | B |
| INC-24697 | matched | KB-003 | `Error code 8645.` | Inner code 8645 identifies a wait for SQL query memory. Stagger the competing loads. | Exercise the memory branch of the capacity article. | B |
| INC-94446 | matched | KB-005 | `'dm.<ENTITY> DIM'. The duplicate key value is (<HASH>)` | Two effective periods give the same mart dimension hash. Correct the overlapping mapping before reloading. | Use the target schema and key type to interpret 2627. | B |
| INC-33439 | matched | KB-007 | `Could not find stored procedure 'dm.udp_default_full_load_<ENTITY>_DIM_table'` | The renamed dimension lacks its generated full-load procedure. Check the deployment package. | Recognize the absent procedure in a SqlClient exception. | B |
| INC-16261 | matched | KB-026 | `Every block is short in the warehouse, both 20 ft and 40 ft` | The warehouse undercounts across blocks and sizes, especially for older visits moved recently. Check which timestamp drives incremental selection. | Check direction, scope and timing of a reconciliation discrepancy. | B |
| INC-29331 | matched | KB-010 | `Transform job execution failed with error state: Terminated` | The external transform reached a terminal failure state. Its run output is needed to choose the compute fix. | A named compute failure qualifies as matched even without the exception. | B |
| INC-57726 | matched | KB-012 | `Found 31x NULL values in column: <AREA_KEY>` | New areas lack reference rows, so the join yields empty keys. Add the area mappings. | Distinguish a missing dimension key from an unsupported classification. | B |
| INC-99832 | matched | KB-016 | `Fail - Central MW Full Load failed: Central MW Full Load failed.` | The parent deliberately reports the failed middleware run after the mart finishes. Investigate and rerun that child separately. | Apply the reviewed parent-failure exception to a full run. | B |
| INC-33362 | matched | KB-018 | `Query source database timeout after '7200' seconds.` | The full middleware read reaches the two-hour query limit. Review the history plan or split the date range. | Separate query execution time from waiting for a landing file. | B |
| INC-78584 | matched | KB-020 | `SQL1109N  The command was not processed because the database manager failed to load the following DLL` | The IBM client cannot load its library after a runtime update. Check the driver installation and PATH. | Fail at the first metadata call before any rows move. | B |

## Group C

| Ticket ID | Expected status | Expected articles | Evidence | Notes | Design note | Group |
| --- | --- | --- | --- | --- | --- | --- |
| INC-84175 | matched | KB-001 | `Folder already exists at path: "<DATA_LAKE>".staging.TOS.<ENTITY>` | The child identifies an existing staging folder after cancellation. Clear that entity’s leftover path before retrying. | Look past the Switch wrapper to the create failure. | C |
| INC-41954 | matched | KB-004 | `A severe error occurred on the current command. The results, if any, should be discarded.,Source=.Net SqlClient Data Provider,SqlErrorNumber=0` | SQL error 0 interrupted the source read, so the file write could not finish. The recorded failover supports a dropped connection. | Trace the outer file error to its nested SQL cause. | C |
| INC-55643 | matched | KB-006 | `'stg.<ENTITY>'. The duplicate key value is (<TERMINAL>, <VISIT_ID>)` | The staging sink rejects a readable key repeated within one extract. Keep the latest version in that batch. | Ignore the FACT parent and the clipped repeat of the exception. | C |
| INC-88879 | matched | KB-011 | `Input text cannot be formatted to date Details Invalid format: "23/11/2026 18:07"` | The staging parser rejects a day-first timestamp. Adjust the conversion to handle the supplied format. | A common staging creation step and a misleading category compete with a complete parse error. | C |
| INC-22954 | matched | KB-014 | `Database '<DATABASE>' on server '<SQL_SERVER>' is not currently available.` | The target is unavailable before the logging procedure can execute. A grant would have no effect. | The usual watermark permission step fails during connection instead. | C |
| INC-37025 | matched | KB-017 | `The service is unavailable. No healthy upstream for /landing/announce` | The exported file exists and the Central announcement endpoint has no healthy upstream. Check Central availability before resending. | A gateway status also occurs on source reference fetches. The destination decides. | C |
| INC-98393 | matched | KB-022 | `GET source reference schema failed: Invoking endpoint failed with HttpStatusCode - '502 : BadGateway'` | The source gateway failed before the schema arrived. Retry the reference call before considering mapping changes. | ODS and column lookup names can mimic a removed field. | C |
| INC-53692 | matched | KB-008 | `EXECUTE permission was denied on the object 'udp_InsertWatermark', database '<DATABASE>', schema 'adm'` | The child reached SQL and lacks permission on the admin watermark procedure. Restore the schema grant. | A nested SQL denial resolves the otherwise generic loop failure. | C |
| INC-88871 | matched | KB-013 | `Value 'EXTRA' is not one of [REGULAR, INDUCEMENT]` | The null count is zero. The only rejected field contains an unmapped call type. | Read the count before acting on the NULL warning in a truncated report. | C |
| INC-15485 | matched | KB-003 | `Error code 1104. A severe error occurred on the current command.` | The inner storage code and full database explain why the command aborted. Free space before retrying. | A generic severe-command footer follows a specific capacity failure. | C |

## Group D

| Ticket ID | Expected status | Expected articles | Evidence | Notes | Design note | Group |
| --- | --- | --- | --- | --- | --- | --- |
| INC-44663 | no_match | [] | `'audit.FileRun'. The duplicate key value is (<UUID>, <FILE_NAME>)` | The duplicate identifies a file audit record. Neither mart hashing nor staging deduplication changes audit inserts. | Reject 2627 on an unrelated table. | D |
| INC-12102 | no_match | [] | `EXECUTE permission was denied on the object 'udp_default_full_load_<ENTITY>_DIM_table', database '<DATABASE>', schema 'dm'` | The mart procedure exists but the caller lacks execution rights in dm. Neither generating the procedure nor granting adm access would help. | Combine the object from KB-007 with the error number from KB-008. | D |
| INC-37544 | no_match | [] | `waiting for '<TERMINAL>/control/<UUID>.approved'` | The timeout is on a manual prerequisite. No source query or landing request started. | Preserve the two-hour limit while changing what is waiting. | D |
| INC-44758 | no_match | [] | `warehouse shows 412 TEU more than TOS, all in block <BLOCK>` | The localized overcount is consistent with the duplicate mapping described. The yard article addresses lost position updates across blocks. | Reverse the sign and narrow the scope of the yard discrepancy. | D |
| INC-91361 | no_match | [] | `ORA-01652: unable to extend temp segment by 128 in tablespace TEMP` | Oracle exhausted temporary tablespace on the server. Adding memory to the copy worker does not address that limit. | Keep the Oracle driver and large read but change the exhausted resource. | D |
| INC-16135 | no_match | [] | `401 : Unauthorized', message - '{"error":"invalid_token","error_description":"The access token expired"}` | The reference API rejected an expired token. The gateway retry article assumes a transient upstream failure. | Keep the REST operation and change its response. | D |
| INC-11482 | no_match | [] | `row number 418: found more columns than expected column count: 12` | An unquoted separator breaks the file reader on a single row. The KB has no delimited-file parsing fix. | Test abstention on a malformed input record. | D |
| INC-41923 | no_match | [] | `Host key fingerprint mismatch. Expected fingerprint: <EXPECTED_HASH>. Actual fingerprint: <ACTUAL_HASH>` | SFTP host verification failed after a key rotation. No article covers host identity verification. | Test an unrelated transport failure with hash placeholders. | D |

## Group E

| Ticket ID | Expected status | Expected articles | Evidence | Notes | Design note | Group |
| --- | --- | --- | --- | --- | --- | --- |
| INC-94750 | needs_child_error | KB-009 | `Inner activity name: Switch, Error: Activity failed because an inner activity failed` | The loop names a Switch but gives no child diagnostic. Inspect the failed iteration. | Check that a repeated wrapper supplies no extra evidence. | E |
| INC-49426 | needs_child_error | KB-009 | `Inner activity name: Switch source type, Error: Activity failed because an inner activity failed` | The routing branch is named but its failed operation is absent. Retrieve the child run error. | A longer full load still supplies only a wrapper. | E |
| INC-62673 | matched | KB-024 | `Duration: 604800` | A full raw copy ends with an empty error exactly seven days later. The timeout is inferred, so verify that throughput stalled. | Combine the elapsed time and empty tail as in the reviewed full-copy case. | E |
| INC-81507 | matched | KB-025 | `InternalServerError executing request` | Only the orchestration request error is present. The platform article fits this pattern, though transience is unconfirmed. | Recognize a bare request failure without inventing a child step. | E |
