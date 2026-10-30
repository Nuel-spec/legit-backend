# B12 executed results — 30 October 2026

Status ACCEPTED; owner accepted B12 on 30 October 2026 and authorised pushing to GitHub after reporting completion of all 12 manual Postman requests. This is owner-reported completion, not independently captured GUI assertion evidence. Existing automated results below are unchanged. Owner previously accepted B11 at 9691814 and authorised B12. All data and provider adapters used below are synthetic/local. No live deployment, external message, public webhook delivery or money movement is claimed.

| Executed command/check | Actual result | evidence/B12/ |
| --- | --- | --- |
| npm run typecheck (baseline) | exit 0 | baseline-typecheck.txt |
| npm audit --json | exit 0; zero known vulnerabilities | dependency-audit.json |
| npm run lint | exit 0 after correcting script globals/syntax | lint.txt |
| npm run typecheck | exit 0 | typecheck.txt |
| npm run build | exit 0 | build.txt |
| npx mocha --import=tsx test/unit/config.test.ts test/unit/database.test.ts | exit 0; nine focused configuration/database checks, including final remote DNS/CA validation | final-config-check.txt |
| Git Bash -n ops/start.sh | exit 0; syntax only, no Linux service installed | service-launcher-syntax.txt |
| First npm test with MySQL running | 277 passing: 61 unit, 7 API, 200 MySQL integration, 9 socket; no failures/pending | npm-test-first-pass.txt |
| Final npm test | exit 0; 278 passing: 61 unit, 7 API, 201 MySQL integration, 9 socket; zero failures/pending | npm-test.txt |
| node scripts/verify-b12-load.mjs --baseline | command exit 0 to retain the expected failing comparison; report passed=false, 69 successful/431 failed reads and all ten quotes failed | load-baseline.json, load-baseline.txt |
| npm run test:release:load / node scripts/verify-b12-load.mjs | exit 0; exactly 500 products/20 approved sellers, 500/500 reads and ten quote/order flows succeeded; read p95 238.79 ms | load.json, load.txt |
| npm run test:release:smoke | exit 0; 281 requests, 632 assertions, zero failures across B06–B12 | smoke.json, smoke-Bxx/postman.json and smoke-Bxx.txt |
| node scripts/verify-b12-postman.mjs (updated B12 folder confirmation) | exit 0; 12 requests/36 assertions, zero failures | postman.json, postman.txt |
| npm run ops:check -- --test; node dist/operations/cli.js --test | exit 0; safe aggregate readiness/queue output; compiled run uses each worker clock contract | ops-check.txt, ops-check-compiled.txt |
| node scripts/check-b12-artifacts.mjs | implementation scan passed: 29 staged files, zero known private-value leaks, 11 applied schema files unchanged, no populated runtime capabilities or broken OpenAPI refs; closeout evidence scanned separately | artifact-check-implementation.json, artifact-check.json |
| npm run test:release:workers | exit 0; 34/34 checks across five compiled worker-process scenarios, zero provider calls | workers.json, workers-Bxx/worker-process.json and output.txt, workers.txt |
| npm run test:release:restore | exit 0; 68 tables/1,130 rows identical after restore, nonempty capture/refund/earnings/payout/bank records; 17 email jobs decrypted, wrong key rejected; expired support lease recovered and suppressed recipient never sent | restore.json, restore.txt |

## Workload and recovery details

Measured on Windows, Node v24.19.0, MySQL 8.4.8 on loopback port 3307, Intel i5-8365U, eight logical CPUs, about 17 GB RAM. Fifty concurrent browsing loops issue ten reads each; ten independent guest quote/order flows run at the same time, with realtime notification materialization enabled. Product images are normalized synthetic fixtures. Dataset assertions enforce exactly 500 products and 20 approved sellers. Reads include categories, product lists/detail/related/popularity. Quote p95 was 257.03 ms; order p95 322.09 ms. The sample is a short local burst, not sustained production or provider capacity evidence. Default pool change retains five active connections and bounds waiting at 100.

Restore uses an InnoDB single-transaction dump with binary columns preserved, a private option file and a NEW isolated `legit_hair_b12_restore_<timestamp>` target. No retained MariaDB data, grants or root-account settings changed. The final dump was 371,631 bytes; dump plus import elapsed about 5.90 seconds. This is not a production RTO. All 68 table row-content digests/counts matched before any recovery action. The restored state includes fake settled payment/refund/payout, ledger sources, encrypted bank details/jobs/support content, consent/suppression and abandoned leases. Migration reruns preserve rows; a deliberately changed synthetic-target checksum is rejected and forward-repaired to its original value. Readiness returns after repair. Correct-key support reads succeed and wrong-key reads fail. Recovery emits the retained support event and suppresses the queued marketing recipient without creating a fake email artifact. Private dumps and temporary restore schemas remain for review; they are not committed.

Worker checks: B06 five, B07 six, B08 seven, B09 eight, B11 eight. They exercise actual fresh processes, lost responses/leases, original-reference reconciliation and unique stock/ledger/receipt/email effects. B11 explicitly exits a child after durable leases and recovers in two fresh processes. Socket suite uses actual socket.io-client and MySQL; HTTP Postman is not socket proof.

## Diagnostics retained and resolved

The sandbox baseline npm test reached 59 unit passes and one child-process permission failure. The authorised baseline passed 60 unit/7 API checks, then failed 20 integration setup/cleanup hooks because MySQL port 3307 was offline; the existing hidden local server was started before subsequent checks. Both outputs are preserved in baseline-tests.txt and baseline-tests-authorised.txt. No offline result is labelled passed.

Initial load-fixture setup used a seller ID where a user ID was required; explicit seller/user mapping corrected it before the measured comparison. Fixture cleanup and actual-count assertions were then added to prevent leftovers from inflating subsequent datasets; the final before/after runs use those assertions. The initial queue-disabled baseline is intentionally unsuccessful and separately labelled.

An initial restore diagnostic attempted to decrypt inherited fixture jobs with B12's key; inherited auth fixtures can use their own public synthetic key. The corrected check requires positive B12-key decryptions, preserves all inherited ciphertext byte-for-byte, verifies wrong-key rejection and includes B12-created financial jobs. The diagnostic remains restore-initial-diagnostic.txt. Initial ESLint script-global/syntax findings were corrected before final lint/typecheck. Newman emits an fs.F_OK deprecation warning without failed assertions. Git's LF/CRLF warnings are formatting notices. The first TypeScript ops:check attempt also hit sandbox spawn EPERM; its diagnostic is retained and the authorised rerun passed. A final compiled run verifies the monitor with the email worker's NOW clock and UTC clocks for other queues.

## Exact reproduction commands

Run from repository root, sequentially, never concurrently against the shared disposable schema:

```powershell
powershell -NoProfile -File scripts/local-mysql.ps1 start
npm run lint
npm run typecheck
npm run build
npm test
npm audit --json
node scripts/verify-b12-load.mjs --baseline
npm run test:release:load
npm run test:release:smoke
npm run test:release:workers
npm run test:release:restore
npm run ops:check -- --test
npm run test:release:artifacts
```

Console outputs were captured with `2>&1 | Tee-Object docs/milestones/evidence/B12/<name>.txt`; audit JSON used redirection. Smoke/worker wrappers preserve prior milestones' evidence by redirecting their maintained scripts' reports into B12 subdirectories. Newman defaults to the existing independent .local/postman-tools install; override NEWMAN_MODULE_PATH for another installation. Restore is a Windows-local harness with matching MySQL tools/admin option file; portable operations steps are in docs/release-handover.md.

## Unexecuted external gates

No Paystack/Dojah/Gmail/live marketing calls executed. Provider acceptance/public webhook and real inbox delivery remain pending. Hosting/domain were explicitly deferred. Nginx/systemd/HTTPS/DNS renewal, remote production MySQL TLS/grants and selected-host supervision/load/restore/PITR remain unverified deployment gates. Owner manual completion and B12 acceptance were separately reported in chat; they are not inferred from local results. The Linux templates are preparation, not an installed service.
