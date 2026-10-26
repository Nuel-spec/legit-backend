import express, { Router } from 'express';
import { z } from 'zod';
import { AuthError, type AuthService, type Principal } from '../auth/service.js';
import { CatalogueService } from './service.js';
import { MAX_UPLOAD, normalizeImage } from './images.js';
import { browseSchema, categorySchema, categoryUpdateSchema, productSchema, productUpdateSchema, stockSchema,
  publicationSchema, keySchema, versionSchema } from './validation.js';

export function catalogueRouter(auth:AuthService,service:CatalogueService) {
  const router=Router();
  const envelope=(data:unknown,requestId:unknown)=>({data,meta:{requestId}});
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.get('/categories',async(_req,res)=>res.json(envelope(await service.categories(),res.locals.requestId)));
  router.get('/products',async(req,res)=>res.json(envelope(await service.browse(browseSchema.parse(req.query)),res.locals.requestId)));
  router.get('/products/:id/related',async(req,res)=>{
    const id=z.uuid().parse(req.params.id), product=await service.detail(id);
    const query=z.object({limit:z.coerce.number().int().min(1).max(20).default(8)}).strict().parse(req.query);
    res.json(envelope(await service.browse({...browseSchema.parse({limit:query.limit}),categoryId:product.categoryId as string},id),res.locals.requestId));
  });
  router.get('/products/:id/images/:imageId',async(req,res)=>{
    const image=await service.image(z.uuid().parse(req.params.id),z.uuid().parse(req.params.imageId));
    res.type(image.mime).set('Content-Disposition','inline').send(image.content);
  });
  router.get('/products/:id',async(req,res)=>res.json(envelope(await service.detail(z.uuid().parse(req.params.id)),res.locals.requestId)));
  router.use(['/seller/products','/admin/products','/admin/categories'],async(req,res,next)=>{
    const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization')??'');
    if(!match) throw new AuthError(401,'UNAUTHENTICATED');
    res.locals.principal=await auth.authenticate(match[1]!);next();
  });
  const principal=(res:{locals:Record<string,unknown>})=>res.locals.principal as Principal;
  router.post('/admin/categories',async(req,res)=>res.status(201).json(envelope(await service.saveCategory(principal(res),categorySchema.parse(req.body)),res.locals.requestId)));
  router.patch('/admin/categories/:id',async(req,res)=>res.json(envelope(await service.saveCategory(principal(res),categoryUpdateSchema.parse(req.body),z.uuid().parse(req.params.id)),res.locals.requestId)));
  for(const admin of [false,true]) {
    const base=admin?'/admin/products':'/seller/products';
    router.post(base,async(req,res)=>{
      await auth.limit('catalogue-write',principal(res).id,100);
      res.status(201).json(envelope(await service.create(principal(res),productSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key')),admin),res.locals.requestId));
    });
    router.get(base,async(req,res)=>{
      const q=z.object({after:z.uuid().optional(),lowStock:z.enum(['true','false']).default('false')}).strict().parse(req.query);
      res.json(envelope(await service.manage(principal(res),undefined,admin,q.after,q.lowStock==='true'),res.locals.requestId));
    });
    router.get(`${base}/:id`,async(req,res)=>res.json(envelope(await service.manage(principal(res),z.uuid().parse(req.params.id),admin),res.locals.requestId)));
    router.put(`${base}/:id`,async(req,res)=>res.json(envelope(await service.update(principal(res),z.uuid().parse(req.params.id),productUpdateSchema.parse(req.body),admin),res.locals.requestId)));
    router.patch(`${base}/:id/stock`,async(req,res)=>{
      await auth.limit('catalogue-stock',principal(res).id,100);
      res.json(envelope(await service.stock(principal(res),z.uuid().parse(req.params.id),stockSchema.parse(req.body),keySchema.parse(req.get('Idempotency-Key')),admin),res.locals.requestId));
    });
    router.post(`${base}/:id/images`,async(req,res,next)=>{
      await auth.limit('catalogue-image',principal(res).id,30);
      await service.manage(principal(res),z.uuid().parse(req.params.id),admin);
      if(!['image/jpeg','image/png','image/webp'].includes(req.get('Content-Type')??'')) throw new AuthError(415,'UNSUPPORTED_IMAGE_TYPE');
      next();
    },express.raw({type:()=>true,limit:MAX_UPLOAD}),async(req,res)=>{
      const query=z.object({alt:z.string().trim().min(1).max(150),expectedVersion:z.coerce.number().pipe(versionSchema)}).strict().parse(req.query);
      const image=await normalizeImage(req.body as Buffer,req.get('Content-Type')!);
      res.status(201).json(envelope(await service.upload(principal(res),z.uuid().parse(req.params.id),image,query.alt,query.expectedVersion,admin),res.locals.requestId));
    });
    router.get(`${base}/:id/images/:imageId`,async(req,res)=>{
      const image=await service.image(z.uuid().parse(req.params.id),z.uuid().parse(req.params.imageId),principal(res),admin);
      res.type(image.mime).set('Content-Disposition','inline').send(image.content);
    });
    router.delete(`${base}/:id/images/:imageId`,async(req,res)=>{
      const body=z.object({expectedVersion:versionSchema}).strict().parse(req.body);
      await service.removeImage(principal(res),z.uuid().parse(req.params.id),z.uuid().parse(req.params.imageId),body.expectedVersion,admin);
      res.status(204).end();
    });
  }
  router.patch('/admin/products/:id/publication',async(req,res)=>res.json(envelope(await service.publish(principal(res),z.uuid().parse(req.params.id),publicationSchema.parse(req.body)),res.locals.requestId)));
  return router;
}
