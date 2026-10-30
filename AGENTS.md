# Backend development instructions for Legit Hair

Place this file at the root of a dedicated backend repository. For a monorepo, place it in the backend directory and merge it with inherited instructions. Retain existing repository rules and replace only conflicting project-specific planning sections after reviewing them.

## Authority and project boundary
The existing PRD is the source of agreed product scope. Backend_Milestone_Plan.docx is the proposed implementation sequence. API routes and policy defaults in this pack are proposed contracts, not already implemented features. Owner-approved scope and decisions take precedence over these proposals. Do not copy this instruction file into the frontend as frontend guidance.

## Current milestone

30 October 2026: owner reported completion of all 12 B12 manual Postman requests, explicitly stated "i accept b12" and authorised pushing to GitHub. B12 is ACCEPTED. Manual completion is owner-reported, not an independently captured full GUI assertion report; existing automated evidence is unchanged. Hosting/domain and provider/public webhook/Gmail/production gates remain; actual marketing remains disabled. No merge, staging/live deployment or live money movement authorised.

30 October 2026 B12 closeout: pilot admission queue/503, private bind/loopback proxy trust, remote MySQL CA/DNS enforcement, health/drain/realtime visibility and operator monitoring implemented. Lint/typecheck/build passed; 278 tests (61 unit, 7 API, 201 MySQL integration, 9 socket), 281 Postman requests/632 assertions and 34 worker-process checks passed. Exact-size 50-browser/10-checkout pilot passed with read p95 238.79 ms. Private isolated synthetic restore compared 68 tables/1,130 rows, preserved financial/encrypted/suppression state and recovered leases. No migration, retained-data reset or new grants. Provider-neutral deployment/handover prepared; owner deferred hosting/domain. B12 READY_FOR_REVIEW; owner acceptance and deployment/provider gates remain. No merge/live deployment/live money movement authorised. See docs/milestones/B12-summary.md.

30 October 2026: owner authorised B12 release hardening and backend handover after accepting B11 at 9691814. B12 is IN_PROGRESS on feature/B12-release-hardening-handover. Hosting/domain choices deferred by owner; prepare provider-neutral instructions. No staging/live deployment or live money movement authorised.

30 October 2026: owner reported completion of all 50 B11 manual Postman requests, explicitly stated "i accept b11" and authorised pushing to GitHub. B11 is ACCEPTED. Manual completion is owner-reported, not an independently captured full GUI assertion report; existing automated evidence is unchanged. Actual marketing remains disabled and inherited provider/public webhook/Gmail/production gates remain. No merge, deployment or B12 implementation authorised.

29 October 2026 B11 closeout: approved persistent support/Socket.IO/HTTP history, private order notifications, email attempt records and consent/suppression/frozen marketing queues implemented; actual marketing remains disabled. Lint/typecheck/build passed; 274 tests (60 unit, 7 API, 198 MySQL integration, 9 socket), 50 Postman requests/75 assertions and eight worker-process checks passed. Private MariaDB backup/013/runtime readiness and additive fixtures passed; no retained-data reset/new grants. B11 READY_FOR_REVIEW; owner acceptance/merge/deployment/B12 pending. See docs/milestones/B11-summary.md.

29 October 2026: owner supplied B11 prompt after accepting B10 at 199022e, then explicitly approved support, notification and marketing policy proposals. B11 is IN_PROGRESS on feature/B11-realtime-support-notifications. PRD/B10 evidence and email foundations reviewed; baseline typecheck passed. Actual marketing delivery remains disabled pending sender/provider approval. No merge/deployment/B12 authorised.

29 October 2026: owner reported completion of all 44 B10 manual Postman requests, explicitly stated "i accept B10", and authorised pushing to GitHub. B10 is ACCEPTED. Completion is owner-reported, not an independently captured full GUI assertion report; existing automated evidence is unchanged. Inherited provider/public webhook/Gmail/production gates remain. No merge, deployment or B11 implementation authorised.

29 October 2026 B10 closeout: approved purchase-linked reviews/moderation, scheduled administrator banners, reused category-related products/paid-unit popularity and separate admin/finance financial reports with safe CSV implemented. Lint/typecheck/build passed; 248 tests (56 unit, 7 API, 185 real MySQL) and 44 Postman requests/75 assertions passed. Private MariaDB backup/012/runtime readiness and additive synthetic fixtures passed; no retained-data reset/new grants. B10 READY_FOR_REVIEW; owner acceptance, merge/deployment and B11 pending. See docs/milestones/B10-summary.md.

29 October 2026: owner approved all B10 review, banner and reporting policies after clarification. B10 implementation continues on its feature branch; no merge/deployment/B11 authorised.

29 October 2026: owner supplied the B10 implementation prompt after explicitly accepting B09 at 38979a4. B10 is IN_PROGRESS on feature/B10-reviews-merchandising-reporting at readiness/policy stage. PRD and B09 evidence reviewed; baseline typecheck passed. Review, banner and reporting policies await owner decisions before dependent implementation. No merge, deployment or B11 authorised. See docs/decisions/2026-10-29-B10-readiness.md.

29 October 2026: owner reported completion of all 54 B09 manual Postman requests, explicitly stated "I accept B09", and authorised pushing to GitHub. B09 is ACCEPTED. Manual completion is owner-reported, not an independently captured full GUI assertion report; existing automated evidence is unchanged. Paystack provider/public webhook/Gmail/production gates remain. No merge, deployment or B10 implementation authorised.

28 October 2026 B09 closeout: approved earnings/commission/hold rules, encrypted verified bank recipients, administrator requests/separate finance approval, append-only source ledger, persistent NGN transfer reconciliation and finance-approved refund recoveries implemented. COD disabled. Lint/typecheck/build passed; 229 tests (51 unit, 7 API, 171 real MySQL), 54 Postman requests/142 assertions and eight worker-process checks passed. Private MariaDB backup/011/readiness and guarded additive synthetic manual fixtures passed; no retained-data reset/new grants. Provider transfer acceptance SKIPPED without test key, zero calls. B09 READY_FOR_REVIEW; owner acceptance/merge/deployment/B10 pending. See docs/milestones/B09-summary.md.

28 October 2026: owner explicitly approved B09 policies. Implement only B09 on feature/B09-seller-earnings-payouts: seven-day earnings hold, manual NGN 1,000–500,000 payouts, administrator request/separate finance approval, verified encrypted bank recipients, platform fees and finance-approved recoveries. COD disabled. No merge/deployment/B10 authorised.

28 October 2026: owner supplied B09 implementation prompt. B08 is ACCEPTED at 46a1e2d; B09 is IN_PROGRESS on feature/B09-seller-earnings-payouts at readiness/policy stage. B08 evidence and refund/recovery foundations reviewed; baseline typecheck passed. Payout hold, limits, approvals, recipient review and recovery policies await owner approval; no dependent money-movement implementation yet. See docs/decisions/2026-10-28-B09-readiness.md. No merge/deployment/B10 authorised.

28 October 2026: owner explicitly accepted B08 by stating "i accept it" in response to the B08 acceptance request, after reporting completion of all 55 manual Postman requests. B08 is ACCEPTED. Manual completion remains owner-reported; acceptance creates no new provider or GUI assertion evidence. Existing Paystack/public webhook/Gmail/production gates remain. No merge, deployment or B09 implementation authorised.

28 October 2026: owner reported "I am done with all 55 requests" following the B08 manual Postman walkthrough. This is owner-reported completion, not an independently captured full GUI assertion report or provider acceptance. B08 remains READY_FOR_REVIEW pending explicit owner acceptance. Existing provider/public webhook/Gmail/production gates remain. No merge, deployment or B09 implementation authorised.

28 October 2026 B08 closeout: owner-approved fulfilment, seven-day quantity returns, admin review/inspection, paid cancellation, persistent partial/full/late refund reconciliation, commission reversals, finance recovery observations and encrypted notifications implemented. COD disabled. Lint/typecheck/build passed; 197 tests (46 unit, 7 API, 144 real MySQL), 55 Postman requests/138 assertions and seven worker-process checks passed. Guarded private MariaDB backup/010/runtime readiness passed; no new grants. Paystack refund acceptance SKIPPED without test key (zero calls); public webhook/Gmail/production gates remain. B08 READY_FOR_REVIEW; owner acceptance/merge/deployment/B09 pending. See docs/milestones/B08-summary.md.

28 October 2026: owner approved the B08 policies. B07 is ACCEPTED; B08 is IN_PROGRESS on feature/B08-fulfilment-returns-refunds. See docs/decisions/2026-10-28-B08-policy-proposal.md. COD remains disabled. No merge, deployment or B09 authorised.

28 October 2026: owner explicitly stated "I accept B07; propose B08 policies for my approval". B07 is ACCEPTED. All 34 manual requests were previously reported complete by the owner; no new provider or GUI assertion evidence is inferred. B08 policy proposals await approval before dependent implementation. No merge or deployment authorised; provider and production gates remain.

28 October 2026: owner reported completion of all 34 B07 manual Postman requests after the guided walkthrough. This is owner-reported completion, not an independently captured full GUI assertion report. B07 remains READY_FOR_REVIEW pending explicit owner acceptance. Paystack test/public webhook/Gmail/live/production gates remain; no merge, deployment or B08 implementation is authorised.

27 October 2026 B07 closeout: owner-authorised online NGN initialization/server verification, signed raw webhooks, persistent reconciliation, paid reservation consumption, capture ledger, receipts, encrypted email outbox and manual-review observations implemented. COD remains disabled. Lint/typecheck/build passed; 166 automated tests (41 unit, 7 API, 118 real MySQL), 34 Postman requests/87 assertions and six worker-process checks passed. Local MariaDB backup/migrations 008/009/runtime readiness passed; ALTER grants limited to the two affected tables for existing migration/test accounts. No Paystack test key: provider acceptance SKIPPED, zero calls; public webhook/Gmail/live/production gates remain. B07 is READY_FOR_REVIEW; owner acceptance, merge/deployment and B08 authorisation pending. See docs/milestones/B07-summary.md.

27 October 2026: owner explicitly stated "I accept B06" and authorised pushing to GitHub after reporting completion of the manual Postman walkthrough on XAMPP MariaDB and resolution of request 31 guest tracking. B06 is ACCEPTED. Manual completion is owner-reported, not a newly captured full GUI assertion report. Existing production/provider and commercial-policy gates remain. No merge, deployment or B07 implementation is authorised.

27 October 2026 B06 closeout: owner-approved 15-minute unpaid reservations and no COD implemented; delegated development commission set to 10% seller item value excluding delivery, zero company commission. Atomic order/suborder/snapshot/idempotency and guest tracking, versioned unpaid cancellation/failure and restart-safe release worker complete. Lint/typecheck/build passed; 141 automated tests (35 unit, 7 API, 99 real MySQL), 32 Postman requests/79 assertions and five compiled worker-process checks passed. Private local MariaDB backup, migration 007 and runtime readiness passed. B06 is READY_FOR_REVIEW; acceptance, merge/deployment and B07 authorisation pending. Commercial commission/fee review and inherited gates remain. See docs/milestones/B06-summary.md.

27 October 2026: owner supplied the B06 implementation prompt, authorising B06 on feature/B06-orders-reservations. B05 is ACCEPTED. PRD, B05 evidence and transaction foundations reviewed; baseline typecheck passed. Reservation, commission, COD and cancellation policies await owner answers before dependent implementation. B06 is IN_PROGRESS; no merge/deployment/B07 authorised. See docs/decisions/2026-10-27-B06-readiness.md.

27 October 2026: owner confirmed completion of the B05 manual Postman walkthrough against their running XAMPP MariaDB development server and explicitly accepted B05 in chat. Their confirmation also answered the optional manual quote-expiry question. This is owner-reported completion, not an independently captured GUI assertion or expiry report. B05 is ACCEPTED; production/provider gates remain. No merge, deployment or B06 implementation is authorised.

26 October 2026 B05 closeout: owner-approved sample Lagos delivery at NGN 5,000 once per basket, 50-product/99-unit limits, atomic additive login merge, 15-minute quotes, inactive sample pickup and initially unset indicative USD implemented. Lint/typecheck/build passed; 122 automated tests (31 unit, 7 API, 84 real MySQL) and 59 Postman requests/158 assertions passed. Migrations 005/006 applied to local MariaDB; real coverage/pickup and inherited release gates remain. B05 is READY_FOR_REVIEW; acceptance, merge and B06 authorisation are pending. See docs/milestones/B05-summary.md.

26 October 2026: owner supplied the B05 implementation prompt, authorising B05 on feature/B05-baskets-delivery. B04 remains ACCEPTED. Basket credential/ownership foundations are in progress; delivery, merge, limits and quote policies await owner answers. No merge authorised.

26 October 2026: owner reported completion of B04 manual Postman testing, accepted B04 by stating they are done with B04, and explicitly authorised pushing to GitHub. B04 is ACCEPTED. This is owner-reported GUI completion, not an independently captured manual assertion report. No merge, deployment or B05 implementation authorised; existing production/provider gates remain.
Owner explicitly accepted B01 and authorised B02 in chat on 16 October 2026. B01 is ACCEPTED. Historical notes below retain their original context; no merge authorised.
CURRENT_MILESTONE: B12
STATUS: ACCEPTED
24 October 2026 B04 closeout: catalogue/stock/admin-publication/upload scope locally verified. Lint/typecheck/build passed; 85 automated tests (23 unit, 7 API, 55 real MySQL), 41 Postman requests/105 assertions passed. Migration 004 applied locally to MariaDB; production object storage/capacity and existing live-provider gates remain. B04 acceptance/merge/B05 authorisation remain pending. See docs/milestones/B04-summary.md.
24 October 2026: owner authorised B04 by supplying its implementation prompt and selected administrator-only product publication. B03 remains ACCEPTED, Dojah deferred. B04 proceeds only on its feature branch; no merge authorised.
24 October 2026: owner explicitly stated "I accept B03". B03 is ACCEPTED with Dojah/identity collection still deferred. No merge or B04 authorisation was given; B04 remains NOT_STARTED. Acceptance does not create new provider or manual test evidence.
24 October 2026 closeout: B03 owner-amended scope implemented. Lint/typecheck/build passed; 64 automated tests (19 unit, 7 API, 38 real MySQL) and 26 Postman requests/97 assertions passed. Additive migration 003 also applied to local MariaDB. Dojah remains deferred, identity remains not_started/unverified. B03 owner acceptance, merge and B04 authorisation remain pending. See docs/milestones/B03-summary.md.
24 October 2026: owner selected both individual and business seller eligibility and manual administrator approval without identity verification. Continued B03 work is authorised; Dojah stays deferred and identity remains not_started/unverified.
23 October 2026: owner explicitly approved B02 and authorised B03 with Dojah deferred. B02 is ACCEPTED. No merge authorised. Identity checks must remain unverified; seller choices then pending were resolved on 24 October above.
23 October 2026 Gmail amendment: owner selected Gmail for real transactional delivery. SMTP adapter and continuous outbox worker added; see docs/gmail.md and docs/milestones/B02-gmail-amendment.md. Live authentication/receipt remain unrecorded; owner acceptance of B02 does not create provider evidence.
B02 local verification on 16 October 2026: 42 Mocha tests passed (12 unit, 7 API, 23 real MySQL), 33 Postman requests/113 assertions passed, and 10 actual-process MariaDB/fake-mail checks passed. Gmail amendment passed 46 automated tests. Production integration remains a documented gate. B02 accepted 23 October; B03 authorised with Dojah deferred. No merge authorised.
Startup logging amendment verified on 15 October 2026: 21 regression tests and 2 real-process startup smoke cases passed; see docs/milestones/evidence/B01/2026-10-15-startup-log/.
Historical B01 amendment, 15 October 2026: owner-requested XAMPP MariaDB development passed 21 tests including 6 real MySQL compatibility tests and 24 MariaDB-backed Postman assertions. GitHub CI run 38809716073 passed. Approved MariaDB system-table repair and permission-row loss are documented in docs/local-mariadb.md. B01 acceptance was subsequently received on 16 October 2026.
B01-B12 are ACCEPTED. Historical planning and closeout notes retain their dated context.

## Decisions before dependent implementation
Record choices in docs/decisions/: Dojah identity check and consent text; seller approval policy; commission basis and rate; return window and earnings hold duration; delivery zone charges and mixed seller allocation; COD eligibility and collection reconciliation; provider accounts and email sender; hosting region, budget and domain ownership. Do independent local work while these are unresolved; do not silently invent business policy or label dependent behaviour accepted.

## Scope and engineering rules
- Work on the backend only. Use Node.js supported LTS, Express, proposed TypeScript, Socket.IO and MySQL; record pinned versions in the lockfile and architecture decisions. Use Mocha for backend unit and integration tests and Supertest for HTTP tests. Jest remains the PRD frontend testing choice.
- Inspect the repository, its applicable AGENTS.md files and the PRD before editing. Preserve unrelated work. Never replace existing repository instructions wholesale. If the repository is empty, scaffold only the current milestone.
- Owner decision, 15 October 2026: use XAMPP MariaDB 10.4 for loopback local development. Production and required compatibility tests remain MySQL 8.4 on the separate instance; do not claim MariaDB-only tests prove MySQL compatibility. Node runs independently; use the original XAMPP phpMyAdmin connection for local development.
- Use modular services, repositories and provider adapters, explicit validation, central errors, versioned API contracts and least privilege. Keep controllers thin. Prefer practical modular architecture; do not introduce microservices without a demonstrated need.
- Apply schema migrations rather than manual production changes. Integration tests use a dedicated disposable MySQL schema; prevent test commands from targeting production. Test transaction locks and races against real MySQL, not an in-memory substitute. Use synthetic fixtures and no live personal identity data.
- NGN is the base settlement currency. Store money as integer minor units, with safe numeric handling and explicit rounding; snapshot prices, delivery allocation and commission rules. USD is indicative display only. Never add real USD settlement, wallets, escrow, coupons, variants, nationwide delivery or other excluded scope.
- Enforce ownership and roles on every protected operation, including sockets and downloads. Protect guest access with unguessable credentials. Hash passwords, rate limit sensitive operations, redact secrets and identity values, and keep auditable financial decisions.
- Use short database transactions, unique constraints and idempotency keys. Keep external network calls outside long transactions. Persist jobs and events; make retries safe and reconcile uncertain payment and transfer outcomes. A browser callback is never proof of payment.
- Mock provider adapters for repeatable local tests. Label provider test mode and live evidence separately. Consult current official Paystack and Dojah documentation before implementing their contracts; never fabricate webhook authentication. Missing credentials block provider acceptance, not independent local work.
- Never mark tests passed unless executed. Do not invent coverage, deployment status or provider results. Implement only this milestone, update its status and stop after closeout. Do not start the next milestone without a new instruction.

## Required milestone closeout
1. Run appropriate lint, type checking, unit tests, API tests and real MySQL integration tests. Resolve failures caused by the change; explicitly report any baseline failure or blocked check. Test meaningful negative, authorisation, concurrency, idempotency and recovery cases relevant to this milestone.
2. Commit no secrets. Update .env.example, migrations, API documentation and an importable Postman collection and environment using placeholders. Include exact request bodies, authentication, expected statuses and assertions, and the seed commands that create IDs. Do not include secret values in exports.
3. Write docs/milestones/Bxx-summary.md: scope completed, changed files, migrations and rollback or recovery, exact commands executed, pass/fail/skipped counts, relevant report paths, Postman evidence, provider checks, unresolved decisions and limitations. Distinguish local verification from acceptance.
4. Write docs/milestones/Bxx-test-results.md with actual evidence. Save automated test output in docs/milestones/evidence/Bxx/. Never substitute a test plan for test results.
5. Update docs/backend-milestones.md and AGENTS.md current milestone status. Allowed states: NOT_STARTED, IN_PROGRESS, LOCAL_VERIFIED, BLOCKED, READY_FOR_REVIEW, ACCEPTED. LOCAL_VERIFIED means required local checks passed; READY_FOR_REVIEW requires documented scope completion and known integration gates. ACCEPTED requires explicit owner acceptance, never infer it from passing tests.
6. Return a concise milestone summary, test summary, Postman usage instructions, migration risks and open gates, and the complete copy-ready prompt for the next milestone. For B12 provide handover instead of inventing B13. Stop here.

## Milestone order
- B01: Foundation and test infrastructure
- B02: Authentication and customer accounts
- B03: Seller onboarding and identity checks
- B04: Catalogue and stock management
- B05: Baskets and delivery quotations
- B06: Orders and inventory reservations
- B07: Paystack payments and paid receipts
- B08: Fulfilment returns and refunds
- B09: Seller earnings and payouts
- B10: Reviews merchandising and reporting
- B11: Realtime support and notifications
- B12: Release hardening and backend handover

## Operating commands
Define and document npm run lint, npm run typecheck, npm run test:unit, npm run test:integration, npm run test:api, npm run test:socket when needed, npm run migrate and npm run seed:test. Introduce these scripts with working implementations as relevant; do not leave dummy success commands. npm test must run the applicable deterministic suite. Provide a separate explicit provider acceptance script and an isolated test database configuration. Record exact commands in each report.

## Initial deliverable locations
- docs/backend-milestones.md: milestone tracker and acceptance gates.
- docs/decisions/: dated architecture and policy decisions.
- docs/api/: actual API contracts and OpenAPI specification as routes are built.
- postman/Legit_Hair_Backend.postman_collection.json and postman/Local.postman_environment.json: actual maintained collection and placeholder environment.
- docs/milestones/: closeout reports and evidence.

## Git and GitHub Development Workflow

All backend development must follow a milestone-based Git workflow.

### Branch Management
- The `main` branch represents reviewed and accepted work.
- Each milestone must be developed on a separate feature branch.
- Branch naming convention: `feature/B01-backend-foundation`, `feature/B02-authentication`, etc.
- Never push unfinished milestone changes directly to `main`.

### Commit Standards
Use clear, descriptive conventional commits.

Examples:
- `chore: configure Express and TypeScript`
- `feat: implement database connection`
- `test: add health endpoint integration tests`
- `docs: update B01 milestone summary`
- `fix: resolve database migration error`

### GitHub Push Requirements
- Make small commits after completing meaningful tasks.
- Push the current feature branch to GitHub after successful local verification.
- Never commit `.env`, API keys, database passwords or other secrets.
- Never force-push or overwrite remote changes without explicit approval.
- Do not automatically merge a feature branch into `main`.

### Milestone Completion
At the end of each milestone:

1. Run lint, type checking and relevant automated tests.
2. Generate the milestone summary and actual test results.
3. Update the Postman collection and API documentation.
4. Update the milestone tracker and AGENTS.md.
5. Commit the completed milestone work.
6. Push the feature branch to GitHub.
7. Provide a pull request description with changes, tests, risks and remaining issues.
8. Wait for explicit milestone approval before merging or starting the next milestone.

### Safety Rules
Before performing Git operations, inspect the current branch, working tree and remote configuration. Preserve unrelated changes. Never automatically delete branches, discard uncommitted work or force-push.
