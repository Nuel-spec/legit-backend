import { mkdirSync, writeFileSync } from 'node:fs';
const save = (path, data) => writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
mkdirSync('postman', { recursive: true });
const assertions = (status, field, value) => [
  `pm.test('HTTP ${status}', function () { pm.response.to.have.status(${status}); });`,
  "pm.test('JSON envelope and request ID', function () { const b = pm.response.json(); pm.expect(b.meta.requestId).to.eql(pm.response.headers.get('x-request-id')); pm.expect(b.meta.requestId).to.be.a('string'); });",
  `pm.test('Expected result', function () { pm.expect(pm.response.json().${field}).to.eql('${value}'); });`,
  "pm.test('No sensitive error details', function () { pm.expect(pm.response.text()).not.to.include('synthetic-secret'); pm.expect(pm.response.json()).not.to.have.property('stack'); });"
];
const item = (name, path, status, field, value, base = 'baseUrl', malformed = false) => ({
  name, request: { method: malformed ? 'POST' : 'GET', auth: { type: 'noauth' },
    header: malformed ? [{ key: 'Content-Type', value: 'application/json' }] : [],
    url: `{{${base}}}${path}`,
    ...(malformed ? { body: { mode: 'raw', raw: '{"password":"synthetic-secret"', options: { raw: { language: 'json' } } } } : {}),
    description: 'B01: no authentication or business fixture IDs. See README for isolated MySQL setup and outage run.' },
  event: [{ listen: 'test', script: { type: 'text/javascript', exec: assertions(status, field, value) } }]
});
save('postman/Legit_Hair_Backend.postman_collection.json', {
  info: { name: 'Legit Hair Backend', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
  item: [{ name: 'B01', item: [{ name: 'B01 deterministic', item: [item('Health', '/health', 200, 'data.status', 'ok'), item('Unknown versioned route', '/api/v1/missing', 404, 'error.code', 'NOT_FOUND'), item('Malformed JSON', '/api/v1/missing', 400, 'error.code', 'INVALID_JSON', 'baseUrl', true)] }, { name: 'B01 database readiness', item: [item('Ready (migrated database required)', '/ready', 200, 'data.status', 'ready')] }] },
    { name: 'B01 outage', item: [item('Liveness during outage', '/health', 200, 'data.status', 'ok', 'unavailableBaseUrl'), item('Readiness during outage', '/ready', 503, 'error.code', 'NOT_READY', 'unavailableBaseUrl')] }]
});
save('postman/Local.postman_environment.json', { name: 'Local', _postman_variable_scope: 'environment', values: [
  { key: 'baseUrl', value: 'http://localhost:4000', enabled: true },
  { key: 'unavailableBaseUrl', value: 'http://localhost:4001', enabled: true }
] });
const schemas = {
  Meta: { type: 'object', required: ['requestId'], properties: { requestId: { type: 'string', maxLength: 64 } } },
  Success: { type: 'object', required: ['data', 'meta'], properties: { data: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['ok', 'ready'] } } }, meta: { $ref: '#/components/schemas/Meta' } } },
  Error: { type: 'object', required: ['error', 'meta'], properties: { error: { type: 'object', required: ['code', 'message'], properties: { code: { type: 'string', enum: ['NOT_READY', 'NOT_FOUND', 'INVALID_JSON', 'BODY_TOO_LARGE', 'INTERNAL_ERROR'] }, message: { type: 'string' } } }, meta: { $ref: '#/components/schemas/Meta' } } }
};
const response = (description, schema) => ({ description, headers: { 'X-Request-ID': { schema: { type: 'string' } } }, content: { 'application/json': { schema: { $ref: `#/components/schemas/${schema}` } } } });
const operation = (summary, ready) => ({ summary, security: [], parameters: [{ name: 'X-Request-ID', in: 'header', required: false, schema: { type: 'string', pattern: '^[a-zA-Z0-9_-]{1,64}$' } }], responses: { '200': response('Operational success', 'Success'), ...(ready ? { '503': response('Database unavailable, unsupported engine/version or missing/drifted migration', 'Error') } : {}), '500': response('Unexpected internal error', 'Error') } });
save('docs/api/openapi.json', { openapi: '3.0.3', info: { title: 'Legit Hair B01', version: '0.1.0', description: 'Operational endpoints only. Business routes will use /api/v1. Unknown routes return 404 NOT_FOUND; malformed JSON 400 INVALID_JSON; oversized bodies 413 BODY_TOO_LARGE.' }, servers: [{ url: 'http://localhost:4000' }], paths: { '/health': { get: operation('Process liveness', false) }, '/ready': { get: operation('Migrated database readiness', true) } }, components: { schemas } });
await import('./generate-auth-contracts.mjs');
await import('./generate-seller-contracts.mjs');
await import('./generate-catalogue-contracts.mjs');
await import('./generate-basket-contracts.mjs');
await import('./generate-order-contracts.mjs');
await import('./generate-payment-contracts.mjs');
await import('./generate-fulfilment-contracts.mjs');
await import('./generate-earnings-contracts.mjs');

await import('./generate-merchandising-contracts.mjs');

await import('./generate-support-contracts.mjs');
