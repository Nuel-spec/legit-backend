# B08 executed results — 28 October 2026

Status ACCEPTED by explicit owner statement on 28 October 2026 after owner-reported completion of all 55 manual requests. Acceptance adds no new automated/provider or independent GUI assertion evidence. B07 explicitly accepted; B08 policies explicitly approved. Synthetic fixtures only. No live/provider transaction, public webhook or Gmail lifecycle delivery is established by these checks.

Manual walkthrough update, 28 October 2026: owner reported completion of all 55 B08 Postman requests. Recorded as owner-reported completion; no full GUI assertion export was captured and no additional automated checks were executed for this documentation update. Explicit milestone acceptance and provider/public webhook/Gmail acceptance remain separate and pending.

| Executed command/check | Result | evidence/B08/ |
| --- | --- | --- |
| npm run lint | exit 0 | lint.txt |
| npm run typecheck | exit 0 | typecheck.txt |
| npm run build | exit 0 | build.txt |
| npm test (final, including recovery-list access) | exit 0; 46 unit + 7 API + 144 MySQL = 197 passing; 0 failed/pending | npm-test-with-recovery-list.txt |
| node scripts/generate-contracts.mjs | exit 0; maintained contracts/placeholder exports generated | maintained JSON and request index |
| node scripts/verify-b08-postman.mjs (final) | exit 0; 55 requests, 138 assertions; 0 failures | postman-with-recovery-list.txt, postman.json |
| node scripts/verify-b08-worker.mjs | exit 0; seven compiled-process checks | worker-process.txt/json |
| npm run test:paystack:refund | exit 2 SKIPPED; no test secret, zero provider calls | provider-test.txt/json |
| node .local/b08-local-migration.mjs (privately guarded helper) | exit 0; private backup/010/runtime readiness passed | migrate-mariadb-final.txt, mariadb-runtime.json |
| node scripts/check-b08-artifacts.mjs | exit 0; no private leaks/populated runtime export credentials/broken OpenAPI references; prior order/payment SQL unchanged | artifact-check.json |
| git diff --check | exit 0; line-ending notices only | terminal |

Run from C:\xampp\htdocs\legit-backend-development. Output was saved using PowerShell redirection and checked using immediate exit capture. Saved logs were subsequently normalized from Windows UTF-16 to UTF-8 with trailing whitespace removed for readable review; test outcomes were not changed. Example:

```powershell
npm test *> docs/milestones/evidence/B08/npm-test-with-recovery-list.txt
$b08Exit=$LASTEXITCODE
Get-Content docs/milestones/evidence/B08/npm-test-with-recovery-list.txt -Tail 15
exit $b08Exit
```

Final Postman command:

```powershell
$env:NEWMAN_MODULE_PATH=Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'
node scripts/verify-b08-postman.mjs *> docs/milestones/evidence/B08/postman-with-recovery-list.txt
$b08Exit=$LASTEXITCODE
Get-Content docs/milestones/evidence/B08/postman-with-recovery-list.txt -Tail 20
exit $b08Exit
```

Verifier guards the disposable legit_hair_b01_test schema through loadTestDatabase, seeds synthetic users/products, injects persistent fake provider, starts an ephemeral loopback server and writes only safe counts/request names/status/assertions. Existing separately installed Newman is reused; no dependency installation. The final export has 15 repeated Setup requests and 40 New B08 requests. No actual provider or SMTP call occurs. Intermediate automatic refund workers are absent during deterministic HTTP assertions. The existing Newman fs.F_OK deprecation warning is not an assertion failure.

Five B08 unit cases cover cumulative exact integer rounding, uint64 refund/transaction identifiers, exact official create/list/fetch contract and merchant-note reconciliation, bounded safe failures and secret-free labelled email. Twenty-six real MySQL cases cover unpaid/invalid/stale transitions; customer/guest/basket-secret/admin/cross-seller isolation; pickup path; seven-day windows and administrator exceptions; concurrent return replay/quantity caps; partial/full delivery/commission/seller-net reconciliation; change-of-mind delivery exclusion; stock once after inspection; missing goods; cancellation approval/dispatch boundaries; lost provider response; pending/timeouts/concurrent workers; mismatched/failed outcomes; network calls without order locks; expired leases; late payment refunds with no paid receipt/stock resurrection; capped finance recovery; encrypted notifications/outbox; partial additive migration/COD disabled; timely requests approved after window closes; ledger write failure rollback and restart; audited 72-hour escalation; callback/amount injection/revoked session; failed-delivery physical return without false delivered timestamp; mixed-seller coherent progress and cancellation/dispatch race.

Process checks simulate a provider-accepted fake refund followed by lost response and expired lease, then launch compiled dist/fulfilment/cli.js in two separate processes using private test configuration. First reconciles one, second zero. Assertions: one provider refund, one refund ledger, one success notification, stock restored once and consumed reservations retained. Seven actual-process checks passed; no exactly-once external SMTP claim.

Local migration helper enforces development + loopback + mariadb + exact legit_hair_dev before backup or DDL. Private logical backup with XAMPP mysqldump precedes migration, and backup failure aborts migration. It uses existing migration/runtime accounts and no new grants. Report names the private ignored backup location without credentials. Migration 010 requires only additive CREATE statements. Real MySQL suites separately test clean migration and interrupted recording recovery. Production migration/restore/capacity was not exercised.

Diagnostics retained rather than concealed:

- fulfilment-initial.txt: sandbox blocked esbuild child process (EPERM); rerun with execution permission.
- fulfilment-focused.txt: four unit passed; MySQL hooks failed because separate port 3307 instance was stopped. Started via `powershell -NoProfile -File scripts/local-mysql.ps1 start`.
- fulfilment-mysql.txt: 13 passed/10 failed. New refund scheduling inherited session-local CURRENT_TIMESTAMP while worker compares UTC, leaving jobs not due; fixed explicit UTC insertion. Pickup fixture used nonexistent pickup_address; corrected existing address field.
- fulfilment-after-clock-fix.txt: 23 passed after both fixes.
- npm-test-full.txt: first complete suite passed 193 before additional edge cases.
- npm-test-before-current-read-fix.txt: 46 unit/7 API/143 MySQL passed, one new cancellation/dispatch race failed. Authorisation/link reads established an old REPEATABLE READ snapshot before waiting on order lock; a plain read missed a newly committed cancellation. B08 reads now use current shared/exclusive locks without changing pooled isolation.
- fulfilment-current-read-fix.txt: all 31 focused B08 tests passed after that fix; final complete npm-test-final.txt passed 197.
- postman-initial.txt: first 53/132 passed; final updated-build run also passed 53/132.
- Recovery-list endpoint/access checks were then completed: npm-test-with-recovery-list.txt again passed 197; postman-with-recovery-list.txt passed the final 55 requests/138 assertions. Earlier 53-request runs remain historical evidence.
- migrate-mariadb.txt: sandbox prevented backup helper process; no migration attempted. Escalated helper then backed up and migrated successfully.

Routine authoring typecheck/lint diagnostics (email union narrowing, missing repository helper, optional guest fixture type, event projection typing and unused/undefined script variables) were corrected; final lint/typecheck/build pass. No baseline failures remain. No sockets introduced, so socket tests are inapplicable. No new dependency or audit result claimed. Manual GUI walkthrough, provider/public webhook/Gmail, remote CI, production and B08 acceptance remain separately unverified.
