import { Router } from 'express';
import { z } from 'zod';
import { AuthError, type AuthService, type Principal } from '../auth/service.js';
import type { BasketActor } from './repository.js';
import type { BasketService } from './service.js';
import type { CheckoutService } from './checkout-service.js';
import { itemSchema, keySchema, mergeSchema, optionSchema, quoteSchema, rateSchema, removeSchema, updateOptionSchema } from './validation.js';

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export function basketRouter(auth: AuthService, service: BasketService, checkout: CheckoutService) {
  const router = Router();
  router.use(['/baskets','/checkout/quotes','/admin/delivery-options','/admin/checkout-settings'], async (req, res, next) => {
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
  const actor = (res: {locals:Record<string,unknown>}): BasketActor => {
    const principal = res.locals.principal as Principal | undefined;
    const guestToken = res.locals.guestToken as string | undefined;
    if (!principal && !guestToken) throw new AuthError(401,'UNAUTHENTICATED');
    return principal ? {principal} : {guestToken:guestToken!};
  };
  const principal = (res: {locals:Record<string,unknown>}):Principal => {
    if (!res.locals.principal) throw new AuthError(401,'UNAUTHENTICATED');
    return res.locals.principal as Principal;
  };
  const envelope = (data:unknown,res:{locals:Record<string,unknown>}) => ({data,meta:{requestId:res.locals.requestId}});
  const limitWrite = async (res:{locals:Record<string,unknown>}) => {
    const owner=actor(res); await auth.limit('basket-write',owner.principal?.id ?? owner.guestToken!,100); return owner;
  };
  router.post('/baskets', async (req, res) => {
    z.object({}).strict().parse(req.body);
    if (res.locals.guestToken) throw new AuthError(400, 'INVALID_INPUT');
    const principal = res.locals.principal as Principal | undefined;
    await auth.limit('basket-create', principal?.id ?? req.ip ?? 'unknown', 30);
    const result = await service.create(principal);
    res.status(result.created ? 201 : 200).json({ data: result.basket, meta: { requestId: res.locals.requestId } });
  });
  router.get('/baskets/:id', async (req, res) => {
    res.json(envelope(await service.detail(actor(res), z.uuid().parse(req.params.id)),res));
  });
  router.post('/baskets/items',async(req,res) => {
    const owner=await limitWrite(res);
    res.json(envelope(await service.setItem(owner,itemSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key'))),res));
  });
  router.delete('/baskets/:id/items/:productId',async(req,res) => {
    const owner=await limitWrite(res), input=removeSchema.parse(req.body);
    res.json(envelope(await service.removeItem(owner,z.uuid().parse(req.params.id),z.uuid().parse(req.params.productId),input.expectedVersion,keySchema.parse(req.get('Idempotency-Key'))),res));
  });
  router.post('/baskets/merge',async(req,res) => {
    await limitWrite(res);
    res.json(envelope(await service.merge(principal(res),mergeSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key'))),res));
  });
  router.get('/checkout/options',async(req,res) => {
    z.object({}).strict().parse(req.query);res.set('Cache-Control','no-store');res.json(envelope(await checkout.configuration(),res));
  });
  router.post('/checkout/quotes',async(req,res) => {
    const owner=await limitWrite(res);
    res.status(201).json(envelope(await checkout.quote(owner,quoteSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key'))),res));
  });
  router.get('/checkout/quotes/:id',async(req,res) => res.json(envelope(await checkout.inspectQuote(actor(res),z.uuid().parse(req.params.id)),res)));
  router.get('/admin/delivery-options',async(_req,res) => res.json(envelope(await checkout.manageOptions(principal(res)),res)));
  router.post('/admin/delivery-options',async(req,res) => {
    const p=principal(res);await auth.limit('checkout-admin',p.id,100);
    res.status(201).json(envelope(await checkout.saveOption(p,optionSchema.parse(req.body)),res));
  });
  router.put('/admin/delivery-options/:id',async(req,res) => {
    const p=principal(res);await auth.limit('checkout-admin',p.id,100);
    res.json(envelope(await checkout.saveOption(p,updateOptionSchema.parse(req.body),z.uuid().parse(req.params.id)),res));
  });
  router.get('/admin/checkout-settings',async(_req,res) => res.json(envelope(await checkout.adminSettings(principal(res)),res)));
  router.put('/admin/checkout-settings',async(req,res) => {
    const p=principal(res);await auth.limit('checkout-admin',p.id,100);
    res.json(envelope(await checkout.saveRate(p,rateSchema.parse(req.body)),res));
  });
  return router;
}
