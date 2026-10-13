# Backend milestone tracker

Updated 13 October 2026. PRD remains the scope authority. Passing local tests does not establish owner acceptance.

| Milestone | Scope | Status | Entry/exit gate |
| --- | --- | --- | --- |
| B01 | Foundation and test infrastructure | LOCAL_VERIFIED | All local checks, real MySQL migrations/seed and full Postman collection passed. GitHub CI and explicit owner acceptance pending. |
| B02 | Authentication and customer accounts | NOT_STARTED | B01 accepted; token strategy and email decisions recorded before dependent implementation. |
| B03 | Seller onboarding and identity checks | NOT_STARTED | B02 accepted; identity workflow, consent and seller policy approved. |
| B04 | Catalogue and stock management | NOT_STARTED | B03 accepted. |
| B05 | Baskets and delivery quotations | NOT_STARTED | B04 accepted; delivery zones, charges and mixed-seller allocation approved. |
| B06 | Orders and inventory reservations | NOT_STARTED | B05 accepted; reservation and COD rules approved. |
| B07 | Paystack payments and paid receipts | NOT_STARTED | B06 accepted; provider test account configured. |
| B08 | Fulfilment returns and refunds | NOT_STARTED | B07 accepted; return and collection rules approved. |
| B09 | Seller earnings and payouts | NOT_STARTED | B08 accepted; commission, hold and payout rules approved. |
| B10 | Reviews merchandising and reporting | NOT_STARTED | B09 accepted. |
| B11 | Realtime support and notifications | NOT_STARTED | B10 accepted; support and sender setup approved. |
| B12 | Release hardening and backend handover | NOT_STARTED | B11 accepted; explicit staging/live authorisations as required. |

Allowed states: NOT_STARTED, IN_PROGRESS, LOCAL_VERIFIED, BLOCKED, READY_FOR_REVIEW, ACCEPTED. Required local checks passed; READY_FOR_REVIEW needs complete scope and documented integration gates; ACCEPTED requires explicit owner acceptance. Remote CI verification is the next step. No deployment occurred.

Separate MySQL 8.4.8 is installed on 127.0.0.1:3307 with schema-limited accounts. Migration, seed, npm test and successful real-MySQL Postman readiness were executed. See dated evidence under docs/milestones/evidence/B01/2026-10-13/. Commit and push feature/B01-backend-foundation, then inspect the actual CI run before proposing acceptance. Do not merge or start B02 without approval.
