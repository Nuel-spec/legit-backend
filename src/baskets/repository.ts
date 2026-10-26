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

  async owned(db: Connection, actor: BasketActor, id: string): Promise<BasketRecord> {
    await this.lockActor(db, actor);
    const basket = (await rows(db, 'SELECT id,user_id,guest_token_hash,version FROM baskets WHERE id=? FOR UPDATE', [id]))[0];
    // A valid credential never reveals whether another owner's basket exists.
    if (!basket) throw new AuthError(404, 'NOT_FOUND');
    const matches = actor.principal ? basket.user_id === actor.principal.id
      : basket.user_id === null && typeof basket.guest_token_hash === 'string'
        && timingSafeEqual(Buffer.from(basket.guest_token_hash, 'hex'), Buffer.from(digest(actor.guestToken), 'hex'));
    if (!matches) throw new AuthError(404, 'NOT_FOUND');
    return basket as BasketRecord;
  }
}
