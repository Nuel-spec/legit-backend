import { readFileSync, writeFileSync } from 'node:fs';
const collectionPath = 'postman/Legit_Hair_Backend.postman_collection.json';
const envPath = 'postman/Local.postman_environment.json';
const specPath = 'docs/api/openapi.json';
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const save = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
function item(name, method, path, status, headers = [], body, extra = [], code) {
  return { name, request: { method, url: `{{baseUrl}}/api/v1${path}`, auth: { type: 'noauth' },
    description: 'B05 ownership foundation only. Items, merge and quotations await owner policies. See docs/api/B05.md.',
    header: [...(body ? [{ key: 'Content-Type', value: 'application/json' }] : []), ...headers],
    ...(body ? { body: { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } } : {}) },
    event: [{ listen: 'test', script: { type: 'text/javascript', exec: [
      `pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,
      "pm.test('Request envelope',()=>pm.expect(pm.response.json().meta.requestId).to.eql(pm.response.headers.get('x-request-id')));",
      ...(code ? [`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`] : []), ...extra
    ] } }] };
}
const bearer = token => [{ key: 'Authorization', value: `Bearer {{${token}}}` }];
const guestHeader = [{ key: 'X-Guest-Token', value: '{{b05GuestToken}}' }];
const login = (name, token) => item(`Login ${name}`, 'POST', '/auth/login', 200, [],
  { email: `b04.${name}@example.test`, password: '{{fixturePassword}}' }, [`pm.environment.set('${token}',pm.response.json().data.accessToken);`]);
const collection = read(collectionPath);
collection.item = collection.item.filter(folder => folder.name !== 'B05 foundation');
collection.item.push({ name: 'B05 foundation', item: [
  login('seller', 'b05CustomerToken'), login('other', 'b05OtherToken'), login('admin', 'b05AdminToken'),
  item('Create guest basket', 'POST', '/baskets', 201, [], {}, [
    "pm.environment.set('b05GuestBasketId',pm.response.json().data.id);",
    "pm.environment.set('b05GuestToken',pm.response.json().data.guestToken);",
    "pm.test('Secure credential',()=>pm.expect(pm.response.json().data.guestToken).to.match(/^[A-Za-z0-9_-]{43}$/));"
  ]),
  item('Read owned guest basket', 'GET', '/baskets/{{b05GuestBasketId}}', 200, guestHeader, undefined, [
    "pm.test('Credential omitted',()=>pm.expect(pm.response.json().data).not.to.have.property('guestToken'));"
  ]),
  item('Missing guest credential denied', 'GET', '/baskets/{{b05GuestBasketId}}', 401, [], undefined, [], 'UNAUTHENTICATED'),
  item('Wrong guest credential denied', 'GET', '/baskets/{{b05GuestBasketId}}', 404,
    [{ key: 'X-Guest-Token', value: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }], undefined, [], 'NOT_FOUND'),
  item('Create customer basket', 'POST', '/baskets', 201, bearer('b05CustomerToken'), {}, [
    "pm.environment.set('b05CustomerBasketId',pm.response.json().data.id);"
  ]),
  item('Customer creation retry', 'POST', '/baskets', 200, bearer('b05CustomerToken'), {}, [
    "pm.test('Same basket',()=>pm.expect(pm.response.json().data.id).to.eql(pm.environment.get('b05CustomerBasketId')));"
  ]),
  item('Read owned customer basket', 'GET', '/baskets/{{b05CustomerBasketId}}', 200, bearer('b05CustomerToken')),
  item('Other customer denied', 'GET', '/baskets/{{b05CustomerBasketId}}', 404, bearer('b05OtherToken'), undefined, [], 'NOT_FOUND'),
  item('Customer cannot inspect guest basket', 'GET', '/baskets/{{b05GuestBasketId}}', 404, bearer('b05CustomerToken'), undefined, [], 'NOT_FOUND'),
  item('Ambiguous credentials denied', 'GET', '/baskets/{{b05GuestBasketId}}', 400, [...bearer('b05CustomerToken'), ...guestHeader], undefined, [], 'AMBIGUOUS_CREDENTIALS'),
  item('Ownership injection denied', 'POST', '/baskets', 400, [], { userId: '88888888-8888-4888-8888-888888888888' }, [], 'INVALID_INPUT'),
  item('Staff creation denied', 'POST', '/baskets', 403, bearer('b05AdminToken'), {}, [], 'FORBIDDEN')
] });
save(collectionPath, collection);
const env = read(envPath);
for (const key of ['b05CustomerToken', 'b05OtherToken', 'b05AdminToken', 'b05GuestBasketId', 'b05GuestToken', 'b05CustomerBasketId']) {
  env.values = env.values.filter(entry => entry.key !== key); env.values.push({ key, value: '', enabled: true });
}
save(envPath, env);
const spec = read(specPath);
const token = { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' };
const basket = { type: 'object', additionalProperties: false, required: ['id', 'ownerType', 'version', 'currency'], properties: {
  id: { type: 'string', format: 'uuid' }, ownerType: { type: 'string', enum: ['customer', 'guest'] },
  version: { type: 'integer', minimum: 1 }, currency: { type: 'string', enum: ['NGN'] }, guestToken: { ...token, description: 'Returned only on guest creation; keep secret.' }
} };
const response = (description, schema) => ({ description, content: { 'application/json': { schema } } });
const envelope = { type: 'object', required: ['data', 'meta'], properties: { data: basket, meta: { $ref: '#/components/schemas/Meta' } } };
const error = { type: 'object', required: ['error', 'meta'], properties: {
  error: { type: 'object', required: ['code', 'message'], properties: { code: { type: 'string' }, message: { type: 'string' } } }, meta: { $ref: '#/components/schemas/Meta' }
} };
spec.components.securitySchemes.guestBasket = { type: 'apiKey', in: 'header', name: 'X-Guest-Token', description: 'Use only for the owning guest basket; cannot combine with Bearer authentication.' };
spec.paths['/api/v1/baskets'] = { post: { summary: 'B05 foundation: create guest basket or get/create current customer basket',
  description: 'Items and quotations are not implemented. Anonymous creation returns a secret once; retry creates another guest basket. Existing customer basket returns 200.',
  security: [{}, { bearer: [] }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false } } } },
  responses: { 201: response('New basket', envelope), 200: response('Existing customer basket', envelope),
    ...Object.fromEntries([400, 401, 403, 413, 429, 500].map(code => [code, response('Safe error; see B05.md', error)])) }
} };
spec.paths['/api/v1/baskets/{id}'] = { get: { summary: 'B05 foundation: read owned basket identity without credential disclosure',
  security: [{ bearer: [] }, { guestBasket: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
  responses: { 200: response('Owned basket; guestToken omitted', { ...envelope, properties: { ...envelope.properties, data: { ...basket, properties: Object.fromEntries(Object.entries(basket.properties).filter(([key]) => key !== 'guestToken')) } } }),
    ...Object.fromEntries([400, 401, 403, 404, 500].map(code => [code, response('Safe error; see B05.md', error)])) }
} };
save(specPath, spec);
