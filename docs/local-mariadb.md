# XAMPP MariaDB development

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
