# feat: account for seller earnings and reconcile finance-approved payouts

Paid seller portions now produce source-linked earnings entries and remain held until delivery/collection plus seven days and resolution of affected returns/refunds. Administrators request eligible NGN payouts, a separate finance user approves verified bank beneficiaries and payout requests, and durable original-reference reconciliation prevents duplicate sends after uncertainty. Versioned commission changes affect future orders only.

Refunds reconcile original net/commission, paid exposure becomes a finance-reviewed receivable, and capped oldest-first offsets cannot consume held/reserved funds or make available payouts negative. Provider reversals append compensation and release excess offsets. COD stays disabled; no wallet, escrow, USD settlement or identity collection.

Validation: lint/typecheck/build; 229 tests (51 unit, 7 API, 171 real MySQL); 54 Postman requests/142 assertions; eight compiled-process recovery checks. Private MariaDB backup/additive 011/readiness and guarded additive synthetic manual fixtures passed. Test-provider acceptance skipped without credentials, zero real transfer calls.

29 October 2026: owner reported completion of all 54 B09 manual Postman requests, explicitly stated "I accept B09", and authorised pushing to GitHub. B09 is ACCEPTED. Manual completion is owner-reported, not an independently captured full GUI assertion report; existing automated evidence is unchanged. Paystack provider/public webhook/Gmail/production gates remain. No merge, deployment or B10 implementation authorised.

Risks/gates: migration before updated lifecycle code (financial mutex/config records required), preserve ledger/provider references before rollback, production throughput/ledger grants/restore review, actual Paystack/account liquidity/fees/public webhook/Gmail evidence. No merge/deploy/B10 authorised.
