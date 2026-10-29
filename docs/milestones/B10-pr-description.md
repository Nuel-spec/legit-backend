# feat: add purchase-linked reviews, banners and financial reports

Completed purchasers can submit product ratings for administrator moderation; edits return content to pending and other customers/guests cannot impersonate the buyer. Administrators manage scheduled catalogue-image banners. Existing category-related products and confirmed-paid-unit popularity remain the catalogue foundations.

Admin/finance reports separate captures, confirmed refunds, original commissions, persisted earnings/recovery postings, settled transfers/reversals and current source balances. Reports isolate fake/test/live sources, bound UTC ranges/pages/exports and neutralize spreadsheet formulas in CSV. Support cannot read financial reports; finance cannot moderate or publish content.

Validation: lint/typecheck/build; 248 passing tests (56 unit, 7 API, 185 real MySQL); 44 Postman requests/75 assertions with zero failures; artifact/secret checks; private MariaDB backup/additive 012/runtime readiness and guarded additive fixtures. Earlier test-harness failures were corrected and documented. No new provider calls or remote CI claimed.

29 October 2026: owner reported completion of all 44 B10 manual Postman requests, explicitly stated "i accept B10", and authorised pushing to GitHub. B10 is ACCEPTED. Completion is owner-reported, not an independently captured full GUI assertion report; existing automated evidence is unchanged. Inherited provider/public webhook/Gmail/production gates remain. No merge, deployment or B11 implementation authorised.

Risks: migration 012 must precede code; retain content/audit/financial history on recovery. Archived banners keep image references. Current balances are not historical-as-of reports; persisted earnings postings depend on existing B09 reconciliation. Production capacity of shared financial locking/report scans, grants/restore, provider/public webhook/Gmail remain gates. No merge, deployment or B11 authorised.
