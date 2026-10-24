import { readFileSync, writeFileSync } from 'node:fs';
const save = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const collectionPath = 'postman/Legit_Hair_Backend.postman_collection.json';
const collection = JSON.parse(readFileSync(collectionPath, 'utf8'));
const individual = { sellerType: 'individual', displayName: 'Synthetic Hair', phone: '+2348000000000' };
const business = { ...individual, sellerType: 'business', businessName: 'Synthetic Hair Business' };
const decision = (status, expectedVersion, reasonCode = 'manual_review') => ({ status, expectedVersion, reasonCode });
const item = (name, method, path, body, status, token, code, extra = []) => ({ name,
  request: { method, url: `{{baseUrl}}/api/v1${path}`, auth: { type: 'noauth' },
    description: 'B03 synthetic fixtures: npm run seed:test, then node scripts/serve-b02-test.mjs. Run B03 in order. Dojah disabled; no identity data. See docs/api/B03.md.',
    header: [...(body ? [{ key: 'Content-Type', value: 'application/json' }] : []), ...(token ? [{ key: 'Authorization', value: `Bearer {{${token}}}` }] : [])],
    ...(body ? { body: { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } } : {}) },
  event: [{ listen: 'test', script: { type: 'text/javascript', exec: [
    `pm.test('HTTP ${status}', () => pm.response.to.have.status(${status}));`,
    "pm.test('Request envelope', () => pm.expect(pm.response.json().meta.requestId).to.eql(pm.response.headers.get('x-request-id')));",
    "pm.test('No identity verification claims', () => pm.expect(pm.response.text()).not.to.include('\"identityStatus\":\"verified\"'));",
    ...(code ? [`pm.test('Error code', () => pm.expect(pm.response.json().error.code).to.eql('${code}'));`] : []), ...extra
  ] } }]
});
const login = (name, token) => item(`Login ${name}`, 'POST', '/auth/login', { email: `b03.${name}@example.test`, password: '{{fixturePassword}}' }, 200, null, null,
  [`pm.environment.set('${token}', pm.response.json().data.accessToken);`]);
const saveId = variable => [`pm.environment.set('${variable}', pm.response.json().data.id);`,
  "pm.test('Pending and unverified', () => { const d=pm.response.json().data; pm.expect(d.status).to.eql('pending'); pm.expect(d.identityStatus).to.eql('not_started'); });"];
const b03 = { name: 'B03', item: [
  item('Missing authentication', 'POST', '/sellers', individual, 401, null, 'UNAUTHENTICATED'),
  login('individual', 'sellerToken'), login('business', 'businessToken'), login('admin', 'adminToken'),
  item('Missing business name', 'POST', '/sellers', { ...individual, sellerType: 'business' }, 400, 'businessToken', 'INVALID_INPUT'),
  item('Reject approval injection', 'POST', '/sellers', { ...individual, status: 'approved' }, 400, 'sellerToken', 'INVALID_INPUT'),
  item('Create individual', 'POST', '/sellers', individual, 201, 'sellerToken', null, saveId('sellerId')),
  item('Create business', 'POST', '/sellers', business, 201, 'businessToken', null, saveId('businessSellerId')),
  item('Duplicate application', 'POST', '/sellers', individual, 409, 'sellerToken', 'SELLER_EXISTS'),
  item('Admin review queue', 'GET', '/admin/sellers', null, 200, 'adminToken', null,
    ["pm.test('Bounded review page', () => { const d=pm.response.json().data; pm.expect(d.items.length).to.be.at.most(50); pm.expect(d).to.have.property('nextCursor'); });"]),
  item('Admin inspect application', 'GET', '/admin/sellers/{{sellerId}}', null, 200, 'adminToken'),
  item('Customer review queue denied', 'GET', '/admin/sellers', null, 403, 'sellerToken', 'FORBIDDEN'),
  item('Own profile', 'GET', '/sellers/me', null, 200, 'sellerToken', null, ["pm.test('Owned fixture', () => pm.expect(pm.response.json().data.userId).to.eql('55555555-5555-4555-8555-555555555555'));"]),
  item('Other seller access denied', 'GET', '/sellers/{{businessSellerId}}', null, 404, 'sellerToken', 'NOT_FOUND'),
  item('Self approval denied', 'PATCH', '/admin/sellers/{{sellerId}}/status', decision('approved', 1), 403, 'sellerToken', 'FORBIDDEN'),
  item('Seller audit denied', 'GET', '/admin/sellers/{{sellerId}}/decisions', null, 403, 'sellerToken', 'FORBIDDEN'),
  item('Identity deferred', 'POST', '/sellers/me/verification', {}, 503, 'sellerToken', 'IDENTITY_VERIFICATION_DEFERRED'),
  item('Approve individual', 'PATCH', '/admin/sellers/{{sellerId}}/status', decision('approved', 1), 200, 'adminToken', null,
    ["pm.test('Approval separate from identity', () => { const d=pm.response.json().data; pm.expect(d.status).to.eql('approved'); pm.expect(d.identityStatus).to.eql('not_started'); pm.expect(d.version).to.eql(2); });"]),
  item('Stale retry denied', 'PATCH', '/admin/sellers/{{sellerId}}/status', decision('approved', 1), 409, 'adminToken', 'STALE_SELLER_VERSION'),
  item('Approved capabilities', 'GET', '/sellers/me/capabilities', null, 200, 'sellerToken', null,
    ["pm.test('Can sell while unverified', () => { const d=pm.response.json().data; pm.expect(d.canSell).to.eql(true); pm.expect(d.identityVerified).to.eql(false); });"]),
  item('Suspend individual', 'PATCH', '/admin/sellers/{{sellerId}}/status', decision('suspended', 2, 'policy_violation'), 200, 'adminToken'),
  item('Suspended capabilities', 'GET', '/sellers/me/capabilities', null, 200, 'sellerToken', null,
    ["pm.test('Cannot sell', () => pm.expect(pm.response.json().data.canSell).to.eql(false));"]),
  item('Audit decisions', 'GET', '/admin/sellers/{{sellerId}}/decisions', null, 200, 'adminToken', null,
    ["pm.test('Two structured decisions', () => { const d=pm.response.json().data; pm.expect(d.length).to.eql(2); pm.expect(d[1].toStatus).to.eql('suspended'); pm.expect(d[0]).not.to.have.property('phone'); });"]),
  item('Restore approval', 'PATCH', '/admin/sellers/{{sellerId}}/status', decision('approved', 3), 200, 'adminToken'),
  item('Reject business', 'PATCH', '/admin/sellers/{{businessSellerId}}/status', decision('rejected', 1, 'incomplete_profile'), 200, 'adminToken'),
  item('Invalid transition', 'PATCH', '/admin/sellers/{{businessSellerId}}/status', decision('approved', 2), 409, 'adminToken', 'INVALID_SELLER_TRANSITION')
] };
collection.item = collection.item.filter(folder => folder.name !== 'B03'); collection.item.push(b03); save(collectionPath, collection);
const envPath = 'postman/Local.postman_environment.json', env = JSON.parse(readFileSync(envPath, 'utf8'));
const variables = ['sellerToken', 'businessToken', 'adminToken', 'sellerId', 'businessSellerId'];
env.values = env.values.filter(v => !variables.includes(v.key));
env.values.push(...variables.map(key => ({ key, value: '', enabled: true }))); save(envPath, env);

const specPath = 'docs/api/openapi.json', spec = JSON.parse(readFileSync(specPath, 'utf8'));
spec.info.version = '0.3.0';
spec.info.description = 'B01 operational endpoints, B02 accounts and B03 seller onboarding with manual admin approval. Gmail adapter available; live delivery evidence pending. Dojah and identity collection deferred by owner. See B02.md and B03.md.';
const object = properties => ({ type: 'object', additionalProperties: false, properties, required: Object.keys(properties) });
const str = (maxLength = 100) => ({ type: 'string', minLength: 1, maxLength });
const uuid = { type: 'string', format: 'uuid' }, status = { type: 'string', enum: ['pending', 'approved', 'rejected', 'suspended'] };
const profile = object({ id: uuid, userId: uuid, sellerType: { type: 'string', enum: ['individual', 'business'] }, displayName: str(),
  businessName: { ...str(150), nullable: true }, phone: str(24), status, identityStatus: { type: 'string', enum: ['not_started'] }, version: { type: 'integer', minimum: 1 } });
const phone = { type: 'string', pattern: '^\\+?[0-9 ()-]{7,24}$' };
const application = { oneOf: [object({ sellerType: { type: 'string', enum: ['individual'] }, displayName: str(), phone }),
  object({ sellerType: { type: 'string', enum: ['business'] }, displayName: str(), phone, businessName: str(150) })] };
const reason = { type: 'string', enum: ['manual_review', 'incomplete_profile', 'policy_violation', 'seller_request'] };
const error = object({ error: object({ code: { type: 'string' }, message: { type: 'string' } }), meta: { $ref: '#/components/schemas/Meta' } });
const define = (method, path, summary, body, success, data, errors) => {
  const response = schema => ({ description: 'See docs/api/B03.md for exact codes and semantics.', content: { 'application/json': { schema } } });
  const op = { summary, security: [{ bearer: [] }], responses: Object.fromEntries(errors.map(code => [code, response(error)])) };
  if (success) op.responses[success] = response(object({ data, meta: { $ref: '#/components/schemas/Meta' } }));
  if (body) op.requestBody = { required: true, content: { 'application/json': { schema: body } } };
  if (path.includes('{sellerId}')) op.parameters = [{ name: 'sellerId', in: 'path', required: true, schema: uuid }];
  spec.paths[`/api/v1${path}`] ??= {}; spec.paths[`/api/v1${path}`][method] = op;
};
define('post', '/sellers', 'Apply as individual or business; no identity data accepted', application, 201, profile, [400,401,403,409,413,429,500]);
define('get', '/sellers/me', 'Read own application', null, 200, profile, [401,404,500]);
define('get', '/admin/sellers', 'Administrator review queue; up to 50 applications per page', null, 200,
  object({ items: { type: 'array', items: profile }, nextCursor: { ...uuid, nullable: true } }), [400,401,403,500]);
spec.paths['/api/v1/admin/sellers'].get.parameters = [{ name: 'after', in: 'query', required: false, schema: uuid }];
define('get', '/admin/sellers/{sellerId}', 'Administrator inspects current profile and version', null, 200, profile, [400,401,403,404,500]);
define('get', '/sellers/me/capabilities', 'Read current seller eligibility; does not reserve authorisation for a future write', null, 200,
  object({ sellerId: uuid, canSell: { type: 'boolean' }, status, identityStatus: { type: 'string', enum: ['not_started'] }, identityVerified: { type: 'boolean', enum: [false] }, verificationEnabled: { type: 'boolean', enum: [false] } }), [401,404,500]);
define('post', '/sellers/me/verification', 'Disabled: no provider call, identity storage or consent collection', null, null, null, [400,401,413,503]);
define('patch', '/admin/sellers/{sellerId}/status', 'Administrator decision with version check; cannot decide own application',
  object({ status: { type: 'string', enum: ['approved','rejected','suspended'] }, expectedVersion: { type: 'integer', minimum: 1, maximum: 4294967294 }, reasonCode: reason }), 200, profile, [400,401,403,404,409,413,429,500]);
define('get', '/admin/sellers/{sellerId}/decisions', 'Administrator-only structured audit', null, 200,
  { type: 'array', items: object({ id: uuid, actorId: uuid, fromStatus: status, toStatus: status, reasonCode: reason, sellerVersion: { type: 'integer' }, createdAt: { type: 'string', format: 'date-time' } }) }, [400,401,403,404,500]);
save(specPath, spec);
