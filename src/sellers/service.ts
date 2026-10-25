import { randomUUID } from 'node:crypto';
import { rows } from '../auth/repository.js';
import { AuthError, type Principal } from '../auth/service.js';
import { SellerRepository } from './repository.js';

export type SellerInput = { sellerType: 'individual' | 'business'; displayName: string; phone: string; businessName?: string };
export type SellerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type DecisionInput = { status: Exclude<SellerStatus, 'pending'>; expectedVersion: number;
  reasonCode: 'manual_review' | 'incomplete_profile' | 'policy_violation' | 'seller_request' };
const projection = `id,user_id AS userId,seller_type AS sellerType,display_name AS displayName,
  business_name AS businessName,phone,status,identity_status AS identityStatus,version`;

export class SellerService {
  constructor(readonly repository: SellerRepository) {}
  async apply(principal: Principal, input: SellerInput) {
    try {
      return await this.repository.transaction(async db => {
        await this.repository.authorize(db, principal, ['customer', 'seller']);
        const id = randomUUID();
        await db.execute(`INSERT INTO sellers(id,user_id,seller_type,display_name,business_name,phone)
          VALUES (?,?,?,?,?,?)`, [id, principal.id, input.sellerType, input.displayName, input.businessName ?? null, input.phone]);
        return (await rows(db, `SELECT ${projection} FROM sellers WHERE id=?`, [id]))[0]!;
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw new AuthError(409, 'SELLER_EXISTS');
      throw error;
    }
  }
  async mine(principal: Principal) {
    const seller = (await rows(this.repository.pool, `SELECT ${projection} FROM sellers WHERE user_id=?`, [principal.id]))[0];
    if (!seller) throw new AuthError(404, 'NOT_FOUND');
    return seller;
  }
  async capabilities(principal: Principal) {
    const seller = await this.mine(principal);
    return { sellerId: seller.id, canSell: seller.status === 'approved', status: seller.status,
      identityStatus: seller.identityStatus, identityVerified: false, verificationEnabled: false };
  }
  async list(principal: Principal, after = '') {
    return this.repository.transaction(async db => {
      await this.repository.authorize(db, principal, ['administrator']);
      const items = await rows(db, `SELECT ${projection} FROM sellers WHERE id>? ORDER BY id LIMIT 51`, [after]);
      const hasMore = items.length > 50;
      const page = items.slice(0, 50);
      return { items: page, nextCursor: hasMore ? page[49]!.id as string : null };
    });
  }
  async inspect(principal: Principal, id: string) {
    return this.repository.transaction(async db => {
      await this.repository.authorize(db, principal, ['administrator']);
      const seller = (await rows(db, `SELECT ${projection} FROM sellers WHERE id=?`, [id]))[0];
      if (!seller) throw new AuthError(404, 'NOT_FOUND');
      return seller;
    });
  }
  async decide(principal: Principal, id: string, input: DecisionInput) {
    return this.repository.transaction(async db => {
      await this.repository.authorize(db, principal, ['administrator']);
      const seller = (await rows(db, `SELECT ${projection} FROM sellers WHERE id=? FOR UPDATE`, [id]))[0];
      if (!seller) throw new AuthError(404, 'NOT_FOUND');
      if (seller.userId === principal.id) throw new AuthError(403, 'SELF_APPROVAL_FORBIDDEN');
      if (Number(seller.version) !== input.expectedVersion) throw new AuthError(409, 'STALE_SELLER_VERSION');
      const allowed: Record<SellerStatus, readonly string[]> = {
        pending: ['approved', 'rejected'], approved: ['suspended'], suspended: ['approved', 'rejected'], rejected: []
      };
      if (!allowed[seller.status as SellerStatus].includes(input.status)) throw new AuthError(409, 'INVALID_SELLER_TRANSITION');
      const version = Number(seller.version) + 1;
      await db.execute('UPDATE sellers SET status=?,version=?,updated_at=NOW(6) WHERE id=?', [input.status, version, id]);
      await db.execute(`INSERT INTO seller_decisions(id,seller_id,actor_id,from_status,to_status,reason_code,seller_version)
        VALUES (?,?,?,?,?,?,?)`, [randomUUID(), id, principal.id, seller.status, input.status, input.reasonCode, version]);
      return { ...seller, status: input.status, version };
    });
  }
  async audit(principal: Principal, id: string) {
    return this.repository.transaction(async db => {
      await this.repository.authorize(db, principal, ['administrator']);
      if (!(await rows(db, 'SELECT id FROM sellers WHERE id=?', [id])).length) throw new AuthError(404, 'NOT_FOUND');
      return rows(db, `SELECT id,actor_id AS actorId,from_status AS fromStatus,to_status AS toStatus,
        reason_code AS reasonCode,seller_version AS sellerVersion,created_at AS createdAt
        FROM seller_decisions WHERE seller_id=? ORDER BY seller_version`, [id]);
    });
  }
}
