import { AuthRepository, rows, type Connection } from '../auth/repository.js';
import { AuthError, type Principal } from '../auth/service.js';

export class SellerRepository extends AuthRepository {
  // Later seller writes must call this inside their short transaction and keep the seller lock until commit.
  async requireApproved(db: Connection, principal: Principal) {
    await this.authorize(db, principal, ['customer', 'seller']);
    const seller = (await rows(db, 'SELECT id,status FROM sellers WHERE user_id=? FOR UPDATE', [principal.id]))[0];
    if (!seller || seller.status !== 'approved') throw new AuthError(403, 'SELLER_NOT_APPROVED');
    return seller.id as string;
  }
  async authorize(db: Connection, principal: Principal, roles: string[]) {
    const user = await this.lockUser(db, principal.id);
    const session = (await rows(db, `SELECT id FROM auth_sessions WHERE id=? AND user_id=?
      AND revoked=FALSE AND expires_at>NOW(6)`, [principal.sessionId, principal.id]))[0];
    if (!user || !session || !user.verified) throw new AuthError(401, 'UNAUTHENTICATED');
    if (!roles.includes(user.role)) throw new AuthError(403, 'FORBIDDEN');
  }
}
