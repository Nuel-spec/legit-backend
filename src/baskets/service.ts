import { randomUUID } from 'node:crypto';
import { digest, newToken } from '../auth/crypto.js';
import { rows } from '../auth/repository.js';
import { BasketRepository, type BasketActor, type BasketRecord } from './repository.js';
import type { Principal } from '../auth/service.js';

function serialize(basket: BasketRecord) {
  return { id: basket.id, ownerType: basket.user_id ? 'customer' : 'guest', version: basket.version, currency: 'NGN' };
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
    return this.repository.transaction(async db => serialize(await this.repository.owned(db, actor, id)));
  }
}
