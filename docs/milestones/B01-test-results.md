# B01 actual test results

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
