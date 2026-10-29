# B09 executed results — 28 October 2026

Status ACCEPTED as of 29 October 2026. 29 October 2026: owner reported completion of all 54 B09 manual Postman requests, explicitly stated "I accept B09", and authorised pushing to GitHub. B09 is ACCEPTED. Manual completion is owner-reported, not an independently captured full GUI assertion report; existing automated evidence is unchanged. Paystack provider/public webhook/Gmail/production gates remain. No merge, deployment or B10 implementation authorised.

Original executed verification below is unchanged. B08 accepted; B09 policies approved. Synthetic fixture/provider evidence only; no real transfer, bank verification, public webhook or Gmail acceptance inferred.

| Executed command/check | Actual result | evidence/B09/ |
| --- | --- | --- |
| npm run lint | exit 0 | lint.txt |
| npm run typecheck | exit 0 | typecheck.txt |
| npm run build | exit 0 | build.txt |
| npm test (final) | exit 0; 51 unit + 7 API + 171 MySQL = 229 passing, 0 failed/pending | npm-test-final.txt |
| node scripts/generate-contracts.mjs | exit 0; maintained OpenAPI/placeholder Postman/request index generated | maintained artifacts |
| node scripts/verify-b09-postman.mjs | exit 0; 54 requests, 142 assertions, 2 signature prerequests; 0 failures | postman-initial.txt, postman.json |
| node scripts/verify-b09-worker.mjs | exit 0; eight compiled-process checks | worker-process.txt/json |
| npm run test:paystack:payout | exit 2 SKIPPED; no test key, zero provider calls | provider-test.txt/json |
| node .local/b09-local-migration.mjs | exit 0; private backup, unchanged 011, migration/runtime readiness passed | migrate-mariadb.txt, mariadb-runtime.json |
| npm run seed:b09:local | exit 0; new additive synthetic fixture rows, no retained-data reset | mariadb-fixtures.txt |
| node scripts/check-b09-artifacts.mjs | exit 0; no private leaks/populated runtime exports/broken OpenAPI references; prior order/payment/fulfilment SQL unchanged | artifact-check.json |
| git diff --check | exit 0; line-ending notices only | terminal |

Executed from C:\xampp\htdocs\legit-backend-development. PowerShell output captured with immediate exit-code handling:

```powershell
npm test *> docs/milestones/evidence/B09/npm-test-final.txt
$b09Exit=$LASTEXITCODE
Get-Content docs/milestones/evidence/B09/npm-test-final.txt -Tail 24
exit $b09Exit
```

Postman exact command:

```powershell
$env:NEWMAN_MODULE_PATH=Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'
node scripts/verify-b09-postman.mjs *> docs/milestones/evidence/B09/postman-initial.txt
$b09Exit=$LASTEXITCODE
Get-Content docs/milestones/evidence/B09/postman-initial.txt -Tail 35
exit $b09Exit
```

The independently installed existing Newman was reused, no dependency installed. Verifier resets only loadTestDatabase's guarded legit_hair_b01_test schema, seeds B09 fake-paid eligible/held sources with Buffer.alloc(32,9) and injects their IDs into an ephemeral loopback app. Exports remain blank for runtime IDs/credentials. Eight Setup requests reuse four logins and four B08 refund APIs; 46 New exercise B09. Two fake-only scripts sign raw transfer events using the existing public synthetic key. Reports retain request names, statuses/assertions/counts rather than response tokens/bank data. No actual Paystack/SMTP calls. Existing Newman deprecation notices are not failed assertions.

Five unit cases cover conservative beneficiary names and invalid money/bank bounds, authoritative transfer association/reference schema, official resolve/recipient request contract, stable transfer reference followed by original-reference verification, and redacted failed HTTP/missing transfer. Twenty-seven real MySQL cases cover unpaid/held/elapsed eligibility and idempotent backfill; encrypted/masked bank submission and matching/finance approval; future-only commission versions; seller/customer/admin isolation and revoked finance session; concurrent request replay and oversubscription; rejected reservation restore; single transfer/ledger/email across concurrent workers; lost response/reconstruction; pending/OTP reservations and no manual rejection after send; provider failure/new request; later reversal compensation; mismatched recipient/amount/domain; bank replacement/return eligibility recheck before send; refund net/commission; post-paid finance recovery/oldest offsets; B08 observation deduplication; reversal releasing prior offsets; refund while transfer unknown; raw signed/forged/duplicate webhook without embedded success trust; calls outside financial mutex and expired lease recovery; injected ledger persistence rollback then original transfer recovery; secret-free encrypted notices/masked response; additive migration recovery; self-approval after role change; fake/live source isolation; partial-payout refund exposure; prolonged uncertainty retaining original reservation with review flag.

Process verifier seeds guarded MySQL, creates/approves a synthetic bank and payout using distinct admin/finance users, persists a fake accepted transfer, marks its response lost/lease expired, then launches dist/earnings/cli.js in two separate hidden processes. First reconciles one, second zero. It asserts one provider transfer, paid entry and success event/job; NGN 22,500 paid + NGN 22,500 available + NGN 22,500 held and zero payout reservation reconcile. Eight checks passed. These are payout-money reservations, not release of consumed B06 stock reservations.

Local MariaDB helper enforces development/mariadb/127.0.0.1/exact legit_hair_dev before private mysqldump. Backup failure aborts migration. Existing migration and runtime accounts applied additive 011 and passed checkReady; no grants/root password/production schema changed. Actual backup path is private/ignored and reported without credentials. `seed:b09:local` then created only fixed-name synthetic account/product fixtures and two new fake-paid portions. It does not delete retained rows, replace owner accounts or backdate existing orders. Eight-day fixture completion is deliberately synthetic and not provider/delivery evidence. The current public synthetic IDs are documented in B09.md. No manual Postman GUI result claimed.

Diagnostics retained:

- earnings-initial.txt: 26 passed/2 failed. MySQL returned the computed hold flag as string "0"; JavaScript Boolean("0") was true. Fixed explicit numeric comparison to one, preserving the seven-day hold. No real transfer occurred.
- earnings-hold-fix.txt: 28 focused cases passed after that correction (before additional self-approval/mode/partial-exposure/uncertainty cases).
- npm-test-full.txt: first full run passed 227 (51 unit/7 API/169 MySQL).
- npm-test-final.txt: final run passed 229 after two further partial-payout/long-uncertainty cases. Existing B01–B08 regressions all passed with migration/mutex/commission changes.
- Authoring typecheck/lint diagnostics (optional fixture closure narrowing and an unused test principal) were corrected; final saved checks pass.

No baseline failure remains. No sockets added, so socket tests are inapplicable. No new dependency/audit result claimed. Final logs are normalized to UTF-8 with trailing whitespace removed for review, without changing results. Provider test/live, public webhook/Gmail, remote CI, production migration restore/capacity and owner B09 acceptance remain separate and unverified.
