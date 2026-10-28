# Backend milestone tracker

28 October 2026 B09 closeout: READY_FOR_REVIEW under approved policies. Source ledger/commission snapshots/seven-day holds, encrypted bank verification, administrator request/separate finance approval, original-reference NGN reconciliation and capped recoveries complete; COD disabled. Lint/typecheck/build, 229 tests (51 unit/7 API/171 MySQL), 54 Postman requests/142 assertions and eight process checks passed. Private local MariaDB backup/011/readiness and additive synthetic manual fixtures passed. Provider transfer acceptance skipped without test key; public webhook/Gmail/production and owner acceptance remain gates. No merge/deploy/B10 authorised. See milestones/B09-summary.md.

28 October 2026: owner authorised B09 by supplying its implementation prompt. B08 acceptance/evidence reviewed; B09 IN_PROGRESS on feature/B09-seller-earnings-payouts at readiness/policy stage. Baseline typecheck passed. Proposed hold/payout/recipient/recovery policies await owner approval before dependent implementation. No merge/deployment/B10 authorised. See decisions/2026-10-28-B09-readiness.md.

28 October 2026: owner explicitly accepted B08 ("i accept it") after reporting completion of all 55 manual Postman requests. B08 is ACCEPTED; manual completion remains owner-reported, not an independent GUI assertion report. Provider/production gates remain. No merge/deployment/B09 implementation authorised.

28 October 2026: owner reported completion of all 55 B08 manual Postman requests. Recorded as owner-reported completion, not independently captured GUI assertions or provider acceptance. B08 remains READY_FOR_REVIEW pending explicit acceptance; inherited provider/production gates remain. No merge/deployment/B09 authorised.

28 October 2026 B08 closeout: READY_FOR_REVIEW under approved policies. Fulfilment/returns/inspection/cancellation and persistent capped NGN refund/reversal/finance-observation flows implemented; COD disabled. Lint/typecheck/build, 197 tests (46 unit/7 API/144 MySQL), 55 Postman requests/138 assertions and seven process checks passed. Private local MariaDB backup/010/readiness passed. Paystack refund acceptance skipped without test key; public webhook/Gmail/production gates remain. Owner acceptance, merge/deployment and B09 pending. See milestones/B08-summary.md.

28 October 2026: owner explicitly accepted B07 and requested B08 policies for approval. B07 is ACCEPTED; B08 policy decisions remain pending. Existing provider/production gates remain; no merge or deployment authorised.

28 October 2026: owner reported completion of all 34 B07 manual Postman requests. Completion is owner-reported, not a new independently captured GUI assertion report. B07 remains READY_FOR_REVIEW pending explicit acceptance; provider and production gates remain. No merge, deployment or B08 implementation authorised.

27 October 2026 B07: owner authorised payments/paid receipts after accepting B06. READY_FOR_REVIEW: server NGN verification, signed raw webhook reconciliation, atomic paid stock/ledger/receipt/outbox/popularity and flagged manual review complete. Lint/typecheck/build, 166 tests (41 unit/7 API/118 MySQL), 34 Postman requests/87 assertions and six process checks passed; private MariaDB backup/008/009/readiness passed. Paystack provider test SKIPPED because no key; no provider calls or live evidence. Acceptance, merge/deployment and B08 authorisation pending. See milestones/B07-summary.md.

27 October 2026: owner explicitly stated "I accept B06" and authorised pushing to GitHub after reporting completion of the manual Postman walkthrough on XAMPP MariaDB and resolution of request 31 guest tracking. B06 is ACCEPTED. Manual completion is owner-reported, not a newly captured full GUI assertion report. Existing production/provider and commercial-policy gates remain. No merge, deployment or B07 implementation is authorised.

27 October 2026 B06 closeout: READY_FOR_REVIEW. Online order/suborder snapshots, exclusive inventory reservations, guest tracking and durable checkout retries; owner-approved 15-minute release and no COD. Delegated development seller commission 10% excluding delivery, company zero; platform fee responsibility remains a development assumption. Lint/typecheck/build, 141 automated tests (35 unit/7 API/99 MySQL), 32 Postman requests/79 assertions and five worker-process checks passed. Private MariaDB backup/migration 007/runtime readiness passed. Owner acceptance and B07 authorisation pending; no merge/deploy. See milestones/B06-summary.md.

27 October 2026: B06 authorised by owner implementation prompt; IN_PROGRESS on feature/B06-orders-reservations. PRD/B05 evidence reviewed and baseline typecheck passed. Reservation, commission, COD and cancellation policy answers are pending; no dependent behavior has been invented. See decisions/2026-10-27-B06-readiness.md. No merge/deployment/B07 authorised.

27 October 2026: owner confirmed completion of the B05 manual Postman walkthrough against their running XAMPP MariaDB development server and explicitly accepted B05 in chat. Their confirmation also answered the optional manual quote-expiry question. This is owner-reported completion, not an independently captured GUI assertion or expiry report. B05 is ACCEPTED; production/provider gates remain. No merge, deployment or B06 implementation is authorised.

26 October 2026 B05 closeout: owner-approved sample Lagos delivery at NGN 5,000 once per basket, 50-product/99-unit limits, atomic additive login merge, 15-minute quotes, inactive sample pickup and initially unset indicative USD implemented. Lint/typecheck/build passed; 122 automated tests (31 unit, 7 API, 84 real MySQL) and 59 Postman requests/158 assertions passed. Migrations 005/006 applied to local MariaDB; real coverage/pickup and inherited release gates remain. B05 is READY_FOR_REVIEW; acceptance, merge and B06 authorisation are pending. See docs/milestones/B05-summary.md.

26 October 2026: B05 authorised by owner implementation prompt; IN_PROGRESS on feature/B05-baskets-delivery. Delivery/merge/limits/expiry/USD policy questions are pending; independent ownership and security foundations proceed. No merge authorised.

26 October 2026: owner reported completion of B04 manual Postman testing, accepted B04 by stating they are done with B04, and explicitly authorised pushing to GitHub. B04 is ACCEPTED. This is owner-reported GUI completion, not an independently captured manual assertion report. No merge, deployment or B05 implementation authorised; existing production/provider gates remain.

24 October 2026 B04: owner authorised catalogue/stock implementation and selected administrator-only publication. B04 is READY_FOR_REVIEW: lint/typecheck/build passed; 85 automated tests (23 unit, 7 API, 55 real MySQL), 41 Postman requests/105 assertions and local MariaDB migration passed. See [summary](milestones/B04-summary.md), [actual results](milestones/B04-test-results.md) and [decision](decisions/2026-10-24-B04-catalogue.md). Production object storage/capacity remains a gate. No B04 acceptance, merge, deployment or B05 authorisation is inferred.

24 October 2026 acceptance: owner explicitly stated "I accept B03". B03 is ACCEPTED for the amended manual-approval scope; Dojah/identity collection remains deferred. No merge or B04 authorisation was given. Earlier review-pending entries below are historical, not current status.

24 October 2026: both individual/business sellers and manual administrator approval while unverified approved by owner. B03 amended scope is READY_FOR_REVIEW: 64 automated tests and 26 Postman requests/97 assertions passed; lint/typecheck/build and local MariaDB migration passed. Dojah remains deferred. B03 acceptance, merge and B04 authorisation remain pending. See [B03 summary](milestones/B03-summary.md) and decisions/2026-10-23-B03-scope.md. Earlier dated entries retain their historical context.

23 October 2026: owner explicitly approved B02 and authorised B03, deferring Dojah. B02 is ACCEPTED; B03 is IN_PROGRESS. No merge authorised. See decisions/2026-10-23-B03-scope.md. Seller eligibility and approval-without-identity policy await owner choices before dependent implementation.

23 October 2026: owner requested Gmail transactional delivery. Adapter, continuous worker and setup instructions added within B02. See [amendment report](milestones/B02-gmail-amendment.md). Live Gmail authentication/receipt remain pending; no B02 acceptance or B03 work.

16 October 2026: owner explicitly accepted B01 in chat after the B01 acceptance/B02 authorisation question. B02 is authorised; no merge authorised. Historical entries retain their original context.

Startup logging amendment, 15 October 2026: a real connection/version check now logs success or a safe failure on server start. Local lint/typecheck/build, 21 regression tests and 2 process smoke cases passed. See the dated startup-log evidence directory. B01 remains READY_FOR_REVIEW.

Updated 15 October 2026. Owner selected XAMPP MariaDB for development; MySQL compatibility testing remains required. Local amendment checks passed (21 tests, 24 Postman assertions), and [amendment CI run 38809716073](https://github.com/Nuel-spec/legit-backend/actions/runs/38809716073) passed for c656dc9. PRD remains the scope authority. Passing tests does not establish owner acceptance.

| Milestone | Scope | Status | Entry/exit gate |
| --- | --- | --- | --- |
| B01 | Foundation and test infrastructure | ACCEPTED | MariaDB development amendment verified/pushed: 21 tests, 24 assertions and GitHub CI passed; strict MySQL compatibility retained. Explicit owner acceptance received 16 October 2026. |
| B02 | Authentication and customer accounts | ACCEPTED | Explicit owner approval on 23 October 2026. Gmail amendment has 46 passing automated tests; live delivery and production integration evidence retain their documented limits. |
| B03 | Seller onboarding and identity checks | ACCEPTED | Explicit owner acceptance received 24 October 2026. Both seller types/manual admin approval; 64 tests, 26 requests/97 assertions recorded. Dojah/identity collection remains deferred. No merge authorised. |
| B04 | Catalogue and stock management | ACCEPTED | B03 accepted; B04 authorised. Admin-only publication; catalogue, bounded uploads, stock/ownership/recovery verified with 85 tests and 105 Postman assertions. Explicit owner acceptance received 26 October 2026; production storage/capacity gate remains documented. |
| B05 | Baskets and delivery quotations | ACCEPTED | B04 accepted; B05 policy choices approved. Full amended scope: 122 tests, 59 Postman requests/158 assertions and local MariaDB migrations passed. Owner acceptance received 27 October 2026; sample coverage/pickup and inherited release gates remain. See milestones/B05-summary.md. |
| B06 | Orders and inventory reservations | ACCEPTED | B05 accepted; owner approved 15-minute release, delegated development commission, disabled COD. 141 tests, 32 Postman requests/79 assertions, five process checks and local MariaDB migration passed. Owner acceptance received 27 October 2026; B07 authorisation pending. |
| B07 | Paystack payments and paid receipts | ACCEPTED | Owner explicitly accepted 28 October 2026 after reporting all 34 manual requests complete. Existing 166 tests, 87 Postman assertions, six process checks and MariaDB 008/009 evidence unchanged. Provider test/public webhook/Gmail/production gates remain. |
| B08 | Fulfilment returns and refunds | ACCEPTED | Owner explicitly accepted 28 October 2026 after reporting all 55 manual requests complete. Existing 197 tests, 138 Postman assertions, seven process checks and MariaDB 010/readiness evidence unchanged. Provider/public webhook/Gmail/production gates remain; COD disabled. |
| B09 | Seller earnings and payouts | READY_FOR_REVIEW | B08 accepted; B09 policies approved. 229 tests, 54 Postman requests/142 assertions, eight process checks, private MariaDB 011/readiness and additive fixtures passed. Owner acceptance and provider/production gates remain. |
| B10 | Reviews merchandising and reporting | NOT_STARTED | B09 accepted. |
| B11 | Realtime support and notifications | NOT_STARTED | B10 accepted; support and sender setup approved. |
| B12 | Release hardening and backend handover | NOT_STARTED | B11 accepted; explicit staging/live authorisations as required. |

Allowed states: NOT_STARTED, IN_PROGRESS, LOCAL_VERIFIED, BLOCKED, READY_FOR_REVIEW, ACCEPTED. Required local checks and remote CI passed; scope is complete with documented integration gates. ACCEPTED requires explicit owner acceptance. No deployment occurred.

Separate MySQL 8.4.8 is installed on 127.0.0.1:3307 with schema-limited accounts. Migration, seed, npm test and successful real-MySQL Postman readiness were executed. Feature branch pushed; [GitHub CI run 38379610678](https://github.com/Nuel-spec/legit-backend/actions/runs/38379610678) passed for verified implementation commit 04d72b3. See dated evidence under docs/milestones/evidence/B01/2026-10-13/. Final production setup and business/provider choices remain owner gates. Do not merge or start B02 without explicit acceptance.
