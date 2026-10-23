Title: feat: implement B02 authentication and customer accounts

Customers can register, verify email, log in, rotate/revoke sessions, reset passwords and manage only their own saved addresses under /api/v1. Scrypt password hashes, persisted role/ownership checks, refresh reuse family revocation and durable rate limits protect account operations. Verification/reset jobs commit with account changes, use encrypted payloads and retry through a leased local fake email adapter.

Adds migration 002 without changing 001, token/email architecture decision, OpenAPI/Postman contracts, guarded fixtures and actual evidence. B01 owner acceptance is recorded. Local XAMPP account credentials/grants were restored privately after Aria recovery; no secrets or database files are committed.

Validation: lint/typecheck/build passed; 42 Mocha tests (12 unit, 7 API, 23 real MySQL) passed; B02 collection passed 33 requests/113 assertions; MariaDB actual-process/fake-email smoke passed 10 checks. Initial corrected failures are retained in evidence. No live email delivery or deployment claimed.

Risks/gates: MySQL DDL commits implicitly; back up retained databases, rerun unchanged migration or use reviewed forward recovery. Production fake mail is disabled until provider/sender approval and real acceptance. Production browser/BFF token storage, HTTPS and retention/load review remain gates. B02 requires explicit owner acceptance; do not merge/start B03 automatically.
