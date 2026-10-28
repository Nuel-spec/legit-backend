import {Router} from 'express';
import {z} from 'zod';
import {AuthError,type AuthService,type Principal} from '../auth/service.js';
import type {OrderActor} from '../orders/service.js';
import {keySchema} from '../baskets/validation.js';
import {PaymentService,initializeSchema,verifySchema} from './service.js';

export function paymentRouter(auth:AuthService,service:PaymentService|undefined){
  const router=Router();
  router.use(['/payments','/admin/payments','/orders/:id/receipt'],async(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(!service)throw new AuthError(503,'PAYMENTS_NOT_CONFIGURED');
    const bearer=req.get('authorization'),tracking=req.get('x-order-token'),guest=req.get('x-guest-token');
    if([bearer,tracking,guest].filter(Boolean).length>1)throw new AuthError(400,'AMBIGUOUS_CREDENTIALS');
    if(guest)throw new AuthError(401,'UNAUTHENTICATED');
    if(bearer){const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(bearer);if(!match)throw new AuthError(401,'UNAUTHENTICATED');res.locals.principal=await auth.authenticate(match[1]!);}
    if(tracking){if(!/^[A-Za-z0-9_-]{43}$/.test(tracking))throw new AuthError(401,'UNAUTHENTICATED');res.locals.paymentOrderToken=tracking;}
    next();
  });
  const actor=(res:{locals:Record<string,unknown>}):OrderActor=>{
    if(res.locals.principal)return {principal:res.locals.principal as Principal};
    if(res.locals.paymentOrderToken)return {orderToken:String(res.locals.paymentOrderToken)};
    throw new AuthError(401,'UNAUTHENTICATED');
  };
  const limit=async(res:{locals:Record<string,unknown>},ip:string|undefined)=>{
    const owner=actor(res);await auth.limit('payments',owner.principal?.id??ip??'unknown',30);return owner;
  };
  router.post('/payments/initialize',async(req,res)=>{
    const owner=await limit(res,req.ip);
    res.status(200).json({data:await service!.initialize(owner,initializeSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key'))),meta:{requestId:res.locals.requestId}});
  });
  router.post('/payments/verify',async(req,res)=>{
    const owner=await limit(res,req.ip);
    res.json({data:await service!.verify(owner,verifySchema.parse(req.body)),meta:{requestId:res.locals.requestId}});
  });
  router.get('/orders/:id/receipt',async(req,res)=>{
    z.object({}).strict().parse(req.query);const owner=await limit(res,req.ip),id=z.uuid().parse(req.params.id);
    const receipt=await service!.receipt(owner,id);
    res.set('Content-Disposition',`attachment; filename="receipt-${id}.json"`);
    res.json({data:receipt,meta:{requestId:res.locals.requestId}});
  });
  router.get('/admin/payments/review',async(req,res)=>{
    const owner=await limit(res,req.ip);if(!owner.principal)throw new AuthError(401,'UNAUTHENTICATED');
    const query=z.object({after:z.uuid().optional()}).strict().parse(req.query);
    res.json({data:await service!.reviews(owner.principal,query.after),meta:{requestId:res.locals.requestId}});
  });
  return router;
}
