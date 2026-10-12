# Backend milestone tracker

Updated 12 October 2026. PRD remains the scope authority. Passing local tests does not establish owner acceptance.

| Milestone | Scope | Status | Entry/exit gate |
| --- | --- | --- | --- |
| B01 | Foundation and test infrastructure | BLOCKED | Implementation complete; missing real MySQL 8.4 verification, migration/seed execution, positive MySQL Postman readiness and remote CI evidence. Owner review and acceptance pending. |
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

Allowed states: NOT_STARTED, IN_PROGRESS, LOCAL_VERIFIED, BLOCKED, READY_FOR_REVIEW, ACCEPTED. B01 becomes LOCAL_VERIFIED only after required local checks pass; READY_FOR_REVIEW needs complete scope and documented integration gates; ACCEPTED requires explicit owner acceptance. No remote CI or deployment has been executed by this work.

To unblock B01, provision separate MySQL 8.4 and schema-limited credentials, configure .env locally, then run `npm run migrate`, `npm run seed:test`, `npm test`, and positive Postman readiness against the migrated development schema. Save new evidence and update both reports/status. Only after successful local verification, commit the updated evidence and push feature/B01-backend-foundation; inspect the actual CI run before proposing acceptance. Do not merge or start B02 without approval.
