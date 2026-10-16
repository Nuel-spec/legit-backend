import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { AuthError, type AuthService, type Principal } from './service.js';

export const emailSchema = z.string().trim().toLowerCase().email().max(254).regex(/^[\x21-\x7e]+$/);
export const passwordSchema = z.string().min(12).max(128);
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const emailBody = z.object({ email: emailSchema }).strict();
const tokenBody = z.object({ token: tokenSchema }).strict();
export const addressSchema = z.object({ recipient: z.string().trim().min(1).max(100),
  phone: z.string().regex(/^\+?[0-9 ()-]{7,24}$/), line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).default(''), city: z.string().trim().min(1).max(80),
  state: z.string().trim().min(1).max(80), country: z.literal('NG') }).strict();
export function authRouter(service: AuthService) {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const limit: RequestHandler = async (req, _res, next) => {
    await service.limit('ip', req.ip ?? 'unknown', 100);
    if (typeof req.body?.email === 'string') await service.limit('email', req.body.email.trim().toLowerCase(), 15);
    next();
  };
  const authenticated: RequestHandler = async (req, res, next) => {
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization') ?? '');
    if (!match) throw new AuthError(401, 'UNAUTHENTICATED');
    res.locals.principal = await service.authenticate(match[1]!); next();
  };
  const customer: RequestHandler = (_req, res, next) => {
    if ((res.locals.principal as Principal).role !== 'customer') throw new AuthError(403, 'FORBIDDEN');
    next();
  };
  router.post('/auth/register', limit, async (req, res) => {
    const input = z.object({ email: emailSchema, password: passwordSchema, name: z.string().trim().min(1).max(100) }).strict().parse(req.body);
    res.status(201).json({ data: await service.register(input), meta: { requestId: res.locals.requestId } });
  });
  for (const [path, purpose] of [['verification/request', 'verify'], ['password/forgot', 'reset']] as const) {
    router.post(`/auth/${path}`, limit, async (req, res) => {
      await service.requestEmail(emailBody.parse(req.body).email, purpose);
      res.status(202).json({ data: { status: 'accepted' }, meta: { requestId: res.locals.requestId } });
    });
  }
  router.post('/auth/verify-email', limit, async (req, res) => {
    await service.consumeAccountToken(tokenBody.parse(req.body).token, 'verify'); res.status(204).end();
  });
  router.post('/auth/password/reset', limit, async (req, res) => {
    const input = z.object({ token: tokenSchema, password: passwordSchema }).strict().parse(req.body);
    await service.consumeAccountToken(input.token, 'reset', input.password); res.status(204).end();
  });
  router.post('/auth/login', limit, async (req, res) => {
    const input = z.object({ email: emailSchema, password: passwordSchema }).strict().parse(req.body);
    res.json({ data: await service.login(input.email, input.password), meta: { requestId: res.locals.requestId } });
  });
  router.post('/auth/refresh', limit, async (req, res) => {
    const input = z.object({ refreshToken: tokenSchema }).strict().parse(req.body);
    res.json({ data: await service.refresh(input.refreshToken), meta: { requestId: res.locals.requestId } });
  });
  router.post('/auth/logout', authenticated, async (_req, res) => { await service.logout(res.locals.principal); res.status(204).end(); });
  router.get('/me', authenticated, (_req, res) => {
    const { id, email, name, role, verified } = res.locals.principal as Principal;
    const user = { id, email, name, role, verified };
    res.json({ data: user, meta: { requestId: res.locals.requestId } });
  });
  router.use('/me/addresses', authenticated, customer);
  router.get('/me/addresses', async (_req, res) => res.json({ data: await service.addresses(res.locals.principal), meta: { requestId: res.locals.requestId } }));
  router.get('/me/addresses/:id', async (req, res) => res.json({ data: await service.address(res.locals.principal, z.uuid().parse(req.params.id)), meta: { requestId: res.locals.requestId } }));
  router.post('/me/addresses', async (req, res) => res.status(201).json({ data: await service.saveAddress(res.locals.principal, addressSchema.parse(req.body)), meta: { requestId: res.locals.requestId } }));
  router.put('/me/addresses/:id', async (req, res) => res.json({ data: await service.saveAddress(res.locals.principal, addressSchema.parse(req.body), z.uuid().parse(req.params.id)), meta: { requestId: res.locals.requestId } }));
  router.delete('/me/addresses/:id', async (req, res) => { await service.deleteAddress(res.locals.principal, z.uuid().parse(req.params.id)); res.status(204).end(); });
  return router;
}
