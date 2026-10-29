# XAMPP MariaDB development

## B05 additive migration — 26 October 2026

Migrations 005_baskets and 006_basket_checkout applied locally with unchanged SQL/checksums after a narrowly scoped migration-account permission amendment. Recovery-safe initial configuration upserts require UPDATE in MariaDB, including inserted columns. The existing legit_dev_migrate account received UPDATE only on legit_hair_dev.checkout_settings and legit_hair_dev.delivery_options; an UPDATE(id)-only attempt was insufficient. Runtime grants, root password and production were unchanged. Rerunning the unchanged migration recovered its already-created tables and recorded completion. The application runtime account subsequently passed readiness and confirmed four active sample delivery zones at 500000 minor units, inactive sample pickup and unset USD rate. See docs/milestones/evidence/B05/migrate-mariadb-final.txt, mariadb-migration-permissions.json and mariadb-runtime.json. Real MySQL 8.4 has separate 122-test suite evidence; MariaDB results are not MySQL compatibility proof.

## Recovery and B02 permissions — 16 October 2026

The backend repository is inside XAMPP htdocs. Its root `.htaccess` denies all Apache access, protecting environment files, backups and fake-mail tokens; Node serves the API independently on port 4000. The separate `/phpmyadmin` application remains available. This protection was verified with actual HTTP HEAD checks (403) for the repository, .env and .local/mail directory. Other hosting must keep repository secrets outside public static roots or enforce equivalent denial.

The startup log reported `Cannot find checkpoint record`, `Aria recovery failed`, and failure to initialise the Aria/plugin tables. No database listener was found on 3306. With MariaDB stopped, the complete data directory and my.ini were backed up privately to `.local/mariadb-recovery-20261016-164250/`. Standard offline Aria recovery hit a sort-buffer error; fallback safe recovery completed for all 24 Aria tables. Numbered recovery logs and remaining control state were archived in that backup (not discarded). Online repair and a clean restart followed. Final table checks reported OK, with a mysql.proxies_priv data-file-size warning still present after restart. Five account records remained and mysql.db contained zero rows, matching the pre-repair check; the earlier documented permission loss was not reversed by this repair. Application InnoDB files were not replaced or deleted. Never use XAMPP backup-folder replacement as a substitute for an inspected recovery.

The app account still failed authentication after server recovery. During authorised B02 work, legit_dev_app and the missing legit_dev_migrate were synchronized/created from their existing private .env/.env.migration credentials. Only legit_hair_dev schema permissions were granted: runtime SELECT/INSERT/UPDATE/DELETE; migration CREATE/SELECT/INSERT/REFERENCES. No root password was changed. The separate MySQL test account gained schema-scoped REFERENCES to create B02 foreign keys. No app uses an administrator account.

Migration 002 then applied successfully to MariaDB; an actual Node process passed readiness, registration, filesystem fake-email delivery, verification, login/profile, logout/revocation and secret-free startup checks (10 checks). Evidence: `docs/milestones/evidence/B02/local-smoke.json`. This is MariaDB development evidence, not MySQL compatibility proof. MySQL 8.4 compatibility has its separate 23-test evidence.

Owner requested MariaDB for local development on 15 October 2026. This supersedes the earlier local-MySQL requirement. Production and compatibility tests remain MySQL 8.4; MariaDB results are not MySQL evidence.

For normal use:

1. Start **MySQL** in XAMPP (MariaDB 10.4.32 on 127.0.0.1:3306).
2. Run `npm run dev` in this repository.
3. Open http://localhost:4000/health and http://localhost:4000/ready.

The workspace's private .env already uses DB_ENGINE=mariadb, NODE_ENV=development, DB_PORT=3306, DB_NAME=legit_hair_dev and a restricted legit_dev_app account. .env.migration holds the separate legit_dev_migrate account. Use `npm run migrate:local` after adding reviewed migrations. Neither account is root. Previous MySQL environment files are privately backed up as .local/mysql-runtime-before-mariadb.env and .local/mysql-migration-before-mariadb.env. Test credentials were preserved separately in TEST_DB_*.

Use phpMyAdmin's original XAMPP connection for this development database. Apache is required for phpMyAdmin, not Node. The separately configured MySQL connection on 3307 remains available for compatibility work; normal application startup does not require it.

DB_ENGINE defaults to mysql when omitted. Explicit mariadb accepts only the verified MariaDB 10.4 series and only a loopback host in development. Production/test mode with DB_ENGINE=mariadb fails configuration validation. TEST_DB_* always selects the strict MySQL 8.4 path. CI still uses MySQL. No migration SQL or checksum was changed; only engine/version selection was added.

## Approved local repair

During setup, MariaDB reported corrupt mysql.db data/index pages and could not grant development privileges. The owner explicitly approved backup and repair. The original db.frm, db.MAI and db.MAD files were copied under a global read lock to .local/mariadb-db-backup-1792099028675 (private, Git-ignored). Quick repair reported a row-count change from 3 to 0 and did not fix integrity; full REPAIR TABLE then passed CHECK TABLE. These are schema-permission records, not application data rows. Existing schema permissions may require restoration/recreation; do not assume they were preserved. No application data tables or root password were replaced. The new project account grants were created after repair. Evidence is docs/milestones/evidence/B01/2026-10-15/mariadb-permission-repair.json. Do not copy damaged files over a running server to roll back; retain the backup for an administrator to inspect/recover.

## B06 additive migration - 27 October 2026

A private logical backup was created under .local/b06-backups/ before migration 007_orders_reservations. Migration and runtime readiness passed using existing accounts, with no permission or root-password change. See docs/milestones/evidence/B06/mariadb-runtime.json. Run npm run orders:work beside the original development server to release persisted 15-minute unpaid reservations. Do not seed retained development data or drop active reservation tables; reconcile holds before code rollback. Separate MySQL 8.4 tests remain the compatibility evidence.

## B07 additive migrations - 27 October 2026

Private logical backup preceded migrations 008_payments_receipts and 009_payment_observations; migration/runtime readiness passed. The migration account needed ALTER only on orders and inventory_reservations; those two grants were added to the existing loopback migration account, with runtime grants and root password unchanged. Applied 001-007 SQL/checksums remain unchanged. See docs/milestones/evidence/B07/mariadb-runtime.json. ALTER may lock tables; stop writers and reconcile paid/provider/reservation state before rollback. Run payments:work with orders:work and email:work. Development fake mode is synthetic; real test/live keys are separate private configuration and not evidence of acceptance.

## B08 additive migration - 28 October 2026

A guarded private logical backup under .local/b08-backups/ preceded 010_fulfilment_refunds. Migration/runtime readiness passed on the existing XAMPP MariaDB development schema; no new grants or root-password changes. This adds eight tables without ALTER and preserves applied 001–009 SQL/checksums. See docs/milestones/evidence/B08/mariadb-runtime.json. Restart old compiled application code after build, and run refunds:work with the existing supervised workers. Never seed retained development data or delete financial/audit history to reset a manual walkthrough. Stop writers and reconcile provider refunds/stock before a reviewed forward repair. Separate guarded MySQL 8.4 tests remain concurrency/compatibility evidence.

## B09 additive migration - 28 October 2026

Guarded private logical backup under .local/b09-backups/ preceded 011_earnings_payouts. Migration/runtime readiness passed on the original XAMPP MariaDB development schema using existing accounts; no new grants/root-password/production changes. This adds ten tables plus mutex/commission seed records without ALTER; applied 001?010 SQL/checksums are preserved. Migration must precede updated lifecycle code because order/payment/refund/payout transactions require the financial mutex row.

The separate guarded additive `npm run seed:b09:local` was validated: it creates dedicated synthetic fixture accounts/product and new fake-paid eligible/held order portions only. Existing owner accounts/orders are not reset or backdated. Current synthetic IDs are in docs/api/B09.md; recreate fresh fixture pairs only when needed. Run payouts:work with payments:work/refunds:work/orders:work/email:work, pausing workers during intermediate manual assertions. Preserve and reconcile transfer references, recipients, ledger/recoveries and reservations before any forward repair/restore. Production restore/throughput/ledger grants remain gates; separate MySQL 8.4 tests provide concurrency evidence.

## B10 migration 012

A private single-transaction backup under ignored `.local/b10-backups/` preceded migration `012_reviews_merchandising` on 29 October 2026. The existing migration account applied four additive tables; runtime readiness passed with no new grants. See `docs/milestones/evidence/B10/mariadb-runtime.json`. Guarded `seed:b10:local` added synthetic fixtures without resetting retained records. Production migration/restore/capacity remain unverified.

## B11 migration 013

A private single-transaction backup under ignored `.local/b11-backups/` preceded additive migration `013_support_notifications` on 29 October 2026. Ten new tables and runtime readiness passed using existing accounts, without new grants. Guarded `seed:b11:local` added synthetic identities and a terminal email metadata fixture without resetting retained records or queuing email. See `docs/milestones/evidence/B11/mariadb-runtime.json`. Stop old/new workers consistently around deployment; preserve messages, consent, suppression and delivery history during forward recovery.
