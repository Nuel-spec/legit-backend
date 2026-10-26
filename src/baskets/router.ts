import { Router } from 'express';
import { z } from 'zod';
import { AuthError, type AuthService, type Principal } from '../auth/service.js';
import type { BasketActor } from './repository.js';
import type { BasketService } from './service.js';

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export function basketRouter(auth: AuthService, service: BasketService) {
  const router = Router();
  router.use('/baskets', async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const authorization = req.get('authorization'), guestToken = req.get('x-guest-token');
    // Ambiguous credentials must not silently switch owners.
    if (authorization && guestToken) throw new AuthError(400, 'AMBIGUOUS_CREDENTIALS');
    if (authorization) {
      const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization);
      if (!match) throw new AuthError(401, 'UNAUTHENTICATED');
      res.locals.principal = await auth.authenticate(match[1]!);
    }
    if (guestToken) {
      if (!tokenSchema.safeParse(guestToken).success) throw new AuthError(401, 'UNAUTHENTICATED');
      res.locals.guestToken = guestToken;
    }
    next();
  });
  router.post('/baskets', async (req, res) => {
    z.object({}).strict().parse(req.body);
    if (res.locals.guestToken) throw new AuthError(400, 'INVALID_INPUT');
    const principal = res.locals.principal as Principal | undefined;
    await auth.limit('basket-create', principal?.id ?? req.ip ?? 'unknown', 30);
    const result = await service.create(principal);
    res.status(result.created ? 201 : 200).json({ data: result.basket, meta: { requestId: res.locals.requestId } });
  });
  router.get('/baskets/:id', async (req, res) => {
    const principal = res.locals.principal as Principal | undefined;
    const guestToken = res.locals.guestToken as string | undefined;
    if (!principal && !guestToken) throw new AuthError(401, 'UNAUTHENTICATED');
    const actor: BasketActor = principal ? { principal } : { guestToken: guestToken! };
    res.json({ data: await service.detail(actor, z.uuid().parse(req.params.id)), meta: { requestId: res.locals.requestId } });
  });
  return router;
}
