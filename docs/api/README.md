# B01 HTTP contract

Public GET /health -> 200 with data.status=ok. Public GET /ready -> 200 with data.status=ready, or 503 with error.code=NOT_READY and message=Service unavailable. Readiness verifies MySQL 8.4 and migration state, with two-second query/connect limits. Operational endpoints deliberately stay at root; business routes will be /api/v1.

All responses include meta.requestId and X-Request-ID. Errors: unknown route 404 NOT_FOUND; malformed application/json 400 INVALID_JSON; body over 32 KiB 413 BODY_TOO_LARGE; unexpected errors 500 INTERNAL_ERROR. Messages contain no original error text. No B01 endpoint requires authentication, role tokens or business IDs. Unsupported /api/v1 routes return 404.

Request bodies for health and readiness: none. Negative parser fixture: POST /api/v1/missing with Content-Type application/json and exact malformed body `{"password":"synthetic-secret"`. The body intentionally lacks the closing brace. No live secrets are fixtures.

`npm run seed:test` creates metadata ID 1 in the isolated schema for migration tests, not an exposed API resource. There are no product/account seed IDs. See openapi.json and Postman for status/envelope assertions.
