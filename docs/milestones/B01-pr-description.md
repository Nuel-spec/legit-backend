# feat: establish backend foundation and test infrastructure

Creates the B01 Express/TypeScript service and public health/readiness endpoints. Configuration failures stop startup safely; unavailable or unmigrated MySQL returns 503 readiness. Adds safe response envelopes, request correlation, structured logging, checksum-tracked migrations, isolated tests, CI, OpenAPI and Postman contracts.

Real MySQL testing found that GET_LOCK returns a string with the configured BIGINT handling. The migration runner now accepts either numeric or string success and releases the lock correctly. Adds separate MySQL 8.4.8 local setup on port 3307 with schema-limited accounts, hidden-process lifecycle commands and phpMyAdmin setup documentation. Local credentials, database data and optional external Postman tooling are ignored by Git.

Validation on 13 October 2026: lint, typecheck and build pass; all 18 Mocha tests pass (5 unit, 7 HTTP, 6 real MySQL). Migration and seed commands pass. Newman executes the full collection: 6 requests, 24 assertions, 0 failures, including real MySQL readiness and outage checks. Final backend audit reports 0 vulnerabilities. Failure evidence before the lock fix is retained separately. [GitHub CI run 38379610678](https://github.com/Nuel-spec/legit-backend/actions/runs/38379610678) passed for implementation commit 04d72b3. Feature branch is pushed and B01 is READY_FOR_REVIEW.

Risks: MySQL DDL commits implicitly; recovery uses locking, checksums and idempotent DDL rather than transactional rollback. Tests require the disposable schema and isolated credentials. Final production MySQL parity, hosting and business/provider decisions remain owner gates. No deployment or later milestone work. Do not merge before explicit owner acceptance.
