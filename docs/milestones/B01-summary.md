# B01 foundation summary

Date: 12 October 2026. Status: BLOCKED. Implemented B01 only on feature/B01-backend-foundation. Non-database local checks pass; required MySQL verification does not. No owner acceptance is inferred.

## Completed implementation

Express/TypeScript application factory and independently running Node server; validated configuration and safe boot failure; structured Pino logs and request IDs; central safe errors, Helmet and JSON body limits; versioned /api/v1 boundary; public /health and database/migration-aware /ready; MySQL pool, serialized checksum-tracked migration and isolated synthetic test seed; Mocha unit/API/real-MySQL test harness; GitHub CI with isolated MySQL; OpenAPI, real Postman requests/assertions, configuration examples and architecture decisions.

No business endpoints, provider adapters, sockets, jobs or outbox were introduced: B01 has no consumer requiring these primitives. No frontend changes. Original PRD, plan, prompts and unrelated repository work preserved. AGENTS.md only changes current status and adds its evidence gate.

## Changed files

- Runtime/tooling: .env.example, .node-version, package.json, package-lock.json, tsconfig.json, tsconfig.build.json, eslint.config.js, .github/workflows/ci.yml, README.md.
- Application: src/config.ts, src/logger.ts, src/errors.ts, src/app.ts, src/server.ts, src/db/database.ts, src/db/migrations.ts, src/db/cli.ts.
- Tests/tools: test/unit/config.test.ts, test/api/app.test.ts, test/integration/mysql.test.ts, scripts/generate-contracts.mjs, scripts/verify-postman.mjs.
- Contracts: docs/api/README.md, docs/api/openapi.json, postman/Legit_Hair_Backend.postman_collection.json, postman/Local.postman_environment.json.
- Decisions: docs/decisions/2026-10-12-B01-architecture.md and 2026-10-12-open-owner-decisions.md.
- Closeout: AGENTS.md, docs/backend-milestones.md, docs/milestones/B01-summary.md, B01-test-results.md, B01-pr-description.md, B02-next-prompt.md and evidence/B01/*.

## Verification and limitations

Exact commands, pass/fail counts, installation corrections and evidence paths are in B01-test-results.md. Final lint, typecheck and build passed; five unit and seven API tests passed. npm test exits 1 because the integration before-all guard fails for missing TEST_DB_* configuration: zero MySQL tests passed, six bodies not executed. Migration and seed commands also safely fail without configuration. Postman automation: five requests and twenty assertions passed, with real closed-port outage evidence; positive migrated MySQL readiness and manual Postman execution remain open. Final npm audit: zero reported vulnerabilities after removing the optional Newman dependency. No provider test/live checks are applicable to B01. CI is configured, not remotely executed.

## Migrations and recovery

Migration 001_foundation in src/db/migrations.ts creates schema_migrations (migration ID, checksum, application timestamp) and foundation_metadata (synthetic ID, schema version). It is not applied locally. Both tables use InnoDB. Concurrent runners hold a database-scoped GET_LOCK on one connection. DDL implicitly commits; rerunning identical idempotent DDL recovers interruption before the migration record. Checksum drift fails explicitly; restore the original migration source or introduce a reviewed forward migration, never rewrite applied history.

There is no automatic production rollback/drop command. The integration harness resets the two tables only in the exact guarded disposable test schema; it must never be used for retained data. For a retained environment, back up first and use reviewed forward recovery. Confirm production MySQL parity and migration credentials before deployment. Runtime credentials should be SELECT-only for B01; migration and schema-limited test accounts are separate. The application must not use administrator credentials. No production data or schema was touched.

## Postman usage

Import both JSON files under postman/. Set baseUrl to http://localhost:4000 after configuring DB_* and running npm run migrate plus npm run dev. Run B01 (the nested deterministic and MySQL-readiness folders). No auth, body or fixture IDs for GET /health and /ready. The malformed JSON negative request has its exact synthetic body embedded. npm run seed:test creates foundation metadata ID 1 in the isolated schema; no B01 HTTP request consumes it.

For outage checks, run a separate app on PORT=4001 with DB_PORT=1 and set unavailableBaseUrl to http://localhost:4001; run B01 outage. Never stop a shared server for the test. All requests assert status, envelope/request ID, expected result and lack of synthetic secret leakage. Readiness success requires a real migrated MySQL instance and is not established by the saved outage evidence.

## Open gates and Git workflow

Provision separate MySQL 8.4 and schema-limited development/migration/test users; configure local .env without sharing passwords; execute clean migration, seed and all integration tests; run successful MySQL readiness in Postman; update actual evidence. Owner decisions on final production MySQL and hosting remain unresolved. All business decisions in docs/decisions remain pending for later milestones.

Implementation committed as 0d03f4a (feat: establish B01 backend foundation and test infrastructure); closeout evidence is committed separately. Branch push is deferred because the repository requires successful local verification before pushing. No remote changes, force-push, merge, PR creation, deployment or B02 work performed. A review description is prepared in B01-pr-description.md. After verification, push this feature branch, inspect actual CI results, and request owner acceptance. The complete copy-ready B02 prompt is B02-next-prompt.md; it may be used only once B01 is explicitly accepted.
