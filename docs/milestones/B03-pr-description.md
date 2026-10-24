# feat: add seller applications and manual administrator approval

Individuals and businesses can now submit seller applications for administrator review. Administrators can approve, reject or suspend sellers while Dojah remains disabled and identity stays unverified, matching the owner-approved B03 amendment. Approval is separate from the account role and retains customer buying/address access.

Adds owned profiles, bounded admin review, structured decision audit, self-decision denial, version conflicts, rate limits and a transactional approval guard for future seller operations. Additive migration 003 creates seller/application audit tables without modifying applied migration SQL. Updates actual API/OpenAPI, Postman fixtures/assertions, decision records and milestone evidence.

Validation: lint/typecheck/build passed; 64 automated tests (19 unit, 7 API, 38 real MySQL) and 26 Newman requests/97 assertions passed. Local MariaDB migration also completed. Tests include competing decisions, suspension serialization, audit rollback, ownership/role denials and migration recovery.

Risks/gates: back up retained schemas before additive DDL; implicit DDL commits require unchanged-migration rerun or reviewed forward recovery. Identity provider/consent/callbacks intentionally deferred; manual approval is not identity verification. Rejected applications have no resubmission/edit API in this increment. No catalogue, payout, live provider, deployment or new remote CI result claimed. B03 requires owner acceptance; do not merge or start B04 automatically. This branch inherits accepted B01/B02 work that has not been merged into main.
