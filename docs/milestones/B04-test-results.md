# B04 executed results — 24 October 2026

Local execution evidence only; B04 owner acceptance remains pending. Guarded disposable MySQL schema legit_hair_b01_test with TEST_DB_* configuration is separate from XAMPP development. Synthetic data/images only. No production mutation, SMTP delivery or identity-provider call.

| Command/check | Actual result | evidence/B04/ |
| --- | --- | --- |
| npm run typecheck | exit 0 | typecheck.txt |
| npm run lint | exit 0 | lint.txt |
| npm run build | exit 0 | build.txt |
| npm test (final) | exit 0; 23 unit + 7 API + 55 real MySQL = 85 passing; 0 failed/pending | npm-test.txt |
| node scripts/generate-contracts.mjs | exit 0; maintained actual contracts and synthetic PNG generated | generated exports/spec/fixture |
| node scripts/verify-b04-postman.mjs | exit 0; 41 requests, 105 assertions, 0 failures | postman.txt, redacted postman.json |
| npm run migrate:local | exit 0; additive migration 004 on XAMPP MariaDB | migrate-mariadb.txt |
| npm run seed:test | exit 0; guarded synthetic fixtures created/reset | seed.txt |
| npm audit --offline=false --json | exit 0; 0 vulnerabilities | dependency-audit.json |
| node .local/check-b04-artifacts.mjs | exit 0; 48 scoped files, 0 private-value leaks, 0 populated token exports, 0 broken OpenAPI references; prior auth/seller SQL unchanged | artifact-check.json |
| git diff --check | exit 0; Windows line-ending notices only | terminal execution |

The Postman runner command was preceded by `$env:NEWMAN_MODULE_PATH = Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'`. It seeds the guarded schema and starts/closes its own ephemeral loopback server. Two actual PNG fixture requests use binary body mode; decoding is real Sharp, bytes are persisted in real MySQL. No fake provider contract is represented by this local media test. Full token-bearing Newman reports/environments are not saved; postman.json contains status/assertion metrics only.

Four B04 unit cases cover safe NGN input/no variants or injection; stock/filter bounds; actual JPEG/PNG/WebP decoding and stripped metadata; corrupt/spoofed/SVG/oversized/pixel-limit rejection. Seventeen B04 MySQL cases cover: draft/company creation and safe create retries; admin categories/slug uniqueness/inactive categories; auth/approval/input denial; cross-seller product/content/stock/image protection and staff denial; private drafts and image bytes/publication/unpublication; image-required publication and content re-review; HTTP image type/size/corruption/redaction; eight-image bound/removal/re-review; competing decrements/nonnegative stock; identical concurrent stock retries/conflicting payloads/restart replay; upper bounds and ledger rollback fault injection; suspended seller visibility/write denial; stable sorts/filters/offset pages/related products/literal wildcard escaping; private low-stock lists and revoked-session rechecks; migration recovery with retained image/product/stock/audit; a real concurrent seller lock/suspension blocking a stock write; inactive category hiding published product/image/related routes. Existing B02/B03/foundation cases also pass.

The API-heavy B04 tests use Supertest against real MySQL in test:integration; test:api separately runs seven standalone operational HTTP tests. No socket suite is needed because no sockets were added. No order reservation, payment popularity update or stock purchase flow is claimed.

Failure/recovery history: initial npm install --save-exact sharp@0.35.5 was blocked by sandbox offline cache (ENOTCACHED); approved retry installed the pinned decoder. Live npm audit revealed body-parser high and serialize-javascript low advisories; npm audit fix --offline=false applied compatible patches and the saved final audit returned zero. A sandbox-only audit had reported no advisories and was not treated as live acceptance. npm emitted its existing esbuild script-approval notice; tests ran successfully with the existing runner. Initial type/lint diagnostics (return typing, optional category active, test array inference, unused destructuring) were corrected. Some diagnostics are saved in typecheck-initial.txt/lint-initial.txt; earlier terminal-only diagnostics are not represented as saved files.

Initial npm test was blocked by sandbox esbuild spawn EPERM (npm-test-initial.txt). Approved execution passed 84 tests (npm-test-before-additional-visibility-check.txt). Strengthened stable-sort assertions and an additional inactive-category visibility case then passed in the final 85-test run (npm-test.txt). No baseline test failure remains. Newman emitted a pre-existing fs.F_OK deprecation warning, with all requests/assertions passing. Local migration was run with approved escalation for the already-established TypeScript runner restriction; it succeeded. All scripts were executed serially when sharing the disposable schema.

No manual Postman GUI execution, load test, production backup restoration, remote CI pass, live image provider, Gmail inbox receipt or Dojah evidence was produced. Those are separate acceptance claims. Documentation-only completion edits do not change the executed application behavior.

The ignored local artifact scanner privately reads existing environment secret values and reports counts only; user Postman workspace files are explicitly excluded from its candidate list and from commits. It also validates reference resolution in OpenAPI and empty runtime exports. Its count reflects files present at scan time. seed:test was executed separately after the final suite, never alongside it. GitHub delivery is reported in the final response; read-only branch lookup precedes any push.


## Owner manual testing and acceptance ? 26 October 2026

26 October 2026: owner reported completion of B04 manual Postman testing, accepted B04 by stating they are done with B04, and explicitly authorised pushing to GitHub. B04 is ACCEPTED. This is owner-reported GUI completion, not an independently captured manual assertion report. No merge, deployment or B05 implementation authorised; existing production/provider gates remain. No fresh automated suite was run for this documentation-only acceptance update. The executed automated results above remain dated 24 October 2026. Manual troubleshooting included correcting the B03/B04 token mix-up, category selection, upload MIME and product IDs; no token values are recorded.
