import type { DatabasePool } from '../db/database.js';
import { assertMySQL } from '../db/database.js';
import { rows } from '../auth/repository.js';
import { hashPassword } from '../auth/crypto.js';
import { fixturePassword } from '../auth/fixtures.js';
import { clearUserProducts } from '../catalogue/fixtures.js';

export const sellerFixtureIds = { individual: '55555555-5555-4555-8555-555555555555',
  business: '66666666-6666-4666-8666-666666666666', admin: '77777777-7777-4777-8777-777777777777' };
export async function seedSellerFixtures(pool: DatabasePool) {
  await assertMySQL(pool);
  if ((await rows(pool, 'SELECT DATABASE() AS name'))[0]?.name !== 'legit_hair_b01_test') throw new Error('Disposable test schema required');
  const ids = Object.values(sellerFixtureIds);
  // Only these synthetic applicants are reset; never delete retained application data elsewhere.
  for (const id of ids) {
    await clearUserProducts(pool,id);
    await pool.execute('DELETE FROM seller_decisions WHERE seller_id IN (SELECT id FROM sellers WHERE user_id=?)', [id]);
    await pool.execute('DELETE FROM sellers WHERE user_id=?', [id]);
  }
  const hash = await hashPassword(fixturePassword);
  for (const [name, id] of Object.entries(sellerFixtureIds)) {
    await pool.execute(`INSERT INTO users(id,email,name,password_hash,role,verified) VALUES (?,?,?,?,?,TRUE)
      ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role=VALUES(role),verified=TRUE`,
    [id, `b03.${name}@example.test`, `Synthetic ${name}`, hash, name === 'admin' ? 'administrator' : 'customer']);
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE user_id=?', [id]);
  }
}
