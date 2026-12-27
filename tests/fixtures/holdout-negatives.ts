export const HOLDOUT_NEGATIVES = [
  {
    id: 'HOLD-0003',
    distinction: 'deadlock is neither a dropped SQL connection nor a duplicate hash',
    raw: `Ticket HOLD-0003
Inventory reload locked out
Job name: RefreshSupplyMart
Environment: UAT
Message:
SQL 1205. Transaction was deadlocked on lock resources with another process and chosen as victim during update dm.DIM_Item.`,
  },
  {
    id: 'HOLD-0018',
    distinction: 'storage write authorization is not an existing staging folder or SQL grant',
    raw: `Ticket HOLD-0018
Staging creation refused
Job name: RV_DriverShift
Environment: TEST
Message:
CREATE TABLE lake.stage.driver_shift failed. Storage returned 403 AuthorizationPermissionMismatch on WriteBlob. Folder absent. Identity has read access only.`,
  },
  {
    id: 'HOLD-0019',
    distinction: 'missing foreign-key parent is not a duplicate data mart hash',
    raw: `Ticket HOLD-0019
Fuel fact load blocked
Job name: MartDailyFuel
Environment: TEST
Message:
Insert into dm.FACT_Fuel failed with SQL 547 FOREIGN KEY FK_Fuel_Engine. Engine 817 absent from parent dimension.`,
  },
  {
    id: 'HOLD-0022',
    distinction: 'text length violation is neither a NULL key nor an invalid enum',
    raw: `Ticket HOLD-0022
Gate export has no key duplicates
Job name: CentralGateActions
Environment: UAT
Message:
Preflight rejected DriverNote length 322, maximum 255 characters. Key and enum checks passed.`,
  },
  {
    id: 'HOLD-0025',
    distinction: 'HTTP 429 quota exhaustion is not a transient 502 gateway failure',
    raw: `Ticket HOLD-0025
Calendar fetch throttled
Job name: RestHolidayCodes
Environment: PROD
Message:
GET /reference/holidays returned 429 Too Many Requests, Retry-After 120. Daily call allowance exhausted.`,
  },
  {
    id: 'HOLD-0030',
    distinction: 'invalid Oracle synonym is neither client OOM nor an ODS column change',
    raw: `Ticket HOLD-0030
Oracle full read broke immediately
Job name: FullVendorClaim
Environment: PROD
Message:
Source command failed: ORA-00942 table or view does not exist. CLAIM_LINES synonym still resolves to retired schema.`,
  },
  {
    id: 'HOLD-0033',
    distinction: 'known numeric overflow is neither an opaque wrapper nor a date-parse failure',
    raw: `Ticket HOLD-0033
Lake stage crossed decimal limit
Job name: ImportChargeAdjustments
Environment: TEST
Message:
ForEach > Switch > Copy to staging > sink SQL 8115. Arithmetic overflow converting 145003.12 to numeric(7,2).`,
  },
  {
    id: 'HOLD-0045',
    distinction: 'expired SQL password is not database unavailability or a procedure grant',
    raw: `Ticket HOLD-0045
Cannot start dock export
Job name: SendDockPlan
Environment: PROD
Message:
Connect to target SQL Database failed with 18456. Login failed for user dock_sender, password expired. Same host accepts reporting login.`,
  },
  {
    id: 'HOLD-0047',
    distinction: 'localized duplicate-mapping overcount is not broad yard undercount',
    raw: `Ticket HOLD-0047
Counts high on reefer strip
Job name: YardDailyBalance
Environment: PROD
Message:
Warehouse shows exactly twice the terminal TEU for block RF7 alone. Crosswalk has two active entries for RF7 and the join produces two rows per unit.`,
  },
  {
    id: 'HOLD-0063',
    distinction: 'expired Central token is not landing-service unavailability',
    raw: `Ticket HOLD-0063
Central refuses notification
Job name: AnnounceTrainFile
Environment: PROD
Message:
POST landing/announce returned HTTP 401 invalid_token. Access token expired at 04:01 UTC and renewal was disabled.`,
  },
] as const;
