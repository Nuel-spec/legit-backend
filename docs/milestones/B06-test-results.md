# B06 executed results — 27 October 2026

B06 is ACCEPTED on 27 October 2026.

27 October 2026: owner explicitly stated "I accept B06" and authorised pushing to GitHub after reporting completion of the manual Postman walkthrough on XAMPP MariaDB and resolution of request 31 guest tracking. B06 is ACCEPTED. Manual completion is owner-reported, not a newly captured full GUI assertion report. Existing production/provider and commercial-policy gates remain. No merge, deployment or B07 implementation is authorised.

Historical automated verification: Owner-approved amendment disables COD; commission is a delegated development choice. No live provider contract or network operation was implemented.

| Executed command/check | Result | evidence/B06/ |
| --- | --- | --- |
| npm run lint | exit 0 | lint-final.txt |
| npm run typecheck | exit 0 | typecheck-final.txt |
| npm run build | exit 0 | build.txt |
| npm test | exit 0; 35 unit + 7 API + 99 MySQL = 141 passing; 0 failed/pending | npm-test-after-cleanup-fix.txt |
| node scripts/generate-order-contracts.mjs | exit 0; OpenAPI and placeholder Postman exports | maintained JSON files |
| node scripts/verify-b06-postman.mjs | exit 0; 32 requests/79 assertions, 0 failures | postman-final.txt, postman.json |
| node .local/check-b06-worker.mjs (now committed as scripts/verify-b06-worker.mjs) | exit 0; 5 actual compiled-process checks passed | worker-process.txt, worker-process.json |
| node .local/b06-local-migration.mjs | exit 0; private pre-DDL backup, MariaDB 007 migration and runtime readiness | migrate-mariadb.txt, mariadb-runtime.json |
| node .local/check-b06-artifacts.mjs | exit 0; zero private leaks/populated exports/broken schema/security references; 001–006 unchanged | artifact-check.json |
| git diff --check | exit 0; line-ending notices only | terminal |

All commands ran from C:\xampp\htdocs\legit-backend-development. Output-saving commands used PowerShell `*> docs/milestones/evidence/B06/<name>.txt`, captured `$LASTEXITCODE` immediately into `$b06Exit`, printed a safe tail, then `exit $b06Exit`. Initial baseline typecheck and lint passed (typecheck-initial.txt/lint-initial.txt); final checks ran after code/contracts were complete. No new dependency was installed and no new dependency audit claim is made.

The complete suite command was:

```powershell
npm test *> docs/milestones/evidence/B06/npm-test-after-cleanup-fix.txt
$b06Exit = $LASTEXITCODE
Get-Content docs/milestones/evidence/B06/npm-test-after-cleanup-fix.txt -Tail 30
exit $b06Exit
```

Tests use loadTestDatabase, require MySQL 8.4 and the exact disposable legit_hair_b01_test schema. No suite targets MariaDB as compatibility proof, retained development or production. Start command: `powershell -NoProfile -File scripts/local-mysql.ps1 start`. Socket tests are not applicable; B06 adds no sockets. Existing provider acceptance remains separate and was not run, because B06 adds no provider integration.

Four B06 unit cases cover exact half-up commission including safe-number bounds, invalid amounts/rates, deterministic order-scoped credentials and strict checkout/status validation. Fifteen real MySQL cases cover mixed order/commission/delivery snapshots; concurrent identical and changed checkout keys; two competing guests for the last unit; transactional failure with no orphan records or basket/stock change; guest replay after service reconstruction without plaintext storage; owner/guest/customer/staff/admin/session isolation; stock/price/publication/category/seller/configuration/expiry revalidation; COD/injection/paid/failure denial; cancellation/restart/terminal transitions; admin failure and racing workers; cancellation/expiry races and lazy read expiry; stock-correction capacity; release rollback/recovery; catalogue lock waits; and partial migration recovery. Tests demonstrate concurrent last-unit results 201/409 with one reservation, not an in-memory approximation.

Focused command `node node_modules/mocha/bin/mocha.js --import=tsx --timeout 30000 test/integration/orders.test.ts` initially passed 13 cases (orders-initial.txt). Two additional recovery/lock cases were then added; the final complete run above includes all 15. Unit/API counts include inherited suites.

Newman exact setup:

```powershell
$env:NEWMAN_MODULE_PATH = Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'
node scripts/verify-b06-postman.mjs *> docs/milestones/evidence/B06/postman-final.txt
$b06Exit = $LASTEXITCODE
Get-Content docs/milestones/evidence/B06/postman-final.txt -Tail 19
exit $b06Exit
```

The verifier guards/resets only the disposable schema, starts an ephemeral loopback server, runs B06, saves names/status/assertion outcomes without response bodies/tokens and closes it. The external existing Newman install retains its fs.F_OK deprecation warning. GUI assertion capture and wall-clock 15-minute manual expiry were not performed in B06.

The compiled worker process verification seeds only the same guarded schema, creates a synthetic guest order, asserts expiry minus creation is exactly 900 seconds, sets that test row due, then launches `node dist/orders/cli.js` in two separate processes with test DB configuration injected privately. First process releases one order, second releases zero; stock, terminal status and two durable events are checked. It writes count/boolean-only reports; guest tokens and database passwords are not printed. Run again using the committed `node scripts/verify-b06-worker.mjs` after build, serially with database suites/Newman.

Local MariaDB migration helper reads private .env.migration in memory, refuses any target except loopback development MariaDB legit_hair_dev, invokes XAMPP mysqldump with password only in its child environment and stdout to an ignored private SQL backup, refuses to migrate if dump fails, applies unchanged migrations and checks both migration/runtime readiness. No fixture seed, inventory edit, account/grant change or production operation was used. Backup restore is not proved by successful backup creation.

Diagnostics retained: npm-test-initial.txt records sandbox esbuild spawn EPERM (no suite pass claimed). Approved rerun npm-test-first-executed.txt passed unit/API but integration setup failed because 127.0.0.1:3307 was stopped; the local MySQL helper started it. npm-test-full.txt records six setup/cleanup failures because inherited auth reset dropped new order tables without deleting 007's record, and basket cleanup sliced a list by an obsolete positional assumption. Reset/cleanup now includes order dependencies; the final complete suite passed. postman-initial.txt/json record one failed assertion: b06-cod was only seven characters, so validation correctly returned INVALID_INPUT before COD policy. Corrected sample b06-cod-disabled meets the eight-character minimum; final 32/79 passed. These were resolved, not hidden or labelled passes.

Artifact scanning uses private environment values internally and emits counts only, excludes user Postman workspace directories, checks empty runtime exports, OpenAPI schema/security references and prior applied table SQL. Read-only Git subprocesses required approval after sandbox EPERM. No unexecuted remote CI, load test, live Gmail/Paystack/Dojah, production backup restoration/deployment, owner acceptance or B07 work is claimed.
