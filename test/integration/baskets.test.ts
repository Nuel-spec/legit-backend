import 'dotenv/config';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { loadTestDatabase } from '../../src/config.js';
import { assertMySQL, checkReady, createPool, type DatabasePool } from '../../src/db/database.js';
import { migrate } from '../../src/db/migrations.js';
import { AuthRepository, rows } from '../../src/auth/repository.js';
import { AuthService } from '../../src/auth/service.js';
import { digest, newToken } from '../../src/auth/crypto.js';
import { catalogueFixtureIds as ids, seedCatalogueFixtures } from '../../src/catalogue/fixtures.js';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';
import { basketCleanup } from '../../src/baskets/schema.js';

describe('B05 real MySQL basket credential and ownership foundations', function () {
  this.timeout(30000);
  let pool: DatabasePool, app: ReturnType<typeof createApp>, logs = '';
  const tokens = new Map<string, string>();
  before(async () => {
    pool = createPool(loadTestDatabase(process.env));
    await assertMySQL(pool); await migrate(pool);
    for (const table of basketCleanup.filter(table => !['checkout_audit','delivery_options','checkout_settings'].includes(table))) await pool.query(`DELETE FROM ${table}`);
    await seedCatalogueFixtures(pool);
    const auth = new AuthService(new AuthRepository(pool), Buffer.alloc(32, 7));
    app = createApp({ auth, ready: () => checkReady(pool), logger: createLogger('info', { write: chunk => { logs += chunk; } }) });
  });
  beforeEach(async () => {
    for (const table of basketCleanup.filter(table => !['checkout_audit','delivery_options','checkout_settings'].includes(table))) await pool.query(`DELETE FROM ${table}`);
    logs = ''; tokens.clear();
    for (const id of [ids.seller, ids.other, ids.admin]) {
      const sessionId = randomUUID(), token = newToken(); tokens.set(id, token);
      await pool.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 1 HOUR))', [sessionId, id]);
      await pool.execute("INSERT INTO session_tokens(token_hash,session_id,kind,expires_at) VALUES (?,?,'access',DATE_ADD(NOW(6),INTERVAL 1 HOUR))", [digest(token), sessionId]);
    }
  });
  after(async () => { if (pool) { for (const table of basketCleanup.filter(table => !['checkout_audit','delivery_options','checkout_settings'].includes(table))) await pool.query(`DELETE FROM ${table}`); await pool.end(); } });
  const bearer = (id: string = ids.seller) => `Bearer ${tokens.get(id)}`;
  const guest = async () => (await request(app).post('/api/v1/baskets').send({}).expect(201)).body.data;

  it('returns a guest credential once, stores only its hash and omits it on reads/logs', async () => {
    const basket = await guest();
    assert.match(basket.guestToken, /^[A-Za-z0-9_-]{43}$/);
    const saved = (await rows(pool, 'SELECT guest_token_hash FROM baskets WHERE id=?', [basket.id]))[0]!;
    assert.equal(saved.guest_token_hash, digest(basket.guestToken));
    const read = await request(app).get(`/api/v1/baskets/${basket.id}`).set('x-guest-token', basket.guestToken).expect(200);
    assert.equal(read.body.data.ownerType, 'guest'); assert.equal(read.body.data.version, 1);
    assert.equal(read.headers['cache-control'], 'no-store');
    assert.ok(!JSON.stringify(read.body).includes(basket.guestToken)); assert.ok(!logs.includes(basket.guestToken));
    assert.ok(!JSON.stringify(read.body).includes(saved.guest_token_hash));
  });
  it('isolates guest credentials and returns identical denial for missing/other-owned IDs', async () => {
    const first = await guest(), second = await guest();
    await request(app).get(`/api/v1/baskets/${first.id}`).expect(401);
    for (const id of [first.id, randomUUID()]) {
      const result = await request(app).get(`/api/v1/baskets/${id}`).set('x-guest-token', second.guestToken).expect(404);
      assert.equal(result.body.error.code, 'NOT_FOUND');
    }
  });
  it('serializes concurrent customer creation and returns exactly one persistent basket', async () => {
    const results = await Promise.all([1, 2, 3].map(() => request(app).post('/api/v1/baskets').set('authorization', bearer()).send({})));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 200, 201]);
    assert.equal(new Set(results.map(r => r.body.data.id)).size, 1);
    assert.equal((await rows(pool, 'SELECT id FROM baskets WHERE user_id=?', [ids.seller])).length, 1);
    assert.ok(results.every(r => !('guestToken' in r.body.data)));
  });
  it('isolates customer baskets from other customers and guest credentials', async () => {
    const own = (await request(app).post('/api/v1/baskets').set('authorization', bearer()).send({}).expect(201)).body.data;
    await request(app).get(`/api/v1/baskets/${own.id}`).set('authorization', bearer()).expect(200);
    await request(app).get(`/api/v1/baskets/${own.id}`).set('authorization', bearer(ids.other)).expect(404);
    const g = await guest();
    await request(app).get(`/api/v1/baskets/${own.id}`).set('x-guest-token', g.guestToken).expect(404);
    await request(app).get(`/api/v1/baskets/${g.id}`).set('authorization', bearer()).expect(404);
  });
  it('rejects ambiguous or malformed credentials and never falls back to guest creation', async () => {
    const g = await guest();
    await request(app).get(`/api/v1/baskets/${g.id}`).set('authorization', bearer()).set('x-guest-token', g.guestToken).expect(400);
    await request(app).post('/api/v1/baskets').set('authorization', 'Bearer invalid').send({}).expect(401);
    await request(app).get(`/api/v1/baskets/${g.id}`).set('x-guest-token', 'invalid').expect(401);
    await request(app).post('/api/v1/baskets').set('x-guest-token', g.guestToken).send({}).expect(400);
    assert.equal((await rows(pool, 'SELECT id FROM baskets')).length, 1);
  });
  it('rejects client-controlled ownership and staff basket access', async () => {
    await request(app).post('/api/v1/baskets').send({ userId: ids.seller }).expect(400);
    await request(app).post('/api/v1/baskets').set('authorization', bearer(ids.admin)).send({}).expect(403);
    const g = await guest();
    await request(app).get(`/api/v1/baskets/${g.id}`).set('authorization', bearer(ids.admin)).expect(403);
  });
  it('rechecks revoked sessions before returning customer data', async () => {
    const own = (await request(app).post('/api/v1/baskets').set('authorization', bearer()).send({}).expect(201)).body.data;
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE user_id=?', [ids.seller]);
    await request(app).get(`/api/v1/baskets/${own.id}`).set('authorization', bearer()).expect(401);
  });
  it('recovers interrupted migration without losing guest access or basket state', async () => {
    const g = await guest();
    await pool.execute("DELETE FROM schema_migrations WHERE id='005_baskets'");
    await migrate(pool); await checkReady(pool);
    await request(app).get(`/api/v1/baskets/${g.id}`).set('x-guest-token', g.guestToken).expect(200);
  });
  it('rate limits anonymous creation without persisting excess baskets', async () => {
    await pool.execute('DELETE FROM auth_rate_limits');
    for (let i = 0; i < 30; i++) await guest();
    const denied = await request(app).post('/api/v1/baskets').send({}).expect(429);
    assert.equal(denied.headers['retry-after'], '900');
    assert.equal((await rows(pool, 'SELECT id FROM baskets')).length, 30);
  });
});
