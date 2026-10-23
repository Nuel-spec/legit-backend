import { randomUUID, createHmac } from 'node:crypto';
import { AuthRepository, rows, type Connection } from './repository.js';
import { digest, newToken, hashPassword, verifyPassword, seal } from './crypto.js';

export class AuthError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}
function fail(status = 401, code = 'UNAUTHENTICATED'): never { throw new AuthError(status, code); }
export type Principal = { id: string; email: string; name: string; role: string; verified: boolean; sessionId: string };
export class AuthService {
  constructor(readonly repository: AuthRepository, readonly emailKey: Buffer) {}
  async limit(scope: string, subject: string, maximum: number) {
    const bucket = createHmac('sha256', this.emailKey).update(`${scope}:${subject}`).digest('hex');
    const allowed = await this.repository.transaction(async db => {
      await db.execute(`INSERT INTO auth_rate_limits(bucket,hits,expires_at) VALUES (?,0,DATE_ADD(NOW(6),INTERVAL 15 MINUTE))
        ON DUPLICATE KEY UPDATE bucket=bucket`, [bucket]);
      const row = (await rows(db, 'SELECT hits, expires_at <= NOW(6) AS expired FROM auth_rate_limits WHERE bucket=? FOR UPDATE', [bucket]))[0]!;
      const expired = Number(row.expired) === 1;
      await db.execute('UPDATE auth_rate_limits SET hits=?, expires_at=IF(?=1,DATE_ADD(NOW(6),INTERVAL 15 MINUTE),expires_at) WHERE bucket=?', [expired ? 1 : Math.min(Number(row.hits) + 1, maximum + 1), Number(row.expired), bucket]);
      return expired || Number(row.hits) < maximum;
    });
    if (!allowed) fail(429, 'RATE_LIMITED');
  }
  private async issueAccountToken(db: Connection, userId: string, email: string, purpose: 'verify' | 'reset') {
    const token = newToken();
    await db.execute('UPDATE account_tokens SET used=TRUE WHERE user_id=? AND purpose=?', [userId, purpose]);
    await db.execute('INSERT INTO account_tokens(token_hash,user_id,purpose,expires_at) VALUES (?,?,?,DATE_ADD(NOW(6),INTERVAL ? MINUTE))', [digest(token), userId, purpose, purpose === 'verify' ? 1440 : 30]);
    await db.execute('INSERT INTO email_jobs(id,payload) VALUES (?,?)', [randomUUID(), seal({ to: email, purpose, token }, this.emailKey)]);
  }
  async register(input: { email: string; password: string; name: string }) {
    const passwordHash = await hashPassword(input.password);
    const id = randomUUID();
    try {
      await this.repository.transaction(async db => {
        await db.execute('INSERT INTO users(id,email,name,password_hash) VALUES (?,?,?,?)', [id, input.email, input.name, passwordHash]);
        await this.issueAccountToken(db, id, input.email, 'verify');
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') fail(409, 'EMAIL_EXISTS');
      throw error;
    }
    return { id, email: input.email, name: input.name, role: 'customer', verified: false };
  }
  async requestEmail(email: string, purpose: 'verify' | 'reset') {
    const user = (await rows(this.repository.pool, 'SELECT id FROM users WHERE email=?', [email]))[0];
    if (!user) return;
    await this.repository.transaction(async db => {
      const locked = await this.repository.lockUser(db, user.id);
      if (purpose === 'verify' && locked?.verified) return;
      await this.issueAccountToken(db, user.id, email, purpose);
    });
  }
  async consumeAccountToken(token: string, purpose: 'verify' | 'reset', password?: string) {
    const passwordHash = password ? await hashPassword(password) : undefined;
    const entry = (await rows(this.repository.pool, 'SELECT user_id FROM account_tokens WHERE token_hash=? AND purpose=?', [digest(token), purpose]))[0];
    if (!entry) fail(400, 'INVALID_TOKEN');
    await this.repository.transaction(async db => {
      await this.repository.lockUser(db, entry.user_id);
      const current = (await rows(db, 'SELECT used, expires_at > NOW(6) AS valid FROM account_tokens WHERE token_hash=? FOR UPDATE', [digest(token)]))[0]!;
      if (Number(current.used) === 1 || Number(current.valid) !== 1) fail(400, 'INVALID_TOKEN');
      await db.execute('UPDATE account_tokens SET used=TRUE WHERE token_hash=?', [digest(token)]);
      if (purpose === 'verify') await db.execute('UPDATE users SET verified=TRUE WHERE id=?', [entry.user_id]);
      else {
        await db.execute('UPDATE users SET password_hash=? WHERE id=?', [passwordHash, entry.user_id]);
        await db.execute('UPDATE auth_sessions SET revoked=TRUE WHERE user_id=?', [entry.user_id]);
        await db.execute('UPDATE account_tokens SET used=TRUE WHERE user_id=? AND purpose=\'reset\'', [entry.user_id]);
      }
    });
  }
  private async tokens(db: Connection, sessionId: string) {
    const accessToken = newToken(), refreshToken = newToken();
    await db.execute(`INSERT INTO session_tokens(token_hash,session_id,kind,expires_at) VALUES
      (?,?,'access',DATE_ADD(NOW(6),INTERVAL 15 MINUTE)), (?,?,'refresh',DATE_ADD(NOW(6),INTERVAL 30 DAY))`, [digest(accessToken), sessionId, digest(refreshToken), sessionId]);
    return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: 900 };
  }
  async login(email: string, password: string) {
    const user = (await rows(this.repository.pool, 'SELECT * FROM users WHERE email=?', [email]))[0];
    // Equal-cost missing-account path; never log password/hash/email.
    const valid = user ? await verifyPassword(password, user.password_hash) : (await hashPassword(password), false);
    if (!user || !valid) fail(401, 'INVALID_CREDENTIALS');
    return this.repository.transaction(async db => {
      const current = await this.repository.lockUser(db, user.id);
      if (!current || current.password_hash !== user.password_hash) fail(401, 'INVALID_CREDENTIALS');
      if (!current.verified) fail(403, 'EMAIL_UNVERIFIED');
      const id = randomUUID();
      await db.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 30 DAY))', [id, user.id]);
      return this.tokens(db, id);
    });
  }
  async authenticate(token: string): Promise<Principal> {
    const user = (await rows(this.repository.pool, `SELECT u.id,u.email,u.name,u.role,u.verified,s.id AS sessionId FROM session_tokens t
      JOIN auth_sessions s ON s.id=t.session_id JOIN users u ON u.id=s.user_id
      WHERE t.token_hash=? AND t.kind='access' AND t.used=FALSE AND t.expires_at>NOW(6)
      AND s.revoked=FALSE AND s.expires_at>NOW(6) AND u.verified=TRUE`, [digest(token)]))[0];
    if (!user) fail();
    return { id: user.id, email: user.email, name: user.name, role: user.role, verified: Boolean(user.verified), sessionId: user.sessionId };
  }
  async refresh(token: string) {
    const entry = (await rows(this.repository.pool, `SELECT t.session_id,s.user_id FROM session_tokens t JOIN auth_sessions s ON s.id=t.session_id
      WHERE t.token_hash=? AND t.kind='refresh'`, [digest(token)]))[0];
    if (!entry) fail();
    const result = await this.repository.transaction(async db => {
      await this.repository.lockUser(db, entry.user_id);
      const current = (await rows(db, `SELECT t.used,t.expires_at>NOW(6) AS valid,s.revoked,s.expires_at>NOW(6) AS session_valid
        FROM session_tokens t JOIN auth_sessions s ON s.id=t.session_id WHERE t.token_hash=? FOR UPDATE`, [digest(token)]))[0]!;
      if (Number(current.used) === 1) {
        await db.execute('UPDATE auth_sessions SET revoked=TRUE WHERE id=?', [entry.session_id]);
        return null; // Commit family revocation before reporting reuse.
      }
      if (Number(current.revoked) === 1 || Number(current.valid) !== 1 || Number(current.session_valid) !== 1) return null;
      await db.execute('UPDATE session_tokens SET used=TRUE WHERE session_id=? AND kind=\'access\'', [entry.session_id]);
      await db.execute('UPDATE session_tokens SET used=TRUE WHERE token_hash=?', [digest(token)]);
      return this.tokens(db, entry.session_id);
    });
    if (!result) fail();
    return result;
  }
  async logout(principal: Principal) {
    await this.repository.transaction(async db => {
      await this.repository.lockUser(db, principal.id);
      await db.execute('UPDATE auth_sessions SET revoked=TRUE WHERE id=? AND user_id=?', [principal.sessionId, principal.id]);
    });
  }
  async addresses(principal: Principal) {
    return rows(this.repository.pool, 'SELECT id,recipient,phone,line1,line2,city,state,country FROM addresses WHERE user_id=? ORDER BY id', [principal.id]);
  }
  async address(principal: Principal, id: string) {
    const address = (await rows(this.repository.pool, 'SELECT id,recipient,phone,line1,line2,city,state,country FROM addresses WHERE id=? AND user_id=?', [id, principal.id]))[0];
    if (!address) fail(404, 'NOT_FOUND');
    return address;
  }
  async saveAddress(principal: Principal, input: Record<string, string>, id?: string) {
    const addressId = id ?? randomUUID();
    await this.repository.transaction(async db => {
      const user = await this.repository.lockUser(db, principal.id);
      // Recheck authorisation inside write transaction (logout/reset/role-change races).
      const session = (await rows(db, 'SELECT revoked,expires_at>NOW(6) AS valid FROM auth_sessions WHERE id=?', [principal.sessionId]))[0];
      if (!session || Number(session.revoked) === 1 || Number(session.valid) !== 1) fail();
      if (user?.role !== 'customer') fail(403, 'FORBIDDEN');
      if (id && !(await rows(db, 'SELECT id FROM addresses WHERE id=? AND user_id=? FOR UPDATE', [id, principal.id])).length) fail(404, 'NOT_FOUND');
      const values = ['recipient', 'phone', 'line1', 'line2', 'city', 'state', 'country'].map(key => input[key]!);
      if (id) await db.execute('UPDATE addresses SET recipient=?,phone=?,line1=?,line2=?,city=?,state=?,country=? WHERE id=? AND user_id=?', [...values, id, principal.id]);
      else await db.execute('INSERT INTO addresses(recipient,phone,line1,line2,city,state,country,id,user_id) VALUES (?,?,?,?,?,?,?,?,?)', [...values, addressId, principal.id]);
    });
    return this.address(principal, addressId);
  }
  async deleteAddress(principal: Principal, id: string) {
    await this.repository.transaction(async db => {
      const user = await this.repository.lockUser(db, principal.id);
      const session = (await rows(db, 'SELECT revoked,expires_at>NOW(6) AS valid FROM auth_sessions WHERE id=?', [principal.sessionId]))[0];
      if (!session || Number(session.revoked) === 1 || Number(session.valid) !== 1) fail();
      if (user?.role !== 'customer') fail(403, 'FORBIDDEN');
      const exists = await rows(db, 'SELECT id FROM addresses WHERE id=? AND user_id=? FOR UPDATE', [id, principal.id]);
      if (!exists.length) fail(404, 'NOT_FOUND');
      await db.execute('DELETE FROM addresses WHERE id=? AND user_id=?', [id, principal.id]);
    });
  }
}
