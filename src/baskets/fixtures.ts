import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { DatabasePool } from '../db/database.js';
import { assertMySQL } from '../db/database.js';
import { rows } from '../auth/repository.js';
import { catalogueFixtureIds as ids } from '../catalogue/fixtures.js';
import { normalizeImage } from '../catalogue/images.js';
import { checkoutDefaults } from './checkout-schema.js';

export const basketFixtureIds = { sellerProduct:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',otherProduct:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  companyProduct:'ffffffff-ffff-4fff-8fff-ffffffffffff',ikeja:'12121212-1212-4212-8212-121212121212',pickup:'16161616-1616-4616-8616-161616161616' };
export async function seedBasketFixtures(pool:DatabasePool) {
  await assertMySQL(pool);
  if ((await rows(pool,'SELECT DATABASE() AS name'))[0]?.name !== 'legit_hair_b01_test') throw new Error('Disposable test schema required');
  for (const sql of checkoutDefaults) await pool.query(sql);
  await pool.execute('INSERT IGNORE INTO commission_versions(version,seller_bps,created_at) VALUES (1,1000,UTC_TIMESTAMP(6))');
  const image = await normalizeImage(await readFile(new URL('../../postman/fixtures/synthetic.png',import.meta.url)),'image/png');
  for (const [id,sellerId,creator,price,name] of [
    [basketFixtureIds.sellerProduct,ids.seller,ids.seller,2500000,'B05 Seller Wig'],
    [basketFixtureIds.otherProduct,ids.other,ids.other,1000000,'B05 Other Wig'],
    [basketFixtureIds.companyProduct,null,ids.admin,750000,'B05 Company Wig']
  ] as const) {
    await pool.execute(`INSERT INTO products(id,seller_id,created_by,creation_key,creation_hash,category_id,name,description,price_minor,brand,colour,size_metadata,stock,published)
      VALUES (?,?,?,? ,?, ?,?,'Synthetic B05 basket fixture',?,'Test','Black','Long',100,TRUE)`,
      [id,sellerId,creator,`b05-fixture-${id}`,'0'.repeat(64),ids.category,name,price]);
    await pool.execute(`INSERT INTO product_images(id,product_id,alt,mime,byte_size,width,height,content_hash,content) VALUES (?,?,'Synthetic',?,?,?,?,?,?)`,
      [randomUUID(),id,image.mime,image.byteSize,image.width,image.height,image.contentHash,image.data]);
  }
}
