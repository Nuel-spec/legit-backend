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

# B05 baskets and quotations

Customer/guest baskets, explicit atomic login merge, Lagos delivery/pickup administration and 15-minute server-calculated quotes are documented in [B05.md](B05.md). Readiness requires migrations 001–006. Sample zones charge NGN 5,000 once per basket; sample pickup remains inactive and USD is initially unset. Run the maintained B05 Postman folder for all 59 deterministic requests; the manual-expiry folder is separate. Quotes are not inventory reservations or orders.

B06 online orders, immutable commission/price snapshots, protected guest order credentials and 15-minute inventory reservations are documented in [B06.md](B06.md). Readiness now requires migrations 001-007. COD is disabled. Run the reservation worker alongside the application; expiry is persistent and restart-safe. See the maintained B06 Postman folder for 32 synthetic requests and the API guide for retained MariaDB substitutions.

B07 server-side NGN payments, raw signed webhooks, reconciliation, manual review and paid JSON receipts are documented in [B07.md](B07.md). Readiness now requires migrations 001-009. The 34-request B07 Postman folder distinguishes setup from 23 new payment checks. Fake mode is synthetic, not provider acceptance. Owner receipts require customer Bearer or the guest order token, never the basket secret.
