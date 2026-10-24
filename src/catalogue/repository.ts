import { rows, type Connection } from '../auth/repository.js';
import { AuthError, type Principal } from '../auth/service.js';
import { SellerRepository } from '../sellers/repository.js';
export const productProjection = `p.id,p.seller_id AS sellerId,p.category_id AS categoryId,p.name,p.description,
  p.price_minor AS priceMinor,p.brand,p.colour,p.size_metadata AS sizeMetadata,p.stock,
  p.low_stock_threshold AS lowStockThreshold,p.published,p.paid_units_sold AS paidUnitsSold,p.version,p.created_at AS createdAt`;
export const visible = `p.published=TRUE AND c.active=TRUE AND (p.seller_id IS NULL OR s.status='approved')`;
export const joins = 'FROM products p JOIN categories c ON c.id=p.category_id LEFT JOIN sellers s ON s.id=p.seller_id';
export class CatalogueRepository extends SellerRepository {
  async access(db: Connection, principal: Principal, admin: boolean) {
    if (admin) { await this.authorize(db, principal, ['administrator']); return null; }
    return this.requireApproved(db, principal);
  }
  async lockedProduct(db: Connection, principal: Principal, id: string, admin: boolean) {
    // Seller lock always precedes product lock, serializing suspension and all seller mutations.
    const sellerId = await this.access(db, principal, admin);
    const product = (await rows(db, `SELECT ${productProjection} FROM products p WHERE p.id=? FOR UPDATE`, [id]))[0];
    if (!product || (!admin && product.sellerId !== sellerId)) throw new AuthError(404, 'NOT_FOUND');
    return product;
  }
  async audit(db: Connection, actor: string, action: string, version: number, productId: string | null, categoryId: string | null = null) {
    await db.execute(`INSERT INTO catalogue_audit(id,actor_id,action_code,resource_version,product_id,category_id)
      VALUES (UUID(),?,?,?,?,?)`, [actor, action, version, productId, categoryId]);
  }
}
export function checkVersion(actual: unknown, expected: number) {
  if (Number(actual) !== expected) throw new AuthError(409, 'STALE_PRODUCT_VERSION');
  if (expected >= 4294967295) throw new AuthError(409, 'VERSION_EXHAUSTED');
}
export function serializeProduct(row: Record<string, unknown>): Record<string, unknown> & { priceMinor: number; paidUnitsSold: number; published: boolean } {
  return { ...row, currency:'NGN',ownerType:row.sellerId?'seller':'company', priceMinor: Number(row.priceMinor), paidUnitsSold: Number(row.paidUnitsSold), published: Boolean(row.published) };
}
