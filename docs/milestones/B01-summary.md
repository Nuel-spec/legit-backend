# B01 foundation summary

## Owner acceptance — 16 October 2026

The owner explicitly replied “I accept” to the B01 acceptance/B02 authorisation question in chat. B01 is ACCEPTED and B02 was authorised. No merge into main was requested. Earlier entries below describe the historical review state and retain their evidence unchanged. The 16 October local Aria outage and subsequent account recovery are documented separately in docs/local-mariadb.md and the B02 summary; they do not establish B02 acceptance.

## Startup message amendment — 15 October 2026

src/server.ts now runs the existing connection/version check after HTTP starts and logs `Database connected successfully` through the structured logger only after that check passes. Failure logs a safe generic message; the HTTP server remains available for health/readiness diagnosis. README documents the default info-level message. No new migration, environment variable or HTTP contract is required; existing API/Postman artifacts remain applicable.

Verified: lint, typecheck and build passed; all 21 regression tests passed (8 unit, 7 API, 6 real MySQL); two actual-process startup smoke cases passed against MariaDB and an unavailable port. Smoke cases also checked health/readiness and absence of a false success message during an outage. Evidence: evidence/B01/2026-10-15-startup-log/. MySQL test tooling is stopped after verification; daily development continues using MariaDB. B01 remains READY_FOR_REVIEW; explicit owner acceptance is still required. Complete next prompt remains B02-next-prompt.md, gated by B01 acceptance.

## MariaDB development amendment — 15 October 2026

Owner requested XAMPP MariaDB for daily development, superseding the previous local-only-MySQL requirement. Application .env and .env.migration now use explicit DB_ENGINE=mariadb on 127.0.0.1:3306 with restricted accounts; prior files are backed up privately. Production and TEST_DB_* remain strict MySQL 8.4, and normal startup no longer requires the separate MySQL instance. No B02 work or owner acceptance is inferred.

Changed: src/config.ts, src/db/database.ts, src/db/migrations.ts; unit configuration/engine tests; package.json migrate:local command; .env.example; AGENTS.md, README, local guides, architecture decision, API/Postman descriptions/generator and milestone reports/evidence. The same migration SQL and checksum are used on both engines. MariaDB is accepted only with an explicit setting, a loopback host and development mode; test/production MariaDB configurations fail validation. No business policy changed.

Actual local results in evidence/B01/2026-10-15/: lint/typecheck/build passed; 21 tests passed (8 unit, 7 HTTP, 6 real MySQL), 0 failed/pending; MariaDB migration and separate MySQL seed passed; MariaDB-backed full Postman collection passed 6 requests/24 assertions, including successful readiness and outage 503. Production compatibility evidence is the real MySQL suite, not the MariaDB Postman run. Amendment pushed as c656dc9; [CI run 38809716073](https://github.com/Nuel-spec/legit-backend/actions/runs/38809716073) passed all checks, recorded in github-ci.json. The separate local MySQL test instance was then stopped; MariaDB readiness still passed (mariadb-without-test-mysql.txt).

MariaDB setup was initially blocked by corrupt mysql.db privilege data/index pages. The owner explicitly approved backup/repair. Original files were copied under a global read lock to .local/mariadb-db-backup-1792099028675. Quick repair reported row count 3 to 0 and failed integrity; full repair subsequently passed CHECK TABLE. Existing schema permissions may need restoration/recreation; no application data tables or root password were replaced. New restricted project grants were created after repair. Authentication hashes are excluded from exported grant evidence. Details, backup location and actual results are in docs/local-mariadb.md and mariadb-permission-repair.json. A separate MySQL test login mismatch was corrected by synchronising its dedicated account with the existing private TEST_DB_PASSWORD, then all tests passed. Initial failed test output is retained.

Start **MySQL** in XAMPP, then run `npm run dev`; check /health and /ready on port 4000. Use `npm run migrate:local` for the private migration account and the original XAMPP phpMyAdmin connection to browse data. Existing Postman collection/environment import instructions remain valid; no authentication or fixture IDs are needed. Migration DDL is not transactionally reversible; use unchanged idempotent reruns or reviewed forward migrations. Separate MySQL test tooling is needed only for compatibility checks. No merge or subsequent milestone is authorised. Complete next prompt remains B02-next-prompt.md, gated by explicit B01 acceptance.

## Current closeout — 13 October 2026

Status: READY_FOR_REVIEW. B01 implementation, all required local checks and GitHub CI are complete. Separate MySQL Community 8.4.8 is running on 127.0.0.1:3307, matching the CI service version. Runtime, migration and disposable-test accounts have separate schema-scoped grants. Generated credentials and database data are Git-ignored. XAMPP's existing data/connection are preserved; phpMyAdmin has a second cookie-authenticated connection. See docs/local-mysql.md for start/stop commands and private credential locations.

Real MySQL testing exposed and resolved a migration bug: mysql2's configured BIGINT handling returns GET_LOCK success as the string "1". The runner now accepts numeric or string success and releases the acquired lock. The migration SQL/checksum is unchanged. Updated scripts/verify-postman.mjs executes the full collection against real migrated MySQL and a separate outage process; added scripts/local-mysql.ps1 and docs/local-mysql.md, updated .env.example ports, README and .gitignore/ESLint exclusions for local tooling.

Final evidence under evidence/B01/2026-10-13/: lint/typecheck/build all exit 0; npm test exits 0 with 5 unit, 7 API and 6 real MySQL tests passed, 0 failures/pending; migration/seed exit 0; full Newman collection has 6 requests, 24 assertions, 0 failures; backend npm audit reports 0 vulnerabilities. Pre-fix failures are retained as *-before-lock-fix.txt. MySQL shutdown/start/status scripts were executed successfully; the server is running after restart. The downloaded server binary has a valid Oracle Authenticode signature; archive SHA-256 is recorded in installation.json. See B01-test-results.md for exact commands and counts.

Migration 001_foundation is applied to development/test schemas. Real tests now prove clean application, concurrent serialization, interrupted-record recovery, checksum drift rejection/repair and idempotent synthetic seeding. MySQL DDL still commits implicitly: use unchanged idempotent reruns or reviewed forward migrations, not promised transactional rollback. Tests reset only their two tables in the disposable schema. No production schema or data was touched.

Import the two postman/ JSON files, set baseUrl=http://localhost:4000 and run npm run dev plus folder B01. Successful /ready requires the migrated development schema and the SELECT-only runtime account in .env. Run B01 outage against a separate app on port 4001 with DB_PORT=1, using unavailableBaseUrl=http://localhost:4001. No auth tokens or business IDs are needed; npm run seed:test creates synthetic metadata ID 1. Exact negative JSON bodies/assertions remain embedded. Full collection automation is now verified; manual Postman app clicks are not claimed.

Feature branch feature/B01-backend-foundation pushed successfully to GitHub (remote advanced from 304db03 to 04d72b3 without force). [CI run 38379610678](https://github.com/Nuel-spec/legit-backend/actions/runs/38379610678) completed successfully for implementation commit 04d72b3; actual step results are in evidence/B01/2026-10-13/github-ci.json. CI passed npm ci, lint, typecheck, build, npm test and seed:test. Owner acceptance remains pending, as do final production MySQL/hosting and later business/provider decisions. No deployment, main merge or B02 work. The prepared review description is B01-pr-description.md; the complete copy-ready next prompt is B02-next-prompt.md and requires explicit B01 acceptance.

## Historical closeout — 12 October 2026

The following records describe the earlier blocked state; the current results above supersede its open local-MySQL gates.

Date: 12 October 2026. Status: BLOCKED. Implemented B01 only on feature/B01-backend-foundation. Non-database local checks pass; required MySQL verification does not. No owner acceptance is inferred.

## Completed implementation

Express/TypeScript application factory and independently running Node server; validated configuration and safe boot failure; structured Pino logs and request IDs; central safe errors, Helmet and JSON body limits; versioned /api/v1 boundary; public /health and database/migration-aware /ready; MySQL pool, serialized checksum-tracked migration and isolated synthetic test seed; Mocha unit/API/real-MySQL test harness; GitHub CI with isolated MySQL; OpenAPI, real Postman requests/assertions, configuration examples and architecture decisions.

No business endpoints, provider adapters, sockets, jobs or outbox were introduced: B01 has no consumer requiring these primitives. No frontend changes. Original PRD, plan, prompts and unrelated repository work preserved. AGENTS.md only changes current status and adds its evidence gate.

## Changed files

- Runtime/tooling: .env.example, .node-version, package.json, package-lock.json, tsconfig.json, tsconfig.build.json, eslint.config.js, .github/workflows/ci.yml, README.md.
- Application: src/config.ts, src/logger.ts, src/errors.ts, src/app.ts, src/server.ts, src/db/database.ts, src/db/migrations.ts, src/db/cli.ts.
- Tests/tools: test/unit/config.test.ts, test/api/app.test.ts, test/integration/mysql.test.ts, scripts/generate-contracts.mjs, scripts/verify-postman.mjs.
- Contracts: docs/api/README.md, docs/api/openapi.json, postman/Legit_Hair_Backend.postman_collection.json, postman/Local.postman_environment.json.
- Decisions: docs/decisions/2026-10-12-B01-architecture.md and 2026-10-12-open-owner-decisions.md.
- Closeout: AGENTS.md, docs/backend-milestones.md, docs/milestones/B01-summary.md, B01-test-results.md, B01-pr-description.md, B02-next-prompt.md and evidence/B01/*.

## Verification and limitations

Exact commands, pass/fail counts, installation corrections and evidence paths are in B01-test-results.md. Final lint, typecheck and build passed; five unit and seven API tests passed. npm test exits 1 because the integration before-all guard fails for missing TEST_DB_* configuration: zero MySQL tests passed, six bodies not executed. Migration and seed commands also safely fail without configuration. Postman automation: five requests and twenty assertions passed, with real closed-port outage evidence; positive migrated MySQL readiness and manual Postman execution remain open. Final npm audit: zero reported vulnerabilities after removing the optional Newman dependency. No provider test/live checks are applicable to B01. CI is configured, not remotely executed.

## Migrations and recovery

Migration 001_foundation in src/db/migrations.ts creates schema_migrations (migration ID, checksum, application timestamp) and foundation_metadata (synthetic ID, schema version). It is not applied locally. Both tables use InnoDB. Concurrent runners hold a database-scoped GET_LOCK on one connection. DDL implicitly commits; rerunning identical idempotent DDL recovers interruption before the migration record. Checksum drift fails explicitly; restore the original migration source or introduce a reviewed forward migration, never rewrite applied history.

There is no automatic production rollback/drop command. The integration harness resets the two tables only in the exact guarded disposable test schema; it must never be used for retained data. For a retained environment, back up first and use reviewed forward recovery. Confirm production MySQL parity and migration credentials before deployment. Runtime credentials should be SELECT-only for B01; migration and schema-limited test accounts are separate. The application must not use administrator credentials. No production data or schema was touched.

## Postman usage

Import both JSON files under postman/. Set baseUrl to http://localhost:4000 after configuring DB_* and running npm run migrate plus npm run dev. Run B01 (the nested deterministic and MySQL-readiness folders). No auth, body or fixture IDs for GET /health and /ready. The malformed JSON negative request has its exact synthetic body embedded. npm run seed:test creates foundation metadata ID 1 in the isolated schema; no B01 HTTP request consumes it.

For outage checks, run a separate app on PORT=4001 with DB_PORT=1 and set unavailableBaseUrl to http://localhost:4001; run B01 outage. Never stop a shared server for the test. All requests assert status, envelope/request ID, expected result and lack of synthetic secret leakage. Readiness success requires a real migrated MySQL instance and is not established by the saved outage evidence.

## Open gates and Git workflow

Provision separate MySQL 8.4 and schema-limited development/migration/test users; configure local .env without sharing passwords; execute clean migration, seed and all integration tests; run successful MySQL readiness in Postman; update actual evidence. Owner decisions on final production MySQL and hosting remain unresolved. All business decisions in docs/decisions remain pending for later milestones.

Implementation committed as 0d03f4a (feat: establish B01 backend foundation and test infrastructure); closeout evidence is committed separately. Branch push is deferred because the repository requires successful local verification before pushing. No remote changes, force-push, merge, PR creation, deployment or B02 work performed. A review description is prepared in B01-pr-description.md. After verification, push this feature branch, inspect actual CI results, and request owner acceptance. The complete copy-ready B02 prompt is B02-next-prompt.md; it may be used only once B01 is explicitly accepted.
