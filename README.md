# Legit Hair backend

B01 foundation only. Node 24.19.0, Express 5 and TypeScript. XAMPP MariaDB 10.4 is used for local development; MySQL 8.4 remains the production compatibility target. See package-lock.json for exact dependency versions. No customer, seller or payment features exist yet.

## Local setup

1. Install Node matching `.node-version`, then `npm ci`.
2. Start **MySQL** in the XAMPP control panel; this is MariaDB on port 3306. For this workspace, .env and .env.migration are already configured with dedicated development accounts. See [MariaDB setup](docs/local-mariadb.md).
3. For a new checkout, copy `.env.example` to `.env`, replace passwords and provision accounts. Set DB_ENGINE=mariadb only with NODE_ENV=development and a loopback host. Production/test configurations require MySQL. Never commit private .env files.
4. The MariaDB runtime account has SELECT on legit_hair_dev; its separate migration account has CREATE/SELECT/INSERT there. MySQL integration tests use an independent disposable schema and account on port 3307. No root account is used by Node.
5. `npm run migrate:local` reads private .env.migration and applies the migration to MariaDB. `npm run migrate` uses DB_* from the current environment for other deployments. `npm run seed:test` always targets the isolated MySQL test schema, creating synthetic metadata ID 1. Commands do not create databases/users; HTTP checks need no IDs.
6. `npm run dev`, or `npm run build` followed by `npm start`. Dotenv loads `.env`; environment variables override it.

At the default LOG_LEVEL=info, each server start logs `Database connected successfully` after a real database connection/version check. If the check fails, it logs `Database connection failed. Check database configuration and availability.` without credentials or raw errors. Health/readiness remain available for diagnosis; a success message does not replace the migration readiness check.

Use phpMyAdmin's original XAMPP connection to browse local development data. Node runs independently of Apache. Daily startup is simply: start XAMPP MySQL, then run `npm run dev`. Apache is needed only for phpMyAdmin.

## Verification

`npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:unit`, `npm run test:api`, `npm run test:integration`; `npm test` runs all three suites and requires MySQL compatibility verification. Start that separate instance with `./scripts/local-mysql.ps1 start` when running integration tests; it is not needed for normal development. Integration tests drop only the two B01 tables in the exact disposable MySQL schema legit_hair_b01_test. They never use the MariaDB development schema, never fall back to DB_* and reject production mode. See [MySQL test tooling](docs/local-mysql.md).

CI starts an isolated MySQL service and runs lint, typecheck, build, tests and seed. CI configuration is not evidence of a successful remote run. Socket and provider acceptance scripts are deferred until their implementations exist; B01 makes no provider calls.

Import the collection and environment in `postman/`, set `baseUrl=http://localhost:4000`, then run the B01 folder. Run the outage folder separately with MySQL stopped or with a second app process configured to DB_PORT=1 on PORT=4001 and `unavailableBaseUrl=http://localhost:4001`. Do not disrupt a shared database. Requests have no authentication or bodies except the deliberately malformed JSON request. Postman manual execution must be recorded separately from automated HTTP tests.

An optional automated Postman runner is `node scripts/verify-postman.mjs` after `npm run build`. Set NEWMAN_MODULE_PATH to the absolute `index.js` path of an independently installed Newman distribution (this workspace uses `.local/postman-tools/node_modules/newman/index.js`). Newman is excluded from backend dependencies because of its unresolved tooling advisories; it is not needed by npm test or CI. The runner now executes the full collection: six requests and twenty-four assertions against two temporary servers, including real migrated-MySQL readiness and a separate closed-port outage. It reads application credentials from .env but exports only placeholder/temporary HTTP URLs. Optional B01_EVIDENCE_DIR selects an evidence directory. Manual Postman app execution remains separately reportable.

See `docs/api/openapi.json`, architecture decisions, and B01 closeout reports. No deployment or owner acceptance is claimed.
# B02 account development

B01 was explicitly accepted on 16 October 2026. B02 adds authentication, roles, saved addresses and durable fake transactional email. See [account API and Postman instructions](docs/api/B02.md) and [token/email decision](docs/decisions/2026-10-16-B02-authentication.md).

Start XAMPP MySQL, run `npm run migrate:local`, then `npm run dev`. Set a stable private 64-hex `EMAIL_JOB_KEY` and `EMAIL_TRANSPORT=fake` in `.env`. `npm run email:drain` delivers due local jobs to the ignored `.local/mail/` directory. Protect these token-bearing files. Production fake email is disabled; live sender/provider acceptance remains a release gate.

For disposable MySQL verification: `./scripts/local-mysql.ps1 start`, `npm test`, `npm run seed:test`. To use the complete B02 Postman folder manually: `npm run build`, `npm run seed:test`, `node scripts/serve-b02-test.mjs`, then set baseUrl to http://127.0.0.1:4002 in the imported Local environment. Do not seed normal development data. `npm run test:provider` explicitly reports the missing live email acceptance gate and exits nonzero.
# Gmail delivery amendment

For real registration verification and password-reset emails, follow [Gmail setup](docs/gmail.md). Configure `EMAIL_TRANSPORT=gmail`, `GMAIL_USER` and a Google App Password privately. Run `npm run email:work` alongside `npm run dev`; `npm run test:provider` checks SMTP authentication without sending mail. The original fake-mode instructions above remain applicable to deterministic local testing only.

# B03 seller onboarding

Both individual and business sellers may apply. An administrator reviews and manually approves, rejects or suspends applications; identity remains unverified with Dojah disabled by owner decision. See [seller API, fixtures and Postman usage](docs/api/B03.md). Apply additive migration 003 with `npm run migrate:local` for XAMPP development, or `npm run migrate` with the target migration account. Do not run test seeding against development data.

`npm test` includes B03 ownership, administrator decisions, suspension, concurrency and recovery on isolated real MySQL. These tests now clean seller child tables before authentication fixture users. For Postman, build and seed, start `node scripts/serve-b02-test.mjs`, set baseUrl=http://127.0.0.1:4002 and run the B03 folder. The seed command resets only the documented synthetic B03 applications. Restricted catalogue/order operations remain later milestones and must use the transactional seller-approval guard.

# B04 catalogue and stock

B03 was accepted on 24 October 2026. B04 adds categories, seller/company products, metadata filters/search/sorts, related products, administrator-only publication, low-stock queries, safe image upload/delivery and an idempotent stock ledger. Prices use integer NGN minor units; colour/size are descriptive attributes, not variants. Popularity is paid units sold, initialized to zero pending B07 integration.

See [B04 API and detailed Postman guide](docs/api/B04.md). Apply migration 004 with `npm run migrate:local` for loopback XAMPP development. Run `npm test` on the separate guarded MySQL schema. For manual Postman: build, `npm run seed:test`, `node scripts/serve-b04-test.mjs`; import updated collection/environment, select Local, set baseUrl=http://127.0.0.1:4002 and run B04 in order. For upload requests select Body → binary → postman/fixtures/synthetic.png. Re-login if the 15-minute access token expires; reseed only when restarting the entire flow.

Images are decoded/re-encoded using pinned Sharp and stored with metadata as bounded transactional MySQL BLOBs. No upload filenames or static paths are exposed. Production object storage/capacity/backup acceptance remains a release gate. No Dojah, payment, order or reservation integration is added. Existing Postman-generated workspace directories are separate user artifacts and are not the maintained secret-free JSON exports.

# B05 baskets and delivery quotations

Customer/guest baskets, safe explicit login merge and server-calculated Lagos delivery/pickup quotes are documented in [B05 API and Postman guide](docs/api/B05.md). Sample zones charge NGN 5,000 once per basket; sample pickup is inactive pending address/fee and USD starts unset. Migrations 005/006 are additive; use the migration account and see [local MariaDB permissions](docs/local-mariadb.md) for their configuration-upsert requirements.

Build, seed only the disposable test schema, start `node scripts/serve-b05-test.mjs`, select Local at http://127.0.0.1:4002 and run B05 in order. No image upload is required. Seeding resets synthetic baskets/quotes/configuration before recreating published product fixtures; never run it midway through manual testing or on retained development data. See [B05 closeout](docs/milestones/B05-summary.md) for executed tests and release gates. A basket or quote never reserves inventory or creates an order.

# B06 orders and inventory reservations

See [B06 API and Postman guide](docs/api/B06.md) for online checkout, immutable seller/company order snapshots, protected guest tracking and 15-minute reservations. COD is disabled by owner decision. Apply migration 007 after backing up retained data; local MariaDB migration/readiness is recorded in the closeout. Run npm run orders:work alongside the server, or npm run orders:drain for bounded recovery. Never seed retained development data. [B06 summary](docs/milestones/B06-summary.md) records actual MySQL/Postman/process results and remaining gates; B07 requires explicit acceptance and authorisation.

# B07 payments and paid receipts

[B07 API and Postman guide](docs/api/B07.md) covers stable NGN initialization, server verification, raw signed webhook intake, persistent reconciliation and owned JSON receipt download. Development fake mode is synthetic and production rejects it; no Paystack test key is configured yet. Run npm run payments:work alongside orders:work and email:work for unattended recovery. Late/mismatched payments go to administrator-visible manual review without stock resurrection or automatic refunds. Migrations 008/009 applied locally after a private backup. The maintained B07 folder labels 11 repeated setup requests and 23 new checks so existing MariaDB setup can be reused. See [B07 results](docs/milestones/B07-test-results.md) and [summary](docs/milestones/B07-summary.md); provider test/live acceptance and B08 authorisation are separate gates.

# B08 fulfilment, returns and refunds

B07 is accepted and B08 policies approved. [B08 API guide](docs/api/B08.md) covers seller-scoped processing, administrator delivery/pickup, seven-day quantity returns, inspection/restocking, paid cancellation and persistent partial/full/late refunds. COD stays disabled. Original captures/receipts remain immutable; successful refunds write reversal entries and encrypted lifecycle notifications. Already-paid seller amounts can be recorded for finance review; payout execution remains B09.

Apply additive migration 010 after a private backup; do not seed retained development data. Run `npm run refunds:work` alongside the existing payment/order/email workers. The maintained B08 Postman folder has 15 setup and 40 new requests; [all 55 full routes](docs/api/B08-request-index.md) are listed. Use a current seller-owned product for seller-specific assertions. See [B08 summary](docs/milestones/B08-summary.md) and [executed results](docs/milestones/B08-test-results.md). Paystack refund test acceptance is separate (`npm run test:paystack:refund`); public webhook/Gmail/production and owner B08 acceptance remain gates.

# B09 seller earnings and payouts

B08 is accepted. [B09 API and manual guide](docs/api/B09.md) documents approved seven-day earnings holds, versioned future-order commission, encrypted bank beneficiaries, administrator payout requests/separate finance approval, persistent original-reference transfers and capped refund recoveries. COD remains disabled; no wallet or escrow. Run `npm run payouts:work` with the existing workers. Apply additive 011 after a private backup before updated money-operation code.

The maintained B09 folder has 54 requests (8 setup/46 new), with [full routes](docs/api/B09-request-index.md). The guarded `npm run seed:b09:local` command has created new synthetic eligible/held fixtures without resetting retained MariaDB data; current IDs/four logins are in the guide. Never seed:test retained development data or shorten real delivery holds for a manual test. Provider transfer acceptance is separate (`npm run test:paystack:payout`); public webhook/Gmail/production gates remain. See [B09 summary](docs/milestones/B09-summary.md) and [actual results](docs/milestones/B09-test-results.md).

## B10 reviews, banners and reporting

Purchase-linked reviews, administrator moderation, scheduled catalogue banners and finance-scoped financial reports/CSV are documented in [B10 API and manual setup](docs/api/B10.md). Existing category-related products and paid-unit popularity are reused. Migration 012 is additive; back up retained data first. Use `npm run seed:b10:local` only for guarded additive synthetic development fixtures, or `npm run seed:b10` for the disposable MySQL schema. No new secrets or external provider calls are introduced.

## B11 support and notifications

Persistent authenticated support chat, Socket.IO events, HTTP reconnect history, private order notifications, email attempt records and opt-in/suppressed marketing queues are documented in [B11 API/manual setup](docs/api/B11.md). Migration 013 must precede the updated server/email worker. `npm run test:socket` exercises real socket.io-client/MySQL cases. Actual marketing is disabled; explicit development fake mode writes private artifacts only. Use guarded `seed:b11:local` for additive retained fixtures or `seed:b11` for disposable MySQL. No guest chat or attachments; production retention and sender approval remain gates.

## B12 release handover

See [release operations and recovery](docs/release-handover.md), [B12 HTTP smoke](docs/api/B12.md), and [hardening review](docs/decisions/2026-10-30-B12-hardening.md). Hosting/domain and deployment approval remain pending. Run release scripts sequentially against the guarded disposable MySQL schema; never seed retained data.
