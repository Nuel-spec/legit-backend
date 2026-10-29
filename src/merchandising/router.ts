import {Router} from 'express';
import {z} from 'zod';
import {AuthError,type AuthService,type Principal} from '../auth/service.js';
import {MerchandisingService} from './service.js';
import {reviewCreate,reviewEdit,moderation,pageSchema,bannerCreate,bannerEdit} from './validation.js';
import {ReportingService,reportColumns} from '../reporting/service.js';
import {reportKind,reportQuery} from '../reporting/validation.js';
import {csv} from '../reporting/csv.js';
export function merchandisingRouter(auth:AuthService,service:MerchandisingService,reports:ReportingService){
  const r=Router(),env=(res:{locals:Record<string,unknown>},data:unknown)=>({data,meta:{requestId:res.locals.requestId}});
  const principal=(res:{locals:Record<string,unknown>})=>res.locals.principal as Principal;
  r.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  r.get('/products/:id/reviews',async(req,res)=>res.json(env(res,await service.reviews(pageSchema.parse(req.query),z.uuid().parse(req.params.id)))));
  r.get('/banners',async(req,res)=>res.json(env(res,await service.banners(pageSchema.parse(req.query)))));
  r.use(['/reviews','/admin/reviews','/admin/banners','/admin/reports'],async(req,res,next)=>{
    if(req.get('x-guest-token')||req.get('x-order-token')||req.get('x-basket-token'))throw new AuthError(400,'AMBIGUOUS_CREDENTIALS');
    const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization')??'');if(!match)throw new AuthError(401,'UNAUTHENTICATED');
    res.locals.principal=await auth.authenticate(match[1]!);await auth.limit('b10',principal(res).id,100);next();
  });
  r.post('/reviews',async(req,res)=>res.status(201).json(env(res,await service.create(principal(res),reviewCreate.parse(req.body)))));
  r.patch('/reviews/:id',async(req,res)=>res.json(env(res,await service.edit(principal(res),z.uuid().parse(req.params.id),reviewEdit.parse(req.body)))));
  r.get('/admin/reviews',async(req,res)=>res.json(env(res,await service.reviews(pageSchema.parse(req.query),undefined,principal(res)))));
  r.patch('/admin/reviews/:id',async(req,res)=>res.json(env(res,await service.moderate(principal(res),z.uuid().parse(req.params.id),moderation.parse(req.body)))));
  r.get('/admin/banners',async(req,res)=>res.json(env(res,await service.banners(pageSchema.parse(req.query),principal(res)))));
  r.post('/admin/banners',async(req,res)=>res.status(201).json(env(res,await service.saveBanner(principal(res),bannerCreate.parse(req.body)))));
  r.put('/admin/banners/:id',async(req,res)=>res.json(env(res,await service.saveBanner(principal(res),bannerEdit.parse(req.body),z.uuid().parse(req.params.id)))));
  r.get('/admin/reports/:kind',async(req,res)=>{
    const kind=reportKind.parse(req.params.kind),q=reportQuery.parse(req.query),data=await reports.report(principal(res),kind,q);
    if(q.format==='csv'){
      const columns=reportColumns[kind];
      res.type('text/csv').set('Content-Disposition',`attachment; filename="${kind}-${q.provider}.csv"`).send(csv(columns,data.items));
    }else res.json(env(res,data));
  });
  return r;
}
