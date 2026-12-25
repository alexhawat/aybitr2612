# All Your BI - Senior AI Engineer assignment (extracted text)

Source: /workspace/uploads/senior-ai-engineer-assignment.html (Gmail 1a2a877b8a807ab8, from Siemen van Tongeren, 2026-12-24 15:32 CET)



AYBI · Senior AI Engineer assignment

  AYBI
  Assignment
  Tickets

    All Your BI

      Senior AI engineer · take-home assignment

# Automate the resolution of failed pipeline tickets

We run data pipelines for container terminals around the world. When a load fails, a ticket with the error log lands with our engineers, who search our knowledge base for how we fixed it last time. Your assignment is to automate that process.

    Use the arrow keys or the buttons at the bottom right to move through the slides.

## The task

What we're asking you to build

Every night our pipelines load data from terminal operating systems into a data warehouse. Loads fail for all kinds of reasons: a source system times out, a schema changes, a database runs out of space, a value doesn't parse.

Each failure creates a ticket containing the job name, environment, timings and the raw error message. Over time we've written knowledge base articles describing the root cause and fix for the failures we've seen.

Today our engineers handle this manually: they read the ticket, search the knowledge base and work out the solution. We want to automate that process.

## What you get

### Knowledge base

An open REST endpoint with no authentication. It returns all articles as a JSON array.

GEThttps://6b17dc06130972d84bdca8a5.mockapi.io/api/v1/articles
          Copy

### Tickets

34 tickets, on the Tickets page of this document.

## What a ticket looks like

One of the tickets you'll work with. They vary in length and detail.

```

```

## What it should do

01

### Understand the ticket

02

### Propose a resolution based on our known articles

The architecture is up to you.

## Requirements

- 1

### Built with Mastra
The project uses the Mastra framework. Documentation: mastra.ai/docs. To make testing easier for us, please use models from Anthropic or OpenAI.

- 2

### It runs, and it works
We'll run your submission ourselves. Unfortunately we can't consider projects we aren't able to run, so please make sure yours does.

- 3

### We may test with our own data
Besides the tickets provided here, we may run your solution on other tickets in the same format. Make it easy for us to point it at new tickets.

- 4

### A short design document
A separate, high-level document explaining your technical solution and the decisions and tradeoffs you made, and why. See the next slide.

## The design document

High level, a few pages at most.

We read this as carefully as the code. We'd like it to cover:

- →

### The solution
How it works end to end, and the main components.

- →

### Decisions and tradeoffs
The choices you made, the alternatives you considered and why you chose as you did. For example, how you retrieve articles.

We'll use this document to discuss your solution with you in the follow-up conversation.

## What to submit

01

### The code
A Git repository or a zipped archive.

02

### The design document
In the repository or sent as a separate file.

You're welcome to use AI coding tools; we do too. What we care about is the decisions you make and being able to talk them through with you in the follow-up conversation.

    All Your BI

## Good luck

We're looking forward to seeing what you build. If anything is unclear, ask us.
      Go to the tickets →

    © 2026 All Your BI

## Tickets

34 tickets.

          Copy all tickets (JSON)
          Download tickets.json
          Expand all

© 2026 All Your BI

  ←

  →



# Tickets (34, from embedded <script id="tickets-data">)

---

```
Ticket INC-52445
PROD - Source table Full

https://pipeline.com/runs/RUN-4150

Job name: <SOURCE_TABLE> Full
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-09-06 03:15:13
End: 2026-09-13 02:21:58
Duration: 601605
Message:
Operation on target Load <SOURCE_TABLE> Full failed: Operation on target fetch_raw_data failed: Operation on target Copy data to Raw layer failed:
```

---

```
Ticket INC-29772
PROD - Daily Load

https://pipeline.com/runs/RUN-2139

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-04 19:30:01
End: 2026-10-04 22:03:32
Duration: 9211
Message:
Operation on target Raw Vault Load Frequent failed: Operation on target TOS Load <ENTITY> Incremental failed: Operation on target Load <ENTITY> Incremental failed: Operation on target create_table failed: Operation on target create_table_helper failed: Operation on target check_job_status failed: Operation on target Fail1 failed: FUNCTION ERROR: Input text cannot be formatted to date Details Invalid format: "04-OCT-26" is malformed at "-OCT-26" Input text 04-OCT-26 PROJECTION_OUTPUT_FIELD_ID 1 ErrorOrigin: EXECUTOR [Error Id: <UUID> on <QUERY_NODE>]
```

---

```
Ticket INC-61750
PROD - Daily Load

https://pipeline.com/runs/RUN-1750

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-05 01:45:00
End: 2026-10-05 02:46:13
Duration: 3673
Message:
Operation on target Data Lake Daily failed: Operation on target Fetch Reference Entities Incremental failed: Operation on target Fetch <SOURCE_TABLE> Incremental failed: Operation on target Fetch <SOURCE_TABLE> Incremental failed: Operation on target fetch_raw_data failed: Operation on target Update ODS table failed: Operation on target Query Select Columns failed: Operation on target Get Status failed: Invoking endpoint failed with HttpStatusCode - '502 : BadGateway', message - 'The server was acting as a gateway or proxy and received an invalid response from the upstream server. Please retry, if the problem persists please verify the request server'
```

---

```
Ticket INC-95319
TEST - Full Load

https://pipeline.com/runs/RUN-4733

Job name: Full Load
Type: Data pipeline
Environment: test
Status: Failed
Start: 2026-09-19 05:15:00
End: 2026-09-19 20:06:37
Duration: 53497
Message:
Operation on target Business Vault Full failed: Operation on target Business Vault <ENTITY> Full failed: Operation on target process_business_vault_virtual_stage failed: Operation on target load_business_vault failed: Operation on target Execute Procedure failed: Execution fail against sql server. Please contact SQL Server team if you need further support. Sql error number: 40197. Error Message: The service has encountered an error processing your request. Please try again. Error code 1104.
```

---

```
Ticket INC-16328
PROD - Databricks Full Load

https://pipeline.com/runs/RUN-5741

Job name: Databricks Full Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-18 19:45:01
End: 2026-10-18 22:22:35
Duration: 9454
Message:
Operation on target Raw Vault Full failed: Operation on target ForEach dataset for terminal dependancies failed: Activity failed because an inner activity failed; Inner activity name: Truncate Staging Table, Error: Failed to execute script. Exception: ''Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=Cannot connect to SQL Database. Please contact SQL server team for further support. Server: '<SQL_SERVER>', Database: '<DATABASE>', User: '<SQL_USER>'. Check the linked service configuration is correct, and make sure the SQL Database firewall allows the integration runtime to access.,Source=Microsoft.DataTransfer.Connectors.MSSQL,''Type=Microsoft.Data.SqlClient.SqlException,Message=Server provided routing information, but timeout already expired.,Source=Framework Microsoft SqlClient Data Provider,''
```

---

```
Ticket INC-19494
PROD - Daily Load

https://pipeline.com/runs/RUN-2307

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-28 22:45:00
End: 2026-10-28 23:20:19
Duration: 2119
Category: Other > Other (rule: default, best guess)
Message:
Operation on target Raw Vault Daily failed: Operation on target Raw Vault CMMS Daily failed: Operation on target Raw Vault <DOMAIN> Daily failed: Operation on target Load Raw <ENTITY> Incremental failed: Operation on target load_raw_vault_incremental_added failed: Operation on target create_table failed: Operation on target create_table_helper failed: Operation on target check_job_status failed: Operation on target Fail1 failed: Folder already exists at path: "<DATA_LAKE>".staging.CMMS.<ENTITY>. Please see attachment for flow details.
```

---

```
Ticket INC-80239
PROD - Daily Load

https://pipeline.com/runs/RUN-4814

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Message:
Operation on target Data Lake Daily failed: Operation on target CMMS Entities Daily failed: Operation on target <DOMAIN> Entities Daily failed: Operation on target Fetch <SOURCE_TABLE> Incremental failed: Operation on target fetch_raw_data_incremental failed: Operation on target fetch_raw_data failed: Operation on target copy_data_to_lake failed: Operation on target Copy Raw Data to Lake CMMS failed: ErrorCode=UserErrorFailedToConnectOdbcSource,'Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=ERROR [42724] [IBM][CLI Driver] SQL1109N  The command was not processed because the database manager failed to load the following DLL: "".  SQLSTATE=42724 ERROR [42724] [IBM][CLI Driver] SQL1109N  The command was not processed because the database manager failed to load the following DLL: "".  SQLSTATE=42724,Source=Microsoft.DataTransfer.Runtime.GenericOdbcConnectors,''Type=System.Data.Odbc.OdbcException,Message=ERROR [42724] [IBM][CLI Driver] SQL1109N  The command was not processed because the database manager failed to load the following DLL: "".  SQLSTATE=42724,Source=,'
```

---

```
Ticket INC-22337
PROD - Frequent Load - End Of Shift

https://pipeline.com/runs/RUN-2654

Job name: Frequent Load - End Of Shift
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-09-17 20:01:02
End: 2026-09-17 20:38:17
Duration: 2235
Message:
Operation on target Raw Vault Frequent - End Of Shift failed: Operation on target Raw Vault <DOMAIN> Frequent failed: Operation on target Load Raw <ENTITY> Incremental failed: Operation on target load_raw_vault_incremental failed: Operation on target create_table failed: Operation on target create_table_helper failed: Operation on target check_job_status failed: Operation on target Fail1 failed: Query job FAILED (jobId: <UUID>). Details: Folder already exists at path: "<DATA_LAKE>".staging.<SOURCE>.<ENTITY>.
```

---

```
Ticket INC-57931
TEST - Daily Load

https://pipeline.com/runs/RUN-7227

Job name: Daily Load
Type: Data pipeline
Environment: test
Status: Failed
Start: 2026-09-30 20:30:00
End: 2026-10-01 01:18:35
Duration: 17315
Message:
Operation on target Raw Vault Load Frequent failed: Operation on target TOS Load <DOMAIN> Incremental failed: Operation on target TOS Load <ENTITY> Incremental failed: Operation on target Load <ENTITY> Incremental failed: Operation on target Process Data failed: Operation on target Copy data from Data Lake to DWH failed: Failure happened on 'Sink' side. ErrorCode=SqlOperationFailed,'Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=A database operation failed. Please search error to get more details.,Source=Microsoft.DataTransfer.ClientLibrary,''Type=System.Data.SqlClient.SqlException,Message=Violation of PRIMARY KEY constraint 'PK_<SCHEMA>_<ENTITY>'. Cannot insert duplicate key in object '<SCHEMA>.<ENTITY>'. The duplicate key value is (<TERMINAL>, <BUSINESS_KEY>). The statement has been terminated.,Source=.Net SqlClient Data Provider,SqlErrorNumber=2627,Class=14,ErrorCode=-2146232060,State=1,Errors=[{Class=14,Number=2627,State=1,Message=Violation of PRIMARY KEY constraint 'PK_<SCHEMA>_<ENTITY>
```

---

```
Ticket INC-86387
PROD - Daily Load

https://pipeline.com/runs/RUN-5554

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-09-19 19:30:00
End: 2026-09-19 19:54:56
Duration: 1496
Message:
Operation on target Data Lake Frequent failed: Operation on target <DOMAIN> Entities Incremental failed: Operation on target Fetch Raw <SOURCE_TABLE> Incremental failed: Operation on target fetch_raw_data_tos_incremental_ods failed: Operation on target Get Last Modified failed: ErrorCode=UserErrorFailedToConnectOdbcSource,'Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=ERROR [HY000] [Apache Arrow][Flight SQL] (100) Flight returned timeout error, with message: Deadline Exceeded ERROR [HY000] [Apache Arrow][Flight SQL] (100) Flight returned timeout error, with message: Deadline Exceeded,Source=Microsoft.DataTransfer.Runtime.GenericOdbcConnectors,''Type=System.Data.Odbc.OdbcException,Message=ERROR [HY000] [Apache Arrow][Flight SQL] (100) Flight returned timeout error, with message: Deadline Exceeded ERROR [HY000] [Apache Arrow][Flight SQL] (100) Flight returned timeout error, with message: Deadline Exceeded,Source=,'
```

---

```
Ticket INC-17602
TEST - Full Load

https://pipeline.com/runs/RUN-8428

Job name: Full Load
Type: Data pipeline
Environment: test
Status: Failed
Start: 2026-10-24 20:45:00
End: 2026-10-24 21:21:36
Duration: 2196
Category: Other > Other (rule: default, best guess)
Message:
Operation on target Raw Vault Full failed: Operation on target Raw Vault CMMS Full failed: Operation on target Raw Vault <ENTITY> Full failed: Operation on target Load Raw <ENTITY> Full failed: Operation on target load_raw_vault_full failed: Operation on target create_table failed: Operation on target create_table_helper failed: Operation on target check_job_status failed: Operation on target Fail1 failed: FUNCTION ERROR: Input text cannot be formatted to date Details Cannot parse "0000-00-00 00:00:00": Value 0 for monthOfYear must be in the range [1,12] Input text 0000-00-00 00:00:00 [Error Id: <UUID> on <QUERY_NODE>] Please see attachment for flow details.
```

---

```
Ticket INC-76510
PROD - Databricks Daily Load

https://pipeline.com/runs/RUN-6977

Job name: Databricks Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-09-21 12:45:00
End: 2026-09-21 16:16:11
Duration: 12671
Message:
Operation on target Deletion Detection failed: Operation on target ForEach dataset for terminal failed: Activity failed because an inner activity failed; Inner activity name: Switch, Error: Activity failed because an inner activity failed
```

---

```
Ticket INC-38140
PROD - Daily Load

https://pipeline.com/runs/RUN-3664

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-20 01:45:01
End: 2026-10-20 03:10:42
Duration: 5141
Category: Other > Other (rule: default, best guess)
Message:
Operation on target Fail - Central MW Daily Load failed: Central MW Daily Load failed - see the Central MW child pipeline run for details. Data Mart still ran.
```

---

```
Ticket INC-14914
TEST - Daily Load

https://pipeline.com/runs/RUN-7065

Job name: Daily Load
Type: Data pipeline
Environment: test
Status: Failed
Start: 2026-09-16 20:45:00
End: 2026-09-16 20:47:27
Duration: 147
Message:
Operation on target log_pipeline_start failed: Operation on target Log Pipeline Start failed: Execution fail against sql server. Please contact SQL Server team if you need further support. Sql error number: 229. Error Message: The EXECUTE permission was denied on the object 'udp_InsertWatermark', database '<DATABASE>', schema 'adm'.
```

---

```
Ticket INC-21265
PROD - Daily Load

https://pipeline.com/runs/RUN-6820

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-09-14 03:15:00
End: 2026-09-15 03:34:38
Duration: 87578
Message:
Operation on target Central Incremental Load failed: Operation on target Central <ENTITY> Incremental failed: Operation on target Central <ENTITY> Dynamic entity load failed: Operation on target Upload entity to Central failed: Operation on target Upload to landing store failed: Failure happened on 'Source' side. ErrorCode=UserErrorWriteFailedFileOperation,'Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=The file operation is failed, upload file failed at path: '<TERMINAL>/inbox/2026_09_14_10_09_10_<ENTITY>_incremental.parquet'.,Source=Microsoft.DataTransfer.Common,''Type=System.Data.SqlClient.SqlException,Message=A severe error occurred on the current command. The results, if any, should be discarded. A severe error occurred on the current command. The results, if any, should be discarded.,Source=.Net SqlClient Data Provider,SqlErrorNumber=0,Class=11,ErrorCode=-2146232060,State=0,Errors=[{Class=11,Number=0,State=0,Message=A severe error occurred on the current comma
```

---

```
Ticket INC-66838
PROD - Daily Load

https://pipeline.com/runs/RUN-4432

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-11-18 19:30:00
End: 2026-11-18 19:52:32
Duration: 1352
Category: Source system > Unavailable (rule: source_unavailable)
Message:
Operation on target Data Lake Frequent failed: Operation on target <DOMAIN> Entities Incremental failed: Operation on target Fetch Raw <SOURCE_TABLE> Incremental failed: Operation on target fetch_raw_data_tos_incremental_ods failed: Operation on target Get Last Modified failed: ErrorCode=UserErrorFailedToConnectOdbcSource,'Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=ERROR [HY000] [Apache Arrow][Flight SQL] (100) Flight returned timeout error, with message: Deadline Exceeded ERROR [HY000] [Apache Arrow][Flight SQL] (100) Flight returned timeout error, with message: Deadline Exceeded,Source=Microsoft.DataTransfer.Runtime.GenericOdbcConnectors,''Type=System.Data.Odbc.OdbcException,Message=ERROR [HY000] [Apache Arrow][Flight SQL] (100) Flight returned timeout error, with message: Deadline Exceeded ERROR [HY000] [Apache Arrow][Flight SQL] (100) Flight returned timeout error, with message: Deadline Exceeded,Source=,'
```

---

```
Ticket INC-64810
PROD - Full Load

https://pipeline.com/runs/RUN-5374

Job name: Full Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-09-13 03:15:00
End: 2026-09-13 04:29:35
Duration: 4475
Message:
InternalServerError executing request
```

---

```
Ticket INC-19156
PROD - Daily Load

https://pipeline.com/runs/RUN-2169

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-08 00:30:01
End: 2026-10-08 01:31:22
Duration: 3681
Message:
Operation on target Raw Vault Daily failed: Operation on target Raw Vault <DOMAIN> Daily failed: Operation on target Load Raw <ENTITY> Incremental failed: Operation on target load_raw_vault_incremental failed: Operation on target process_data failed: Operation on target Load staging data in to datavault failed: Execution fail against sql server. Please contact SQL Server team if you need further support. Sql error number: 0. Error Message: A severe error occurred on the current command. The results, if any, should be discarded. A severe error occurred on the current command. The results, if any, should be discarded.
```

---

```
Ticket INC-41544
PROD/TEST - Data Mart - Dimension full load procedure does not exist

https://pipeline.com/runs/RUN-3803

Job name: Full Load
Type: Data pipeline
Environment: prod+test
Status: Failed
Message:
Operation on target Data Mart Load With Parameters failed: Execution fail against sql server. Please contact SQL Server team if you need further support. Sql error number: 2812. Error Message: Could not find stored procedure 'dm.udp_default_full_load_<ENTITY>_DIM_table'.

Description:
PROD and TEST full load is failing. Server could not find the stored procedure for the full load of a data mart dimension.
```

---

```
Ticket INC-21889
PROD - Frequent Load - End Of Shift

https://pipeline.com/runs/RUN-9751

Job name: Frequent Load - End Of Shift
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-11-19 20:01:00
End: 2026-11-19 20:04:33
Duration: 213
Category: Other > Other (rule: default, best guess)
Message:
Operation on target Raw Vault Frequent - End Of Shift failed: Operation on target Load Raw <ENTITY> Incremental failed: Operation on target Write to lake failed: ErrorCode=AdlsGen2OperationFailed,'Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=ADLS Gen2 operation failed for: Operation returned an invalid status code 'Forbidden'. Account: '<STORAGE_ACCOUNT>'. FileSystem: '<DATA_LAKE>'. Path: 'raw/<SOURCE>/<ENTITY>/2026/11/19/part-0000.parquet'. ErrorCode: 'AuthorizationPermissionMismatch'. Message: 'This request is not authorized to perform this operation using this permission.'
```

---

```
Ticket INC-82226
PROD - Full Load

https://pipeline.com/runs/RUN-5010

Job name: Full Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-09-20 00:30:01
End: 2026-09-20 10:28:07
Duration: 35886
Message:
Operation on target Central MW Full Load failed: Operation on target <DOMAIN> Entities Central MW Full Load failed: Operation on target Central <ENTITY> Full failed: Operation on target Upload entity to Central failed: Operation on target Upload to landing store failed: Failure happened on 'Source' side. ErrorCode=UserErrorSourceQueryTimeout,'Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=Query source database timeout after '7200' seconds.,Source=Microsoft.DataTransfer.DataContracts,''Type=System.TimeoutException,Message=,Source=Microsoft.DataTransfer.DataContracts,'
```

---

```
Ticket INC-65642
PROD - Databricks Daily Load

https://pipeline.com/runs/RUN-3677

Job name: Databricks Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-01 12:45:01
End: 2026-10-01 15:14:42
Duration: 8981
Message:
Operation on target Central MW Daily Load failed: Operation on target <DOMAIN> Entities Central MW Daily Load failed: Operation on target Central <ENTITY> Incremental failed: Operation on target Upload entity to Central failed: Operation on target Wait for non-empty file failed: Activity timed out
```

---

```
Ticket INC-17747
PROD - Central upload - NULL keys in entity

https://pipeline.com/runs/RUN-8573

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Message:
Operation on target Central <ENTITY> Incremental failed: Operation on target Upload entity to Central failed: Operation on target Validation failed failed: Found 9349x NULL values in column: <KEY_COLUMN_1>, Found 874x NULL values in column: <KEY_COLUMN_2>
```

---

```
Ticket INC-84115
TEST - Full Load

https://pipeline.com/runs/RUN-7216

Job name: Full Load
Type: Data pipeline
Environment: test
Status: Failed
Start: 2026-10-11 20:45:00
End: 2026-10-11 20:45:41
Duration: 41
Category: Integration runtime > Unavailable (rule: ir_offline)
Message:
Operation on target Data Lake Full failed: Operation on target Fetch Raw TOS Data Full failed: Operation on target fetch_raw_data failed: Operation on target Copy data to Raw layer failed: ErrorCode=UserErrorSelfHostedIntegrationRuntimeOffline,'Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=The self-hosted integration runtime '<IR_NAME>' is offline. Make sure the integration runtime is online and registered.,Source=Microsoft.DataTransfer.TransferTask,'
```

---

```
Ticket INC-26226
PROD - Databricks Full Load

https://pipeline.com/runs/RUN-5422

Job name: Databricks Full Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-25 20:45:00
End: 2026-10-26 00:07:21
Duration: 12141
Category: Other > Other (rule: default, best guess)
Message:
Operation on target Raw Vault Full failed: Operation on target ForEach dataset for terminal dependancies failed: Activity failed because an inner activity failed; Inner activity name: trigger_incremental_transform_dependencies, Error: Operation on target Transform Layer failed: Transform job execution failed with error state: Terminated, error message: Workload failed, see run output for details. For more details please check the run page url: https://pipeline.com/jobs/run/0000. Please see attachment for flow details.
```

---

```
Ticket INC-39260
TEST - Databricks Daily Load

https://pipeline.com/runs/RUN-4598

Job name: Databricks Daily Load
Type: Data pipeline
Environment: test
Status: Failed
Start: 2026-10-07 23:45:00
End: 2026-10-08 00:35:32
Duration: 3032
Message:
Operation on target Data Lake Daily failed: Operation on target ForEach source table failed: Activity failed because an inner activity failed; Inner activity name: Switch, Error: Activity failed because an inner activity failed
```

---

```
Ticket INC-92657
PROD - Daily Load

https://pipeline.com/runs/RUN-6313

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Message:
Operation on target Data Mart <DOMAIN> Daily failed: Operation on target Load <ENTITY> FACT Incremental failed: Operation on target load_data_mart_table failed: Operation on target Load Data Mart Table failed: Violation of PRIMARY KEY constraint 'PK_dm_<ENTITY>_FACT'. Cannot insert duplicate key in object 'dm.<ENTITY> FACT'. The duplicate key value is (<HASH>).
```

---

```
Ticket INC-92238
TEST - Databricks Daily Load

https://pipeline.com/runs/RUN-1916

Job name: Databricks Daily Load
Type: Data pipeline
Environment: test
Status: Failed
Start: 2026-10-14 13:01:01
End: 2026-10-14 13:38:47
Duration: 2266
Message:
Operation on target Data Lake Daily failed: Operation on target ForEach source table failed: Activity failed because an inner activity failed; Inner activity name: Switch, Error: Activity failed because an inner activity failed
```

---

```
Ticket INC-86414
PROD - Daily Load

https://pipeline.com/runs/RUN-4752

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-09-11 20:45:00
End: 2026-09-11 21:37:44
Duration: 3164
Message:
Operation on target TOS Raw Vault Daily failed: Operation on target Raw Vault <DOMAIN> Frequent failed: Operation on target Load Raw <ENTITY> Incremental failed: Operation on target load_raw_vault_incremental failed: Operation on target create_table failed: Operation on target create_table_helper failed: Operation on target check_job_status failed: Operation on target Fail1 failed: Folder already exists at path: "<DATA_LAKE>".staging.<SOURCE>.<ENTITY>.
```

---

```
Ticket INC-18108
PROD - Daily Load

https://pipeline.com/runs/RUN-1525

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-11-04 19:30:00
End: 2026-11-04 19:31:12
Duration: 72
Category: Other > Other (rule: default, best guess)
Message:
Operation on target Get Connection Secrets failed: Operation on target Get Secret failed: ErrorCode=SecretNotAccessible,'Type=Microsoft.DataTransfer.Common.Shared.HybridDeliveryException,Message=The secret '<SECRET_NAME>' in vault '<KEY_VAULT>' is disabled or has expired (expiry: 2026-11-04T00:00:00Z). Operation returned an invalid status code 'Forbidden'.,Source=Microsoft.DataTransfer.Common,'
```

---

```
Ticket INC-85642
PROD - Daily Load

https://pipeline.com/runs/RUN-6168

Job name: Daily Load
Type: Data pipeline
Environment: prod
Status: Failed
Start: 2026-10-26 01:30:00
End: 2026-10-26 01:33:05
Duration: 185
Category: Other > Other (rule: default, best guess)
Message:
Operation on target log_pipeline_start failed: Operation on target Log Pipeline Start failed: Execution fail against sql server. Please contact SQL Server team if you need further support. Sql error number: 2627. Error Message: Violation of PRIMARY KEY constraint 'PK_adm_Watermark'. Cannot insert duplicate key in object 'adm.Watermark'. The duplicate key value is (<PIPELINE_NAME>, 2026-10-26 02:00:00).
```

---

```
Ticket INC-86748
TEST - Daily Load

https://pipeline.com/runs/RUN-7572

Job name: Daily Load
Type: Data pipeline
Environment: test
Status: Failed
Start: 2026-09-30 05:15:01
End: 2026-10-01 06:11:42
Duration: 89801
Message:
Operation on target Business Vault Daily failed: Operation on target <ENTITY> Incremental failed: Operation on target process_business_vault_virtual_stage failed: Operation on target load_business_vault failed: Operation on target Execute Procedure failed: Execution fail against sql server. Please contact SQL Server team if you need further support. Sql error number: 40197. Error Message: The service has encountered an error processing your request. Please try again. Error code 1104.
```

---

```
Ticket INC-61993
PROD - Yard volume wrong data

https://pipeline.com/runs/RUN-5386

Job name: 
Type: Data pipeline
Environment: prod
Status: Failed
Category: Data quality

Description:
A user at the terminal reported misalignment in the yard occupancy data. The volume in the yard differs from what the terminal reports: about 5000 TEUs are missing in the data warehouse compared to the same yard blocks they shared. Differences per yard block are in the attached Excel (Analysis tab). No particular yard block contains the issue; no correlation to 45' containers. Steps: data analyzed for 7 May at 11:00; all yard blocks seem to have some data missing.
```

---

```
Ticket INC-16499
TEST - Full Load

https://pipeline.com/runs/RUN-2084

Job name: Full Load
Type: Data pipeline
Environment: test
Status: Failed
Start: 2026-09-13 13:01:01
End: 2026-09-13 14:08:16
Duration: 4035
Message:
Operation on target Data Mart Full failed: Operation on target Data Mart <DOMAIN> Full failed: Operation on target Load <ENTITY> DIM Full failed: Operation on target load_data_mart_table failed: Operation on target Load Data Mart Table failed: Violation of PRIMARY KEY constraint 'PK_dm_<ENTITY>_DIM'. Cannot insert duplicate key in object 'dm.<ENTITY> DIM'. The duplicate key value is (<HASH>).
```


# Knowledge base (27 articles, GET https://6b17dc06130972d84bdca8a5.mockapi.io/api/v1/articles, fetched 2026-12-24)

```json
[
  {
    "id": "KB-001",
    "title": "Load fails because the staging folder already exists in the query engine",
    "category": "Query engine / staging",
    "last_updated": "2026-11-14",
    "symptoms": "Raw Vault load (daily, frequent or end-of-shift) fails in the create-table step. The staging dataset for one entity cannot be created because a folder or dataset with the same path is still present from a previous, interrupted run.",
    "error_signatures": [
      "staging folder exists",
      "create table step fails"
    ],
    "root_cause": "A previous run was cancelled or timed out after the staging folder was created but before it was cleaned up. The next run tries to CREATE TABLE on the same path and the query engine refuses because the folder is not empty.",
    "resolution_steps": [
      "Identify the entity from the path in the error (staging.<SOURCE>.<ENTITY>).",
      "Drop the leftover staging dataset/folder for that entity only (DROP TABLE IF EXISTS on the staging path, or delete the folder in the lake).",
      "Rerun the failed pipeline from the failed activity; do not rerun the whole parent if other entities already succeeded.",
      "If the same entity fails this way 3+ times in a week, check whether the previous run is being killed by a timeout and raise the timeout instead."
    ],
    "tags": [
      "staging",
      "query-engine",
      "raw-vault",
      "rerun"
    ]
  },
  {
    "id": "KB-002",
    "title": "Source system query timeouts (Flight SQL 'Deadline Exceeded')",
    "category": "Source system / availability",
    "last_updated": "2026-11-23",
    "symptoms": "Incremental fetch from the terminal operating system fails while reading metadata or the last-modified watermark. The ODBC Flight SQL connector returns a timeout. Usually happens in the evening load window and clears on its own.",
    "error_signatures": [
      "source endpoint timeout",
      "deadline exceeded"
    ],
    "root_cause": "The source system's Flight SQL endpoint is overloaded or briefly unavailable (often during the source's own batch jobs). This is not a defect in our pipeline.",
    "resolution_steps": [
      "Check whether the source endpoint is reachable now (simple metadata query).",
      "If reachable, rerun the failed pipeline. Most occurrences succeed on the first rerun.",
      "If it fails again within the same day, contact the terminal's source-system team and ask whether a maintenance or batch window overlaps our schedule.",
      "Record the occurrence; three or more per week for the same terminal justifies moving the schedule."
    ],
    "tags": [
      "source-system",
      "timeout",
      "flight-sql",
      "transient"
    ]
  },
  {
    "id": "KB-003",
    "title": "Target SQL database resource limit reached (error 40197 with code 1104 / 8645)",
    "category": "Database / capacity",
    "last_updated": "2026-10-22",
    "symptoms": "Business Vault procedures or uploads fail with 'The service has encountered an error processing your request. Please try again.' and an inner error code. Typically during full loads or heavy incremental windows on TEST.",
    "error_signatures": [
      "40197"
    ],
    "root_cause": "The Azure SQL database ran out of a resource: code 1104 means the data/log file has no free space; code 8645 means a query timed out waiting for memory. The TEST databases run on a smaller tier than PROD, so this is far more common on TEST.",
    "resolution_steps": [
      "Read the inner error code: 1104 = storage, 8645 = memory.",
      "For 1104: check the database size against its max size; shrink the log or increase max size / tier.",
      "For 8645: check for concurrent heavy loads; stagger the schedule or scale up the tier temporarily.",
      "Rerun the failed activity after the resource has been freed."
    ],
    "tags": [
      "sql",
      "capacity",
      "40197",
      "test-environment"
    ]
  },
  {
    "id": "KB-004",
    "title": "'A severe error occurred on the current command' during SQL load steps",
    "category": "Database / transient",
    "last_updated": "2026-11-02",
    "symptoms": "A load step that writes to the target SQL database (data mart table, staging-to-vault, upload view) fails with a generic 'severe error' and SQL error number 0. No inner error code is given.",
    "error_signatures": [
      "severe error",
      "error number 0"
    ],
    "root_cause": "The SQL connection was dropped mid-command, usually by a platform event (failover, scaling, maintenance) on the Azure SQL side. It is transient in the vast majority of cases.",
    "resolution_steps": [
      "Check the database's activity log / resource health for a failover or scaling event at the time of failure.",
      "Rerun the failed activity.",
      "If the failure repeats at the same step with no platform event, capture the statement being executed and check it for very long runtime or blocking."
    ],
    "tags": [
      "sql",
      "transient",
      "rerun"
    ]
  },
  {
    "id": "KB-005",
    "title": "Duplicate hash key when loading a data mart dimension or fact",
    "category": "Data mart / data quality",
    "last_updated": "2026-10-05",
    "symptoms": "Data mart load fails with a primary-key violation on a DIM or FACT table. The duplicate value is a hash key.",
    "error_signatures": [
      "duplicate hash key",
      "PK violation in dm"
    ],
    "root_cause": "Two source rows produce the same business key after hashing. Common causes: the source started sending the same entity twice with different timestamps, a mapping table has overlapping validity periods, or a recent model change dropped a column from the hash key.",
    "resolution_steps": [
      "Take the duplicate hash from the error and find the contributing rows in the staging/vault layer.",
      "Determine which column differs between the rows. If it's a validity/timestamp column, fix the deduplication (keep latest) in the data mart view.",
      "If it's a mapping table (e.g. asset or calendar mapping) with overlapping periods, correct the mapping and inform the terminal.",
      "Redeploy the view, then rerun the data mart load for that table."
    ],
    "tags": [
      "data-mart",
      "duplicate",
      "primary-key",
      "hash"
    ]
  },
  {
    "id": "KB-006",
    "title": "Duplicate business key when copying from data lake to staging",
    "category": "Staging / data quality",
    "last_updated": "2026-10-01",
    "symptoms": "Copy from the data lake into a staging table fails on the sink side with SQL error 2627. The duplicate value is a readable business key (terminal code plus an identifier), not a hash.",
    "error_signatures": [
      "duplicate business key",
      "2627 on sink"
    ],
    "root_cause": "The source extract contains the same business key twice in one batch (e.g. a record updated twice between watermarks).",
    "resolution_steps": [
      "Query the raw lake file for the key from the error and confirm there are multiple versions.",
      "Make sure the staging copy deduplicates on the business key keeping the latest modification timestamp.",
      "Rerun the incremental load."
    ],
    "tags": [
      "staging",
      "duplicate",
      "2627"
    ]
  },
  {
    "id": "KB-007",
    "title": "Full load fails: default full-load stored procedure not found",
    "category": "Deployment",
    "last_updated": "2026-08-20",
    "symptoms": "Full load of a data mart dimension fails immediately because the generated stored procedure does not exist. Often seen on TEST right after a release, and sometimes on both TEST and PROD.",
    "error_signatures": [
      "missing full-load proc",
      "2812"
    ],
    "root_cause": "A new or renamed data mart table was deployed without its generated full-load procedure. The code generator was not run, or the generated file was not included in the database project.",
    "resolution_steps": [
      "Run the code generator for the affected table and confirm the procedure file is created.",
      "Make sure the file is included in the database project and deploy it to the environment.",
      "Rerun the full load."
    ],
    "tags": [
      "deployment",
      "stored-procedure",
      "2812"
    ]
  },
  {
    "id": "KB-008",
    "title": "EXECUTE permission denied on the watermark procedure",
    "category": "Database / permissions",
    "last_updated": "2026-10-15",
    "symptoms": "Pipeline fails within seconds at the 'Log pipeline start' step with SQL error 229 on the watermark procedure in the 'adm' schema.",
    "error_signatures": [
      "watermark proc permission",
      "229"
    ],
    "root_cause": "The pipeline's database user lost (or never received) EXECUTE rights on the admin schema. Usually caused by a database redeploy that recreated the schema or roles without the grant script.",
    "resolution_steps": [
      "Run the grant script for the pipeline user on schema 'adm' (GRANT EXECUTE ON SCHEMA::adm TO <pipeline user>).",
      "Add the grant to the post-deployment script if it's missing so the next deploy keeps it.",
      "Rerun the pipeline. Verify on TEST first, then publish to PROD."
    ],
    "tags": [
      "permissions",
      "229",
      "deployment"
    ]
  },
  {
    "id": "KB-009",
    "title": "Generic 'inner activity failed' in a ForEach/Switch loop",
    "category": "Orchestration",
    "last_updated": "2026-11-03",
    "symptoms": "Parent pipeline (deletion detection, data lake daily) fails with 'Activity failed because an inner activity failed; Inner activity name: Switch'. The parent message contains no root cause.",
    "error_signatures": [
      "inner activity failed",
      "Switch"
    ],
    "root_cause": "The parent only reports that one iteration failed. The real error is in the child activity run for one dataset/table.",
    "resolution_steps": [
      "Open the pipeline run and drill into the ForEach iterations; find the failed iteration and its child activity error.",
      "Search the knowledge base again using the child error, not the parent message.",
      "If the child error is transient (timeout, connection), rerun only the failed iteration.",
      "Update the ticket with the real child error so it can be matched next time."
    ],
    "tags": [
      "orchestration",
      "wrapper-error",
      "foreach"
    ]
  },
  {
    "id": "KB-010",
    "title": "Transform layer job terminated ('Workload failed, see run output')",
    "category": "Transform / compute",
    "last_updated": "2026-11-26",
    "symptoms": "The incremental transform step that runs after Raw Vault fails because the external transform job ended in state 'Terminated'. The pipeline message only links to the job run.",
    "error_signatures": [
      "transform job terminated"
    ],
    "root_cause": "The transform job failed inside the compute cluster. The most common causes are a schema change in an upstream raw table, cluster start-up failure (quota), and out-of-memory on large full loads.",
    "resolution_steps": [
      "Open the job run page from the error and read the actual exception in the run output.",
      "Cluster could not start / quota: rerun later or ask for quota increase.",
      "Schema mismatch: update the transform to the new upstream schema and redeploy.",
      "Out-of-memory: increase the cluster size for the full-load job, or process in partitions."
    ],
    "tags": [
      "transform",
      "compute",
      "wrapper-error"
    ]
  },
  {
    "id": "KB-011",
    "title": "Date/timestamp values in the source cannot be parsed in the staging view",
    "category": "Query engine / data quality",
    "last_updated": "2026-10-28",
    "symptoms": "Raw Vault load fails in the create-table step with 'Input text cannot be formatted to date'. The offending value is shown, e.g. '0000-00-00 00:00:00' or '04-OCT-26'.",
    "error_signatures": [
      "cannot be formatted to date"
    ],
    "root_cause": "The source system started sending a date in a different format, or uses zero-dates as 'empty'. The staging view uses a strict TO_TIMESTAMP with a single format.",
    "resolution_steps": [
      "Look at the offending value in the error.",
      "Zero-dates: change the staging view to map them to NULL (CASE WHEN value LIKE '0000-%' THEN NULL ...).",
      "New format (e.g. DD-MON-YY): use a lenient parse or try multiple formats; check with the terminal how many rows use the new format.",
      "Deploy the view change to TEST and PROD. A view-only change can be deployed without a full release, but verify that the deployment tool actually succeeded (it has reported green while failing before).",
      "Rerun the failed load."
    ],
    "tags": [
      "date-parsing",
      "staging",
      "query-engine",
      "source-change"
    ]
  },
  {
    "id": "KB-012",
    "title": "Central upload validation: NULL values in key columns",
    "category": "Central upload / validation",
    "last_updated": "2026-09-12",
    "symptoms": "Upload of an entity to Central fails in the validation step with 'Found Nx NULL values in column: <key column>'. Only that entity's upload stops; the rest of the load is unaffected.",
    "error_signatures": [
      "NULL key columns in upload view"
    ],
    "root_cause": "The middleware view joins to a reference dimension (e.g. yard, area, equipment) and some rows don't find a match, so their business key is NULL. Usually new reference data at the terminal that hasn't been mapped yet.",
    "resolution_steps": [
      "Query the upload view for rows where the key column is NULL and inspect the source values.",
      "If reference data is missing, add the mapping (or ask the terminal to provide it).",
      "If the join is wrong, fix the middleware view.",
      "Rerun the entity upload."
    ],
    "tags": [
      "central-upload",
      "validation",
      "null-keys",
      "middleware"
    ]
  },
  {
    "id": "KB-013",
    "title": "Central upload validation: values not in the allowed list",
    "category": "Central upload / validation",
    "last_updated": "2026-11-19",
    "symptoms": "Upload to Central fails because a classification column contains a value outside the agreed list of allowed values.",
    "error_signatures": [
      "value not in allowed list"
    ],
    "root_cause": "The terminal introduced a new code in the source system, and the middleware view passes it through unmapped. The Central interface only accepts the agreed code list.",
    "resolution_steps": [
      "Note the unexpected value(s) and the allowed list from the error.",
      "Ask the terminal/business which allowed value the new code should map to.",
      "Add the mapping in the middleware view (or map to UNKNOWN as a temporary measure if allowed).",
      "Rerun the entity upload."
    ],
    "tags": [
      "central-upload",
      "validation",
      "code-list",
      "mapping"
    ]
  },
  {
    "id": "KB-014",
    "title": "Cannot connect to the target SQL database (unavailable / login timeout)",
    "category": "Database / availability",
    "last_updated": "2026-11-21",
    "symptoms": "Pipeline fails at the first SQL step (get watermark, truncate staging) with 'Cannot connect to SQL Database'. Inner message is 'is not currently available' or 'Server provided routing information, but timeout already expired'.",
    "error_signatures": [
      "SQL DB not available",
      "routing timeout"
    ],
    "root_cause": "The target Azure SQL database was unavailable for a short period (platform maintenance, failover or auto-pause/resume). The connection itself is configured correctly.",
    "resolution_steps": [
      "Check the database's resource health for an availability event at the failure time.",
      "If the database is online now, rerun the pipeline.",
      "If it is paused (serverless), check the auto-pause setting. PROD should not auto-pause."
    ],
    "tags": [
      "sql",
      "availability",
      "connection",
      "transient"
    ]
  },
  {
    "id": "KB-015",
    "title": "Cannot reach the on-premises source database (network-related error)",
    "category": "Source system / network",
    "last_updated": "2026-12-05",
    "symptoms": "Data lake fetch from the terminal's on-premises database fails with 'A network-related or instance-specific error occurred'. The server in the error is an internal IP of the terminal, not our cloud database.",
    "error_signatures": [
      "network-related error",
      "on-prem source unreachable"
    ],
    "root_cause": "The connection from the self-hosted integration runtime to the terminal's network is down: VPN tunnel, firewall change, or source server restarted.",
    "resolution_steps": [
      "Confirm the self-hosted integration runtime is online.",
      "Test connectivity from the integration runtime machine to the source host/port.",
      "If unreachable, contact the terminal's IT team (VPN/firewall). This is not fixable from our side.",
      "Once restored, rerun the full/daily load."
    ],
    "tags": [
      "source-system",
      "network",
      "vpn",
      "on-premises"
    ]
  },
  {
    "id": "KB-016",
    "title": "Parent load reports 'Central MW child pipeline failed'",
    "category": "Orchestration",
    "last_updated": "2026-10-21",
    "symptoms": "Daily or full load ends in a 'Fail - Central MW ... Load' activity with a message pointing to the child pipeline. The data mart may have completed successfully.",
    "error_signatures": [
      "child pipeline failed",
      "MW wrapper failure"
    ],
    "root_cause": "This is a deliberate fail-at-the-end activity. The middleware upload to Central ran as a separate child pipeline and failed, so the parent is marked failed after the data mart finished.",
    "resolution_steps": [
      "Open the child pipeline run and get the actual error.",
      "Match that error against the knowledge base (usually a Central upload validation or availability article).",
      "Rerun only the child Central MW pipeline; do not rerun the full daily load."
    ],
    "tags": [
      "orchestration",
      "wrapper-error",
      "central-upload"
    ]
  },
  {
    "id": "KB-017",
    "title": "Central landing endpoint unavailable or not responding",
    "category": "Central upload / availability",
    "last_updated": "2026-11-08",
    "symptoms": "Upload to Central fails in the 'Send file and Announce' or 'Wait for non-empty file' step: the announce call returns 'The service is unavailable' or the wait activity times out.",
    "error_signatures": [
      "announce failed",
      "landing service down"
    ],
    "root_cause": "The Central landing/announcement service was down or slow. The terminal data is fine.",
    "resolution_steps": [
      "Check the Central platform status channel for an incident.",
      "If resolved, rerun the Central upload child pipeline.",
      "If 'wait for non-empty file' timed out but the service is up, check that the export file was actually written. An empty export points to a source-side problem instead."
    ],
    "tags": [
      "central-upload",
      "availability",
      "external-dependency"
    ]
  },
  {
    "id": "KB-018",
    "title": "Central full upload times out querying the source view (7200 s)",
    "category": "Central upload / performance",
    "last_updated": "2026-09-24",
    "symptoms": "A full upload of a large entity to Central fails after exactly 2 hours with 'Query source database timeout after 7200 seconds'.",
    "error_signatures": [
      "7200 seconds"
    ],
    "root_cause": "The middleware view for the entity is too slow on a full history (missing index, or the view recomputes heavy aggregations).",
    "resolution_steps": [
      "Look at the execution plan of the upload view for the entity.",
      "Add the missing index, or materialize the heavy part into a table that is refreshed in the data mart load.",
      "Temporarily, run the full upload in date-range chunks.",
      "Rerun the full upload."
    ],
    "tags": [
      "performance",
      "timeout",
      "central-upload",
      "full-load"
    ]
  },
  {
    "id": "KB-019",
    "title": "Out-of-memory when copying a large table from the Oracle source",
    "category": "Source system / copy",
    "last_updated": "2026-09-29",
    "symptoms": "Full copy of a large source table fails on the source side with System.OutOfMemoryException from the Oracle managed data access driver. Often after the copy has run for a long time.",
    "error_signatures": [
      "OutOfMemoryException",
      "Oracle"
    ],
    "root_cause": "The self-hosted integration runtime buffers too much data from a very wide/large table (often with LOB columns) in a single copy.",
    "resolution_steps": [
      "Enable partitioned copy (dynamic range on a numeric key or date) for the table.",
      "Exclude unused LOB columns from the source query.",
      "Check the integration runtime machine's memory; add memory or reduce concurrent copies.",
      "Rerun the full load for this table only."
    ],
    "tags": [
      "oracle",
      "memory",
      "integration-runtime",
      "full-load"
    ]
  },
  {
    "id": "KB-020",
    "title": "IBM DB2 driver fails to load on the integration runtime (SQL1109N)",
    "category": "Integration runtime / drivers",
    "last_updated": "2026-09-29",
    "symptoms": "Copy from the DB2-based maintenance system fails with SQL1109N: the database manager failed to load a DLL.",
    "error_signatures": [
      "SQL1109N",
      "DB2 DLL"
    ],
    "root_cause": "The IBM CLI driver installation on the self-hosted integration runtime is broken or missing after a machine update/reboot (PATH or installation removed).",
    "resolution_steps": [
      "Log on to the integration runtime machine and check the IBM driver installation and PATH.",
      "Reinstall/repair the IBM Data Server driver and restart the integration runtime service.",
      "Test the linked service connection, then rerun."
    ],
    "tags": [
      "db2",
      "driver",
      "integration-runtime"
    ]
  },
  {
    "id": "KB-021",
    "title": "Column not found when updating the ODS table after a source schema change",
    "category": "Source system / schema change",
    "last_updated": "2026-10-05",
    "symptoms": "Fetch of a source table fails in the 'Update ODS table' step with \"Column '<name>' not found in any table\".",
    "error_signatures": [
      "column not found",
      "source schema change"
    ],
    "root_cause": "The source system renamed or removed a column; our ODS insert still references the old column name.",
    "resolution_steps": [
      "Compare the current source table schema with the ODS table definition.",
      "Update the column mapping (and the ODS table if the column was added/renamed).",
      "Ask the terminal whether the change is permanent and whether historic data is affected.",
      "Redeploy and rerun the fetch."
    ],
    "tags": [
      "schema-change",
      "source-system",
      "ods"
    ]
  },
  {
    "id": "KB-022",
    "title": "Source API returns 502 Bad Gateway during reference data fetch",
    "category": "Source system / transient",
    "last_updated": "2026-10-05",
    "symptoms": "Fetch of a reference table through the source system's REST endpoint fails with HttpStatusCode 502 BadGateway.",
    "error_signatures": [
      "502",
      "bad gateway"
    ],
    "root_cause": "Transient failure of the source system's API gateway.",
    "resolution_steps": [
      "Rerun the pipeline. Reruns are normally successful.",
      "If it fails again, check with the terminal's IT whether the API is down."
    ],
    "tags": [
      "source-system",
      "api",
      "transient",
      "rerun"
    ]
  },
  {
    "id": "KB-023",
    "title": "Catalog commit conflict when refreshing table metadata",
    "category": "Query engine / concurrency",
    "last_updated": "2026-09-25",
    "symptoms": "A metadata refresh in the query engine fails with a reference conflict exception: the table's metadata key 'has conflicting put-operation from commit ...'.",
    "error_signatures": [
      "conflicting put-operation"
    ],
    "root_cause": "Optimistic-concurrency conflict in the table catalog: two jobs committed metadata for the same table at the same moment. Not a data or code defect, but a scheduling overlap.",
    "resolution_steps": [
      "Rerun the failed pipeline. The conflict does not persist.",
      "Check whether two pipelines (e.g. daily and frequent load) refresh the same table at the same time. If so, offset one schedule or add a dependency."
    ],
    "tags": [
      "query-engine",
      "concurrency",
      "catalog",
      "scheduling"
    ]
  },
  {
    "id": "KB-024",
    "title": "Full table copy hangs for days and fails without an error message",
    "category": "Orchestration / long-running",
    "last_updated": "2026-09-18",
    "symptoms": "A full load for one source table runs for many days and finally fails at 'Copy data to Raw layer' with an empty error message.",
    "error_signatures": [
      "copy hangs",
      "no error message"
    ],
    "root_cause": "The copy hit the activity's 7-day maximum timeout. The connection to the source stalled (no data, no error), so the activity waited until the platform killed it.",
    "resolution_steps": [
      "Check the copy activity's throughput over time; a flat line means a stalled connection.",
      "Set an explicit activity timeout (e.g. 12h) so it fails fast next time.",
      "Rerun the table copy; if it stalls again, enable partitioned copy (see KB-019) or contact the source team."
    ],
    "tags": [
      "timeout",
      "copy",
      "long-running",
      "full-load"
    ]
  },
  {
    "id": "KB-025",
    "title": "'InternalServerError executing request' with no further detail",
    "category": "Orchestration / platform",
    "last_updated": "2026-09-16",
    "symptoms": "A pipeline fails with only 'InternalServerError executing request' and no activity-level error.",
    "error_signatures": [
      "InternalServerError"
    ],
    "root_cause": "A transient error in the orchestration service itself, not in our pipeline logic.",
    "resolution_steps": [
      "Rerun the pipeline.",
      "If it repeats, check the cloud provider's service health for the region."
    ],
    "tags": [
      "platform",
      "transient",
      "rerun"
    ]
  },
  {
    "id": "KB-026",
    "title": "Yard volume in the data warehouse is lower than the terminal reports",
    "category": "Data quality / reconciliation",
    "last_updated": "2024-06-20",
    "symptoms": "Users report that yard occupancy (TEU) in reports is lower than what the terminal's own system shows, across all yard blocks, with no pattern by block or container size.",
    "error_signatures": [],
    "root_cause": "Containers whose current yard position was updated after the last incremental watermark were dropped. The incremental filter used the visit's creation timestamp instead of its last-modified timestamp.",
    "resolution_steps": [
      "Compare a snapshot (time + yard block) between the terminal's export and the data warehouse.",
      "Check the incremental filter of the yard position entity: it must use the last-modified timestamp.",
      "Fix the filter and run a full reload of the yard position entity.",
      "Re-compare with the terminal's export."
    ],
    "tags": [
      "data-quality",
      "reconciliation",
      "incremental",
      "watermark"
    ]
  },
  {
    "id": "KB-027",
    "title": "Aggregated move counts are NULL in a middleware view",
    "category": "Data quality / middleware",
    "last_updated": "2024-12-10",
    "symptoms": "Central KPIs that depend on aggregated move counts (total/discharge/load moves) are empty because the middleware view returns NULL for those columns.",
    "error_signatures": [],
    "root_cause": "The middleware view didn't include the aggregation from the container-move fact; the columns were defined as placeholders.",
    "resolution_steps": [
      "Implement the aggregation in the middleware view, joining the move fact on the visit key.",
      "Validate the totals against the data mart for a sample period.",
      "Deploy and rerun the Central upload for the entity."
    ],
    "tags": [
      "middleware",
      "data-quality",
      "kpi"
    ]
  }
]
```
