import { basketCleanup } from '../../src/baskets/schema.js';
import 'dotenv/config';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { loadTestDatabase } from '../../src/config.js';
import { assertMySQL, createPool, checkReady, type DatabasePool } from '../../src/db/database.js';
import { migrate } from '../../src/db/migrations.js';
import { authTables } from '../../src/auth/schema.js';
import { catalogueCleanup } from '../../src/catalogue/schema.js';
import { AuthRepository, rows } from '../../src/auth/repository.js';
import { AuthService } from '../../src/auth/service.js';
import { seal, unseal } from '../../src/auth/crypto.js';
import { EmailWorker, type EmailMessage, type EmailTransport } from '../../src/email/worker.js';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';

describe('B02 real MySQL authentication, ownership and recovery', function () {
  this.timeout(30000);
  let pool: DatabasePool, repo: AuthRepository, service: AuthService, app: ReturnType<typeof createApp>;
  const key = Buffer.alloc(32, 7), password = 'Synthetic password 123!';
  let logs = '';
  const address = { recipient: 'Synthetic Customer', phone: '+2348000000000', line1: '1 Test Street', city: 'Ikeja', state: 'Lagos', country: 'NG' };
  before(async () => {
    pool = createPool(loadTestDatabase(process.env)); await assertMySQL(pool);
    for (const table of [...basketCleanup, ...catalogueCleanup, 'seller_decisions', 'sellers', 'session_tokens', 'auth_sessions', 'account_tokens', 'addresses', 'email_jobs', 'auth_rate_limits', 'users']) await pool.query(`DROP TABLE IF EXISTS ${table}`);
    // Also exercises recovery when the first CREATE committed before 002 was recorded.
    if ((await rows(pool, "SHOW TABLES LIKE 'schema_migrations'")).length) await pool.query("DELETE FROM schema_migrations WHERE id IN ('002_authentication','003_sellers','004_catalogue','005_baskets','006_basket_checkout','007_orders_reservations','008_payments_receipts','009_payment_observations','010_fulfilment_refunds','011_earnings_payouts','012_reviews_merchandising','013_support_notifications')");
    await pool.query(authTables[0]!);
    await migrate(pool); await checkReady(pool);
    repo = new AuthRepository(pool); service = new AuthService(repo, key);
    app = createApp({ auth: service, logger: createLogger('info', { write: chunk => { logs += chunk; } }), ready: () => checkReady(pool) });
  });
  beforeEach(async () => {
    for (const table of [...basketCleanup, ...catalogueCleanup, 'seller_decisions', 'sellers', 'session_tokens', 'auth_sessions', 'account_tokens', 'addresses', 'email_jobs', 'auth_rate_limits', 'users']) await pool.query(`DELETE FROM ${table}`);
    logs = '';
  });
  after(async () => { if (pool) await pool.end(); });
  async function latestMail(email: string, purpose: string) {
    const jobs = await rows(pool, 'SELECT payload FROM email_jobs WHERE payload IS NOT NULL');
    const messages = jobs.map(job => unseal(job.payload, key) as EmailMessage)
      .filter((mail):mail is Extract<EmailMessage,{token:string}> => mail.purpose !== 'receipt' && mail.to === email && mail.purpose === purpose);
    assert.equal(messages.length, 1); return messages[0]!;
  }
  async function customer(email = 'customer@example.test') {
    const user = await service.register({ email, name: 'Synthetic Customer', password });
    await service.consumeAccountToken((await latestMail(email, 'verify')).token, 'verify');
    const tokens = await service.login(email, password); return { ...user, ...tokens };
  }
  const bearer = (token: string) => `Bearer ${token}`;
  it('registers customer only, normalizes email, rejects duplicates/invalid input and queues encrypted email atomically', async () => {
    const result = await request(app).post('/api/v1/auth/register').send({ email: ' CUSTOMER@example.test ', name: 'Customer', password }).expect(201);
    assert.equal(result.body.data.email, 'customer@example.test'); assert.equal(result.body.data.role, 'customer');
    assert.ok(!JSON.stringify(result.body).includes('token')); assert.ok(!JSON.stringify(result.body).includes('password'));
    await request(app).post('/api/v1/auth/register').send({ email: 'customer@example.test', name: 'Customer', password }).expect(409);
    for (const input of [{ email: 'bad' }, { email: 'second@example.test', name: 'Customer', password: 'short' }, { email: 'second@example.test', name: 'Customer', password, role: 'administrator' }]) await request(app).post('/api/v1/auth/register').send(input).expect(400);
    const jobs = await rows(pool, 'SELECT * FROM email_jobs'); assert.equal(jobs.length, 1);
    const mail = await latestMail('customer@example.test', 'verify'); assert.ok(!jobs[0]!.payload.includes(mail.token));
    const stored = (await rows(pool, 'SELECT * FROM users'))[0]!; assert.ok(!stored.password_hash.includes(password));
    await request(app).post('/api/v1/auth/login').send({ email: 'customer@example.test', password }).expect(403);
    assert.ok(!logs.includes(mail.token)); assert.ok(!logs.includes(password)); assert.ok(!logs.includes('customer@example.test'));
  });
  it('handles concurrent duplicate registration using the unique email constraint', async () => {
    const results = await Promise.all([1, 2].map(() => request(app).post('/api/v1/auth/register').send({ email: 'race@example.test', name: 'Race', password })));
    assert.deepEqual(results.map(res => res.status).sort(), [201, 409]);
    assert.equal((await rows(pool, 'SELECT id FROM users')).length, 1); assert.equal((await rows(pool, 'SELECT id FROM email_jobs')).length, 1);
  });
  it('rejects expired/consumed verification tokens and accepts only one concurrent verification', async () => {
    await service.register({ email: 'verify@example.test', name: 'Verify', password });
    const token = (await latestMail('verify@example.test', 'verify')).token;
    await pool.execute('UPDATE account_tokens SET expires_at=DATE_SUB(NOW(6),INTERVAL 1 SECOND)');
    await request(app).post('/api/v1/auth/verify-email').send({ token }).expect(400);
    await pool.execute('UPDATE account_tokens SET expires_at=DATE_ADD(NOW(6),INTERVAL 1 HOUR)');
    const responses = await Promise.all([1, 2].map(() => request(app).post('/api/v1/auth/verify-email').send({ token })));
    assert.deepEqual(responses.map(res => res.status).sort(), [204, 400]);
  });
  it('rejects wrong/missing credentials, hides session IDs and logs no tokens', async () => {
    const user = await customer();
    for (const email of ['customer@example.test', 'absent@example.test']) await request(app).post('/api/v1/auth/login').send({ email, password: 'Wrong password 123!' }).expect(401);
    await request(app).get('/api/v1/me').expect(401);
    await request(app).get('/api/v1/me').set('authorization', bearer('a'.repeat(43))).expect(401);
    const me = await request(app).get('/api/v1/me').set('authorization', bearer(user.accessToken)).expect(200);
    assert.equal(me.body.data.id, user.id); assert.equal(me.body.data.sessionId, undefined);
    assert.equal(me.headers['cache-control'], 'no-store'); assert.equal(me.headers['set-cookie'], undefined);
    assert.ok(!logs.includes(user.accessToken));
  });
  it('rotates refresh tokens, invalidates old access and durably revokes the family on reuse', async () => {
    const user = await customer();
    const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: user.refreshToken }).expect(200);
    await request(app).get('/api/v1/me').set('authorization', bearer(user.accessToken)).expect(401);
    await request(app).get('/api/v1/me').set('authorization', bearer(rotated.body.data.accessToken)).expect(200);
    await request(app).post('/api/v1/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    const restarted = new AuthService(new AuthRepository(pool), key);
    await assert.rejects(restarted.authenticate(rotated.body.data.accessToken));
    await assert.rejects(restarted.refresh(rotated.body.data.refreshToken));
    assert.equal(Number((await rows(pool, 'SELECT revoked FROM auth_sessions'))[0]!.revoked), 1);
  });
  it('serializes simultaneous refresh reuse: one rotation, then family revocation', async () => {
    const user = await customer();
    const results = await Promise.all([1, 2].map(() => request(app).post('/api/v1/auth/refresh').send({ refreshToken: user.refreshToken })));
    assert.deepEqual(results.map(res => res.status).sort(), [200, 401]);
    await assert.rejects(service.authenticate(results.find(res => res.status === 200)!.body.data.accessToken));
  });
  it('rejects expired access, refresh and session lifetimes and revokes both tokens on logout', async () => {
    const user = await customer();
    await pool.execute('UPDATE session_tokens SET expires_at=DATE_SUB(NOW(6),INTERVAL 1 SECOND)');
    await assert.rejects(service.authenticate(user.accessToken)); await assert.rejects(service.refresh(user.refreshToken));
    await pool.execute('UPDATE session_tokens SET expires_at=DATE_ADD(NOW(6),INTERVAL 1 DAY)');
    await pool.execute('UPDATE auth_sessions SET expires_at=DATE_SUB(NOW(6),INTERVAL 1 SECOND)');
    await assert.rejects(service.authenticate(user.accessToken)); await assert.rejects(service.refresh(user.refreshToken));
    const fresh = await service.login('customer@example.test', password);
    await request(app).post('/api/v1/auth/logout').set('authorization', bearer(fresh.accessToken)).expect(204);
    await assert.rejects(service.authenticate(fresh.accessToken)); await assert.rejects(service.refresh(fresh.refreshToken));
  });
  it('uses generic email-request replies and single-use reset with expiry, password change and all-session revocation', async () => {
    const user = await customer();
    await request(app).post('/api/v1/auth/password/forgot').send({ email: 'customer@example.test' }).expect(202);
    await request(app).post('/api/v1/auth/password/forgot').send({ email: 'missing@example.test' }).expect(202);
    const token = (await latestMail('customer@example.test', 'reset')).token;
    await pool.execute("UPDATE account_tokens SET expires_at=DATE_SUB(NOW(6),INTERVAL 1 SECOND) WHERE purpose='reset'");
    await request(app).post('/api/v1/auth/password/reset').send({ token, password: 'New synthetic password 456!' }).expect(400);
    await pool.execute("UPDATE account_tokens SET expires_at=DATE_ADD(NOW(6),INTERVAL 1 HOUR) WHERE purpose='reset'");
    const attempts = await Promise.all([1, 2].map(() => request(app).post('/api/v1/auth/password/reset').send({ token, password: 'New synthetic password 456!' })));
    assert.deepEqual(attempts.map(res => res.status).sort(), [204, 400]);
    await assert.rejects(service.authenticate(user.accessToken)); await assert.rejects(service.refresh(user.refreshToken));
    await assert.rejects(service.login('customer@example.test', password));
    await service.login('customer@example.test', 'New synthetic password 456!');
  });
  it('resending verification invalidates the older token and never exposes it in HTTP', async () => {
    await service.register({ email: 'resend@example.test', name: 'Resend', password });
    const old = (await latestMail('resend@example.test', 'verify')).token;
    await request(app).post('/api/v1/auth/verification/request').send({ email: 'resend@example.test' }).expect(202);
    await assert.rejects(service.consumeAccountToken(old, 'verify'));
    assert.equal((await rows(pool, "SELECT * FROM account_tokens WHERE used=FALSE")).length, 1);
  });
  it('enforces address ownership on list, read, update and delete and rejects forbidden roles', async () => {
    const first = await customer('first@example.test'), second = await customer('second@example.test');
    const created = await request(app).post('/api/v1/me/addresses').set('authorization', bearer(first.accessToken)).send(address).expect(201);
    const id = created.body.data.id;
    await request(app).get(`/api/v1/me/addresses/${id}`).set('authorization', bearer(first.accessToken)).expect(200);
    const list = await request(app).get('/api/v1/me/addresses').set('authorization', bearer(second.accessToken)).expect(200); assert.deepEqual(list.body.data, []);
    for (const method of ['get', 'put', 'delete'] as const) {
      const req = request(app)[method](`/api/v1/me/addresses/${id}`).set('authorization', bearer(second.accessToken));
      if (method === 'put') req.send(address); await req.expect(404);
    }
    await request(app).put(`/api/v1/me/addresses/${id}`).set('authorization', bearer(first.accessToken)).send({ ...address, line1: '2 Test Street' }).expect(200);
    await request(app).post('/api/v1/me/addresses').set('authorization', bearer(first.accessToken)).send({ ...address, user_id: second.id }).expect(400);
    await pool.execute("UPDATE users SET role='support' WHERE id=?", [second.id]);
    await request(app).get('/api/v1/me/addresses').set('authorization', bearer(second.accessToken)).expect(403);
    await request(app).delete(`/api/v1/me/addresses/${id}`).set('authorization', bearer(first.accessToken)).expect(204);
    await request(app).get(`/api/v1/me/addresses/${id}`).set('authorization', bearer(first.accessToken)).expect(404);
  });
  it('persists rate limits across instances and returns safe 429 with retry header', async () => {
    for (let i = 0; i < 15; i++) await request(app).post('/api/v1/auth/password/forgot').send({ email: 'limited@example.test' }).expect(202);
    const limited = await request(app).post('/api/v1/auth/password/forgot').send({ email: 'limited@example.test' }).expect(429);
    assert.equal(limited.headers['retry-after'], '900');
    await assert.rejects(new AuthService(new AuthRepository(pool), key).limit('email', 'limited@example.test', 15));
    await pool.execute('UPDATE auth_rate_limits SET expires_at=DATE_SUB(NOW(6),INTERVAL 1 SECOND)');
    await request(app).post('/api/v1/auth/password/forgot').send({ email: 'limited@example.test' }).expect(202);
  });
  it('rolls back database and outbox together when a transaction fails', async () => {
    await assert.rejects(repo.transaction(async db => {
      await db.execute('INSERT INTO email_jobs(id,payload) VALUES (?,?)', [randomUUID(), seal({ to: 'test@example.test', token: 'synthetic', purpose: 'reset' }, key)]);
      throw new Error('synthetic failure');
    }));
    assert.equal((await rows(pool, 'SELECT id FROM email_jobs')).length, 0);
  });
  it('serializes logout against refresh without leaving a live replacement session', async () => {
    const user = await customer(); const principal = await service.authenticate(user.accessToken);
    const results = await Promise.allSettled([service.refresh(user.refreshToken), service.logout(principal)]);
    assert.equal((await rows(pool, 'SELECT revoked FROM auth_sessions'))[0]?.revoked, 1);
    if (results[0]!.status === 'fulfilled') await assert.rejects(service.authenticate(results[0]!.value!.accessToken));
  });
  it('serializes a shared rate bucket across concurrent callers', async () => {
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => service.limit('concurrent', 'synthetic', 2)));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 2);
    assert.equal(results.filter(result => result.status === 'rejected').length, 3);
  });
  it('retries failed mail durably, uses concurrent leases and erases successful payloads', async () => {
    await service.register({ email: 'mail@example.test', name: 'Mail', password });
    const failed = new EmailWorker(repo, key, { send: async () => { throw new Error('secret-provider-error'); } });
    await failed.runOne();
    let job = (await rows(pool, 'SELECT * FROM email_jobs'))[0]!;
    assert.equal(job.status, 'pending'); assert.equal(job.attempts, 1); assert.equal(job.last_error, 'DELIVERY_FAILED');
    assert.equal(await failed.runOne(), false);
    await pool.execute('UPDATE email_jobs SET available_at=NOW(6)');
    const delivered: string[] = [];
    const transport: EmailTransport = { send: async id => { delivered.push(id); } };
    await Promise.all([new EmailWorker(repo, key, transport).runOne(), new EmailWorker(repo, key, transport).runOne()]);
    assert.equal(delivered.length, 1);
    job = (await rows(pool, 'SELECT * FROM email_jobs'))[0]!; assert.equal(job.status, 'sent'); assert.equal(job.payload, null); assert.equal(job.attempts, 2);
    assert.ok(!logs.includes('secret-provider-error'));
  });
  it('recovers expired worker leases and parks exhausted jobs without infinite retries', async () => {
    await service.register({ email: 'lease@example.test', name: 'Lease', password });
    await pool.execute("UPDATE email_jobs SET status='processing',lease_until=DATE_SUB(NOW(6),INTERVAL 1 SECOND),lease_id=?,attempts=1", [randomUUID()]);
    let count = 0;
    const worker = new EmailWorker(repo, key, { send: async () => { count++; } }); await worker.runOne(); assert.equal(count, 1);
    await pool.execute("UPDATE email_jobs SET status='processing',lease_until=DATE_SUB(NOW(6),INTERVAL 1 SECOND),attempts=5");
    await worker.runOne(); assert.equal(count, 1); assert.equal((await rows(pool, 'SELECT status FROM email_jobs'))[0]!.status, 'dead');
  });
  it('does not acknowledge a job after losing its lease; wrong encryption keys retry safely', async () => {
    await service.register({ email: 'stale@example.test', name: 'Stale', password });
    const worker = new EmailWorker(repo, key, { send: async id => { await pool.execute('UPDATE email_jobs SET lease_id=? WHERE id=?', [randomUUID(), id]); } });
    await worker.runOne(); assert.equal((await rows(pool, 'SELECT status FROM email_jobs'))[0]!.status, 'processing');
    await pool.execute("UPDATE email_jobs SET status='pending',available_at=NOW(6)");
    await new EmailWorker(repo, Buffer.alloc(32, 8), { send: async () => { throw new Error('must not run'); } }).runOne();
    assert.equal((await rows(pool, 'SELECT last_error FROM email_jobs'))[0]!.last_error, 'DELIVERY_FAILED');
  });
});
