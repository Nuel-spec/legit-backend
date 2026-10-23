import type { DatabasePool } from '../db/database.js';
import { assertMySQL } from '../db/database.js';
import { rows } from './repository.js';
import { digest, hashPassword } from './crypto.js';

// Public, synthetic credentials and tokens; this function is guarded to the disposable MySQL schema.
export const fixturePassword = 'Synthetic password 123!';
export const fixtureIds = { customer: '11111111-1111-4111-8111-111111111111', other: '22222222-2222-4222-8222-222222222222',
  support: '33333333-3333-4333-8333-333333333333', verify: '44444444-4444-4444-8444-444444444444', address: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
export async function seedAuthFixtures(pool: DatabasePool) {
  await assertMySQL(pool);
  if ((await rows(pool, 'SELECT DATABASE() AS name'))[0]?.name !== 'legit_hair_b01_test') throw new Error('Disposable test schema required');
  const passwordHash = await hashPassword(fixturePassword);
  for (const [name, id] of Object.entries(fixtureIds).filter(([name]) => name !== 'address')) {
    await pool.execute(`INSERT INTO users(id,email,name,password_hash,role,verified) VALUES (?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role=VALUES(role),verified=VALUES(verified)`,
    [id, `b02.${name}@example.test`, `Synthetic ${name}`, passwordHash, name === 'support' ? 'support' : 'customer', name !== 'verify']);
  }
  await pool.execute(`INSERT INTO addresses(id,user_id,recipient,phone,line1,line2,city,state,country)
    VALUES (?,?,'Other Customer','+2348000000000','1 Synthetic Street','','Ikeja','Lagos','NG') ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)`, [fixtureIds.address, fixtureIds.other]);
  for (const [token, purpose, userId, expired] of [
    ['v'.repeat(43), 'verify', fixtureIds.verify, false], ['e'.repeat(43), 'verify', fixtureIds.verify, true],
    ['r'.repeat(43), 'reset', fixtureIds.customer, false], ['x'.repeat(43), 'reset', fixtureIds.customer, true]
  ] as const) {
    await pool.execute(`INSERT INTO account_tokens(token_hash,user_id,purpose,expires_at,used) VALUES (?,?,?,DATE_ADD(NOW(6),INTERVAL ? MINUTE),FALSE)
      ON DUPLICATE KEY UPDATE expires_at=VALUES(expires_at),used=FALSE`, [digest(token), userId, purpose, expired ? -1 : 60]);
  }
  await pool.execute('DELETE FROM auth_rate_limits');
}
