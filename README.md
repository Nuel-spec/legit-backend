# Legit Hair backend

B01 foundation only. Node 24.19.0, Express 5, TypeScript, MySQL 8.4 LTS. See package-lock.json for exact dependency versions. No customer, seller or payment features exist yet.

## Local setup

1. Install Node matching `.node-version`, then `npm ci`.
2. Install a separate MySQL 8.4 server. XAMPP MariaDB is not supported. Production MySQL version and hosting remain owner decisions.
   This workspace now has MySQL 8.4.8 on port 3307; use `./scripts/local-mysql.ps1 start` after reboot. See [local setup and credentials](docs/local-mysql.md).
3. Copy `.env.example` to `.env`, replace passwords and configure separate application and test users. Never commit `.env`.
4. Create `legit_hair_dev` and `legit_hair_b01_test` as an administrator. Grant the application runtime account SELECT only for B01. Use a separate migration account with CREATE, SELECT and INSERT on the development schema when running migrations. The test account requires CREATE, DROP, SELECT, INSERT, UPDATE and DELETE on the test schema only. Do not grant global privileges.
5. `npm run migrate` uses DB_*; `npm run seed:test` uses TEST_DB_* only and creates synthetic metadata ID 1. Neither command creates databases or users. Health requests need no fixture IDs.
6. `npm run dev`, or `npm run build` followed by `npm start`. Dotenv loads `.env`; environment variables override it.

Point phpMyAdmin at the separate MySQL server host and port, with a dedicated login; do not repoint or modify the XAMPP database automatically. Node runs independently of Apache.

## Verification

`npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:unit`, `npm run test:api`, `npm run test:integration`; `npm test` runs all three test suites and fails when the required MySQL configuration/server is unavailable. Integration tests drop only the two B01 tables in the exact disposable schema `legit_hair_b01_test`; never store valuable data there. There is no fallback to DB_* and production mode is rejected. Dedicated credentials restricted to this schema are mandatory.

CI starts an isolated MySQL service and runs lint, typecheck, build, tests and seed. CI configuration is not evidence of a successful remote run. Socket and provider acceptance scripts are deferred until their implementations exist; B01 makes no provider calls.

Import the collection and environment in `postman/`, set `baseUrl=http://localhost:4000`, then run the B01 folder. Run the outage folder separately with MySQL stopped or with a second app process configured to DB_PORT=1 on PORT=4001 and `unavailableBaseUrl=http://localhost:4001`. Do not disrupt a shared database. Requests have no authentication or bodies except the deliberately malformed JSON request. Postman manual execution must be recorded separately from automated HTTP tests.

An optional automated Postman runner is `node scripts/verify-postman.mjs` after `npm run build`. Set NEWMAN_MODULE_PATH to the absolute `index.js` path of an independently installed Newman distribution (this workspace uses `.local/postman-tools/node_modules/newman/index.js`). Newman is excluded from backend dependencies because of its unresolved tooling advisories; it is not needed by npm test or CI. The runner now executes the full collection: six requests and twenty-four assertions against two temporary servers, including real migrated-MySQL readiness and a separate closed-port outage. It reads application credentials from .env but exports only placeholder/temporary HTTP URLs. Optional B01_EVIDENCE_DIR selects an evidence directory. Manual Postman app execution remains separately reportable.

See `docs/api/openapi.json`, architecture decisions, and B01 closeout reports. No deployment or owner acceptance is claimed.
