# feat: fulfil paid orders and reconcile approved returns/refunds

Paid orders can now progress through seller-scoped processing and company-controlled shipment/delivery or pickup. Customers/guests can request approved seven-day line/quantity returns or pre-dispatch cancellations; administrators review and inspect before restocking/refunding. COD remains disabled.

Persistent refund intents reconcile uncertain provider outcomes without blindly submitting another refund. Exact original NGN amounts, delivery allocations and commission reversals are capped and audited; successful reversals and encrypted notifications commit together. Late verified payments can be refunded without resurrecting expired stock. Finance can record already-paid seller net recovery observations; payout execution remains B09.

Validation: lint/typecheck/build; 197 tests (46 unit, 7 API, 144 real MySQL); 55 Postman requests/138 assertions; seven compiled-process recovery checks. Private backup/additive migration 010/runtime readiness passed on local MariaDB. A tested cancellation/dispatch snapshot race was corrected with current locking reads. Migration 001–009 SQL remains unchanged.

Risks/gates: new additive tables/DDL implicit commits; retain and reconcile money/audit history before rollback. Paystack test refund acceptance skipped without key; public webhook/Gmail/production restore/capacity/worker supervision and owner B08 acceptance remain. No merge/deploy/B09 authorised.
