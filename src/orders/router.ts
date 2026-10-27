import { Router } from 'express';
import { z } from 'zod';
import { AuthError, type AuthService, type Principal } from '../auth/service.js';
import type { BasketActor } from '../baskets/repository.js';
import { keySchema } from '../baskets/validation.js';
import { createOrderSchema, transitionSchema } from './validation.js';
import { OrderService, type OrderActor } from './service.js';

const token=z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export function orderRouter(auth:AuthService,service:OrderService){
  const router=Router();
  router.use(['/orders','/admin/orders'],async(req,res,next)=>{
    res.set('Cache-Control','no-store');
    const bearer=req.get('authorization'),guest=req.get('x-guest-token'),tracking=req.get('x-order-token');
    if([bearer,guest,tracking].filter(Boolean).length>1)throw new AuthError(400,'AMBIGUOUS_CREDENTIALS');
    if(bearer){const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(bearer);if(!match)throw new AuthError(401,'UNAUTHENTICATED');res.locals.principal=await auth.authenticate(match[1]!);}
    for(const value of [guest,tracking])if(value&&!token.safeParse(value).success)throw new AuthError(401,'UNAUTHENTICATED');
    res.locals.guest=guest;res.locals.tracking=tracking;next();
  });
  const principal=(res:{locals:Record<string,unknown>})=>res.locals.principal as Principal|undefined;
  const actor=(res:{locals:Record<string,unknown>}):OrderActor=>{
    const p=principal(res);if(p)return {principal:p};
    if(res.locals.tracking)return {orderToken:String(res.locals.tracking)};
    throw new AuthError(401,'UNAUTHENTICATED');
  };
  const envelope=(res:{locals:Record<string,unknown>},data:unknown)=>({data,meta:{requestId:res.locals.requestId}});
  router.post('/orders',async(req,res)=>{
    const p=principal(res),guest=res.locals.guest as string|undefined;
    if(!p&&!guest)throw new AuthError(401,'UNAUTHENTICATED');
    const owner:BasketActor=p?{principal:p}:{guestToken:guest!};
    await auth.limit('order-create',p?.id??guest!,30);
    res.status(201).json(envelope(res,await service.create(owner,createOrderSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key')))));
  });
  router.get('/orders/:id',async(req,res)=>{
    z.object({}).strict().parse(req.query);
    await auth.limit('order-read',principal(res)?.id??req.ip??'unknown',100);
    res.json(envelope(res,await service.inspect(actor(res),z.uuid().parse(req.params.id))));
  });
  router.patch('/orders/:id/status',async(req,res)=>{
    const owner=actor(res);await auth.limit('order-status',owner.principal?.id??req.ip??'unknown',30);
    res.json(envelope(res,await service.transition(owner,z.uuid().parse(req.params.id),transitionSchema.parse(req.body))));
  });
  router.get('/admin/orders/:id',async(req,res)=>res.json(envelope(res,await service.inspect(actor(res),z.uuid().parse(req.params.id),true))));
  router.patch('/admin/orders/:id/status',async(req,res)=>{
    const owner=actor(res);await auth.limit('order-admin',owner.principal?.id??req.ip??'unknown',100);
    res.json(envelope(res,await service.transition(owner,z.uuid().parse(req.params.id),transitionSchema.parse(req.body),true)));
  });
  return router;
}
