import { basketCleanup } from '../../src/baskets/schema.js';
import 'dotenv/config';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { loadTestDatabase } from '../../src/config.js';
import { assertMySQL, createPool, checkReady, type DatabasePool } from '../../src/db/database.js';
import { migrate } from '../../src/db/migrations.js';
import { AuthRepository, rows } from '../../src/auth/repository.js';
import { AuthService, AuthError, type Principal } from '../../src/auth/service.js';
import { digest } from '../../src/auth/crypto.js';
import { SellerRepository } from '../../src/sellers/repository.js';
import { SellerService } from '../../src/sellers/service.js';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';
import { catalogueCleanup } from '../../src/catalogue/schema.js';

describe('B03 real MySQL seller onboarding and administrative decisions', function () {
  this.timeout(30000);
  let pool: DatabasePool, auth: AuthService, service: SellerService, repository: SellerRepository;
  let app: ReturnType<typeof createApp>, logs = '';
  let customer: Principal, admin: Principal, other: Principal;
  const tokens = new Map<string, string>();
  const individual = { sellerType: 'individual', displayName: 'Synthetic Hair', phone: '+2348000000000' };
  const decision = { status: 'approved', expectedVersion: 1, reasonCode: 'manual_review' };
  before(async () => {
    pool = createPool(loadTestDatabase(process.env)); await assertMySQL(pool); await migrate(pool);
    auth = new AuthService(new AuthRepository(pool), Buffer.alloc(32, 7));
    repository = new SellerRepository(pool); service = new SellerService(repository);
    app = createApp({ auth, ready: () => checkReady(pool), logger: createLogger('info', { write: chunk => { logs += chunk; } }) });
  });
  beforeEach(async () => {
    for (const table of [...basketCleanup, ...catalogueCleanup, 'seller_decisions', 'sellers', 'session_tokens', 'auth_sessions', 'account_tokens', 'addresses', 'email_jobs', 'auth_rate_limits', 'users']) await pool.query(`DELETE FROM ${table}`);
    tokens.clear(); logs = '';
    customer = await user('customer'); admin = await user('administrator'); other = await user('customer');
  });
  after(async () => { if (pool) await pool.end(); });
  async function user(role: string) {
    const id = randomUUID(), sessionId = randomUUID(), token = randomUUID().replaceAll('-', '') + 'a'.repeat(11);
    await pool.execute('INSERT INTO users(id,email,name,password_hash,role,verified) VALUES (?,?,?,?,?,TRUE)', [id, `${id}@example.test`, 'Synthetic', 'not-a-login-hash', role]);
    await pool.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 1 HOUR))', [sessionId, id]);
    await pool.execute("INSERT INTO session_tokens(token_hash,session_id,kind,expires_at) VALUES (?,?,'access',DATE_ADD(NOW(6),INTERVAL 1 HOUR))", [digest(token), sessionId]);
    tokens.set(id, token);
    return auth.authenticate(token);
  }
  const bearer = (p: Principal) => `Bearer ${tokens.get(p.id)}`;
  async function apply(p = customer, business = false) {
    const result = await request(app).post('/api/v1/sellers').set('authorization', bearer(p))
      .send(business ? { ...individual, sellerType: 'business', businessName: 'Synthetic Business' } : individual).expect(201);
    return result.body.data;
  }
  const patch = (id: string, p = admin, input = decision) => request(app).patch(`/api/v1/admin/sellers/${id}/status`).set('authorization', bearer(p)).send(input);
  it('accepts individuals and businesses as pending with identity disabled and preserves customer access', async () => {
    const a = await apply(), b = await apply(other, true);
    assert.equal(a.status, 'pending'); assert.equal(a.identityStatus, 'not_started'); assert.equal(b.sellerType, 'business');
    await request(app).get('/api/v1/me/addresses').set('authorization', bearer(customer)).expect(200);
    const caps = await request(app).get('/api/v1/sellers/me/capabilities').set('authorization', bearer(customer)).expect(200);
    assert.equal(caps.body.data.canSell, false); assert.equal(caps.body.data.verificationEnabled, false);
    assert.equal((await rows(pool, 'SELECT role FROM users WHERE id=?', [customer.id]))[0]!.role, 'customer');
  });
  it('rejects unauthenticated, unverified, staff and malformed applications', async () => {
    await request(app).post('/api/v1/sellers').send(individual).expect(401);
    await request(app).post('/api/v1/sellers').set('authorization', bearer(admin)).send(individual).expect(403);
    await pool.execute('UPDATE users SET verified=FALSE WHERE id=?', [other.id]);
    await request(app).post('/api/v1/sellers').set('authorization', bearer(other)).send(individual).expect(401);
    for (const extra of [{ sellerType: 'business' }, { status: 'approved' }, { nin: 'synthetic-sensitive' }, { phone: 'bad' }])
      await request(app).post('/api/v1/sellers').set('authorization', bearer(customer)).send({ ...individual, ...extra }).expect(400);
    assert.equal((await rows(pool, 'SELECT id FROM sellers')).length, 0);
    assert.ok(!logs.includes('synthetic-sensitive'));
  });
  it('serializes duplicate applications and reports conflict without modifying the original', async () => {
    const results = await Promise.all([1, 2].map(() => request(app).post('/api/v1/sellers').set('authorization', bearer(customer)).send(individual)));
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
    assert.equal((await rows(pool, 'SELECT id FROM sellers')).length, 1);
  });
  it('enforces ownership and denies customer and staff administrative decisions/audit', async () => {
    const seller = await apply();
    await request(app).get('/api/v1/sellers/me').set('authorization', bearer(other)).expect(404);
    await request(app).get(`/api/v1/sellers/${seller.id}`).set('authorization', bearer(other)).expect(404);
    for (const p of [customer, await user('support'), await user('operations'), await user('finance'), await user('seller')]) {
      await patch(seller.id, p).expect(403);
      await request(app).get(`/api/v1/admin/sellers/${seller.id}/decisions`).set('authorization', bearer(p)).expect(403);
    }
    assert.equal((await rows(pool, 'SELECT id FROM seller_decisions')).length, 0);
  });
  it('prevents self approval even if an applicant later becomes administrator', async () => {
    const seller = await apply();
    await pool.execute("UPDATE users SET role='administrator' WHERE id=?", [customer.id]);
    const result = await patch(seller.id, customer).expect(403);
    assert.equal(result.body.error.code, 'SELF_APPROVAL_FORBIDDEN');
  });
  it('provides administrator-only review and bounded cursor pagination', async () => {
    const a = await apply(), b = await apply(other, true);
    await request(app).get('/api/v1/admin/sellers').set('authorization', bearer(customer)).expect(403);
    await request(app).get(`/api/v1/admin/sellers/${b.id}`).set('authorization', bearer(customer)).expect(403);
    const all = await request(app).get('/api/v1/admin/sellers').set('authorization', bearer(admin)).expect(200);
    assert.deepEqual(all.body.data.items.map((s: { id: string }) => s.id), [a.id, b.id].sort());
    assert.equal(all.body.data.nextCursor, null);
    const firstId = all.body.data.items[0].id;
    const page = await request(app).get(`/api/v1/admin/sellers?after=${firstId}`).set('authorization', bearer(admin)).expect(200);
    assert.equal(page.body.data.items.length, 1);
    await request(app).get('/api/v1/admin/sellers?after=invalid').set('authorization', bearer(admin)).expect(400);
    const reviewed = await request(app).get(`/api/v1/admin/sellers/${a.id}`).set('authorization', bearer(admin)).expect(200);
    assert.equal(reviewed.body.data.version, 1);
    await request(app).get(`/api/v1/admin/sellers/${randomUUID()}`).set('authorization', bearer(admin)).expect(404);
  });
  it('approves without verifying identity, audits structured decisions and immediately gates suspension', async () => {
    const seller = await apply(); await patch(seller.id).expect(200);
    const gate = () => repository.transaction(db => repository.requireApproved(db, customer));
    assert.equal(await gate(), seller.id);
    await patch(seller.id, admin, { status: 'suspended', expectedVersion: 2, reasonCode: 'policy_violation' }).expect(200);
    await assert.rejects(gate(), (e: unknown) => e instanceof AuthError && e.code === 'SELLER_NOT_APPROVED');
    const caps = await request(app).get('/api/v1/sellers/me/capabilities').set('authorization', bearer(customer)).expect(200);
    assert.equal(caps.body.data.canSell, false); assert.equal(caps.body.data.identityVerified, false);
    const audit = await request(app).get(`/api/v1/admin/sellers/${seller.id}/decisions`).set('authorization', bearer(admin)).expect(200);
    assert.deepEqual(audit.body.data.map((d: { toStatus: string }) => d.toStatus), ['approved', 'suspended']);
    assert.ok(!JSON.stringify(audit.body).includes(individual.phone)); assert.ok(!logs.includes(tokens.get(customer.id)!));
    assert.equal((await rows(pool, 'SELECT identity_status FROM sellers'))[0]!.identity_status, 'not_started');
    await patch(seller.id, admin, { ...decision, expectedVersion: 3 }).expect(200);
    assert.equal(await gate(), seller.id);
  });
  it('makes concurrent decisions and stale retries safe with one version and audit record', async () => {
    const seller = await apply();
    const responses = await Promise.all([patch(seller.id), patch(seller.id, admin, { ...decision, status: 'rejected' })]);
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
    await patch(seller.id).expect(409);
    assert.equal((await rows(pool, 'SELECT id FROM seller_decisions')).length, 1);
  });
  it('rejects invalid transitions, missing sellers, free-text identity and malformed versions', async () => {
    const seller = await apply();
    await patch(seller.id, admin, { ...decision, status: 'suspended' }).expect(409);
    await patch(randomUUID()).expect(404);
    await request(app).patch(`/api/v1/admin/sellers/${seller.id}/status`).set('authorization', bearer(admin)).send({ ...decision, reason: 'synthetic identity' }).expect(400);
    await patch(seller.id, admin, { ...decision, expectedVersion: 0 }).expect(400);
    await patch(seller.id, admin, { ...decision, status: 'rejected' }).expect(200);
    await patch(seller.id, admin, { ...decision, expectedVersion: 2 }).expect(409);
  });
  it('rechecks roles and revoked sessions inside writes, independently of earlier authentication', async () => {
    const seller = await apply();
    await pool.execute("UPDATE users SET role='support' WHERE id=?", [admin.id]);
    await assert.rejects(service.decide(admin, seller.id, { ...decision, status: 'approved', reasonCode: 'manual_review' }), (e: unknown) => e instanceof AuthError && e.status === 403);
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE id=?', [other.sessionId]);
    await assert.rejects(service.apply(other, { ...individual, sellerType: 'individual' }), (e: unknown) => e instanceof AuthError && e.status === 401);
  });
  it('rolls status and version back if audit persistence fails', async () => {
    const seller = await apply();
    // An invalid enum reaches the database only through this direct service fault injection, never HTTP validation.
    await assert.rejects(service.decide(admin, seller.id, { ...decision, status: 'approved', reasonCode: 'invalid' as 'manual_review' }));
    const stored = (await rows(pool, 'SELECT status,version FROM sellers WHERE id=?', [seller.id]))[0]!;
    assert.equal(stored.status, 'pending'); assert.equal(stored.version, 1);
    assert.equal((await rows(pool, 'SELECT id FROM seller_decisions')).length, 0);
  });
  it('serializes suspension with an in-flight restricted transaction and denies later access', async () => {
    const seller = await apply(); await patch(seller.id).expect(200);
    const db = await pool.getConnection();
    try {
      await db.beginTransaction();
      assert.equal(await repository.requireApproved(db, customer), seller.id);
      const suspending = service.decide(admin, seller.id, { status: 'suspended', expectedVersion: 2, reasonCode: 'policy_violation' });
      await db.commit();
      assert.equal((await suspending).status, 'suspended');
    } finally { await db.rollback(); db.release(); }
    await assert.rejects(repository.transaction(conn => repository.requireApproved(conn, customer)), (e: unknown) => e instanceof AuthError && e.code === 'SELLER_NOT_APPROVED');
  });
  it('rate limits repeated applications without creating additional profiles', async () => {
    await apply();
    for (let n = 1; n < 15; n++) await request(app).post('/api/v1/sellers').set('authorization', bearer(customer)).send(individual).expect(409);
    const response = await request(app).post('/api/v1/sellers').set('authorization', bearer(customer)).send(individual).expect(429);
    assert.equal(response.headers['retry-after'], '900');
    assert.equal((await rows(pool, 'SELECT id FROM sellers')).length, 1);
  });
  it('keeps identity submission disabled and stores no identity or consent payload', async () => {
    await apply();
    const res = await request(app).post('/api/v1/sellers/me/verification').set('authorization', bearer(customer)).send({ nin: 'synthetic-sensitive' }).expect(503);
    assert.equal(res.body.error.code, 'IDENTITY_VERIFICATION_DEFERRED');
    assert.ok(!logs.includes('synthetic-sensitive')); assert.ok(!JSON.stringify(res.body).includes('synthetic-sensitive'));
    assert.equal((await rows(pool, 'SELECT id FROM email_jobs')).length, 0);
  });
  it('recovers an interrupted additive migration and persists approval across service restart', async () => {
    const seller = await apply(); await patch(seller.id).expect(200);
    await pool.execute("DELETE FROM schema_migrations WHERE id='003_sellers'");
    await migrate(pool); await checkReady(pool);
    const restarted = new SellerService(new SellerRepository(pool));
    assert.equal((await restarted.mine(customer)).status, 'approved');
    assert.equal((await restarted.audit(admin, seller.id)).length, 1);
  });
});
