import mysql, { type RowDataPacket } from 'mysql2/promise';
import {readFileSync} from 'node:fs';
import type { DatabaseConfig } from '../config.js';
const engines = new WeakMap<DatabasePool, DatabaseConfig['engine']>();
export function createPool(config: DatabaseConfig) {
  const { engine = 'mysql', tlsCaPath, ...connection } = config;
  // Bound queued requests while absorbing the documented 50-reader/10-checkout pilot burst.
  const pool = mysql.createPool({ ...connection, connectionLimit: 5, waitForConnections: true, queueLimit: 100, connectTimeout: 2000,
    multipleStatements: false, supportBigNumbers: true, bigNumberStrings: true,
    ...(tlsCaPath?{ssl:{ca:readFileSync(tlsCaPath),rejectUnauthorized:true,verifyIdentity:true}}:{}) });
  engines.set(pool, engine);
  return pool;
}
export type DatabasePool = ReturnType<typeof createPool>;
export async function assertMySQL(pool: DatabasePool) {
  const [rows] = await pool.query<RowDataPacket[]>({ sql: 'SELECT VERSION() AS version', timeout: 2000 });
  const version = String(rows[0]?.version);
  assertDatabaseVersion(version, 'mysql');
}
export function assertDatabaseVersion(version: string, engine: DatabaseConfig['engine']) {
  const supported = engine === 'mysql' ? /^8\.4\.\d+(?:[-+.]|$)/.test(version) && !/mariadb/i.test(version)
    : /^10\.4\.\d+.*MariaDB/i.test(version);
  if (!supported) throw new Error('Unsupported database engine or version');
}
export async function assertDatabase(pool: DatabasePool) {
  const [rows] = await pool.query<RowDataPacket[]>({ sql: 'SELECT VERSION() AS version', timeout: 2000 });
  assertDatabaseVersion(String(rows[0]?.version), engines.get(pool) ?? 'mysql');
}
export async function checkReady(pool: DatabasePool) {
  await assertDatabase(pool);
  const [rows] = await pool.query<RowDataPacket[]>({ sql: 'SELECT id, checksum FROM schema_migrations', timeout: 2000 });
  const { migrations } = await import('./migrations.js');
  for (const migration of migrations) if (!rows.some(row => row.id === migration.id && row.checksum === migration.checksum)) throw new Error('Migration required');
}
