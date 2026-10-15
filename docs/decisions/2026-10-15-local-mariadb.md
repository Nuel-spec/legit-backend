# Owner decision: MariaDB for local development

On 15 October 2026 the owner requested the existing XAMPP MariaDB for local development. This supersedes the separate-MySQL-only local setup rule in AGENTS.md and the earlier architecture note. Production scope remains MySQL; required compatibility tests and CI stay on MySQL 8.4.8. Neither this request nor passing tests constitutes B01 acceptance.

DB_ENGINE explicitly selects mysql (default) or mariadb. MariaDB 10.4 is allowed only in development with a loopback host. Runtime migrations/readiness validate the selected engine. The strict assertMySQL path and TEST_DB_* configuration continue rejecting MariaDB. The mysql2 driver is retained; safe BIGINT string handling, migration SQL/checksum, lock ownership and API response shapes are unchanged.

MariaDB development uses a new local schema and dedicated runtime/migration accounts, with generated passwords in ignored files. Existing environment files were backed up privately. Its collation is utf8mb4_unicode_ci rather than MySQL-specific utf8mb4_0900_ai_ci; B01 creates no collation-sensitive business fields. Later milestones must verify any SQL differences against real MySQL before acceptance.

MariaDB setup encountered corruption in mysql.db; the owner explicitly approved backup/repair. Original files were preserved; repair reported schema-permission row loss (3 to 0) and then passed integrity checks. Other applications' schema permissions may need review. Details and evidence are linked in docs/local-mariadb.md. No business policy or production database changes were made.

References: [XAMPP database distribution](https://www.apachefriends.org/faq_windows.html), [MariaDB GET_LOCK](https://mariadb.com/docs/server/reference/sql-functions/secondary-functions/miscellaneous-functions/get_lock).
