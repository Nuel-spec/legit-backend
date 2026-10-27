# B05 executed results — 26 October 2026

Current status: ACCEPTED on 27 October 2026.

27 October 2026: owner confirmed completion of the B05 manual Postman walkthrough against their running XAMPP MariaDB development server and explicitly accepted B05 in chat. Their confirmation also answered the optional manual quote-expiry question. This is owner-reported completion, not an independently captured GUI assertion or expiry report. B05 is ACCEPTED; production/provider gates remain. No merge, deployment or B06 implementation is authorised.

Historical automated verification: Owner answered delivery/merge/limits/expiry/USD/pickup questions; the full amended B05 scope is implemented. All final required local checks below passed. The foundation section later in this document is historical evidence from before those answers.

| Final command/check | Actual result | evidence/B05/ |
| --- | --- | --- |
| npm run lint | exit 0 | lint-final.txt |
| npm run typecheck | exit 0 | typecheck-final.txt |
| npm run build | exit 0 | build-final.txt |
| npm test | exit 0; 31 unit + 7 API + 84 real MySQL = 122 passing; 0 failed/pending | npm-test-final-after-lock-fix.txt |
| node scripts/generate-contracts.mjs | exit 0; actual full B05 OpenAPI/Postman contracts generated | generated files |
| node scripts/verify-b05-postman.mjs | Node exit 0; 59 requests, 158 assertions, 0 failures | postman-final.txt; redacted postman.json |
| npm run migrate:local | exit 0; unchanged 005/006 applied to local XAMPP MariaDB | migrate-mariadb-final.txt |
| Compiled Node runtime-account readiness/configuration check | exit 0; migrations current, 4 active zones at 500000, sample pickup inactive, USD unset | mariadb-runtime.json |
| node .local/check-b05-artifacts.mjs | exit 0; 0 private-value leaks, 0 populated runtime exports, 0 broken OpenAPI references; previous table SQL and 005 unchanged | artifact-check.json |
| git diff --check | exit 0; Windows line-ending notices only | terminal |

Final commands ran from C:\xampp\htdocs\legit-backend-development. Outputs were saved with `*> <report path>`, with `$LASTEXITCODE` captured immediately after each command and returned via `exit`. Final automated suite command:

```powershell
npm test *> docs/milestones/evidence/B05/npm-test-final-after-lock-fix.txt
$b05TestExit = $LASTEXITCODE
Get-Content docs/milestones/evidence/B05/npm-test-final-after-lock-fix.txt -Tail 22
exit $b05TestExit
```

npm test executed the defined Mocha unit, standalone Supertest API and real-MySQL integration scripts serially. Socket tests are not needed because B05 adds no sockets. The known esbuild subprocess restriction required approved execution outside the sandbox; this is not a baseline application test failure. Tests used strict TEST_DB_* and guarded legit_hair_b01_test on separate MySQL 8.4, never MariaDB as compatibility proof or production/application schemas. Newman ran only after the database suites finished. Build/lint/typecheck do not mutate the database.

Final Newman command used `$env:NEWMAN_MODULE_PATH = Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'`, then `node scripts/verify-b05-postman.mjs *> docs/milestones/evidence/B05/postman-final.txt`, capturing its Node exit code (0). It seeds synthetic users/baskets/configuration/published products with actual normalized images, runs B05 on an ephemeral loopback server and closes it. A pre-existing Newman fs.F_OK deprecation is present; all assertions passed. B05 manual expiry is a separate optional folder, not part of its 59-request run. No token-bearing full Newman reports or populated environment exports were saved.

Eight B05 unit cases cover safe integer arithmetic/overflow, invalid money/quantities, exact proportional delivery allocation and tie-breaking, half-up indicative USD, input/limit/owner injection, pickup activation/unset-rate validation and guest credential redaction. Nine foundation MySQL cases cover credential hashing/secrecy/isolation, concurrent single-customer creation, staff/injection/ambiguous credential denial, session revocation, migration recovery and creation limits.

Twenty checkout MySQL cases cover absolute quantity/idempotency/stale versions; concurrent identical and competing edits; ownership/strict input; unavailable products and safe removal; 50 distinct products and 51st-item merge denial; concurrent merge replay and source credential consumption; all-or-nothing quantity/stock/stale-price merge rejection; two customers competing for one guest; mixed seller/company totals and conserved one-fee allocation; unsupported addresses/inactive pickup/empty/stale baskets; real persisted expiry and unchanged replay; price acknowledgement and edited-basket quote invalidation; stock/category/suspension/configuration quote invalidation; admin config/version/audit controls; explicitly configured synthetic pickup; unset/configured/cleared indicative USD; quote ownership and revocation; migration/restart retention including configured rate; rollback on receipt persistence failure; and a real seller suspension lock preventing a quote after commit. No inventory reservation/payment is simulated or claimed.

Failure/recovery evidence is retained: the initial full suite (npm-test-full-initial.txt) had 2 checkout failures because the driver's SQL comparison value `'0'` was treated as truthy, marking fresh quotes expired. Numeric conversion corrected it; focused 19 checkout tests passed (checkout-after-expiry-fix.txt). Adding a two-customer competing-merge case then exposed a repeatable-read snapshot missing source consumption after waiting for its lock (npm-test-final.txt, 1 failure). Current locking reads for consumption fixed it; all 20 checkout cases passed (checkout-after-merge-lock-fix.txt), followed by the complete final 122-test run. No application code changed after that successful run; subsequent edits are contract metadata/documentation and their checks.

Local migration initially failed ER_TABLEACCESS_DENIED_ERROR (1142). The existing MariaDB migration account had CREATE/SELECT/INSERT/REFERENCES but no UPDATE required by recovery-safe default upserts. Granting only UPDATE(id) was insufficient: MariaDB rejected inserted column ngn_minor_per_usd (1143). UPDATE was then limited to checkout_settings and delivery_options for that existing local migration account. No runtime/production permission or root password changed. Unchanged DDL/checksums were rerun successfully, recovering the partial application; initial/final logs and mariadb-migration-permissions.json record the limitation and resolution. The runtime account subsequently passed readiness and default-value checks. Application schema changes used migrations; no manual production schema mutation occurred.

The artifact scanner reads private environment values internally and outputs counts only, excludes user Postman workspace files, checks empty runtime exports/reference resolution and compares prior table SQL/005 definitions to the foundation commit. Its read-only Git subprocess also needed approved execution after sandbox EPERM. File counts reflect the files present at scan time. No new dependency was installed, so no new dependency audit or advisory-resolution claim is made.

No remote CI pass, manual Postman GUI run, wall-clock 15-minute manual expiry wait, load test, production backup restoration/deployment, live Gmail/Paystack/Dojah or live USD rate evidence was produced. Owner B05 acceptance and B06 authorisation remain pending.

## Historical foundation increment, before owner policy answers

Partial-scope evidence only. B05 is IN_PROGRESS. Required business-policy answers are pending; no basket-item, merge, delivery quote, expiry or USD-conversion acceptance claim is made.

| Exact command/check | Actual result | evidence/B05/ |
| --- | --- | --- |
| npm run lint | exit 0 | lint-foundation.txt |
| npm run typecheck | exit 0 | typecheck-foundation.txt |
| npm run build | exit 0 | build-foundation.txt |
| npm test (sandbox attempt) | runner blocked by esbuild spawn EPERM; tests did not execute | npm-test-foundation.txt |
| npm test (approved execution) | exit 0; 26 unit + 7 API + 64 real MySQL = 97 passing, 0 failed/pending | npm-test-foundation-approved.txt |
| node scripts/generate-contracts.mjs | exit 0; maintained contracts generated | generated files |
| npm run lint (including new contract/runner scripts) | exit 0 | lint-contracts.txt |
| node scripts/verify-b05-postman.mjs | 15 requests, 40 assertions, 0 failures; PowerShell wrapper initially returned 1 due to pre-existing Newman stderr deprecation | postman-foundation.txt |
| node scripts/verify-b05-postman.mjs, output redirected; explicit LASTEXITCODE captured | Node exit 0; 15 requests, 40 assertions, 0 failures | postman-foundation-final.txt; postman.json |
| Node artifact validation and git diff --check | 15 runtime token/basket exports empty, OpenAPI references resolve, redacted Newman metrics agree; diff check exit 0 | artifact-check.json; terminal |

Commands ran from C:\xampp\htdocs\legit-backend-development. Initial outputs used `2>&1 | Tee-Object <report path>`. Final Newman execution used:

```powershell
$env:NEWMAN_MODULE_PATH = Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'
node scripts/verify-b05-postman.mjs *> docs/milestones/evidence/B05/postman-foundation-final.txt
$b05RunnerExit = $LASTEXITCODE
Write-Output "Newman node process exit: $b05RunnerExit"
exit $b05RunnerExit
```

Database: separate real MySQL 8.4 on guarded legit_hair_b01_test with TEST_DB_* and no application-credential fallback; `powershell -NoProfile -File scripts/local-mysql.ps1 status` confirmed port 3307 before execution. Database suites and Newman ran sequentially. Tests applied migration 005; no manual SQL changed production or the XAMPP development database.

New unit tests cover exact item multiplication/addition, overflow including intermediate multiplication, and negative/fractional/nonfinite values. Nine new integration cases cover hash-only credential persistence and response/log secrecy; guest isolation and nondisclosing errors; simultaneous first customer creation; customer/guest ownership isolation; ambiguous/malformed credentials without anonymous fallback; owner injection/staff denial; revoked sessions; additive migration recovery retaining guest access; and persistent anonymous creation rate limits without excess baskets. Existing 85 tests pass. Foundation Postman covers positive/negative HTTP behavior with synthetic users; only redacted status/assertion metrics are saved.

No manual GUI, delivery policy acceptance, load/backup restore, local MariaDB B05 migration, production deployment, provider or remote CI result is claimed. Full milestone verification and closeout remain outstanding.

The initial overly broad runtime-variable scan also matched four pre-existing synthetic account verification/reset fixture tokens. The corrected scan excludes those documented deterministic fixtures and verifies actual runtime tokens/basket IDs; their values were not printed. No application changes followed the successful regression run; subsequent changes are contract/scripts/documentation with lint and actual Newman execution above.
