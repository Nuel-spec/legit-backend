# Separate local MySQL for B01

Update, 15 October 2026: daily development now uses XAMPP MariaDB on port 3306; see docs/local-mariadb.md. This separate MySQL instance is retained for compatibility tests and CI parity. Its old development accounts/schema are preserved but are no longer the application default. Use the original XAMPP phpMyAdmin connection for daily development; the second MySQL connection is for compatibility work.

Installed 13 October 2026: official MySQL Community 8.4.8 Windows ZIP, matching the CI service version. Local baseline only; final production hosting/version remain owner decisions. XAMPP binaries and data are preserved. MySQL listens only on 127.0.0.1:3307, with MySQL X disabled, and runs as a hidden background process rather than a Windows service.

Ignored tooling is under `.local/mysql-8.4.8-winx64/`; database data under `.local/mysql-data/`; server configuration `.local/mysql.ini`. `.env` holds application/test credentials, `.env.migration` holds the separate development migration account, and `.local/mysql-admin.cnf` holds local administrator credentials. These files are excluded from Git; passwords are generated randomly and are not printed in evidence or exports. Keep these files private. No files in the XAMPP MariaDB data directory are used by this application.

From the repository root in PowerShell:

```powershell
./scripts/local-mysql.ps1 start
./scripts/local-mysql.ps1 status
$env:DOTENV_CONFIG_PATH = '.env.migration'
npm run migrate
Remove-Item Env:DOTENV_CONFIG_PATH
npm run seed:test
npm test
npm run dev
```

`./scripts/local-mysql.ps1 stop` gracefully stops this separate instance using mysqladmin and its private option file. It does not stop XAMPP. After reboot, start MySQL with the script; no autostart task/service is installed. The scripts do not download, initialise or recreate data, and never delete a database directory. If setup is missing, follow the official ZIP installation instructions and provision isolated schemas/accounts; do not initialise an existing data directory.

Database accounts:

| Account | Schema | Grants |
| --- | --- | --- |
| legit_app | legit_hair_dev | SELECT only for B01 readiness |
| legit_migrate | legit_hair_dev | CREATE, SELECT, INSERT |
| legit_test | legit_hair_b01_test | CREATE, DROP, SELECT, INSERT, UPDATE, DELETE, REFERENCES; ALTER only on orders and inventory_reservations for B07 migration 008 |

The test account has no privileges on the development schema. Integration tests reset their two tables only in the disposable test schema. Local root credentials are solely for administrator operations and graceful shutdown; never use root in the Node service. More runtime/migration grants must be explicitly added when later milestones require them.

phpMyAdmin includes a second connection named `Legit Hair MySQL 8.4 (3307)`, using cookie authentication and TCP 127.0.0.1:3307. Choose it in the server selector; log in with `legit_migrate` and the DB_PASSWORD from `.env.migration` to inspect development tables, or `legit_test` and TEST_DB_PASSWORD from `.env` to inspect synthetic test data. No password is embedded in phpMyAdmin configuration. Its original XAMPP connection remains available. The original configuration is backed up privately under `.local/phpmyadmin-config-before.php`.

Official references: [Windows installation packages](https://dev.mysql.com/doc/refman/8.4/en/windows-choosing-package.html), [initialising the data directory](https://dev.mysql.com/doc/refman/8.4/en/windows-initialize-data-directory.html).
