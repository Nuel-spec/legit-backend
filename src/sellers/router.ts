import { Router } from 'express';
import { z } from 'zod';
import { AuthError, type AuthService, type Principal } from '../auth/service.js';
import { SellerService } from './service.js';

const common = { displayName: z.string().trim().min(1).max(100), phone: z.string().regex(/^\+?[0-9 ()-]{7,24}$/) };
export const sellerInputSchema = z.discriminatedUnion('sellerType', [
  z.object({ ...common, sellerType: z.literal('individual') }).strict(),
  z.object({ ...common, sellerType: z.literal('business'), businessName: z.string().trim().min(1).max(150) }).strict()
]);
export const decisionSchema = z.object({ status: z.enum(['approved', 'rejected', 'suspended']),
  expectedVersion: z.number().int().min(1).max(4294967294),
  reasonCode: z.enum(['manual_review', 'incomplete_profile', 'policy_violation', 'seller_request']) }).strict();

export function sellerRouter(auth: AuthService, service: SellerService) {
  const router = Router();
  router.use(['/sellers', '/admin/sellers'], async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization') ?? '');
    if (!match) throw new AuthError(401, 'UNAUTHENTICATED');
    res.locals.principal = await auth.authenticate(match[1]!);
    next();
  });
  const principal = (res: { locals: Record<string, unknown> }) => res.locals.principal as Principal;
  router.post('/sellers', async (req, res) => {
    await auth.limit('seller-application', principal(res).id, 15);
    res.status(201).json({ data: await service.apply(principal(res), sellerInputSchema.parse(req.body)), meta: { requestId: res.locals.requestId } });
  });
  router.get('/sellers/me', async (_req, res) => res.json({ data: await service.mine(principal(res)), meta: { requestId: res.locals.requestId } }));
  router.get('/sellers/me/capabilities', async (_req, res) => res.json({ data: await service.capabilities(principal(res)), meta: { requestId: res.locals.requestId } }));
  router.post('/sellers/me/verification', (_req, _res) => { throw new AuthError(503, 'IDENTITY_VERIFICATION_DEFERRED'); });
  router.get('/admin/sellers', async (req, res) => {
    const query = z.object({ after: z.uuid().optional() }).strict().parse(req.query);
    res.json({ data: await service.list(principal(res), query.after), meta: { requestId: res.locals.requestId } });
  });
  router.get('/admin/sellers/:sellerId', async (req, res) => res.json({
    data: await service.inspect(principal(res), z.uuid().parse(req.params.sellerId)), meta: { requestId: res.locals.requestId }
  }));
  router.patch('/admin/sellers/:sellerId/status', async (req, res) => {
    await auth.limit('seller-decision', principal(res).id, 100);
    res.json({ data: await service.decide(principal(res), z.uuid().parse(req.params.sellerId), decisionSchema.parse(req.body)), meta: { requestId: res.locals.requestId } });
  });
  router.get('/admin/sellers/:sellerId/decisions', async (req, res) => res.json({
    data: await service.audit(principal(res), z.uuid().parse(req.params.sellerId)), meta: { requestId: res.locals.requestId }
  }));
  return router;
}
