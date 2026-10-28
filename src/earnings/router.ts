import {Router} from 'express';
import {z} from 'zod';
import {AuthError,type AuthService,type Principal} from '../auth/service.js';
import {keySchema} from '../baskets/validation.js';
import {EarningsService} from './service.js';
import {bankSchema,bankDecisionSchema,payoutSchema,payoutDecisionSchema,commissionSchema,recoveryDecisionSchema} from './validation.js';
export function earningsRouter(auth:AuthService,service:EarningsService){
  const router=Router();
  router.use(['/seller/earnings','/seller/payouts','/seller/bank','/admin/payouts','/admin/earnings','/admin/commission','/finance'],async(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(req.get('x-guest-token')||req.get('x-order-token'))throw new AuthError(req.get('authorization')?400:401,req.get('authorization')?'AMBIGUOUS_CREDENTIALS':'UNAUTHENTICATED');
    const m=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization')??'');if(!m)throw new AuthError(401,'UNAUTHENTICATED');
    res.locals.principal=await auth.authenticate(m[1]!);await auth.limit('earnings',res.locals.principal.id,60);next();
  });
  const p=(res:{locals:Record<string,unknown>})=>res.locals.principal as Principal;
  const env=(res:{locals:Record<string,unknown>},data:unknown)=>({data,meta:{requestId:res.locals.requestId}});
  const cursor=z.object({after:z.uuid().optional()}).strict();
  router.get('/seller/earnings',async(req,res)=>res.json(env(res,await service.earnings(p(res),undefined,cursor.parse(req.query).after))));
  router.get('/admin/earnings/:id',async(req,res)=>res.json(env(res,await service.earnings(p(res),z.uuid().parse(req.params.id),cursor.parse(req.query).after))));
  router.get('/seller/bank',async(_req,res)=>res.json(env(res,await service.banks(p(res),true))));
  router.post('/seller/bank',async(req,res)=>res.status(201).json(env(res,await service.submitBank(p(res),bankSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key'))))));
  router.get('/finance/banks',async(_req,res)=>res.json(env(res,await service.banks(p(res)))));
  router.post('/finance/banks/:id/resolve',async(req,res)=>{z.object({}).strict().parse(req.body);res.json(env(res,await service.resolveBankForFinance(p(res),z.uuid().parse(req.params.id))));});
  router.patch('/finance/banks/:id',async(req,res)=>res.json(env(res,await service.reviewBank(p(res),z.uuid().parse(req.params.id),bankDecisionSchema.parse(req.body)))));
  router.get('/admin/commission',async(_req,res)=>res.json(env(res,await service.commission(p(res)))));
  router.put('/admin/commission',async(req,res)=>res.json(env(res,await service.commission(p(res),commissionSchema.parse(req.body)))));
  router.get('/seller/payouts',async(req,res)=>res.json(env(res,await service.list(p(res),true,cursor.parse(req.query).after))));
  router.get('/seller/payouts/:id',async(req,res)=>res.json(env(res,await service.payout(p(res),z.uuid().parse(req.params.id),true))));
  router.get('/admin/payouts',async(req,res)=>res.json(env(res,await service.list(p(res),false,cursor.parse(req.query).after))));
  router.post('/admin/payouts',async(req,res)=>res.status(201).json(env(res,await service.createPayout(p(res),payoutSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key'))))));
  router.get('/admin/payouts/:id',async(req,res)=>res.json(env(res,await service.payout(p(res),z.uuid().parse(req.params.id)))));
  router.patch('/finance/payouts/:id',async(req,res)=>res.json(env(res,await service.decision(p(res),z.uuid().parse(req.params.id),payoutDecisionSchema.parse(req.body)))));
  router.post('/admin/payouts/:id/reconcile',async(req,res)=>{z.object({}).strict().parse(req.body);res.json(env(res,await service.reconcileForFinance(p(res),z.uuid().parse(req.params.id))));});
  router.patch('/finance/recoveries/:id',async(req,res)=>res.json(env(res,await service.approveRecovery(p(res),z.uuid().parse(req.params.id),recoveryDecisionSchema.parse(req.body)))));
  return router;
}
