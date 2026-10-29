# B11 executed results — 29 October 2026

Status ACCEPTED on 30 October 2026. Owner reported completion of all 50 manual Postman requests and explicitly accepted B11; this is owner-reported manual completion, not an independently captured GUI assertion report. Automated evidence below is unchanged. B10 accepted; B11 policies approved. Synthetic local evidence; no external provider, production, remote CI or independently captured owner GUI assertions inferred.

| Executed command/check | Actual result | evidence/B11/ |
| --- | --- | --- |
| npm run typecheck at baseline | exit 0 | baseline-typecheck.txt |
| npm install --save-exact socket.io; npm install --save-dev --save-exact socket.io-client | both exit 0; versions 4.8.4 pinned; final install audit 271 packages/zero vulnerabilities | dependency-install.txt, package-lock.json |
| npm run lint (final) | exit 0 | lint.txt |
| npm run typecheck (final) | exit 0 | typecheck.txt |
| npm run build (final) | exit 0 | build.txt |
| npx mocha --import=tsx --timeout 30000 test/unit/support.test.ts test/integration/support.test.ts test/socket/support.test.ts | exit 0; corrected targeted 26 passing | targeted-tests.txt |
| npm test | exit 0; 60 unit + 7 API + 198 MySQL integration + 9 socket = 274 passing, zero failed/pending | npm-test-final.txt |
| node scripts/generate-contracts.mjs | exit 0; maintained API/OpenAPI/Postman/index generated | maintained artifacts |
| node scripts/verify-b11-worker.mjs | exit 0; eight compiled-process crash/recovery checks | worker-process.txt/json |
| node scripts/verify-b11-postman.mjs | exit 0; 50 requests/75 assertions, zero failures, one prerequest | postman.txt/json |
| node .local/b11-local-migration.mjs | exit 0; private backup, additive 013 and runtime readiness | migrate-mariadb.txt, mariadb-runtime.json |
| npm run seed:b11:local | exit 0; six synthetic users/approved seller/terminal metadata fixture, no reset or outgoing email | mariadb-fixtures.txt |
| node scripts/check-b11-artifacts.mjs | exit 0; zero populated runtime variables/broken references/private leaks; prior SQL arrays unchanged | artifact-check.json |
| git diff --check | exit 0; line-ending notices only | terminal |

Exact final regression command:

```powershell
npm test 2>&1 | Tee-Object -FilePath docs/milestones/evidence/B11/npm-test-final.txt
exit $LASTEXITCODE
```

Newman runner command:

```powershell
$env:NEWMAN_MODULE_PATH=Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'
node scripts/verify-b11-postman.mjs 2>&1 | Tee-Object -FilePath docs/milestones/evidence/B11/postman.txt
```

The runner serves a compiled app over ephemeral loopback HTTP, seeds guarded disposable MySQL and exports only assertion/status summaries. Public synthetic emailJobId is terminal/dead, not a sent email. Six login setup requests and 44 new HTTP checks are separate from the nine socket.io-client cases. No assertion implies a real SMTP/provider response.

Socket cases use actual clients/HTTP servers and guarded MySQL: invalid/finance handshake denial; foreign-thread joins/sends/history; committed acknowledgements/client-ID retries and outbox-only emit; disconnected-client catch-up and equivalent HTTP history; session revocation and demoted staff before delivery; lease/server reconstruction; shared HTTP/socket rate limit; source-keyed private order notifications and source replay. Every socket/server is closed between cases. No in-memory database substitutes real locks.

Marketing integration checks include current explicit consent/versioning, transactional freeze/dispatch replay, suppression surviving re-opt-in, repeated generic unsubscribe, abandoned lease/final-consent recheck, stable retry IDs, disabled live transport, concurrent worker deduplication, unverified-account denial, hashed/encrypted capabilities/content and atomic rejection of a 501-account audience. Existing transactional worker tests plus the new attempt-record case verify retries/lease handling without duplicate logical job IDs. External SMTP may still deliver a physical retry twice; no exactly-once SMTP claim.

Process checker seeds only disposable MySQL. One child exits 42 after writing durable support/marketing leases and before emission/send. The test expires those synthetic leases, then runs two fresh compiled recovery processes. Assertions cover crash/exit, recovery completion, one history message, emitted outbox, fake_accepted marketing, one private fake artifact and one attempt per recovered job. No fake artifact contents/capabilities are exported. Private files remain ignored.

Earlier targeted diagnostics (targeted-initial-failures.txt) had 20 passing/4 failing: an invalid fractional history cursor threw during BigInt conversion, and three marketing cases exposed local/default timestamp versus UTC eligibility mismatch. Guarded validation plus explicit UTC enqueue corrected them; the subsequent 26 targeted and full 274 cases passed. Intermediate TypeScript diagnostics (tuple/literal/row projection types) and script console imports were corrected before final typecheck/lint. No baseline failure remains and no failed run is labelled passed.

Socket.IO official delivery/middleware/recovery documentation was consulted before contracts; top-level server/client versions are pinned in the lockfile. npm install reported zero vulnerabilities and an existing esbuild install-script approval warning, without changing approval policy. Newman emitted its existing fs.F_OK deprecation warning; command exit/assertions passed.

Provider acceptance: no new Paystack/Dojah contract or real marketing/Gmail call was executed for B11. Live marketing is deliberately disabled, not marked accepted. Public webhook/Gmail/provider/production gates are inherited. MariaDB backup/013/readiness is development evidence; the 198 integration/9 socket cases provide separate MySQL 8.4 evidence. No production restore/load/deployment or owner manual completion is claimed.
