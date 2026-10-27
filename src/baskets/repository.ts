import { timingSafeEqual } from 'node:crypto';
import { rows, type Connection } from '../auth/repository.js';
import { digest } from '../auth/crypto.js';
import { AuthError, type Principal } from '../auth/service.js';
import { SellerRepository } from '../sellers/repository.js';

export type BasketActor = { principal: Principal; guestToken?: never } | { principal?: never; guestToken: string };
export type BasketRecord = { id: string; user_id: string | null; guest_token_hash: string | null; version: number };

export class BasketRepository extends SellerRepository {
  async lockActor(db: Connection, actor: BasketActor) {
    if (actor.principal) await this.authorize(db, actor.principal, ['customer']);
  }

  async owned(db: Connection, actor: BasketActor, id: string, allowMerged = false): Promise<BasketRecord> {
    await this.lockActor(db, actor);
    const basket = (await rows(db, 'SELECT id,user_id,guest_token_hash,version FROM baskets WHERE id=? FOR UPDATE', [id]))[0];
    // A valid credential never reveals whether another owner's basket exists.
    if (!basket) throw new AuthError(404, 'NOT_FOUND');
    const matches = actor.principal ? basket.user_id === actor.principal.id
      : basket.user_id === null && typeof basket.guest_token_hash === 'string'
        && timingSafeEqual(Buffer.from(basket.guest_token_hash, 'hex'), Buffer.from(digest(actor.guestToken), 'hex'));
    if (!matches) throw new AuthError(404, 'NOT_FOUND');
    if (!allowMerged && (await rows(db, 'SELECT source_basket_id FROM basket_merges WHERE source_basket_id=? LOCK IN SHARE MODE', [id])).length)
      throw new AuthError(410, 'BASKET_MERGED');
    return basket as BasketRecord;
  }

  async items(db: Connection, basketId: string) {
    return rows(db, 'SELECT product_id AS productId,quantity,price_minor AS priceMinor FROM basket_items WHERE basket_id=? ORDER BY product_id', [basketId]);
  }

  async products(db: Connection, ids: string[], exclusive = false) {
    const products = new Map<string, Record<string, unknown>>();
    if (!ids.length) return products;
    const ordered = [...new Set(ids)].sort();
    const metadata = await rows(db, `SELECT id,seller_id,category_id FROM products WHERE id IN (${ordered.map(() => '?').join(',')}) ORDER BY id`, ordered);
    const sellers = new Map<string, boolean>(), categories = new Map<string, boolean>();
    // Shared locks serialize visibility/stock checks against suspension, category edits and catalogue writes.
    // Seller -> category -> product ordering is consistent for every basket/merge/quote operation.
    for (const id of [...new Set(metadata.map(p => p.seller_id as string).filter(Boolean))].sort()) {
      const seller = (await rows(db, 'SELECT status FROM sellers WHERE id=? LOCK IN SHARE MODE', [id]))[0];
      sellers.set(id, seller?.status === 'approved');
    }
    for (const id of [...new Set(metadata.map(p => p.category_id as string))].sort()) {
      const category = (await rows(db, 'SELECT active FROM categories WHERE id=? LOCK IN SHARE MODE', [id]))[0];
      categories.set(id, Boolean(category?.active));
    }
    for (const id of ordered) {
      const product = (await rows(db, `SELECT id,seller_id AS sellerId,category_id AS categoryId,name,price_minor AS priceMinor,stock,published,version
        FROM products WHERE id=? ${exclusive ? 'FOR UPDATE' : 'LOCK IN SHARE MODE'}`, [id]))[0];
      if (!product) continue;
      const prior = metadata.find(p => p.id === id);
      if (!prior || prior.category_id !== product.categoryId) throw new AuthError(409, 'CATALOGUE_CHANGED');
      products.set(id, { ...product, priceMinor:Number(product.priceMinor), stock:Number(product.stock), version:Number(product.version),
        visible: Boolean(product.published) && categories.get(product.categoryId) === true && (product.sellerId === null || sellers.get(product.sellerId) === true) });
    }
    return products;
  }

  async replay(db: Connection, basketId: string, key: string, fingerprint: string) {
    const prior = (await rows(db, 'SELECT request_hash,result_json FROM basket_operations WHERE basket_id=? AND operation_key=?', [basketId,key]))[0];
    if (!prior) return undefined;
    if (prior.request_hash !== fingerprint) throw new AuthError(409, 'IDEMPOTENCY_CONFLICT');
    return JSON.parse(prior.result_json) as Record<string, unknown>;
  }

  async remember(db: Connection, basketId: string, key: string, fingerprint: string, result: unknown) {
    await db.execute('INSERT INTO basket_operations(basket_id,operation_key,request_hash,result_json) VALUES (?,?,?,?)', [basketId,key,fingerprint,JSON.stringify(result)]);
  }

  async bump(db: Connection, basket: BasketRecord) {
    if (Number(basket.version) >= 4294967295) throw new AuthError(409, 'VERSION_EXHAUSTED');
    await db.execute('UPDATE baskets SET version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?', [basket.id]);
    basket.version = Number(basket.version) + 1;
  }
}
