# B01 HTTP contract

Local development update, 15 October 2026: explicit DB_ENGINE=mariadb allows XAMPP MariaDB 10.4 on a loopback development connection. Readiness checks that engine and the same migration checksum. Production and compatibility tests still require MySQL 8.4. HTTP paths, envelopes and statuses are unchanged.

Public GET /health -> 200 with data.status=ok. Public GET /ready -> 200 with data.status=ready, or 503 with error.code=NOT_READY and message=Service unavailable. Readiness verifies MySQL 8.4 and migration state, with two-second query/connect limits. Operational endpoints deliberately stay at root; business routes will be /api/v1.

All responses include meta.requestId and X-Request-ID. Errors: unknown route 404 NOT_FOUND; malformed application/json 400 INVALID_JSON; body over 32 KiB 413 BODY_TOO_LARGE; unexpected errors 500 INTERNAL_ERROR. Messages contain no original error text. No B01 endpoint requires authentication, role tokens or business IDs. Unsupported /api/v1 routes return 404.

Request bodies for health and readiness: none. Negative parser fixture: POST /api/v1/missing with Content-Type application/json and exact malformed body `{"password":"synthetic-secret"`. The body intentionally lacks the closing brace. No live secrets are fixtures.

`npm run seed:test` creates metadata ID 1 in the isolated schema for migration tests, not an exposed API resource. There are no product/account seed IDs. See openapi.json and Postman for status/envelope assertions.
# B02 addition

Authentication and saved addresses are documented in [B02.md](B02.md) and the maintained OpenAPI. B01 operational paths retain their contracts; readiness now requires migration 002 as well as 001. Regenerate both milestones with `node scripts/generate-contracts.mjs`.

# B03 addition

Seller onboarding, manual administrator review/decisions, capabilities and audit are documented in [B03.md](B03.md). Both seller types are allowed; Dojah/identity collection is disabled by owner instruction. Readiness now requires migrations 001–003. Regenerate all actual contracts with `node scripts/generate-contracts.mjs`.

# B04 addition

Catalogue, stock, administrator publication and bounded binary image uploads are documented in [B04.md](B04.md), including a detailed Postman walkthrough. Readiness requires migrations 001–004. Public reads expose only published products in active categories from approved sellers or the company; image bytes follow the same visibility rules. Regenerate actual OpenAPI/Postman contracts with `node scripts/generate-contracts.mjs`.

# B05 foundation in progress

Only basket identity creation/read and secure ownership are implemented so far; see [B05.md](B05.md). Readiness now requires migrations 001–005. Basket items, login merge, delivery zones/pickup, quotations and indicative USD await owner policy decisions and further implementation. The B05 foundation Postman folder is a partial-scope flow, not milestone acceptance.
