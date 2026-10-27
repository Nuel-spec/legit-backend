import { randomUUID } from 'node:crypto';
import { digest, newToken } from '../auth/crypto.js';
import { rows, type Connection } from '../auth/repository.js';
import { BasketRepository, type BasketActor, type BasketRecord } from './repository.js';
import { AuthError, type Principal } from '../auth/service.js';
import type { ItemInput, MergeInput } from './validation.js';
import { subtotalMinor } from './money.js';

export function serialize(basket: BasketRecord) {
  return { id: basket.id, ownerType: basket.user_id ? 'customer' : 'guest', version: basket.version, currency: 'NGN' };
}

export function basketVersion(basket: BasketRecord, expected: number) {
  if (Number(basket.version) !== expected) throw new AuthError(409, 'STALE_BASKET_VERSION');
}

export function operationHash(actor: BasketActor, action: string, input: unknown) {
  return digest(JSON.stringify({ actor:actor.principal?.id ?? digest(actor.guestToken!), action, input }));
}

export function assertAvailable(product: Record<string, unknown> | undefined, quantity: number, priceMinor: number) {
  if (!product?.visible || Number(product.stock) < quantity) throw new AuthError(409, 'PRODUCT_UNAVAILABLE');
  if (Number(product.priceMinor) !== priceMinor) throw new AuthError(409, 'PRICE_CHANGED');
}

export class BasketService {
  constructor(readonly repository: BasketRepository) {}

  async create(principal?: Principal) {
    return this.repository.transaction(async db => {
      if (principal) {
        // User lock serializes concurrent first-basket requests; UNIQUE(user_id) is a second guard.
        await this.repository.lockActor(db, { principal });
        const existing = (await rows(db, 'SELECT id,user_id,guest_token_hash,version FROM baskets WHERE user_id=? FOR UPDATE', [principal.id]))[0];
        if (existing) return { basket: serialize(existing as BasketRecord), created: false };
      }
      const id = randomUUID(), guestToken = principal ? undefined : newToken();
      await db.execute('INSERT INTO baskets(id,user_id,guest_token_hash) VALUES (?,?,?)', [id, principal?.id ?? null, guestToken ? digest(guestToken) : null]);
      return { basket: { id, ownerType: principal ? 'customer' : 'guest', version: 1, currency: 'NGN', ...(guestToken ? { guestToken } : {}) }, created: true };
    });
  }

  async detail(actor: BasketActor, id: string) {
    return this.repository.transaction(async db => this.snapshot(db, await this.repository.owned(db, actor, id)));
  }

  async snapshot(db: Connection, basket: BasketRecord) {
    const stored = await this.repository.items(db, basket.id);
    const products = await this.repository.products(db, stored.map(p => p.productId));
    const items = stored.map(p => {
      const product = products.get(p.productId), visible = product?.visible === true;
      const quantity = Number(p.quantity), currentPriceMinor = visible ? Number(product.priceMinor) : null;
      return { productId:p.productId as string, quantity, acknowledgedPriceMinor:Number(p.priceMinor),
        currentPriceMinor, name:visible ? product.name : null, available:visible && Number(product.stock) >= quantity,
        priceChanged:visible && currentPriceMinor !== Number(p.priceMinor) };
    });
    const available = items.every(i => i.available);
    return { ...serialize(basket), items, itemsSubtotalMinor:available ? subtotalMinor(items.map(i => ({ quantity:i.quantity,priceMinor:i.currentPriceMinor! }))) : null,
      canQuote:items.length > 0 && available && items.every(i => !i.priceChanged) };
  }

  async setItem(actor: BasketActor, input: ItemInput, key: string) {
    return this.repository.transaction(async db => {
      const basket = await this.repository.owned(db, actor, input.basketId), fingerprint = operationHash(actor,'set-item',input);
      const replay = await this.repository.replay(db,basket.id,key,fingerprint); if (replay) return replay;
      basketVersion(basket,input.expectedVersion);
      const items = await this.repository.items(db,basket.id);
      if (!items.some(i => i.productId === input.productId) && items.length >= 50) throw new AuthError(409,'BASKET_LIMIT_EXCEEDED');
      const product = (await this.repository.products(db,[input.productId])).get(input.productId);
      assertAvailable(product,input.quantity,input.expectedPriceMinor);
      await db.execute(`INSERT INTO basket_items(basket_id,product_id,quantity,price_minor) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE quantity=VALUES(quantity),price_minor=VALUES(price_minor)`, [basket.id,input.productId,input.quantity,Number(product!.priceMinor)]);
      await this.repository.bump(db,basket);
      const result = { ...serialize(basket),productId:input.productId,quantity:input.quantity,unitPriceMinor:Number(product!.priceMinor) };
      await this.repository.remember(db,basket.id,key,fingerprint,result); return result;
    });
  }

  async removeItem(actor: BasketActor, basketId: string, productId: string, expectedVersion: number, key: string) {
    return this.repository.transaction(async db => {
      const basket = await this.repository.owned(db,actor,basketId), fingerprint = operationHash(actor,'remove-item',{productId,expectedVersion});
      const replay = await this.repository.replay(db,basket.id,key,fingerprint); if (replay) return replay;
      basketVersion(basket,expectedVersion);
      if (!(await this.repository.items(db,basket.id)).some(p => p.productId === productId)) throw new AuthError(404,'ITEM_NOT_FOUND');
      await db.execute('DELETE FROM basket_items WHERE basket_id=? AND product_id=?',[basket.id,productId]);
      await this.repository.bump(db,basket);
      const result = { ...serialize(basket),removedProductId:productId };
      await this.repository.remember(db,basket.id,key,fingerprint,result); return result;
    });
  }

  async merge(principal: Principal, input: MergeInput, key: string) {
    return this.repository.transaction(async db => {
      await this.repository.lockActor(db,{principal});
      if (input.basketId === input.guestBasketId) throw new AuthError(400,'INVALID_INPUT');
      const locked = new Map<string,BasketRecord>();
      for (const id of [input.basketId,input.guestBasketId].sort()) locked.set(id,await this.repository.owned(db,
        id === input.basketId ? {principal} : {guestToken:input.guestToken},id,true));
      const basket = locked.get(input.basketId)!, guest = locked.get(input.guestBasketId)!;
      const fingerprint = operationHash({principal},'merge',{...input,guestToken:digest(input.guestToken)});
      const replay = await this.repository.replay(db,basket.id,key,fingerprint); if (replay) return replay;
      if ((await rows(db,'SELECT source_basket_id FROM basket_merges WHERE source_basket_id=? LOCK IN SHARE MODE',[guest.id])).length) throw new AuthError(410,'BASKET_MERGED');
      basketVersion(basket,input.expectedVersion); basketVersion(guest,input.expectedGuestVersion);
      const target = await this.repository.items(db,basket.id), source = await this.repository.items(db,guest.id);
      const combined = new Map(target.map(p => [p.productId,{quantity:Number(p.quantity),priceMinor:Number(p.priceMinor)}]));
      for (const p of source) {
        const prior = combined.get(p.productId);
        if (prior && prior.priceMinor !== Number(p.priceMinor)) throw new AuthError(409,'PRICE_CHANGED');
        combined.set(p.productId,{quantity:(prior?.quantity ?? 0)+Number(p.quantity),priceMinor:Number(p.priceMinor)});
      }
      if (combined.size > 50 || [...combined.values()].some(i => i.quantity > 99)) throw new AuthError(409,'BASKET_LIMIT_EXCEEDED');
      const products = await this.repository.products(db,[...combined.keys()]);
      for (const [id,item] of [...combined].sort(([a],[b]) => a < b ? -1 : 1)) {
        assertAvailable(products.get(id),item.quantity,item.priceMinor);
        await db.execute(`INSERT INTO basket_items(basket_id,product_id,quantity,price_minor) VALUES (?,?,?,?)
          ON DUPLICATE KEY UPDATE quantity=VALUES(quantity),price_minor=VALUES(price_minor)`,[basket.id,id,item.quantity,item.priceMinor]);
      }
      await db.execute('DELETE FROM basket_items WHERE basket_id=?',[guest.id]);
      await this.repository.bump(db,basket); await this.repository.bump(db,guest);
      await db.execute('INSERT INTO basket_merges(source_basket_id,target_basket_id) VALUES (?,?)',[guest.id,basket.id]);
      const result = { ...serialize(basket),mergedGuestBasketId:guest.id,itemCount:combined.size };
      await this.repository.remember(db,basket.id,key,fingerprint,result); return result;
    });
  }
}
