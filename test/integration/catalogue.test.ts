import { basketCleanup } from '../../src/baskets/schema.js';
import 'dotenv/config';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { loadTestDatabase } from '../../src/config.js';
import { assertMySQL,createPool,checkReady,type DatabasePool } from '../../src/db/database.js';
import { migrate } from '../../src/db/migrations.js';
import { AuthRepository,rows } from '../../src/auth/repository.js';
import { AuthService } from '../../src/auth/service.js';
import { digest,newToken } from '../../src/auth/crypto.js';
import { CatalogueRepository } from '../../src/catalogue/repository.js';
import { CatalogueService } from '../../src/catalogue/service.js';
import { catalogueCleanup } from '../../src/catalogue/schema.js';
import { seedCatalogueFixtures,catalogueFixtureIds as ids } from '../../src/catalogue/fixtures.js';
import { normalizeImage,MAX_UPLOAD } from '../../src/catalogue/images.js';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';

describe('B04 real MySQL catalogue, uploads and stock invariants',function(){
  this.timeout(30000);
  let pool:DatabasePool,auth:AuthService,service:CatalogueService,app:ReturnType<typeof createApp>,png:Buffer;
  let logs='';const tokens=new Map<string,string>();
  const input={categoryId:ids.category,name:'Synthetic Wig',description:'Synthetic test product',priceMinor:2500000,brand:'Test',colour:'Black',sizeMetadata:'Long',lowStockThreshold:2};
  before(async()=>{
    pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);await migrate(pool);
    auth=new AuthService(new AuthRepository(pool),Buffer.alloc(32,7));service=new CatalogueService(new CatalogueRepository(pool));
    app=createApp({auth,ready:()=>checkReady(pool),logger:createLogger('info',{write:chunk=>{logs+=chunk;}})});
    png=await sharp({create:{width:4,height:4,channels:3,background:'red'}}).png().toBuffer();
  });
  beforeEach(async()=>{
    for(const table of [...basketCleanup, ...catalogueCleanup,'seller_decisions','sellers','session_tokens','auth_sessions','account_tokens','addresses','email_jobs','auth_rate_limits','users']) await pool.query(`DELETE FROM ${table}`);
    await seedCatalogueFixtures(pool);tokens.clear();logs='';
    for(const id of [ids.seller,ids.other,ids.admin]){
      const sessionId=randomUUID(),token=newToken();tokens.set(id,token);
      await pool.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 1 HOUR))',[sessionId,id]);
      await pool.execute("INSERT INTO session_tokens(token_hash,session_id,kind,expires_at) VALUES (?,?,'access',DATE_ADD(NOW(6),INTERVAL 1 HOUR))",[digest(token),sessionId]);
    }
  });
  after(async()=>{if(pool)await pool.end();});
  const bearer=(id:string=ids.seller)=>`Bearer ${tokens.get(id)}`;
  async function create(body=input,user:string=ids.seller,key=randomUUID()){
    const base=user===ids.admin?'admin':'seller';
    return (await request(app).post(`/api/v1/${base}/products`).set('authorization',bearer(user)).set('Idempotency-Key',key).send(body).expect(201)).body.data;
  }
  async function upload(id:string,version=1,user:string=ids.seller){
    return (await request(app).post(`/api/v1/${user===ids.admin?'admin':'seller'}/products/${id}/images?alt=Synthetic&expectedVersion=${version}`)
      .set('authorization',bearer(user)).set('Content-Type','image/png').send(png).expect(201)).body.data;
  }
  async function publish(id:string,version=2){
    await request(app).patch(`/api/v1/admin/products/${id}/publication`).set('authorization',bearer(ids.admin)).send({published:true,expectedVersion:version}).expect(200);
  }
  const stock=(id:string,delta:number,version:number,key=randomUUID(),user:string=ids.seller)=>request(app).patch(`/api/v1/${user===ids.admin?'admin':'seller'}/products/${id}/stock`)
    .set('authorization',bearer(user)).set('Idempotency-Key',key).send({delta,expectedVersion:version,reasonCode:'correction'});
  it('creates safe drafts, company products and idempotent product submissions',async()=>{
    const key=randomUUID(),product=await create(input,ids.seller,key),replay=await create(input,ids.seller,key);
    assert.equal(replay.id,product.id);assert.equal(product.priceMinor,2500000);assert.equal(product.published,false);assert.equal(product.stock,0);assert.equal(product.paidUnitsSold,0);
    assert.equal((await create(input,ids.admin)).ownerType,'company');
    await request(app).post('/api/v1/seller/products').set('authorization',bearer()).set('Idempotency-Key',key).send({...input,name:'Different'}).expect(409);
    assert.equal((await rows(pool,'SELECT id FROM products')).length,2);
  });
  it('manages categories as admin only, rejects duplicate slugs, and hides inactive categories/products',async()=>{
    await request(app).post('/api/v1/admin/categories').set('authorization',bearer()).send({name:'Bad',slug:'bad'}).expect(403);
    const cat=(await request(app).post('/api/v1/admin/categories').set('authorization',bearer(ids.admin)).send({name:'Braids',slug:'braids'}).expect(201)).body.data;
    await request(app).post('/api/v1/admin/categories').set('authorization',bearer(ids.admin)).send({name:'Other',slug:'braids'}).expect(409);
    await request(app).patch(`/api/v1/admin/categories/${cat.id}`).set('authorization',bearer(ids.admin)).send({name:'Braids',slug:'braids',active:false,expectedVersion:1}).expect(200);
    const categories=await request(app).get('/api/v1/categories').expect(200);assert.ok(!categories.body.data.some((c:{id:string})=>c.id===cat.id));
    await request(app).post('/api/v1/seller/products').set('authorization',bearer()).set('Idempotency-Key',randomUUID()).send({...input,categoryId:cat.id}).expect(400);
  });
  it('rejects missing authentication, unapproved sellers and role/identity/variant/status injection',async()=>{
    await request(app).post('/api/v1/seller/products').send(input).expect(401);
    await pool.execute("UPDATE sellers SET status='pending' WHERE user_id=?",[ids.other]);
    await request(app).post('/api/v1/seller/products').set('authorization',bearer(ids.other)).set('Idempotency-Key',randomUUID()).send(input).expect(403);
    for(const extra of [{variants:[]},{published:true},{priceMinor:1.1},{paidUnitsSold:1},{sellerId:ids.other}])
      await request(app).post('/api/v1/seller/products').set('authorization',bearer()).set('Idempotency-Key',randomUUID()).send({...input,...extra}).expect(400);
  });
  it('prevents cross-seller detail/content/stock/upload/delete changes and staff impersonation',async()=>{
    const p=await create(),image=await upload(p.id);
    await request(app).get(`/api/v1/seller/products/${p.id}`).set('authorization',bearer(ids.other)).expect(404);
    await request(app).put(`/api/v1/seller/products/${p.id}`).set('authorization',bearer(ids.other)).send({...input,expectedVersion:2}).expect(404);
    await stock(p.id,1,2,randomUUID(),ids.other).expect(404);
    await request(app).post(`/api/v1/seller/products/${p.id}/images?alt=Other&expectedVersion=2`).set('authorization',bearer(ids.other)).set('Content-Type','image/png').send(png).expect(404);
    await request(app).delete(`/api/v1/seller/products/${p.id}/images/${image.id}`).set('authorization',bearer(ids.other)).send({expectedVersion:2}).expect(404);
    await request(app).patch(`/api/v1/admin/products/${p.id}/publication`).set('authorization',bearer()).send({published:true,expectedVersion:2}).expect(403);
    await pool.execute("UPDATE users SET role='support' WHERE id=?",[ids.other]);
    await request(app).get('/api/v1/admin/products').set('authorization',bearer(ids.other)).expect(403);
  });
  it('keeps drafts and their image bytes private until admin publication and after unpublication',async()=>{
    const p=await create(),image=await upload(p.id);
    await request(app).get(`/api/v1/products/${p.id}`).expect(404);
    await request(app).get(`/api/v1/products/${p.id}/images/${image.id}`).expect(404);
    await request(app).get(`/api/v1/seller/products/${p.id}/images/${image.id}`).set('authorization',bearer()).expect('Content-Type',/image\/webp/).expect(200);
    await publish(p.id);
    const detail=await request(app).get(`/api/v1/products/${p.id}`).expect(200);assert.equal(detail.body.data.images[0].id,image.id);
    const media=await request(app).get(`/api/v1/products/${p.id}/images/${image.id}`).expect(200);
    assert.equal(media.headers['x-content-type-options'],'nosniff');assert.equal(media.headers['cache-control'],'no-store');
    await request(app).patch(`/api/v1/admin/products/${p.id}/publication`).set('authorization',bearer(ids.admin)).send({published:false,expectedVersion:3}).expect(200);
    await request(app).get(`/api/v1/products/${p.id}/images/${image.id}`).expect(404);
  });
  it('requires an image for publication and forces content changes back to draft',async()=>{
    const p=await create();
    await request(app).patch(`/api/v1/admin/products/${p.id}/publication`).set('authorization',bearer(ids.admin)).send({published:true,expectedVersion:1}).expect(409);
    await upload(p.id);await publish(p.id);
    await request(app).put(`/api/v1/seller/products/${p.id}`).set('authorization',bearer()).send({...input,name:'Edited',expectedVersion:3}).expect(200);
    await request(app).get(`/api/v1/products/${p.id}`).expect(404);
    assert.equal((await rows(pool,'SELECT published FROM products WHERE id=?',[p.id]))[0]!.published,0);
  });
  it('rejects spoofed, corrupt, wrong-type and oversized HTTP uploads without rows or leaked input',async()=>{
    const p=await create(),url=`/api/v1/seller/products/${p.id}/images?alt=Synthetic&expectedVersion=1`;
    await request(app).post(url).set('authorization',bearer()).set('Content-Type','image/svg+xml').send('<svg>synthetic-secret</svg>').expect(415);
    await request(app).post(url).set('authorization',bearer()).set('Content-Type','image/jpeg').send(png).expect(400);
    await request(app).post(url).set('authorization',bearer()).set('Content-Type','image/png').send(Buffer.from('synthetic-secret')).expect(400);
    await request(app).post(url).set('authorization',bearer()).set('Content-Type','image/png').send(Buffer.alloc(MAX_UPLOAD+1)).expect(413);
    assert.equal((await rows(pool,'SELECT id FROM product_images')).length,0);assert.ok(!logs.includes('synthetic-secret'));
  });
  it('bounds image count, enforces versions, removes bytes atomically and unpublishes on image edits',async()=>{
    const p=await create();let image;
    for(let v=1;v<=8;v++)image=await upload(p.id,v);
    await request(app).post(`/api/v1/seller/products/${p.id}/images?alt=Extra&expectedVersion=9`).set('authorization',bearer()).set('Content-Type','image/png').send(png).expect(409);
    await publish(p.id,9);
    await request(app).delete(`/api/v1/seller/products/${p.id}/images/${image!.id}`).set('authorization',bearer()).send({expectedVersion:10}).expect(204);
    assert.equal((await rows(pool,'SELECT id FROM product_images')).length,7);
    await request(app).get(`/api/v1/products/${p.id}`).expect(404);
  });
  it('serializes competing decrements and prevents negative stock with durable replay',async()=>{
    const p=await create();await stock(p.id,1,1).expect(200);
    const key=randomUUID(),responses=await Promise.all([stock(p.id,-1,2,key),stock(p.id,-1,2)]);
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
    const stored=(await rows(pool,'SELECT stock,version FROM products WHERE id=?',[p.id]))[0]!;assert.equal(stored.stock,0);assert.equal(stored.version,3);
    await stock(p.id,-1,3).expect(409);
    const winner=responses[0]!.status===200?key:undefined;
    if(winner){const replay=await stock(p.id,-1,2,winner).expect(200);assert.equal(replay.body.data.stock,0);}
    assert.equal((await rows(pool,'SELECT id FROM stock_adjustments')).length,2);
  });
  it('serializes identical stock retries and rejects changed payloads for the same key',async()=>{
    const p=await create(),key=randomUUID();
    const responses=await Promise.all([stock(p.id,3,1,key),stock(p.id,3,1,key)]);assert.deepEqual(responses.map(r=>r.status),[200,200]);
    assert.equal((await rows(pool,'SELECT stock FROM products'))[0]!.stock,3);
    await stock(p.id,4,1,key).expect(409);assert.equal((await rows(pool,'SELECT id FROM stock_adjustments')).length,1);
    const restarted=new CatalogueService(new CatalogueRepository(pool)),principal=await auth.authenticate(tokens.get(ids.seller)!);
    const replay=await restarted.stock(principal,p.id,{delta:3,expectedVersion:1,reasonCode:'correction'},key);assert.equal(replay.stock,3);
  });
  it('enforces stock upper bounds and rolls adjustment/audit back on persistence failure',async()=>{
    const p=await create();await stock(p.id,1000000000,1).expect(200);await stock(p.id,1,2).expect(409);
    const principal=await auth.authenticate(tokens.get(ids.seller)!);
    await assert.rejects(service.stock(principal,p.id,{delta:-1,expectedVersion:2,reasonCode:'invalid'},randomUUID()));
    assert.equal((await rows(pool,'SELECT stock,version FROM products'))[0]!.stock,1000000000);
    assert.equal((await rows(pool,'SELECT id FROM stock_adjustments')).length,1);
  });
  it('immediately hides suspended sellers and denies existing-session writes',async()=>{
    const p=await create();await upload(p.id);await publish(p.id);
    await pool.execute("UPDATE sellers SET status='suspended' WHERE user_id=?",[ids.seller]);
    await request(app).get(`/api/v1/products/${p.id}`).expect(404);
    assert.equal((await request(app).get('/api/v1/products').expect(200)).body.data.items.length,0);
    await stock(p.id,1,3).expect(403);
    await request(app).put(`/api/v1/seller/products/${p.id}`).set('authorization',bearer()).send({...input,expectedVersion:3}).expect(403);
  });
  it('applies stable search, metadata/price filters, sorts, pagination and same-category related products',async()=>{
    const products:{id:string}[]=[];
    for(let i=0;i<3;i++){
      const p=await create({...input,name:i===2?'Other Wig':'Synthetic Wig',priceMinor:i===2?3000000:2500000,colour:i===2?'Brown':'Black'});
      await upload(p.id);await publish(p.id);products.push(p);
    }
    const filtered=await request(app).get('/api/v1/products?search=Synthetic&brand=Test&colour=Black&size=Long&minPrice=2500000&maxPrice=2500000&sort=price_asc&limit=1').expect(200);
    assert.equal(filtered.body.data.items.length,1);assert.equal(filtered.body.data.hasMore,true);
    const next=await request(app).get('/api/v1/products?search=Synthetic&sort=price_asc&limit=1&page=2').expect(200);
    assert.notEqual(next.body.data.items[0].id,filtered.body.data.items[0].id);
    const sortedIds=products.slice(0,2).map(p=>p.id).sort();assert.equal(filtered.body.data.items[0].id,sortedIds[0]);
    const literal=await request(app).get('/api/v1/products?search=%25').expect(200);assert.equal(literal.body.data.items.length,0);
    for(const sort of ['newest','price_desc','popularity']){
      const first=await request(app).get(`/api/v1/products?sort=${sort}`).expect(200);
      const repeated=await request(app).get(`/api/v1/products?sort=${sort}`).expect(200);
      assert.deepEqual(first.body.data.items.map((p:{id:string})=>p.id),repeated.body.data.items.map((p:{id:string})=>p.id));
      if(sort==='price_desc')assert.equal(first.body.data.items[0].priceMinor,3000000);
      if(sort==='popularity')assert.deepEqual(first.body.data.items.map((p:{id:string})=>p.id),products.map(p=>p.id).sort().reverse());
    }
    const related=await request(app).get(`/api/v1/products/${products[0]!.id}/related`).expect(200);assert.equal(related.body.data.items.length,2);
    assert.ok(!related.body.data.items.some((p:{id:string})=>p.id===products[0]!.id));
    await request(app).get('/api/v1/products?limit=51').expect(400);await request(app).get('/api/v1/products?minPrice=10&maxPrice=1').expect(400);
  });
  it('exposes owned/admin low-stock lists and disallows role/session races inside transactions',async()=>{
    const p=await create(),principal=await auth.authenticate(tokens.get(ids.seller)!);
    const own=await request(app).get('/api/v1/seller/products?lowStock=true').set('authorization',bearer()).expect(200);assert.equal(own.body.data.items[0].id,p.id);
    const other=await request(app).get('/api/v1/seller/products').set('authorization',bearer(ids.other)).expect(200);assert.equal(other.body.data.items.length,0);
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE user_id=?',[ids.seller]);
    await assert.rejects(service.stock(principal,p.id,{delta:1,expectedVersion:1,reasonCode:'restock'},randomUUID()));
  });
  it('recovers partial migration recording with retained images, products, stock and audits',async()=>{
    const p=await create();await upload(p.id);await stock(p.id,2,2).expect(200);
    await pool.execute("DELETE FROM schema_migrations WHERE id='004_catalogue'");await migrate(pool);await checkReady(pool);
    assert.equal((await rows(pool,'SELECT stock FROM products'))[0]!.stock,2);
    assert.equal((await rows(pool,'SELECT id FROM product_images')).length,1);assert.equal((await rows(pool,'SELECT id FROM catalogue_audit')).length,3);
    assert.equal((await normalizeImage(png,'image/png')).mime,'image/webp');
  });
  it('rechecks seller approval after waiting for a concurrent suspension lock',async()=>{
    const p=await create(),principal=await auth.authenticate(tokens.get(ids.seller)!);
    const db=await pool.getConnection();
    try{
      await db.beginTransaction();await db.execute('SELECT id FROM sellers WHERE id=? FOR UPDATE',[ids.seller]);
      const adjustment=service.stock(principal,p.id,{delta:1,expectedVersion:1,reasonCode:'restock'},randomUUID());
      await db.execute("UPDATE sellers SET status='suspended' WHERE id=?",[ids.seller]);await db.commit();
      await assert.rejects(adjustment);
    }finally{await db.rollback();db.release();}
    assert.equal((await rows(pool,'SELECT stock FROM products'))[0]!.stock,0);
    assert.equal((await rows(pool,'SELECT id FROM stock_adjustments')).length,0);
  });
  it('hides published products and images when their category is deactivated',async()=>{
    const p=await create(),image=await upload(p.id);await publish(p.id);
    await request(app).patch(`/api/v1/admin/categories/${ids.category}`).set('authorization',bearer(ids.admin))
      .send({name:'Synthetic Wigs',slug:'synthetic-wigs',active:false,expectedVersion:1}).expect(200);
    await request(app).get(`/api/v1/products/${p.id}`).expect(404);
    await request(app).get(`/api/v1/products/${p.id}/images/${image.id}`).expect(404);
    await request(app).get(`/api/v1/products/${p.id}/related`).expect(404);
    assert.equal((await request(app).get('/api/v1/products').expect(200)).body.data.items.length,0);
  });
});
