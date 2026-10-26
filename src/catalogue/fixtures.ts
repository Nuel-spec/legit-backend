import type { DatabasePool } from '../db/database.js';
import { assertMySQL } from '../db/database.js';
import { hashPassword } from '../auth/crypto.js';
import { rows } from '../auth/repository.js';
export const catalogueFixtureIds = { seller:'88888888-8888-4888-8888-888888888888', other:'99999999-9999-4999-8999-999999999999',
  admin:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', category:'cccccccc-cccc-4ccc-8ccc-cccccccccccc' };
export async function clearUserProducts(pool:DatabasePool,userId:string) {
  for(const table of ['stock_adjustments','product_images','catalogue_audit'])
    await pool.execute(`DELETE FROM ${table} WHERE product_id IN (SELECT id FROM products WHERE created_by=?)`,[userId]);
  await pool.execute('DELETE FROM products WHERE created_by=?',[userId]);
}
export async function seedCatalogueFixtures(pool:DatabasePool) {
  await assertMySQL(pool);
  if((await rows(pool,'SELECT DATABASE() AS name'))[0]?.name!=='legit_hair_b01_test') throw new Error('Disposable test schema required');
  const password=await hashPassword('Synthetic password 123!');
  for(const name of ['seller','other','admin'] as const) {
    const id=catalogueFixtureIds[name]; await clearUserProducts(pool,id);
    await pool.execute(`INSERT INTO users(id,email,name,password_hash,role,verified) VALUES (?,?,?,?,?,TRUE)
      ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role=VALUES(role),verified=TRUE`,
      [id,`b04.${name}@example.test`,`Synthetic ${name}`,password,name==='admin'?'administrator':'customer']);
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE user_id=?',[id]);
    if(name!=='admin') await pool.execute(`INSERT INTO sellers(id,user_id,seller_type,display_name,phone,status)
      VALUES (?,?,'individual','Synthetic Hair','+2348000000000','approved') ON DUPLICATE KEY UPDATE status='approved'`,[id,id]);
  }
  await pool.execute(`INSERT INTO categories(id,name,slug) VALUES (?,'Synthetic Wigs','synthetic-wigs')
    ON DUPLICATE KEY UPDATE name=VALUES(name),active=TRUE`,[catalogueFixtureIds.category]);
}
