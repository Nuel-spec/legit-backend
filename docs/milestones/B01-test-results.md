# B01 actual test results

## Startup message verification — 15 October 2026

Evidence directory: docs/milestones/evidence/B01/2026-10-15-startup-log/.

| Executed command | Actual result | Evidence |
| --- | --- | --- |
| npm run lint | Exit 0 | lint.txt |
| npm run typecheck | Exit 0; no diagnostics | checks.json |
| npm run build | Exit 0; no diagnostics | checks.json |
| npm test | Exit 0; 8 unit, 7 API, 6 real MySQL; 21 passed, 0 failed/pending | npm-test.txt |
| node .local/verify-startup-log.mjs | Exit 0; 2 actual-process smoke cases passed | startup-smoke.json |

The ignored smoke helper launched dist/server.js on temporary available ports, captured parsed structured logs, and stopped only its own child processes afterward. Actual MariaDB produced the success message and health/ready 200. An overridden DB_PORT=1 produced the safe error message, no success message, health 200 and ready 503. It did not simulate a successful connection. These two operational checks are separate from the 21 Mocha tests. No credentials or raw database errors were logged.

The existing isolated MySQL service was started with ./scripts/local-mysql.ps1 start solely for npm test and stopped afterward. Text evidence was saved with Tee-Object and normalised to UTF-8; typecheck/build outcomes were recorded from the executed tool output rather than rerunning unchanged checks. API contracts, Postman requests, migration SQL and checksum were unchanged. The preceding full Postman results remain historical evidence, not a newly executed Postman run. Source change and reports stay on the B01 feature branch; no merge, acceptance or B02 work is implied.

## MariaDB amendment verification — 15 October 2026

Evidence directory: docs/milestones/evidence/B01/2026-10-15/. Environment: XAMPP MariaDB 10.4.32 on port 3306 for development; separate MySQL 8.4.8 on port 3307 for compatibility tests.

| Executed command/check | Result | Evidence |
| --- | --- | --- |
| npm run lint | Exit 0 | lint.txt |
| npm run typecheck | Exit 0 | typecheck.txt |
| npm run build | Exit 0 | build.txt |
| npm test | Exit 0; 8 unit, 7 HTTP, 6 real MySQL passed; 21 total, 0 failed/pending | npm-test.txt |
| npm run migrate:local | Exit 0 against MariaDB with its dedicated migration account | migrate-mariadb.txt |
| npm run seed:test | Exit 0 against isolated MySQL; no MariaDB test fallback | seed-mysql.txt |
| npm run test:integration after private test credential rotation | Exit 0; 6 real MySQL passed, 0 failed/pending | mysql-after-credential-rotation.txt |
| node scripts/verify-postman.mjs | Exit 0; MariaDB-backed positive readiness plus negative/outage checks, 6 requests/24 assertions passed | postman-mariadb.txt, postman.json |
| MariaDB runtime identity/readiness/grants | 10.4.32-MariaDB, SELECT-only project account, ready; authentication-hash clause removed from export | mariadb-runtime.json |
| Owner-approved system-table backup/repair | Original files backed up; final CHECK TABLE mysql.db OK; permission-row count change 3 to 0 reported | mariadb-permission-repair.json |
| MariaDB readiness with test MySQL stopped | Exit 0; daily development independent of test instance | mariadb-without-test-mysql.txt |
| GitHub CI run 38809716073 | Completed/success for amendment c656dc9; npm ci, lint, typecheck, build, tests and seed pass | github-ci.json |

Commands used the same PowerShell Tee-Object and exit-code capture as earlier evidence; text output is normalised to UTF-8 for review. Contract generation: node scripts/generate-contracts.mjs. migrate:local executes node --env-file=.env.migration --import=tsx src/db/cli.ts migrate. Postman uses the independently installed ignored Newman module via NEWMAN_MODULE_PATH and the dated B01_EVIDENCE_DIR. No new package dependency was installed. No business/provider/socket checks apply.

The added unit cases verify explicit loopback-only development MariaDB selection, rejection in production/test/remote-host configurations, strict MySQL test settings despite application DB_ENGINE=mariadb, and engine/version mismatch rejection. Existing real MySQL migration/locking/recovery tests all passed. MariaDB itself was verified through migration, actual version/account/grant queries and the full HTTP collection, not reported as MySQL compatibility evidence.

Initial provisioning failed ER_GET_ERRNO/ER_NOT_KEYFILE from corrupt mysql.db. Table-scoped grants also failed; no bypass was retained. After explicit owner approval, the original db.frm/db.MAI/db.MAD files were copied while holding FLUSH TABLES WITH READ LOCK, then UNLOCK TABLES. REPAIR TABLE mysql.db QUICK reported rows 3 to 0 but failed CHECK TABLE; REPAIR TABLE mysql.db then passed CHECK TABLE. FLUSH PRIVILEGES preceded successful account creation/grants. Existing schema permissions may require restoration; backed-up originals were not overwritten. No application data table was repaired/dropped. Passwords were generated into ignored files; no root credentials or password hashes are committed.

The first npm test run passed 8 unit/7 API tests but failed the real MySQL before-all login (0 integration passed, 1 hook failed; 6 bodies not executed). Evidence: npm-test-before-test-account-sync.txt. Synchronising the dedicated test user's password with existing private configuration resolved it. Two early migration commands still used the original MySQL environment before provisioning succeeded; their successful output is labelled migrate-before-env-switch-mysql.txt and migrate-still-mysql.txt, not MariaDB evidence. Final migrate-mariadb.txt was captured only after the private engine/port switch. No previously failing result is counted as a pass.

The configured test password matched the public example placeholder. It was replaced with a generated private value in the isolated MySQL account and ignored .env, then all six integration tests were rerun successfully. A Git-candidate scan found no generated passwords or MariaDB authentication hashes. Repair backups and previous private environments remain excluded from Git. No password value is included in reports or exports.

Git push origin feature/B01-backend-foundation succeeded (6b9fc27 to c656dc9, no force). Read-only node .local/check-ci-mariadb.mjs inspected the GitHub Actions API and saved the actual result. [CI run 38809716073](https://github.com/Nuel-spec/legit-backend/actions/runs/38809716073) completed successfully for c656dc9, with dependency install, lint, typecheck, build, tests and seed all successful. The private helper captures authentication internally without exporting credentials. The separate MySQL instance was stopped with ./scripts/local-mysql.ps1 stop; checkReady against the MariaDB runtime account still succeeded. B01 is READY_FOR_REVIEW, not owner-accepted, merged or followed by B02.

## Current verification — 13 October 2026

Windows PowerShell, Node v24.19.0, npm 11.17.0, genuine MySQL Community 8.4.8 on 127.0.0.1:3307. All current local checks pass. Evidence directory: docs/milestones/evidence/B01/2026-10-13/.

| Command | Actual final result | Evidence file |
| --- | --- | --- |
| npm run lint | Exit 0 | lint.txt |
| npm run typecheck | Exit 0 | typecheck.txt |
| npm run build | Exit 0 | build.txt |
| npm test | Exit 0; unit 5 passed, API 7 passed, real MySQL 6 passed; total 18 passed, 0 failed, 0 pending | npm-test.txt |
| npm run migrate with DOTENV_CONFIG_PATH=.env.migration | Exit 0; dedicated migration user, development schema | migrate.txt |
| npm run seed:test | Exit 0; disposable test schema only | seed.txt |
| node scripts/verify-postman.mjs | Exit 0; 6 requests, 24 assertions, 0 failures | postman.txt, postman.json |
| npm audit --json | Exit 0; 0 reported backend dependency vulnerabilities | dependency-audit.json |
| mysql version/schema/grant query | Exit 0; 8.4.8 and isolated account grants | mysql-version-grants.txt |
| ./scripts/local-mysql.ps1 stop / start / status | Each exit 0; graceful shutdown then restart, loopback port accepting connections | mysql-stop.txt (no stdout), mysql-start.txt, mysql-status.txt |
| Runtime checkReady after restart | Exit 0; migration state persisted and SELECT-only account becomes ready | restart-readiness.txt |
| GitHub Actions run 38379610678 | Completed, success for commit 04d72b3; all verification steps pass | github-ci.json |

Verification commands used `2>&1 | Tee-Object <evidence-file>; exit $LASTEXITCODE` or an equivalent captured exit-code variable. Migration command: set `$env:DOTENV_CONFIG_PATH = '.env.migration'`, run `npm run migrate`, then remove Env:DOTENV_CONFIG_PATH in finally. Newman command: set NEWMAN_MODULE_PATH to the absolute `.local/postman-tools/node_modules/newman/index.js`, B01_EVIDENCE_DIR to the dated directory, run `node scripts/verify-postman.mjs`, then remove both process variables. Independently installed tooling command: `npm install --prefix .local/postman-tools --no-save --package-lock=false --ignore-scripts newman@6.2.3`; this does not change backend package.json/lockfile or CI dependencies. Newman emitted a deprecation warning but all requests/assertions passed. Manual Postman app execution remains unclaimed.

Installation commands: `Invoke-WebRequest -Uri https://cdn.mysql.com/archives/mysql-8.4/mysql-8.4.8-winx64.zip -OutFile .local/mysql-8.4.8-winx64.zip -UseBasicParsing`; `Expand-Archive -LiteralPath .local/mysql-8.4.8-winx64.zip -DestinationPath .local`; mysqld `--no-defaults --initialize-insecure --basedir=<absolute-local-binary-directory> --datadir=<new-absolute-local-data-directory> --console`; hidden Start-Process with `--defaults-file=<absolute .local/mysql.ini>` and `--init-file=<private .local/bootstrap.sql>`. Initialization never accepted client connections; private init-file secured root and provisioned accounts before normal startup. Bootstrap SQL was removed after success. Local files contain generated secrets and are excluded from Git; neither passwords nor SQL containing them are exported.

Actual server query: mysql.exe `--defaults-extra-file=.local/mysql-admin.cnf --batch --skip-column-names -e "SELECT VERSION(); SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME LIKE 'legit_hair%'; SHOW GRANTS FOR 'legit_app'@'127.0.0.1'; SHOW GRANTS FOR 'legit_migrate'@'127.0.0.1'; SHOW GRANTS FOR 'legit_test'@'127.0.0.1';"`. PHP validation: `C:/xampp/php/php.exe -l .local/phpmyadmin-config-proposed.php` and the installed C:/xampp/phpMyAdmin/config.inc.php both passed. The original phpMyAdmin configuration was privately backed up, then the prepared second connection was copied into place with approved filesystem escalation. Authenticode verification returned Valid with Oracle America, Inc. signer. SHA-256/hash and source URL are in installation.json.

Initial real MySQL attempt exposed an implementation failure: GET_LOCK returned string '1', while the runner required numeric 1. Migration/seed exited 1. npm test passed 5 unit, 7 API and 1 MySQL test, with 5 MySQL failures (lock failure and subsequent missing-table cascades), exit 5. These actual failures remain in migrate-before-lock-fix.txt, seed-before-lock-fix.txt and npm-test-before-lock-fix.txt. Safe diagnosis printed only lock return type/value and a boolean identifying lock failure. Fix accepts either success representation; no SQL/checksum or money handling was changed. All affected checks were rerun and now pass.

The six real MySQL tests exercised missing-migration readiness, clean DDL, three simultaneous migration calls, DDL-before-record recovery, checksum drift/repair, repeat seeding and an unavailable connection. No MariaDB or in-memory substitution. Postman now additionally proves 200 readiness using the SELECT-only development account and 503 from a real closed port. Runtime grants are SELECT on development only; migration grants CREATE/SELECT/INSERT there; test grants CREATE/DROP/SELECT/INSERT/UPDATE/DELETE only on the disposable schema. No business/provider/socket checks apply to B01; no deployment or owner acceptance occurred.

Git commands executed: git ls-remote --heads origin feature/B01-backend-foundation main; git merge-base --is-ancestor 304db03e77c7d3b4cf8ce3417996aac24e63d0a1 HEAD; conventional implementation/evidence commits; git push -u origin feature/B01-backend-foundation (exit 0). Remote branch advanced normally to 04d72b3. Read-only GitHub Actions API inspection used an ignored local helper, node .local/check-ci.mjs; credentials were captured internally through Git's helper if needed and never printed/exported. [Run 38379610678](https://github.com/Nuel-spec/legit-backend/actions/runs/38379610678) completed successfully with npm ci, lint, typecheck, build, npm test and seed:test all successful. Saved JSON contains only SHA/run URL/status/step conclusions. Status is READY_FOR_REVIEW; explicit owner acceptance is still required.

## Historical verification — 12 October 2026

The following records describe the prior blocked state and earlier tool setup. Current results above supersede its local verification outcome.

Date: 12 October 2026. Environment: Windows PowerShell, Node v24.19.0, npm 11.17.0. Baseline repository contained planning documents and no application/test suite. No baseline automated failures existed. Final implementation commit: 0d03f4a.

| Command/check | Actual result | Evidence |
| --- | --- | --- |
| npm run lint | Exit 0 | evidence/B01/lint.txt |
| npm run typecheck | Exit 0 | evidence/B01/typecheck.txt |
| npm run build | Exit 0 | evidence/B01/build.txt |
| npm run test:unit | Final: 5 passed, 0 failed, 0 pending | evidence/B01/unit.txt |
| npm run test:api | Initial complete run: 6 passed; final npm test run: 7 passed, 0 failed, 0 pending | evidence/B01/api.txt; evidence/B01/npm-test.txt |
| npm run test:integration | Exit 1: 0 passed, 1 failing before-all hook, 0 pending. Six test bodies not executed | evidence/B01/integration.txt |
| npm test | Exit 1: unit 5 passed; API 7 passed; MySQL hook 1 failed. Six integration test bodies not executed | evidence/B01/npm-test.txt |
| npm run migrate | Exit 1: missing DB_* config, safe generic message. No migrations applied | evidence/B01/migrate.txt |
| npm run seed:test | Exit 1: missing TEST_DB_* config, safe generic message. No seed written | evidence/B01/seed.txt |
| node scripts/verify-postman.mjs | Exit 0: Newman 6.2.3; 5 requests, 20 assertions, 0 failures | evidence/B01/postman.txt; evidence/B01/postman.json |
| npm audit --json | Exit 0: 0 reported vulnerabilities in final dependency tree | evidence/B01/dependency-audit.json |
| git diff --cached --check | Exit 0 before implementation commit | Recorded tool execution; no output |

Verification commands used PowerShell `2>&1 | Tee-Object docs/milestones/evidence/B01/<file>; exit $LASTEXITCODE` to retain output and exit code. Installation commands executed: `npm install --save-exact express helmet mysql2 pino zod dotenv`; `npm install --save-dev --save-exact typescript tsx mocha supertest @types/node @types/express @types/mocha @types/supertest eslint @eslint/js typescript-eslint`; `npm install --save-dev --save-exact newman`; `npm audit fix`; `npm uninstall --save-dev newman`; `npm install --save-dev --save-exact @types/node@24`. Contract generation: `node scripts/generate-contracts.mjs`. Package versions are exact in package.json and package-lock.json.

Initial sandbox dependency installation failed ENOTCACHED; approved network execution succeeded. Initial sandbox unit/API runs failed before tests because esbuild child-process creation returned EPERM; approved execution resolved that environment restriction. An initial unit run passed four tests and failed the boot subprocess check because the five-second timeout killed it (exit status null). The check now allows 30 seconds with a 40-second Mocha limit; it subsequently completed in about 1.5 seconds and passed. These were resolved setup/test-harness failures, not passing evidence.

The final HTTP suite checks envelopes, request headers, unsafe IDs, concurrent request correlation, database failure/recovery with an injected dependency, route 404s, malformed JSON, size limits and unexpected async error sanitisation in responses/logs. Positive injected readiness is a deterministic HTTP test, not MySQL acceptance.

Postman evidence used the actual collection assertions against a temporary real Express HTTP server, with mysql2 pointed at closed loopback port 1. Liveness, unknown route, malformed JSON, outage liveness and outage readiness passed. Successful MySQL readiness was excluded and remains unverified. Newman emitted a deprecation warning, but returned exit 0. The runner originally imported the temporary project-local Newman package; after execution it was changed to require an external NEWMAN_MODULE_PATH and Newman was removed from package.json/lockfile. Its dependency tree introduced 19 reported vulnerabilities; compatible `npm audit fix` did not resolve them. No forced downgrade or vulnerable dependency was retained. The final optional external-runner import path has not been executed because no external Newman installation is provisioned. Full manual Postman app execution has not occurred.

MySQL tests failed safely at loadTestDatabase before a connection or destructive SQL. Inspection found no MySQL service, MySQL CLI, Docker executable, listening MySQL ports or TEST_DB_* values. No MariaDB tests were substituted. Clean migration, concurrent lock, recovery, drift, seed idempotency and positive real-MySQL readiness tests are implemented but NOT EXECUTED. There are no business authorisation/idempotency/payment/provider scenarios in B01; those are not applicable yet. Provider test mode/live checks, sockets, remote GitHub CI, deployment and owner acceptance were not performed.

Result: BLOCKED, not LOCAL_VERIFIED, READY_FOR_REVIEW or ACCEPTED. Required database checks must be executed and these reports updated before closure.
