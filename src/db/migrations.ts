import { createHash } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { assertDatabase, type DatabasePool } from './database.js';
import { authTables } from '../auth/schema.js';
import { seedAuthFixtures } from '../auth/fixtures.js';
import { sellerTables } from '../sellers/schema.js';
import { seedSellerFixtures } from '../sellers/fixtures.js';
import { catalogueTables } from '../catalogue/schema.js';
import { seedCatalogueFixtures } from '../catalogue/fixtures.js';
import { basketTables } from '../baskets/schema.js';
import { checkoutTables } from '../baskets/checkout-schema.js';
import { basketCleanup } from '../baskets/schema.js';
import { seedBasketFixtures } from '../baskets/fixtures.js';
import { orderTables } from '../orders/schema.js';
import { paymentTables,paymentObservationTables } from '../payments/schema.js';
import {fulfilmentTables} from '../fulfilment/schema.js';
import {supportTables} from '../support/schema.js';
import {merchandisingTables} from '../merchandising/schema.js';
import {earningsTables} from '../earnings/schema.js';

// Applied B01 SQL and checksum remain immutable.
export const migrationSql = 'CREATE TABLE IF NOT EXISTS foundation_metadata (id TINYINT UNSIGNED PRIMARY KEY, schema_version VARCHAR(32) NOT NULL) ENGINE=InnoDB';
export const migrationChecksum = createHash('sha256').update(migrationSql).digest('hex');
export const authMigrationChecksum = createHash('sha256').update(authTables.join('\n')).digest('hex');
export const migrations = [
  { id: '001_foundation', checksum: migrationChecksum, statements: [migrationSql] },
  { id: '002_authentication', checksum: authMigrationChecksum, statements: authTables },
  { id: '003_sellers', checksum: createHash('sha256').update(sellerTables.join('\n')).digest('hex'), statements: sellerTables },
  { id: '004_catalogue', checksum: createHash('sha256').update(catalogueTables.join('\n')).digest('hex'), statements: catalogueTables },
  { id: '005_baskets', checksum: createHash('sha256').update(basketTables.join('\n')).digest('hex'), statements: basketTables },
  { id: '006_basket_checkout', checksum: createHash('sha256').update(checkoutTables.join('\n')).digest('hex'), statements: checkoutTables },
  { id: '007_orders_reservations', checksum: createHash('sha256').update(orderTables.join('\n')).digest('hex'), statements: orderTables },
  { id: '008_payments_receipts', checksum: createHash('sha256').update(paymentTables.join('\n')).digest('hex'), statements: paymentTables },
  { id: '009_payment_observations', checksum: createHash('sha256').update(paymentObservationTables.join('\n')).digest('hex'), statements: paymentObservationTables },
  { id: '010_fulfilment_refunds', checksum: createHash('sha256').update(fulfilmentTables.join('\n')).digest('hex'), statements: fulfilmentTables },
  { id: '011_earnings_payouts', checksum: createHash('sha256').update(earningsTables.join('\n')).digest('hex'), statements: earningsTables },
  { id: '012_reviews_merchandising', checksum: createHash('sha256').update(merchandisingTables.join('\n')).digest('hex'), statements: merchandisingTables },
  { id: '013_support_notifications', checksum: createHash('sha256').update(supportTables.join('\n')).digest('hex'), statements: supportTables }
];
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
    for (const migration of migrations) {
      const [rows] = await connection.execute<RowDataPacket[]>('SELECT checksum FROM schema_migrations WHERE id = ?', [migration.id]);
      if (rows.length) {
        if (rows[0]?.checksum !== migration.checksum) throw new Error('Migration checksum mismatch');
        continue;
      }
      // Each DDL commits implicitly. Idempotent CREATE permits recovery after partial application.
      for (const sql of migration.statements) await connection.query(sql);
      await connection.execute('INSERT INTO schema_migrations (id, checksum) VALUES (?, ?)', [migration.id, migration.checksum]);
    }
  } finally {
    try { if (locked) await connection.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':migrate'))"); }
    finally { connection.release(); }
  }
}
export async function seedTest(pool: DatabasePool) {
  // Verify schema before any DDL; no production/development fixture seeding.
  const [schema] = await pool.query<RowDataPacket[]>('SELECT DATABASE() AS name');
  if (schema[0]?.name !== 'legit_hair_b01_test') throw new Error('Disposable test schema required');
  await migrate(pool);
  // Disposable fixture reset must precede catalogue/user cleanup because of basket/quote foreign keys.
  for (const table of basketCleanup) await pool.query(`DELETE FROM ${table}`);
  await pool.execute("INSERT INTO foundation_metadata (id, schema_version) VALUES (1, 'B01') ON DUPLICATE KEY UPDATE schema_version = 'B01'");
  await seedAuthFixtures(pool);
  await seedSellerFixtures(pool);
  await seedCatalogueFixtures(pool);
  await seedBasketFixtures(pool);
}
