import { strict as assert } from 'node:assert';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';
import express from 'express';
import { createErrorHandler } from '../../src/errors.js';
describe('operational API', () => {
  let logs = '';
  const logger = createLogger('info', { write: chunk => { logs += chunk; } });
  const app = createApp({ logger, ready: async () => {} });
  it('returns health independently of database availability', async () => {
    const unavailable = createApp({ logger, ready: async () => { throw new Error('synthetic-secret'); } });
    const res = await request(unavailable).get('/health').expect(200);
    assert.equal(res.body.data.status, 'ok'); assert.equal(res.body.meta.requestId, res.headers['x-request-id']);
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.equal(res.headers['cache-control'],'no-store');
  });
  it('returns ready with the envelope and caller request ID', async () => {
    const res = await request(app).get('/ready').set('x-request-id', 'test-ready').expect(200);
    assert.deepEqual(res.body, { data: { status: 'ready' }, meta: { requestId: 'test-ready' } });
    assert.equal(res.headers['cache-control'],'no-store');
  });
  it('returns safe 503 and recovers when the database returns', async () => {
    let up = false;
    const recovering = createApp({ logger, ready: async () => { if (!up) throw new Error('synthetic-secret'); } });
    const res = await request(recovering).get('/ready').expect(503);
    assert.equal(res.body.error.code, 'NOT_READY'); assert.ok(!JSON.stringify(res.body).includes('synthetic-secret'));
    up = true; await request(recovering).get('/ready').expect(200);
  });
  it('replaces unsafe request IDs and keeps concurrent requests distinct', async () => {
    const responses = await Promise.all(Array.from({ length: 8 }, () => request(app).get('/health').set('x-request-id', 'invalid id')));
    assert.equal(new Set(responses.map(res => res.body.meta.requestId)).size, 8);
  });
  it('handles unknown versioned routes without echoing URL secrets', async () => {
    const res = await request(app).get('/api/v1/missing?token=synthetic-secret').expect(404);
    assert.equal(res.body.error.code, 'NOT_FOUND'); assert.ok(!JSON.stringify(res.body).includes('synthetic-secret'));
  });
  it('sanitizes parser errors and body size failures', async () => {
    const res = await request(app).post('/api/v1/missing').set('Content-Type', 'application/json').send('{"password":"synthetic-secret"').expect(400);
    assert.equal(res.body.error.code, 'INVALID_JSON'); assert.ok(!JSON.stringify(res.body).includes('synthetic-secret'));
    const large = await request(app).post('/api/v1/missing').send({ password: 'synthetic-secret', payload: 'x'.repeat(40000) }).expect(413);
    assert.equal(large.body.error.code, 'BODY_TOO_LARGE'); assert.ok(!logs.includes('synthetic-secret'));
  });
  it('sanitizes unexpected async errors in both response and logs', async () => {
    const failing = express();
    failing.get('/failure', async (_req, res) => { res.locals.requestId = 'internal-test'; throw new Error('synthetic-secret'); });
    failing.use(createErrorHandler(logger));
    const res = await request(failing).get('/failure').expect(500);
    assert.deepEqual(res.body, { error: { code: 'INTERNAL_ERROR', message: 'Internal server error' }, meta: { requestId: 'internal-test' } });
    assert.ok(!logs.includes('synthetic-secret'));
  });
});
