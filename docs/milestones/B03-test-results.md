# B03 actual test results — 24 October 2026

## Owner-reported manual Postman results — reported 25 October 2026

The owner confirmed in chat that all 26 B03 manual Postman requests passed after completing the guided walkthrough. Reported result: 26 passed, 0 failed, 0 skipped or blocked. This is owner-reported manual evidence, separate from the automated executions below; no screenshots or exported run report were supplied, and the exact execution date was not separately confirmed. No new automated run, provider verification or merge is implied. Dojah and identity collection remain deferred.

## Automated local results — 24 October 2026

These are executed local results for the owner-amended B03 scope, not owner acceptance. MySQL checks used separate MySQL 8.4 on 127.0.0.1:3307, exact guarded disposable schema legit_hair_b01_test and synthetic records only. Local MariaDB migration is separately identified below.

| Executed command/check | Result | Evidence under evidence/B03/ |
| --- | --- | --- |
| npm run typecheck | exit 0 | typecheck.txt |
| npm run lint | exit 0 | lint.txt |
| npm run build | exit 0 | build.txt |
| npm test (final) | exit 0; 19 unit, 7 API, 38 MySQL = 64 passed; 0 failed/pending | npm-test.txt |
| node scripts/generate-contracts.mjs | exit 0; OpenAPI and importable Postman exports generated | maintained contract files |
| powershell -NoProfile -File scripts/local-mysql.ps1 start | exit 0; existing separate test instance started | subsequent successful MySQL suite |
| node scripts/verify-b03-postman.mjs | exit 0; 26 requests, 97 assertions, 0 failures | postman.txt; redacted postman.json |
| npm run migrate:local | exit 0; XAMPP MariaDB migration 003 applied | migrate-mariadb.txt |
| node .local/check-b03-artifacts.mjs | exit 0; 41 changed/new files checked, 0 private-value leaks, 0 populated runtime token/ID exports | artifact-check.json |
| git diff --check | exit 0; no whitespace errors (Windows line-ending notices only) | terminal execution |

The Newman command was preceded by `$env:NEWMAN_MODULE_PATH = Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'`. The runner invokes seedTest (migration plus guarded auth/seller fixtures) and starts a temporary loopback server; no live SMTP or Dojah request. No separate npm run seed:test invocation is claimed for this closeout. Existing seed command is documented for manual usage; repeated idempotent seed is executed by the foundation test and the Postman runner.

Failure/recovery history: initial npm test was sandbox-blocked by the TypeScript runner's spawn EPERM (npm-test-initial.txt). Approved outside-sandbox execution passed 19 unit/7 API but failed three integration before-all hooks because port 3307 was offline (npm-test-mysql-offline.txt); no integration test bodies passed in that attempt. Started the existing MySQL instance and reran. An intermediate run passed 61 tests before three additional admin-review/race/rate cases were added. Final recorded suite passed all 64. Initial npm run migrate:local was similarly sandbox-blocked by spawn EPERM (migrate-mariadb-sandbox.txt); approved rerun completed (migrate-mariadb.txt). Newman emitted the existing external-tool fs.F_OK deprecation warning; all requests/assertions passed. No unresolved automated failure remains.

B03 unit cases cover both types, required business name, contacts, identity/role/status/ownership injection and structured bounded decision input. Fifteen real MySQL cases cover: both types and preserved customer privileges; missing/unverified/staff/invalid applications; concurrent duplicate submission; ownership and customer/support/operations/finance/seller admin denial; self-decision after role promotion; admin review and cursor validation; approval separate from verification plus suspension/restoration/audit redaction; conflicting decisions and stale retries; invalid lifecycle/missing resource/invalid input; session/role rechecks; audit-failure transaction rollback; suspension serialized with an in-flight restricted transaction; persisted application rate limiting; disabled identity submission/redaction; migration recovery and service-restart persistence. B02's 17 integration cases and six foundation cases also pass.

HTTP seller tests run through Supertest with actual MySQL within test:integration, alongside the seven standalone operational test:api cases. There are no socket features to test. Dojah success/rejection/timeout/duplicate-callback/provider-contract tests are deferred with the entire integration by explicit owner instruction; no test-mode or live identity evidence is claimed. Identity-check consent was not collected. Live Gmail authentication/receipt, production provisioning/deployment/restore and remote CI were not executed by this milestone.

The ignored local artifact scanner compares changed/new file contents against long private secret/key/password values loaded privately from existing environment files, verifies no private environment file is included, parses OpenAPI and checks committed Postman runtime variables are empty. It reports counts only, not secret values. Its first sandbox run could not spawn read-only Git; approved rerun passed. The report counts reflect the files present at scan time. GitHub branch lookup initially failed under sandbox network restrictions; approved git ls-remote --heads origin feature/B03-seller-onboarding succeeded with no existing remote branch. Neither check is provider evidence.
