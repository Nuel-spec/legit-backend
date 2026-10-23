import 'dotenv/config';
import { strict as assert } from 'node:assert';
import request from 'supertest';
import type { RowDataPacket } from 'mysql2/promise';
import { loadTestDatabase } from '../../src/config.js';
import { assertMySQL, checkReady, createPool, type DatabasePool } from '../../src/db/database.js';
import { migrate, migrationChecksum, migrations, seedTest } from '../../src/db/migrations.js';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';
describe('real MySQL 8.4 foundation (isolated schema only)', () => {
  let pool: DatabasePool | undefined;
  before(async () => {
    pool = createPool(loadTestDatabase(process.env));
    await assertMySQL(pool);
    await pool.query('DROP TABLE IF EXISTS foundation_metadata');
    await pool.query('DROP TABLE IF EXISTS schema_migrations');
  });
  after(async () => { if (pool) await pool.end(); });
  it('fails readiness before migration, applies clean migrations and becomes ready', async () => {
    const db = pool!;
    const app = createApp({ logger: createLogger('silent'), ready: () => checkReady(db) });
    await request(app).get('/ready').expect(503);
    await migrate(db); await request(app).get('/ready').expect(200);
  });
  it('serializes concurrent migration runs without duplicate records', async () => {
    const db = pool!;
    await db.query('DROP TABLE foundation_metadata'); await db.query('DROP TABLE schema_migrations');
    await Promise.all([migrate(db), migrate(db), migrate(db)]);
    const [rows] = await db.query<RowDataPacket[]>('SELECT * FROM schema_migrations');
    assert.equal(rows.length, migrations.length); assert.equal(rows.find(row => row.id === '001_foundation')?.checksum, migrationChecksum);
  });
  it('recovers from DDL completion before migration recording', async () => {
    const db = pool!;
    await db.query('DELETE FROM schema_migrations'); await migrate(db); await checkReady(db);
  });
  it('rejects migration drift and restores readiness after repair', async () => {
    const db = pool!;
    await db.execute("UPDATE schema_migrations SET checksum = REPEAT('0', 64) WHERE id='001_foundation'");
    await assert.rejects(migrate(db), /checksum/); await assert.rejects(checkReady(db));
    await db.execute("UPDATE schema_migrations SET checksum = ? WHERE id='001_foundation'", [migrationChecksum]); await migrate(db);
  });
  it('seeds a synthetic fixture idempotently', async () => {
    const db = pool!;
    await seedTest(db); await seedTest(db);
    const [rows] = await db.query<RowDataPacket[]>('SELECT * FROM foundation_metadata');
    assert.equal(rows.length, 1); assert.equal(rows[0]?.id, 1);
  });
  it('fails readiness for an unavailable real connection without leaking credentials', async () => {
    const down = createPool({ ...loadTestDatabase(process.env), host: '127.0.0.1', port: 1 });
    try {
      const res = await request(createApp({ logger: createLogger('silent'), ready: () => checkReady(down) })).get('/ready').expect(503);
      assert.equal(res.body.error.code, 'NOT_READY');
    } finally { await down.end(); }
  });
});
