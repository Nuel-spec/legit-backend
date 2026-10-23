import { readFileSync, writeFileSync } from 'node:fs';
const save = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const collectionPath = 'postman/Legit_Hair_Backend.postman_collection.json';
const collection = JSON.parse(readFileSync(collectionPath, 'utf8'));
const testScript = (status, code, extra = []) => [
  `pm.test('HTTP ${status}', () => pm.response.to.have.status(${status}));`,
  ...(status === 204 ? [] : ["pm.test('Request envelope', () => pm.expect(pm.response.json().meta.requestId).to.eql(pm.response.headers.get('x-request-id')));"]),
  ...(code ? [`pm.test('Error code', () => pm.expect(pm.response.json().error.code).to.eql('${code}'));`] : []),
  "pm.test('No password/hash disclosure', () => { pm.expect(pm.response.text()).not.to.include('scrypt$'); pm.expect(pm.response.json ? pm.response.text() : '').not.to.include('Synthetic password'); });",
  ...extra
];
const item = (name, method, path, body, status, code, auth = false, extra = []) => ({ name,
  request: { method, url: `{{baseUrl}}/api/v1${path}`, auth: { type: 'noauth' },
    description: 'B02. Use npm run seed:test and a server pointed ONLY at the disposable MySQL test schema. Fixture IDs and public synthetic tokens are documented in docs/api/B02.md. No live secrets in this export.',
    header: [...(body ? [{ key: 'Content-Type', value: 'application/json' }] : []), ...(auth ? [{ key: 'Authorization', value: 'Bearer {{accessToken}}' }] : [])],
    ...(body ? { body: { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } } : {}) },
  event: [{ listen: 'test', script: { type: 'text/javascript', exec: testScript(status, code, extra) } }]
});
const credentials = { email: 'b02.customer@example.test', password: '{{fixturePassword}}' };
const address = { recipient: 'Synthetic Customer', phone: '+2348000000000', line1: '1 Synthetic Street', line2: '', city: 'Ikeja', state: 'Lagos', country: 'NG' };
const tokens = ["pm.environment.set('accessToken', pm.response.json().data.accessToken);", "pm.environment.set('refreshToken', pm.response.json().data.refreshToken);"];
const b02 = { name: 'B02', item: [
  item('Register', 'POST', '/auth/register', { email: '{{registrationEmail}}', name: 'Synthetic New Customer', password: '{{fixturePassword}}' }, 201, null, false, ["pm.test('Customer only', () => pm.expect(pm.response.json().data.role).to.eql('customer'));"]),
  item('Duplicate registration', 'POST', '/auth/register', { email: '{{registrationEmail}}', name: 'Synthetic New Customer', password: '{{fixturePassword}}' }, 409, 'EMAIL_EXISTS'),
  item('Invalid registration', 'POST', '/auth/register', { email: 'invalid', password: 'short', role: 'administrator' }, 400, 'INVALID_INPUT'),
  item('Unverified login', 'POST', '/auth/login', { email: '{{registrationEmail}}', password: '{{fixturePassword}}' }, 403, 'EMAIL_UNVERIFIED'),
  item('Resend verification', 'POST', '/auth/verification/request', { email: '{{registrationEmail}}' }, 202),
  item('Expired verification', 'POST', '/auth/verify-email', { token: '{{expiredVerificationToken}}' }, 400, 'INVALID_TOKEN'),
  item('Verify fixture email', 'POST', '/auth/verify-email', { token: '{{verificationToken}}' }, 204),
  item('Verification single use', 'POST', '/auth/verify-email', { token: '{{verificationToken}}' }, 400, 'INVALID_TOKEN'),
  item('Unauthenticated profile', 'GET', '/me', null, 401, 'UNAUTHENTICATED'),
  item('Incorrect password', 'POST', '/auth/login', { ...credentials, password: 'Wrong synthetic password!' }, 401, 'INVALID_CREDENTIALS'),
  item('Login', 'POST', '/auth/login', credentials, 200, null, false, tokens),
  item('My profile', 'GET', '/me', null, 200, null, true, ["pm.test('Fixture ID', () => pm.expect(pm.response.json().data.id).to.eql('11111111-1111-4111-8111-111111111111'));"]),
  item('Create address', 'POST', '/me/addresses', address, 201, null, true, ["pm.environment.set('addressId', pm.response.json().data.id);"]),
  item('List addresses', 'GET', '/me/addresses', null, 200, null, true),
  item('Read address', 'GET', '/me/addresses/{{addressId}}', null, 200, null, true),
  item('Update address', 'PUT', '/me/addresses/{{addressId}}', { ...address, line1: '2 Synthetic Street' }, 200, null, true),
  item('Other customer address denied', 'GET', '/me/addresses/{{otherAddressId}}', null, 404, 'NOT_FOUND', true),
  item('Other address update denied', 'PUT', '/me/addresses/{{otherAddressId}}', address, 404, 'NOT_FOUND', true),
  item('Other address delete denied', 'DELETE', '/me/addresses/{{otherAddressId}}', null, 404, 'NOT_FOUND', true),
  item('Delete address', 'DELETE', '/me/addresses/{{addressId}}', null, 204, null, true),
  item('Refresh rotation', 'POST', '/auth/refresh', { refreshToken: '{{refreshToken}}' }, 200, null, false, ["pm.environment.set('oldRefreshToken', pm.environment.get('refreshToken'));", ...tokens]),
  item('Reject reused refresh', 'POST', '/auth/refresh', { refreshToken: '{{oldRefreshToken}}' }, 401, 'UNAUTHENTICATED'),
  item('Family revoked', 'GET', '/me', null, 401, 'UNAUTHENTICATED', true),
  item('Login again', 'POST', '/auth/login', credentials, 200, null, false, tokens),
  item('Logout', 'POST', '/auth/logout', null, 204, null, true),
  item('Logout revocation', 'GET', '/me', null, 401, 'UNAUTHENTICATED', true),
  item('Forgot unknown account', 'POST', '/auth/password/forgot', { email: 'missing@example.test' }, 202),
  item('Expired reset', 'POST', '/auth/password/reset', { token: '{{expiredResetToken}}', password: 'Changed synthetic password 456!' }, 400, 'INVALID_TOKEN'),
  item('Reset password', 'POST', '/auth/password/reset', { token: '{{resetToken}}', password: 'Changed synthetic password 456!' }, 204),
  item('Reset single use', 'POST', '/auth/password/reset', { token: '{{resetToken}}', password: 'Changed synthetic password 456!' }, 400, 'INVALID_TOKEN'),
  item('Login changed password', 'POST', '/auth/login', { email: credentials.email, password: 'Changed synthetic password 456!' }, 200, null, false, tokens),
  item('Support login', 'POST', '/auth/login', { email: 'b02.support@example.test', password: '{{fixturePassword}}' }, 200, null, false, tokens),
  item('Forbidden address role', 'GET', '/me/addresses', null, 403, 'FORBIDDEN', true)
] };
b02.event = [{ listen: 'prerequest', script: { type: 'text/javascript', exec: ["if (!pm.environment.get('registrationEmail')) pm.environment.set('registrationEmail', 'new.' + Date.now() + '@example.test');"] } }];
collection.item = collection.item.filter(folder => folder.name !== 'B02'); collection.item.push(b02); save(collectionPath, collection);
const environmentPath = 'postman/Local.postman_environment.json';
const environment = JSON.parse(readFileSync(environmentPath, 'utf8'));
const variables = { fixturePassword: 'Synthetic password 123!', accessToken: '', refreshToken: '', oldRefreshToken: '', addressId: '', registrationEmail: '', otherAddressId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  verificationToken: 'v'.repeat(43), expiredVerificationToken: 'e'.repeat(43), resetToken: 'r'.repeat(43), expiredResetToken: 'x'.repeat(43) };
environment.values = environment.values.filter(entry => !(entry.key in variables));
environment.values.push(...Object.entries(variables).map(([key, value]) => ({ key, value, enabled: true })));
save(environmentPath, environment);

const specPath = 'docs/api/openapi.json';
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
spec.info.title = 'Legit Hair Backend'; spec.info.version = '0.2.0';
spec.info.description = 'Operational endpoints and B02 customer accounts. Product routes use /api/v1. No live email provider is enabled. See docs/api/B02.md for fixtures, errors and token handling.';
spec.components.securitySchemes = { bearer: { type: 'http', scheme: 'bearer', description: 'Opaque access token. Refresh tokens accepted only in POST /auth/refresh JSON body.' } };
const string = (minLength, maxLength) => ({ type: 'string', ...(minLength ? { minLength } : {}), ...(maxLength ? { maxLength } : {}) });
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, properties, required });
const email = { type: 'string', format: 'email', maxLength: 254, description: 'ASCII, trimmed and lowercased.' };
const password = string(12, 128), token = { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' };
const addressBody = object({ recipient: string(1, 100), phone: { type: 'string', pattern: '^\\+?[0-9 ()-]{7,24}$' }, line1: string(1, 200), line2: { ...string(0, 200), default: '' }, city: string(1, 80), state: string(1, 80), country: { type: 'string', enum: ['NG'] } }, ['recipient','phone','line1','city','state','country']);
const user = object({ id: { type: 'string', format: 'uuid' }, email, name: string(1,100), role: { type: 'string', enum: ['customer','seller','administrator','operations','finance','support'] }, verified: { type: 'boolean' } });
const session = object({ accessToken: token, refreshToken: token, tokenType: { type: 'string', enum: ['Bearer'] }, expiresIn: { type: 'integer', enum: [900] } });
const savedAddress = { ...addressBody, properties: { id: { type: 'string', format: 'uuid' }, ...addressBody.properties }, required: ['id', ...Object.keys(addressBody.properties)] };
spec.components.schemas.AuthError = object({ error: object({ code: { type: 'string', enum: ['INVALID_INPUT','INVALID_TOKEN','INVALID_CREDENTIALS','EMAIL_UNVERIFIED','EMAIL_EXISTS','UNAUTHENTICATED','FORBIDDEN','NOT_FOUND','RATE_LIMITED','INTERNAL_ERROR','INVALID_JSON','BODY_TOO_LARGE'] }, message: string() }), meta: { $ref: '#/components/schemas/Meta' } });
const envelope = data => object({ data, meta: { $ref: '#/components/schemas/Meta' } });
const response = (description, schema) => ({ description, ...(schema ? { content: { 'application/json': { schema } } } : {}) });
const define = (method, path, summary, body, status, result, protectedRoute = false) => {
  const errors = new Set([500]);
  if (body || path.includes('{id}')) errors.add(400);
  if (body) errors.add(413);
  if (protectedRoute || ['/auth/login','/auth/refresh'].includes(path)) errors.add(401);
  if (path === '/auth/login' || path.startsWith('/me/addresses')) errors.add(403);
  if (path.includes('{id}')) errors.add(404);
  if (path === '/auth/register') errors.add(409);
  if (path.startsWith('/auth/') && path !== '/auth/logout') errors.add(429);
  const operation = { summary, security: protectedRoute ? [{ bearer: [] }] : [],
    responses: { [status]: response(summary, status === 204 ? null : envelope(result)),
      ...Object.fromEntries([...errors].map(code => [code, response('See B02.md for operation-specific errors. 429 includes Retry-After: 900.', { $ref: '#/components/schemas/AuthError' })])) } };
  if (body) operation.requestBody = { required: true, content: { 'application/json': { schema: body } } };
  if (path.includes('{id}')) operation.parameters = [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }];
  spec.paths[`/api/v1${path}`] ??= {}; spec.paths[`/api/v1${path}`][method] = operation;
};
define('post','/auth/register','Register a customer; enqueue verification',object({email,password,name:string(1,100)}),201,user);
define('post','/auth/login','Login after email verification',object({email,password}),200,session);
define('post','/auth/refresh','Rotate; reuse revokes the family',object({refreshToken:token}),200,session);
define('post','/auth/logout','Revoke current session',null,204,null,true);
define('post','/auth/verification/request','Generic verification resend acceptance',object({email}),202,object({status:{type:'string',enum:['accepted']}}));
define('post','/auth/password/forgot','Generic password reset request acceptance',object({email}),202,object({status:{type:'string',enum:['accepted']}}));
define('post','/auth/verify-email','Consume a verification token once',object({token}),204,null);
define('post','/auth/password/reset','Consume reset token and revoke all sessions',object({token,password}),204,null);
define('get','/me','Current account without secrets',null,200,user,true);
define('get','/me/addresses','Customer-owned saved addresses',null,200,{type:'array',items:savedAddress},true);
define('post','/me/addresses','Create customer address',addressBody,201,savedAddress,true);
define('get','/me/addresses/{id}','Read owned address',null,200,savedAddress,true);
define('put','/me/addresses/{id}','Replace owned address',addressBody,200,savedAddress,true);
define('delete','/me/addresses/{id}','Delete owned address',null,204,null,true);
save(specPath,spec);
