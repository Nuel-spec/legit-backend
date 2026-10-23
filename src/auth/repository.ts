import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { DatabasePool } from '../db/database.js';

export type Connection = PoolConnection;
export async function rows(db: Pick<DatabasePool, 'execute'> | Connection, sql: string, values: (string | number | boolean | null | Date)[] = []) {
  const [result] = await db.execute<RowDataPacket[]>(sql, values);
  return result;
}
export class AuthRepository {
  constructor(readonly pool: DatabasePool) {}
  async transaction<T>(work: (db: Connection) => Promise<T>): Promise<T> {
    const db = await this.pool.getConnection();
    try { await db.beginTransaction(); const result = await work(db); await db.commit(); return result; }
    catch (error) { await db.rollback(); throw error; }
    finally { db.release(); }
  }
  async lockUser(db: Connection, id: string) {
    return (await rows(db, 'SELECT * FROM users WHERE id = ? FOR UPDATE', [id]))[0];
  }
}
