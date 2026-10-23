# B02 executed results — 16 October 2026

These are actual local executions, not a test plan. B01 acceptance is recorded separately; B02 owner acceptance is pending.

| Command/check | Result | Saved output |
| --- | --- | --- |
| `npm run lint` | exit 0 | evidence/B02/lint.txt |
| `npm run typecheck` | exit 0 | evidence/B02/typecheck.txt |
| `npm run build` | exit 0 | evidence/B02/build.txt |
| `npm test` | exit 0; 12 unit + 7 API + 23 real MySQL = 42 passing, 0 failing/pending | evidence/B02/npm-test.txt |
| `npm run seed:test` | exit 0; guarded disposable schema, synthetic fixtures | evidence/B02/seed.txt |
| `npm run migrate:local` | exit 0; local MariaDB migration 002 | evidence/B02/migrate-mariadb.txt |
| `node scripts/verify-b02-postman.mjs` | exit 0; 33 requests, 113 assertions, 0 failed | evidence/B02/postman.txt, postman.json |
| `node scripts/verify-b02-local.mjs` | exit 0; 10 checks | evidence/B02/local-smoke.txt, local-smoke.json |
| `npm run test:provider` | exit 1, explicitly BLOCKED; no live adapter/sender acceptance | evidence/B02/provider-gate.txt |
| `node scripts/serve-b02-test.mjs`, GET /ready | actual fixture server started, 200 readiness; stopped with Ctrl+C | evidence/B02/manual-fixture-server.json |
| Apache HEAD repository, .env, .local/mail | 403 for all three after root .htaccess denial; separate /phpmyadmin HEAD 200 | evidence/B02/apache-private-files.json |

The full suite runs the documented test:unit/test:api/test:integration scripts. MySQL server version is the existing separate 8.4.8 installation on port 3307; tests call assertMySQL before any fixture cleanup and only load TEST_DB_* with the exact `legit_hair_b01_test` schema guard. They do not target development/production. XAMPP MariaDB smoke is separate, loopback development only. The seed command runs serially in normal usage, not alongside active suites/collection runs.

Setup commands executed: `./scripts/local-mysql.ps1 start`; schema-scoped `GRANT REFERENCES ON legit_hair_b01_test.* TO 'legit_test'@'127.0.0.1'` through the private admin option file; local MariaDB account synchronization/creation and grants via private `.local/recover-b02-accounts.cjs` (reads existing credentials; no SQL/password export); `node scripts/generate-contracts.mjs`. `.env` gained a random private EMAIL_JOB_KEY without printing it. No credentials were committed. For Newman the command was preceded by `$env:NEWMAN_MODULE_PATH=(Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js')`. External Newman emitted an fs.F_OK deprecation warning; all collection checks passed. The app dependency tree did not gain Newman.

Initial `npm run test:integration` was blocked by sandbox `spawn EPERM` in esbuild; authorised execution outside the sandbox proceeded. The first real run failed with missing REFERENCES privilege (1 passed, 6 failing including auth setup; auth test bodies were not executed). Output: integration-initial.txt. Next real run: 17 passed, 4 failed because MySQL boolean expression results used strings under the pool's BIGINT settings. Fixed comparisons explicitly normalize 0/1; output preserved in integration-before-boolean-fix.txt. Subsequent targeted run: 21 passed/0 failed (integration.txt). Two additional concurrency tests and synthetic fixtures were then included in the final full run: 23 integration passed/0 failed, recorded in npm-test.txt. Lint diagnostics for unused imports and script globals were corrected before final lint evidence. No baseline failure is being hidden.

Evidence covers: duplicate and concurrent registration; invalid fields/role injection; salted password correctness and wrong passwords; encrypted payload tamper/wrong-key failure; unverified/missing authentication; expired verification/access/refresh/session/reset; single-use and concurrent verification/reset; refresh rotation/reuse/concurrent reuse and committed revocation; logout/refresh race; reset revokes sessions and invalidates old passwords; resend supersession; ownership across list/read/update/delete; role denial; persistent/concurrent rate limits and expiry; atomic rollback; email failure/backoff/concurrent claims; expired leases/attempt cap/stale-worker fencing; partial migration recovery, migration races and drift; secret-free logs. These are synthetic records only. No sockets are introduced by B02, so no socket suite is needed.

Postman persists redacted metrics/assertion names only, because full Newman JSON includes bearer tokens/request credentials. Exported Local has empty runtime token fields and public synthetic test fixtures only. Live provider sends, browser frontend integration, production deployment, production rollback restoration and load/coverage claims were not tested. One synthetic local smoke account and its ignored fake-mail file remain for local inspection. Provider acceptance is a known gate, not a passing check.
