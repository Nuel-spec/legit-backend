import { createHash } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { assertDatabase, type DatabasePool } from './database.js';

// B01 needs no business tables, workers or outbox. Introduce them with their first consumer.
export const migrationSql = 'CREATE TABLE IF NOT EXISTS foundation_metadata (id TINYINT UNSIGNED PRIMARY KEY, schema_version VARCHAR(32) NOT NULL) ENGINE=InnoDB';
export const migrationChecksum = createHash('sha256').update(migrationSql).digest('hex');
export async function migrate(pool: DatabasePool) {
  await assertDatabase(pool);
  const connection = await pool.getConnection();
  let locked = false;
  try {
    const [lock] = await connection.query<RowDataPacket[]>("SELECT GET_LOCK(CONCAT(DATABASE(), ':migrate'), 5) AS acquired");
    // mysql2 returns BIGINT results as strings when bigNumberStrings is enabled.
    const acquired = lock[0]?.acquired;
    if (acquired !== 1 && acquired !== '1') throw new Error('Migration lock unavailable');
    locked = true;
    await connection.query('CREATE TABLE IF NOT EXISTS schema_migrations (id VARCHAR(64) PRIMARY KEY, checksum CHAR(64) NOT NULL, applied_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB');
    const [rows] = await connection.execute<RowDataPacket[]>('SELECT checksum FROM schema_migrations WHERE id = ?', ['001_foundation']);
    if (rows.length) {
      if (rows[0]?.checksum !== migrationChecksum) throw new Error('Migration checksum mismatch');
      return;
    }
    // MySQL DDL commits implicitly. Idempotent CREATE permits recovery after DDL-before-record failure.
    await connection.query(migrationSql);
    await connection.execute('INSERT INTO schema_migrations (id, checksum) VALUES (?, ?)', ['001_foundation', migrationChecksum]);
  } finally {
    try { if (locked) await connection.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':migrate'))"); }
    finally { connection.release(); }
  }
}
export async function seedTest(pool: DatabasePool) {
  await migrate(pool);
  await pool.execute("INSERT INTO foundation_metadata (id, schema_version) VALUES (1, 'B01') ON DUPLICATE KEY UPDATE schema_version = 'B01'");
}
