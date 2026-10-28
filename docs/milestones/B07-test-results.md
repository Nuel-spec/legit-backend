# B07 executed results — 27 October 2026

B07 was explicitly ACCEPTED by the owner on 28 October 2026 after owner-reported manual walkthrough completion. Acceptance adds no new test/provider evidence. Automated payments use the persistent fake adapter; official contract tests mock fetch. No test secret was configured, no Paystack test/live transaction was attempted and no paid Gmail receipt was sent by this verification.

28 October 2026: owner reported completion of all 34 manual Postman requests following the guided walkthrough. This is owner-reported completion; no full GUI assertion export was captured and no new automated checks were executed for this documentation update. Provider/public webhook/Gmail acceptance and explicit milestone acceptance remain separate and pending.

| Executed command/check | Actual result | evidence/B07/ |
| --- | --- | --- |
| npm run lint | exit 0 | lint-final.txt |
| npm run typecheck | exit 0 | typecheck-final.txt |
| npm run build | exit 0 | build.txt |
| npm test (final) | exit 0; 41 unit + 7 API + 118 MySQL = 166 passing; 0 failed/pending | npm-test-final.txt |
| node scripts/generate-contracts.mjs | exit 0; all actual contracts generated | maintained OpenAPI/Postman exports |
| node scripts/verify-b07-postman.mjs | exit 0; 34 requests, 87 assertions, 2 signature scripts; 0 failures | postman-final.txt, postman.json |
| node scripts/verify-b07-worker.mjs | exit 0; six compiled-process checks passed | worker-process.txt/json |
| npm run test:paystack | exit 2; SKIPPED, zero network calls; no test key | provider-test.txt/json |
| node .local/b07-local-migration.mjs | exit 0 after restricted migration grants; private backup, 008/009, runtime readiness passed | migrate-mariadb-final.txt, mariadb-runtime.json |
| node .local/check-b07-artifacts.mjs | exit 0; no private leaks, populated runtime exports or broken OpenAPI/security references; applied 001–007 unchanged | artifact-check.json |
| git diff --check | exit 0; Windows line-ending notices only | terminal |

Commands ran from C:\xampp\htdocs\legit-backend-development. PowerShell output-saving commands used `*> docs/milestones/evidence/B07/<name>.txt`, captured `$LASTEXITCODE` immediately as `$b07Exit`, printed a safe tail and returned `exit $b07Exit`. Final complete command:

```powershell
npm test *> docs/milestones/evidence/B07/npm-test-final.txt
$b07Exit = $LASTEXITCODE
Get-Content docs/milestones/evidence/B07/npm-test-final.txt -Tail 20
exit $b07Exit
```

All database suites require loadTestDatabase, actual MySQL 8.4 and the exact disposable legit_hair_b01_test schema. No development reset, production target, in-memory stock substitute or MariaDB-as-MySQL claim is used. No sockets were added, so socket tests are inapplicable. Existing provider acceptance remains separate; no new dependency was installed and no new dependency audit result is claimed.

Six B07 unit cases cover raw-byte SHA512 signatures/forgery, exact NGN/metadata/channel/reference initialization requests and fixed origin, uint64 IDs without Number rounding, unsafe redirects/timeouts, production fake/key/callback guards, strict callback/amount injection and labelled secret-free receipt rendering. Nineteen MySQL cases cover concurrent same-key initialization and changed keys; atomic stock consumption/receipt/capture ledger/outbox/popularity; concurrent verification/reconstruction; signed raw whitespace/forgery/duplicate intake without trusting embedded amounts; callback tampering; amount/currency/reference/email/order/domain mismatch and admin-only review observations; lost initialization result; retryable verification timeout/worker recovery; absence of order locks across external calls; late payment after expiry, cancellation and administrator failure; reused provider transaction ID; payment/cancellation race; expiry after real product-lock wait; settlement rollback at outbox persistence; receipt/reference/guest/customer/staff/session isolation; lease recovery/72-hour escalation; encrypted email job delivery and idempotency; partial migrations 008/009 recovery. Internal financial effects are transactionally unique; no exactly-once SMTP claim is inferred.

Focused command `node node_modules/mocha/bin/mocha.js --import=tsx --timeout 30000 test/unit/payments.test.ts test/integration/payments.test.ts` passed 24 cases (payments-focused.txt: six unit/eighteen integration). An extra reused-provider-ID case and explicit administrator-failure late-payment branch were then added; the final full run includes all nineteen integration cases. Earlier complete run npm-test-full.txt passed 165 cases before that added case; it is not the final count.

Newman exact command:

```powershell
$env:NEWMAN_MODULE_PATH = Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'
node scripts/verify-b07-postman.mjs *> docs/milestones/evidence/B07/postman-final.txt
$b07Exit = $LASTEXITCODE
Get-Content docs/milestones/evidence/B07/postman-final.txt -Tail 20
exit $b07Exit
```

The verifier seeds only the guarded test schema, injects the fake adapter explicitly, starts an ephemeral loopback server, runs B07 and saves names/status/assertion outcomes without response bodies/tokens. Public synthetic SHA512 key signs the two local fake webhook requests. The external existing Newman install emits its known fs.F_OK warning and a CryptoJS sandbox deprecation; neither is a failed assertion. The collection has eleven labelled setup requests and twenty-three new B07 checks. Its fixture server is fake-only even if a real key exists elsewhere in the environment.

The process script seeds only the isolated schema, persists a synthetic order/initialization, makes it due for reconciliation and launches compiled payments/cli.js in two separate processes with private test configuration. First reconciles once, second zero times; receipt/ledger/outbox uniqueness and consumed holds are checked. It then makes the paid order's timestamp old, launches orders/cli.js and asserts zero releases, paid status and available stock unchanged. Reports contain counts/booleans only. It does not execute live provider or real SMTP calls.

Provider acceptance script permits only paystack_test, a matching sk_test_ key, HTTPS callback and a pre-existing initialized test reference on loopback development/disposable schemas. It verifies/settles that known reference after hosted test checkout; public webhook/Gmail delivery remain separate outcomes. Without credentials it writes status SKIPPED and exits 2. Zero provider calls is not a provider pass.

Initial diagnostics retained: typecheck-initial.txt records missing union narrowing/undefined-order guards while authoring. payments-initial.txt records five unit passes plus malformed numeric-ID test JSON and integration setup failures because ALTER was not granted. An initial grant to nonexistent legit_test@localhost failed without creating an account; SELECT User,Host identified the existing binding at 127.0.0.1. Only ALTER on legit_hair_b01_test.orders and .inventory_reservations was granted to that existing test account. payments-after-setup.txt records 20 passing/four failing cases: synthetic sessions used UTC_TIMESTAMP while inherited auth compares NOW in the server timezone, and previous guest receipt jobs remained in a test's outbox. Fixtures now use the existing auth clock convention and clear test jobs; payments-focused.txt passed 24. These are resolved setup/test defects, not concealed passes.

Initial Newman postman-initial.txt/json records two prerequest syntax errors plus two HTTP assertions: naming a const CryptoJS collided with the sandbox's built-in binding. Renamed the local binding; final 34 requests/87 assertions passed. No backend signature rule was relaxed.

Local MariaDB helper privately backed up retained legit_hair_dev using XAMPP mysqldump before DDL, refusing other targets and refusing migration after backup failure. migrate-mariadb-initial.txt records denied ALTER before any paid-state change. Only ALTER on orders and inventory_reservations was granted to existing legit_dev_migrate@127.0.0.1; no runtime grant/root-password change. The unchanged helper then applied 008/009 and confirmed runtime readiness. A fresh private backup path is recorded in mariadb-runtime.json; backups are Git-ignored and never exported. Production restore/online ALTER capacity was not tested.

Artifact scan reads private environment values internally, emits counts only, checks empty runtime exports except public fixed fixture product/price/zone values, local OpenAPI/schema/security references and unchanged prior SQL arrays. User-generated Postman directories and unrelated diagnostics remain excluded. No manual GUI assertion report, public webhook delivery, live provider transaction, Gmail paid receipt, remote CI, production deployment or B07 owner acceptance is claimed.
