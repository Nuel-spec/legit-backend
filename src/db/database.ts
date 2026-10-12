import mysql, { type RowDataPacket } from 'mysql2/promise';
import type { DatabaseConfig } from '../config.js';
export function createPool(config: DatabaseConfig) {
  return mysql.createPool({ ...config, connectionLimit: 5, waitForConnections: false, connectTimeout: 2000,
    multipleStatements: false, supportBigNumbers: true, bigNumberStrings: true });
}
export type DatabasePool = ReturnType<typeof createPool>;
export async function assertMySQL(pool: DatabasePool) {
  const [rows] = await pool.query<RowDataPacket[]>({ sql: 'SELECT VERSION() AS version', timeout: 2000 });
  const version = String(rows[0]?.version);
  if (!/^8\.4\./.test(version) || /mariadb/i.test(version)) throw new Error('MySQL 8.4 required');
}
export async function checkReady(pool: DatabasePool) {
  await assertMySQL(pool);
  const [rows] = await pool.query<RowDataPacket[]>({ sql: 'SELECT id, checksum FROM schema_migrations WHERE id = ?', values: ['001_foundation'], timeout: 2000 });
  const { migrationChecksum } = await import('./migrations.js');
  if (rows[0]?.checksum !== migrationChecksum) throw new Error('Migration required');
}
