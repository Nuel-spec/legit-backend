# B12 release hardening and backend handover — 30 October 2026

Status ACCEPTED; owner explicitly accepted B12 on 30 October 2026 after reporting completion of all 12 manual Postman requests and authorised pushing to GitHub. Manual completion is owner-reported, not an independently captured GUI assertion report; existing automated evidence is unchanged. B11 accepted at 9691814; B12 explicitly authorised. Branch feature/B12-release-hardening-handover. Hosting/domain deferred by owner. No staging/live deployment, live messages, live money movement or merge authorised.

## Completed local scope

Reviewed PRD, accepted B11 evidence and existing security/financial/provider contracts. Fixed the measured connection-admission failure with five active connections and a queue bounded at 100, plus safe HTTP 503 DATABASE_BUSY/Retry-After: 1. Added private default bind, explicit loopback proxy trust, trusted-CA requirement for remote production MySQL, noncached health/readiness, draining readiness and active realtime-pass shutdown. Automatic dispatcher failures now emit a safe operational log. Added an operator-only aggregate queue/readiness command.

Release tooling executes maintained order/payment/delivery/refund/payout/report/support workflows, actual worker-process recovery, exact-size pilot load, isolated logical backup restoration and artifact checks. Twelve B12 operational Postman requests supplement the existing workflows. Updated .env.example, OpenAPI, collection and placeholder environment. All provider behavior is fake/local; actual marketing remains disabled.

Concrete [backend handover](../release-handover.md), [Nginx/systemd/launcher templates](../../ops/nginx.conf.example), [security review](../decisions/2026-10-30-B12-hardening.md), [HTTP request guide](../api/B12.md) and [PR description](B12-pr-description.md) are prepared. The runbook covers DNS/HTTPS/WebSockets, MySQL TLS/grants, worker supervision/alerts/drain, private secrets, daily backups with at least seven-day retention, isolated restore/forward repair and proposed PRD recovery targets. No infrastructure installation is claimed.

## Verification and capacity

Lint/typecheck/build and dependency audit passed; zero known dependency vulnerabilities. Final full suite: **278 passes (61 unit, 7 API, 201 MySQL integration, 9 actual socket tests)**; zero failures/pending. Nine focused final configuration/database checks also passed. Seven Postman workflows: **281 requests/632 assertions**, zero failures. Five worker-process scenarios: **34 checks**, all passed. Updated B12 folder reconfirmed at 12 requests/36 assertions; operator aggregate check and service-launcher syntax check passed. See [actual results](B12-test-results.md) for commands, diagnostic failures/corrections and evidence paths.

Exact-size local pilot: **500 successful reads from 50 concurrent browsing loops, read p95 238.79 ms**, and **10 successful concurrent quote/order flows**. Baseline without queueing failed 431/500 reads and all ten quotes. The measure excludes provider time and uses 500 products/20 approved sellers with background notification materialization; it is a short Windows-loopback burst, not selected-host sustained capacity proof. Single finance_mutex serialization, bounded report/history scans and single-process realtime remain pilot limitations.

Private synthetic backup restored into a NEW isolated MySQL schema: **68 tables/1,130 rows** compared identically, including nonempty capture/refund/earnings/payout/bank data. Migration reruns/checksum rejection/forward repair passed; correct-key jobs/messages readable and wrong key rejected. Suppression and expired leases survived; restored support work recovered and the suppressed marketing recipient generated no send/artifact. Dump/import elapsed about 5.90 seconds; no production RTO claim.

## Changed files and recovery

Runtime: src/{app,config,server,errors}.ts, src/db/database.ts, src/support/realtime.ts, src/operations/cli.ts. Tests: configuration, operational API and new real-MySQL release tests. Tooling: scripts/{generate-release-contracts,verify-b12-load,verify-b12-restore,verify-b12-smoke,verify-b12-workers,verify-b12-postman,check-b12-artifacts}.mjs and package scripts. Operations: ops/*.example/start.sh and docs/release-handover.md. Contracts/evidence/tracker: .env.example, API/OpenAPI, maintained Postman exports, README, hardening decision, AGENTS/tracker and B12 reports/evidence.

**No B12 migration. Applied schema SQL/checksums 001–013 remain immutable.** Runtime needs current B11 schema and durable encryption-key continuity. Stop writers/workers and retain backups before release. DDL is not transactionally reversible; use compatible-binary rollback or reviewed forward repair, preserve append-only money/audit history and suppression, and reconcile provider references/uncertain sends before re-enabling workers. Private dumps/keys and fresh restore schemas remain local; no retained-data reset/new grants occurred. New remote-production DB configurations must include a trusted CA. Proxy trust must match a private same-host edge, not an arbitrary multi-hop deployment.

## Manual review and remaining gates

Restart the backend, import maintained collection/Local environment, preserve baseUrl and run **B12's 12 requests** in order. No new fixture IDs are needed. Health/readiness are unversioned `/health` and `/ready`; expected negative statuses are passing checks. Full release smoke is documented separately and resets only the guarded disposable MySQL schema. Do not export populated credentials. Owner reported completion of all 12 requests and explicitly accepted B12 on 30 October 2026. This does not establish independent GUI assertion or provider evidence.

Hosting/region/budget/domain and operational owners remain deferred. Selected-host DNS/HTTPS/proxy/origin, MySQL TLS/grants, supervision/monitoring, production-like sustained capacity, backups/PITR/restore, staffing/retention and provider/public webhook/Gmail/live-marketing gates remain explicit. Local verification does not authorise staging/live deployment or money movement. Deliver backend handover for owner review; there is no B13.
