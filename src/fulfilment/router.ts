import {Router} from 'express';
import {z} from 'zod';
import {AuthError,type AuthService,type Principal} from '../auth/service.js';
import type {OrderActor} from '../orders/service.js';
import {keySchema} from '../baskets/validation.js';
import {FulfilmentService} from './service.js';
import {statusSchema,requestSchema,reviewSchema,inspectionSchema,lateSchema,recoverySchema} from './validation.js';

export function fulfilmentRouter(auth:AuthService,service:FulfilmentService){
  const router=Router();
  router.use(['/seller/orders','/admin/fulfilment','/admin/returns','/admin/refunds','/orders/:id/fulfilment','/orders/:id/returns'],async(req,res,next)=>{
    res.set('Cache-Control','no-store');
    const bearer=req.get('authorization'),tracking=req.get('x-order-token'),guest=req.get('x-guest-token');
    if([bearer,tracking,guest].filter(Boolean).length>1)throw new AuthError(400,'AMBIGUOUS_CREDENTIALS');
    if(guest)throw new AuthError(401,'UNAUTHENTICATED');
    if(bearer){const m=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(bearer);if(!m)throw new AuthError(401,'UNAUTHENTICATED');res.locals.principal=await auth.authenticate(m[1]!);}
    if(tracking){if(!/^[A-Za-z0-9_-]{43}$/.test(tracking))throw new AuthError(401,'UNAUTHENTICATED');res.locals.fulfilmentToken=tracking;}
    if(!res.locals.principal&&!res.locals.fulfilmentToken)throw new AuthError(401,'UNAUTHENTICATED');
    await auth.limit('fulfilment',res.locals.principal?.id??req.ip??'unknown',60);next();
  });
  const actor=(res:{locals:Record<string,unknown>}):OrderActor=>res.locals.principal?{principal:res.locals.principal as Principal}:{orderToken:String(res.locals.fulfilmentToken)};
  const principal=(res:{locals:Record<string,unknown>})=>{if(!res.locals.principal)throw new AuthError(401,'UNAUTHENTICATED');return res.locals.principal as Principal;};
  const envelope=(res:{locals:Record<string,unknown>},data:unknown)=>({data,meta:{requestId:res.locals.requestId}});
  const cursor=z.object({after:z.uuid().optional()}).strict();
  router.get('/orders/:id/fulfilment',async(req,res)=>{z.object({}).strict().parse(req.query);res.json(envelope(res,await service.progress(actor(res),z.uuid().parse(req.params.id))));});
  router.get('/seller/orders',async(req,res)=>res.json(envelope(res,await service.sellerList(principal(res),cursor.parse(req.query).after))));
  router.patch('/seller/orders/:id/status',async(req,res)=>res.json(envelope(res,await service.transition(principal(res),z.uuid().parse(req.params.id),statusSchema.parse(req.body)))));
  router.patch('/admin/fulfilment/:id/status',async(req,res)=>res.json(envelope(res,await service.transition(principal(res),z.uuid().parse(req.params.id),statusSchema.parse(req.body),true))));
  router.get('/admin/fulfilment/:id',async(req,res)=>res.json(envelope(res,await service.progress({principal:principal(res)},z.uuid().parse(req.params.id),true))));
  router.post('/orders/:id/returns',async(req,res)=>res.status(201).json(envelope(res,await service.request(actor(res),z.uuid().parse(req.params.id),requestSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key'))))));
  router.post('/admin/returns/orders/:id',async(req,res)=>res.status(201).json(envelope(res,await service.request({principal:principal(res)},z.uuid().parse(req.params.id),requestSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key')),true))));
  router.get('/admin/returns',async(req,res)=>res.json(envelope(res,await service.list(principal(res),cursor.parse(req.query).after))));
  router.patch('/admin/returns/:id/review',async(req,res)=>res.json(envelope(res,await service.review(principal(res),z.uuid().parse(req.params.id),reviewSchema.parse(req.body)))));
  router.post('/admin/returns/:id/inspection',async(req,res)=>res.json(envelope(res,await service.inspect(principal(res),z.uuid().parse(req.params.id),inspectionSchema.parse(req.body)))));
  router.post('/admin/returns/:id/reconcile',async(req,res)=>{z.object({}).strict().parse(req.body);res.json(envelope(res,await service.reconcileRequest(principal(res),z.uuid().parse(req.params.id))));});
  router.post('/admin/refunds/orders/:id/late',async(req,res)=>{lateSchema.parse(req.body);res.status(201).json(envelope(res,await service.lateRefund(principal(res),z.uuid().parse(req.params.id),keySchema.parse(req.get('Idempotency-Key')))));});
  router.post('/admin/refunds/:id/recovery',async(req,res)=>res.status(201).json(envelope(res,await service.recovery(principal(res),z.uuid().parse(req.params.id),recoverySchema.parse(req.body)))));
  router.get('/admin/refunds/recoveries',async(req,res)=>res.json(envelope(res,await service.recoveries(principal(res),cursor.parse(req.query).after))));
  return router;
}
