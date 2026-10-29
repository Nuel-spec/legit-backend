import {Router} from 'express';
import {z} from 'zod';
import {AuthError,type AuthService,type Principal} from '../auth/service.js';
import {SupportService} from './service.js';
import {MarketingService,consentSchema,campaignSchema} from '../marketing/service.js';
import {createThread,sendMessage,threadDecision,historyQuery,threadQuery} from './validation.js';
export function supportRouter(auth:AuthService,service:SupportService,marketing:MarketingService){
  const r=Router(),env=(res:{locals:Record<string,unknown>},data:unknown)=>({data,meta:{requestId:res.locals.requestId}});
  const principal=(res:{locals:Record<string,unknown>})=>res.locals.principal as Principal;
  r.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  r.post('/marketing/unsubscribe',async(req,res)=>{
    await auth.limit('unsubscribe',req.ip??'unknown',60);const body=z.object({token:z.string().regex(/^[A-Za-z0-9_-]{43}$/)}).strict().parse(req.body);
    res.json(env(res,await marketing.unsubscribe(body.token)));
  });
  r.use(['/support','/notifications','/me/marketing','/admin/marketing','/admin/notifications'],async(req,res,next)=>{
    if(req.get('x-guest-token')||req.get('x-order-token'))throw new AuthError(req.get('authorization')?400:401,req.get('authorization')?'AMBIGUOUS_CREDENTIALS':'UNAUTHENTICATED');
    const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization')??'');if(!match)throw new AuthError(401,'UNAUTHENTICATED');
    res.locals.principal=await auth.authenticate(match[1]!);await auth.limit('b11',principal(res).id,100);next();
  });
  r.post('/support/threads',async(req,res)=>res.status(201).json(env(res,await service.create(principal(res),createThread.parse(req.body)))));
  r.get('/support/threads',async(req,res)=>res.json(env(res,await service.list(principal(res),threadQuery.parse(req.query).after))));
  r.get('/support/threads/:id',async(req,res)=>res.json(env(res,await service.detail(principal(res),z.uuid().parse(req.params.id)))));
  r.patch('/support/threads/:id',async(req,res)=>res.json(env(res,await service.decision(principal(res),z.uuid().parse(req.params.id),threadDecision.parse(req.body)))));
  r.get('/support/threads/:id/messages',async(req,res)=>res.json(env(res,await service.history(principal(res),z.uuid().parse(req.params.id),historyQuery.parse(req.query)))));
  r.post('/support/threads/:id/messages',async(req,res)=>{
    await auth.limit('support-send',principal(res).id,30);res.status(201).json(env(res,await service.send(principal(res),z.uuid().parse(req.params.id),sendMessage.parse(req.body))));
  });
  r.get('/notifications',async(req,res)=>res.json(env(res,await service.notifications(principal(res),historyQuery.parse(req.query)))));
  r.get('/me/marketing',async(_req,res)=>res.json(env(res,await marketing.preference(principal(res)))));
  r.post('/me/marketing/unsubscribe-token',async(req,res)=>{z.object({}).strict().parse(req.body);res.json(env(res,await marketing.unsubscribeToken(principal(res))));});
  r.put('/me/marketing',async(req,res)=>res.json(env(res,await marketing.preference(principal(res),consentSchema.parse(req.body)))));
  r.post('/admin/marketing/campaigns',async(req,res)=>res.status(201).json(env(res,await marketing.create(principal(res),campaignSchema.parse(req.body)))));
  r.get('/admin/marketing/campaigns/:id',async(req,res)=>res.json(env(res,await marketing.detail(principal(res),z.uuid().parse(req.params.id)))));
  r.post('/admin/marketing/campaigns/:id/dispatch',async(req,res)=>{
    const body=z.object({expectedVersion:z.number().int().positive()}).strict().parse(req.body);res.json(env(res,await marketing.dispatch(principal(res),z.uuid().parse(req.params.id),body.expectedVersion)));
  });
  r.post('/admin/marketing/suppressions',async(req,res)=>{const body=z.object({userId:z.uuid()}).strict().parse(req.body);res.json(env(res,await marketing.suppress(principal(res),body.userId)));});
  r.get('/admin/notifications/email-jobs/:id',async(req,res)=>res.json(env(res,await marketing.deliveryMetadata(principal(res),z.uuid().parse(req.params.id)))));
  return r;
}
