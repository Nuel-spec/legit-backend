import 'dotenv/config';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { loadTestDatabase } from '../../src/config.js';
import { createPool, assertMySQL, checkReady, type DatabasePool } from '../../src/db/database.js';
import { migrate, seedTest } from '../../src/db/migrations.js';
import { AuthRepository, rows, type Connection } from '../../src/auth/repository.js';
import { AuthService } from '../../src/auth/service.js';
import { digest, newToken } from '../../src/auth/crypto.js';
import { catalogueFixtureIds as users, seedCatalogueFixtures } from '../../src/catalogue/fixtures.js';
import { basketFixtureIds as ids, seedBasketFixtures } from '../../src/baskets/fixtures.js';
import { basketCleanup } from '../../src/baskets/schema.js';
import { BasketRepository } from '../../src/baskets/repository.js';
import { BasketService } from '../../src/baskets/service.js';
import { CheckoutService } from '../../src/baskets/checkout-service.js';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';

type Owner = { id:string; token:string; guest:boolean };
const address={recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG' as const};

describe('B05 real MySQL basket items, merges and delivery quotations',function(){
  this.timeout(30000);
  let pool:DatabasePool,app:ReturnType<typeof createApp>,auth:AuthService,logs='';
  const tokens=new Map<string,string>();
  before(async()=>{
    pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);await seedTest(pool);
    auth=new AuthService(new AuthRepository(pool),Buffer.alloc(32,7));
    app=createApp({auth,ready:()=>checkReady(pool),logger:createLogger('info',{write:chunk=>{logs+=chunk;}})});
  });
  beforeEach(async()=>{
    for(const table of basketCleanup)await pool.query(`DELETE FROM ${table}`);
    await seedCatalogueFixtures(pool);await seedBasketFixtures(pool);await pool.execute('DELETE FROM auth_rate_limits');logs='';tokens.clear();
    for(const id of [users.seller,users.other,users.admin]){
      const sessionId=randomUUID(),token=newToken();tokens.set(id,token);
      await pool.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 1 HOUR))',[sessionId,id]);
      await pool.execute("INSERT INTO session_tokens(token_hash,session_id,kind,expires_at) VALUES (?,?,'access',DATE_ADD(NOW(6),INTERVAL 1 HOUR))",[digest(token),sessionId]);
    }
  });
  after(async()=>{if(pool){for(const table of basketCleanup)await pool.query(`DELETE FROM ${table}`);await pool.end();}});
  const bearer=(id:string=users.seller)=>`Bearer ${tokens.get(id)}`;
  const header=(o:Owner)=>o.guest?{'X-Guest-Token':o.token}:{Authorization:`Bearer ${o.token}`};
  async function basket(guest=false,user:string=users.seller):Promise<Owner>{
    const r=await request(app).post('/api/v1/baskets').set(guest?{}:{Authorization:bearer(user)}).send({}).expect(201);
    return {id:r.body.data.id,token:guest?r.body.data.guestToken:tokens.get(user)!,guest};
  }
  const item=(o:Owner,productId:string=ids.sellerProduct,quantity=1,expectedVersion=1,expectedPriceMinor=2500000,key=randomUUID())=>request(app).post('/api/v1/baskets/items')
    .set(header(o)).set('Idempotency-Key',key).send({basketId:o.id,productId,quantity,expectedVersion,expectedPriceMinor});
  const quote=(o:Owner,version=2,key=randomUUID(),extra:Record<string,unknown>={})=>request(app).post('/api/v1/checkout/quotes').set(header(o)).set('Idempotency-Key',key)
    .send({basketId:o.id,expectedVersion:version,optionId:ids.ikeja,address,...extra});
  const read=(o:Owner)=>request(app).get(`/api/v1/baskets/${o.id}`).set(header(o));
  const inspect=(o:Owner,id:string)=>request(app).get(`/api/v1/checkout/quotes/${id}`).set(header(o));
  const merge=(target:Owner,source:Owner,key=randomUUID(),expectedVersion=2,expectedGuestVersion=2)=>request(app).post('/api/v1/baskets/merge').set(header(target))
    .set('Idempotency-Key',key).send({basketId:target.id,guestBasketId:source.id,guestToken:source.token,expectedVersion,expectedGuestVersion});

  it('sets absolute quantities, durably replays mutations and rejects changed retries/stale versions',async()=>{
    const b=await basket(),key=randomUUID();
    const first=(await item(b,ids.sellerProduct,2,1,2500000,key).expect(200)).body.data;
    assert.equal(first.version,2);assert.equal(first.quantity,2);
    assert.deepEqual((await item(b,ids.sellerProduct,2,1,2500000,key).expect(200)).body.data,first);
    await item(b,ids.sellerProduct,3,1,2500000,key).expect(409);
    await item(b,ids.sellerProduct,3,1).expect(409);
    await item(b,ids.sellerProduct,3,2).expect(200);
    const detail=(await read(b).expect(200)).body.data;
    assert.equal(detail.items.length,1);assert.equal(detail.items[0].quantity,3);assert.equal(detail.itemsSubtotalMinor,7500000);
    assert.equal((await rows(pool,'SELECT stock FROM products WHERE id=?',[ids.sellerProduct]))[0]!.stock,100);
  });
  it('serializes identical concurrent retries and competing versioned quantity edits',async()=>{
    const b=await basket(),key=randomUUID();
    const identical=await Promise.all([item(b,ids.sellerProduct,1,1,2500000,key),item(b,ids.sellerProduct,1,1,2500000,key)]);
    assert.deepEqual(identical.map(r=>r.status),[200,200]);assert.deepEqual(identical[0]!.body.data,identical[1]!.body.data);
    const competing=await Promise.all([item(b,ids.sellerProduct,2,2),item(b,ids.sellerProduct,3,2)]);
    assert.deepEqual(competing.map(r=>r.status).sort(),[200,409]);assert.equal((await read(b)).body.data.version,3);
  });
  it('enforces guest/customer ownership and strict quantities, prices and idempotency input',async()=>{
    const g=await basket(true),other=await basket(false,users.other);
    await request(app).post('/api/v1/baskets/items').set(header(other)).set('Idempotency-Key',randomUUID()).send({basketId:g.id,productId:ids.sellerProduct,quantity:1,expectedVersion:1,expectedPriceMinor:2500000}).expect(404);
    for(const quantity of [0,-1,1.5,100])await item(g,ids.sellerProduct,quantity).expect(400);
    await item(g,ids.sellerProduct,1,1,1).expect(409);
    await request(app).post('/api/v1/baskets/items').set(header(g)).send({}).expect(400);
    await item(g).expect(200);assert.ok(!logs.includes(g.token));
  });
  it('rejects unpublished/inactive/suspended/out-of-stock products and safely removes unavailable items',async()=>{
    const b=await basket();await item(b).expect(200);
    await pool.execute('UPDATE products SET published=FALSE WHERE id=?',[ids.sellerProduct]);
    assert.equal((await read(b)).body.data.items[0].currentPriceMinor,null);await quote(b).expect(409);
    const removeKey=randomUUID(),remove=()=>request(app).delete(`/api/v1/baskets/${b.id}/items/${ids.sellerProduct}`).set(header(b)).set('Idempotency-Key',removeKey).send({expectedVersion:2});
    await remove().expect(200);await remove().expect(200);assert.equal((await read(b)).body.data.items.length,0);
    await pool.execute('UPDATE products SET published=TRUE,stock=0 WHERE id=?',[ids.sellerProduct]);await item(b,ids.sellerProduct,1,3).expect(409);
    await pool.execute('UPDATE products SET stock=100 WHERE id=?',[ids.sellerProduct]);
    await pool.execute('UPDATE categories SET active=FALSE WHERE id=?',[users.category]);await item(b,ids.sellerProduct,1,3).expect(409);
    await pool.execute('UPDATE categories SET active=TRUE WHERE id=?',[users.category]);
    await pool.execute("UPDATE sellers SET status='suspended' WHERE id=?",[users.seller]);await item(b,ids.sellerProduct,1,3).expect(409);
  });
  it('enforces 50 distinct products and refuses a merge that would add a 51st item',async()=>{
    const target=await basket(),source=await basket(true);
    for(let i=0;i<50;i++){
      const id=randomUUID();
      await pool.execute(`INSERT INTO products(id,seller_id,created_by,creation_key,creation_hash,category_id,name,description,price_minor,brand,colour,size_metadata,stock,published)
        SELECT ?,NULL,created_by,? ,creation_hash,category_id,name,description,price_minor,brand,colour,size_metadata,100,TRUE FROM products WHERE id=?`,[id,randomUUID(),ids.companyProduct]);
      await pool.execute('INSERT INTO basket_items(basket_id,product_id,quantity,price_minor) VALUES (?,?,1,750000)',[target.id,id]);
    }
    await item(target).expect(409);await item(source).expect(200);
    await merge(target,source,randomUUID(),1,2).expect(409);
    assert.equal((await read(target)).body.data.items.length,50);assert.equal((await read(source)).body.data.items.length,1);
  });
  it('merges matching quantities once under concurrent retries and disables the consumed guest credential',async()=>{
    const target=await basket(),source=await basket(true);await item(target,ids.sellerProduct,2).expect(200);await item(source,ids.sellerProduct,3).expect(200);
    const key=randomUUID(),results=await Promise.all([merge(target,source,key),merge(target,source,key)]);
    assert.deepEqual(results.map(r=>r.status),[200,200]);assert.deepEqual(results[0]!.body.data,results[1]!.body.data);
    const data=(await read(target)).body.data;assert.equal(data.items.length,1);assert.equal(data.items[0].quantity,5);assert.equal(data.version,3);
    await read(source).expect(410);await item(source,ids.sellerProduct,1,3).expect(410);
    await merge(target,source).expect(410);assert.ok(!logs.includes(source.token));
  });
  it('rejects over-limit, unavailable and stale-price merges atomically without consuming the guest basket',async()=>{
    const target=await basket(),source=await basket(true);await item(target,ids.sellerProduct,60).expect(200);await item(source,ids.sellerProduct,40).expect(200);
    await merge(target,source).expect(409);assert.equal((await read(source)).body.data.items[0].quantity,40);
    await item(target,ids.sellerProduct,2,2).expect(200);
    await pool.execute('UPDATE products SET stock=20 WHERE id=?',[ids.sellerProduct]);await merge(target,source,randomUUID(),3,2).expect(409);
    await pool.execute('UPDATE products SET stock=100,price_minor=2500001 WHERE id=?',[ids.sellerProduct]);await merge(target,source,randomUUID(),3,2).expect(409);
    assert.equal((await rows(pool,'SELECT source_basket_id FROM basket_merges')).length,0);assert.equal((await read(target)).body.data.items[0].quantity,2);
  });
  it('allows only one of two customers to consume the same guest basket concurrently',async()=>{
    const first=await basket(),second=await basket(false,users.other),source=await basket(true);await item(source).expect(200);
    const results=await Promise.all([merge(first,source,randomUUID(),1,2),merge(second,source,randomUUID(),1,2)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,410]);
    const quantities=[(await read(first)).body.data,(await read(second)).body.data].flatMap(b=>b.items.map((i:{quantity:number})=>i.quantity));
    assert.deepEqual(quantities,[1]);assert.equal((await rows(pool,'SELECT source_basket_id FROM basket_merges')).length,1);
  });
  it('quotes a mixed seller/company guest basket with one NGN fee, exact allocation, expiry and safe replay',async()=>{
    const b=await basket(true);await item(b,ids.sellerProduct,1).expect(200);await item(b,ids.companyProduct,1,2,750000).expect(200);
    const key=randomUUID(),first=(await quote(b,3,key).expect(201)).body.data;
    assert.equal(first.itemsSubtotalMinor,3250000);assert.equal(first.deliveryFeeMinor,500000);assert.equal(first.totalMinor,3750000);assert.equal(first.currency,'NGN');
    assert.equal(first.allocations.length,2);assert.equal(first.allocations.reduce((s:number,p:{deliveryFeeMinor:number})=>s+p.deliveryFeeMinor,0),500000);
    assert.ok(!('indicativeUsd' in first));assert.equal(Date.parse(first.expiresAt)-Date.parse(first.createdAt),900000);
    assert.deepEqual((await quote(b,3,key).expect(201)).body.data,first);
    await quote(b,3,key,{address:{...address,line1:'Different synthetic address'}}).expect(409);
    await inspect(b,first.id).expect(200);
    assert.equal((await rows(pool,'SELECT stock FROM products WHERE id=?',[ids.sellerProduct]))[0]!.stock,100);
  });
  it('rejects unsupported Lagos addresses, inactive pickup, empty baskets and stale basket versions',async()=>{
    const b=await basket(true);await quote(b,1).expect(409);await item(b).expect(200);
    for(const bad of [{...address,state:'Ogun'},{...address,city:'Abuja'},{...address,country:'US'}])await quote(b,2,randomUUID(),{address:bad}).expect(400);
    await quote(b,2,randomUUID(),{address:undefined}).expect(400);
    await quote(b,2,randomUUID(),{optionId:ids.pickup,address:undefined}).expect(400);
    await quote(b,1).expect(409);
  });
  it('expires quotes and replays their original ID without extending their validity',async()=>{
    const b=await basket();await item(b).expect(200);const key=randomUUID(),q=(await quote(b,2,key).expect(201)).body.data;
    await pool.execute('UPDATE checkout_quotes SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[q.id]);
    assert.equal((await inspect(b,q.id).expect(409)).body.error.code,'QUOTE_EXPIRED');
    assert.equal((await quote(b,2,key).expect(201)).body.data.id,q.id);
    assert.notEqual((await quote(b,2).expect(201)).body.data.id,q.id);
  });
  it('requires acknowledgement of changed catalogue prices and invalidates quotes after basket edits',async()=>{
    const b=await basket();await item(b).expect(200);const q=(await quote(b).expect(201)).body.data;
    await pool.execute('UPDATE products SET price_minor=2600000,version=version+1 WHERE id=?',[ids.sellerProduct]);
    const detail=(await read(b)).body.data;assert.equal(detail.items[0].priceChanged,true);assert.equal(detail.itemsSubtotalMinor,2600000);assert.equal(detail.canQuote,false);
    assert.equal((await quote(b).expect(409)).body.error.code,'PRICE_CHANGED');await inspect(b,q.id).expect(409);
    await item(b,ids.sellerProduct,1,2,2600000).expect(200);const updated=(await quote(b,3).expect(201)).body.data;assert.equal(updated.totalMinor,3100000);
    await item(b,ids.sellerProduct,2,3,2600000).expect(200);assert.equal((await inspect(b,updated.id).expect(409)).body.error.code,'QUOTE_STALE');
  });
  it('invalidates existing quotes on stock, category, suspension and delivery configuration changes',async()=>{
    const b=await basket();await item(b).expect(200);const q=(await quote(b).expect(201)).body.data;
    await pool.execute('UPDATE products SET stock=0 WHERE id=?',[ids.sellerProduct]);await inspect(b,q.id).expect(409);await pool.execute('UPDATE products SET stock=100 WHERE id=?',[ids.sellerProduct]);
    await pool.execute('UPDATE categories SET active=FALSE WHERE id=?',[users.category]);await inspect(b,q.id).expect(409);await pool.execute('UPDATE categories SET active=TRUE WHERE id=?',[users.category]);
    await pool.execute("UPDATE sellers SET status='suspended' WHERE id=?",[users.seller]);await inspect(b,q.id).expect(409);await pool.execute("UPDATE sellers SET status='approved' WHERE id=?",[users.seller]);
    await pool.execute('UPDATE delivery_options SET active=FALSE,version=version+1 WHERE id=?',[ids.ikeja]);await inspect(b,q.id).expect(409);
  });
  it('manages Lagos zones and pickup only as administrator with version/audit controls',async()=>{
    const body={code:'test-pickup',kind:'pickup',name:'Synthetic pickup',city:'Ikeja',address:'2 Synthetic Street',feeMinor:25000,estimate:'Synthetic estimate',active:true};
    await request(app).post('/api/v1/admin/delivery-options').set('Authorization',bearer()).send(body).expect(403);
    const created=(await request(app).post('/api/v1/admin/delivery-options').set('Authorization',bearer(users.admin)).send(body).expect(201)).body.data;
    await request(app).post('/api/v1/admin/delivery-options').set('Authorization',bearer(users.admin)).send(body).expect(409);
    const update=()=>request(app).put(`/api/v1/admin/delivery-options/${created.id}`).set('Authorization',bearer(users.admin)).send({...body,active:false,expectedVersion:1});
    await update().expect(200);await update().expect(409);
    const config=(await request(app).get('/api/v1/checkout/options').expect(200)).body.data;
    assert.equal(config.options.length,4);assert.ok(!config.options.some((o:{kind:string})=>o.kind==='pickup'));
    const audit=await rows(pool,'SELECT action_code FROM checkout_audit');assert.equal(audit.length,2);
    await request(app).put(`/api/v1/admin/delivery-options/${ids.pickup}`).set('Authorization',bearer(users.admin)).send({...body,address:null,active:true,expectedVersion:1}).expect(400);
  });
  it('quotes pickup after explicit administrator configuration without accepting a delivery address',async()=>{
    await request(app).put(`/api/v1/admin/delivery-options/${ids.pickup}`).set('Authorization',bearer(users.admin))
      .send({code:'sample-pickup',kind:'pickup',name:'Synthetic pickup',city:'Ikeja',address:'2 Synthetic Street',feeMinor:25000,estimate:'Synthetic only',active:true,expectedVersion:1}).expect(200);
    const b=await basket(true);await item(b).expect(200);
    await quote(b,2,randomUUID(),{optionId:ids.pickup}).expect(400);
    const q=(await quote(b,2,randomUUID(),{optionId:ids.pickup,address:undefined}).expect(201)).body.data;
    assert.equal(q.fulfilment.kind,'pickup');assert.equal(q.fulfilment.address,'2 Synthetic Street');assert.equal(q.totalMinor,2525000);
  });
  it('keeps USD unset until admin configuration and snapshots an indicative rounded rate without USD settlement',async()=>{
    const b=await basket();await item(b).expect(200);
    await request(app).put('/api/v1/admin/checkout-settings').set('Authorization',bearer()).send({ngnMinorPerUsd:160000,expectedVersion:1}).expect(403);
    await request(app).put('/api/v1/admin/checkout-settings').set('Authorization',bearer(users.admin)).send({ngnMinorPerUsd:160000,expectedVersion:1}).expect(200);
    const q=(await quote(b).expect(201)).body.data;assert.equal(q.currency,'NGN');assert.equal(q.totalMinor,3000000);assert.equal(q.indicativeUsd.totalMinor,1875);assert.equal(q.indicativeUsd.indicative,true);
    assert.match(q.indicativeUsd.rateUpdatedAt,/Z$/);assert.equal(q.indicativeUsd.ngnMinorPerUsd,160000);
    await request(app).put('/api/v1/admin/checkout-settings').set('Authorization',bearer(users.admin)).send({ngnMinorPerUsd:170000,expectedVersion:1}).expect(409);
    await request(app).put('/api/v1/admin/checkout-settings').set('Authorization',bearer(users.admin)).send({ngnMinorPerUsd:null,expectedVersion:2}).expect(200);
    await inspect(b,q.id).expect(409);assert.ok(!('indicativeUsd' in (await quote(b).expect(201)).body.data));
  });
  it('isolates private quote snapshots across guest/customer accounts and revoked sessions',async()=>{
    const g=await basket(true),other=await basket(true),customer=await basket();await item(g).expect(200);const q=(await quote(g).expect(201)).body.data;
    await inspect(other,q.id).expect(404);await inspect(customer,q.id).expect(404);await request(app).get(`/api/v1/checkout/quotes/${q.id}`).expect(401);
    await item(customer).expect(200);const cq=(await quote(customer).expect(201)).body.data;
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE user_id=?',[users.seller]);await inspect(customer,cq.id).expect(401);
    assert.ok(!logs.includes(g.token));assert.ok(!logs.includes(address.line1));
  });
  it('recovers additive migration recording and service restart with retained basket/quote/idempotency data',async()=>{
    const b=await basket(true);await item(b).expect(200);
    await request(app).put('/api/v1/admin/checkout-settings').set('Authorization',bearer(users.admin)).send({ngnMinorPerUsd:160000,expectedVersion:1}).expect(200);
    const key=randomUUID(),q=(await quote(b,2,key).expect(201)).body.data;
    await pool.execute("DELETE FROM schema_migrations WHERE id='006_basket_checkout'");await migrate(pool);await checkReady(pool);
    const restarted=new CheckoutService(new BasketRepository(pool));
    assert.deepEqual(await restarted.quote({guestToken:b.token},{basketId:b.id,expectedVersion:2,optionId:ids.ikeja,address},key),q);
    assert.equal((await restarted.inspectQuote({guestToken:b.token},q.id)).id,q.id);
    assert.equal((await rows(pool,'SELECT id FROM checkout_quotes')).length,1);
    assert.equal((await rows(pool,'SELECT ngn_minor_per_usd FROM checkout_settings'))[0]!.ngn_minor_per_usd,'160000');
  });
  it('rolls back item and quote writes when durable operation recording fails',async()=>{
    class FailingRepository extends BasketRepository {
      override async remember(_db:Connection,_basketId:string,_key:string,_fingerprint:string,_result:unknown):Promise<void>{throw new Error('Synthetic persistence failure');}
    }
    const b=await basket(true),repository=new FailingRepository(pool),service=new BasketService(repository);
    await assert.rejects(service.setItem({guestToken:b.token},{basketId:b.id,productId:ids.sellerProduct,quantity:1,expectedVersion:1,expectedPriceMinor:2500000},randomUUID()));
    assert.equal((await read(b)).body.data.version,1);assert.equal((await read(b)).body.data.items.length,0);
    await item(b).expect(200);const checkout=new CheckoutService(repository);
    await assert.rejects(checkout.quote({guestToken:b.token},{basketId:b.id,expectedVersion:2,optionId:ids.ikeja,address},randomUUID()));
    assert.equal((await rows(pool,'SELECT id FROM checkout_quotes')).length,0);
  });
  it('waits for a real seller suspension lock and rejects a quote after the suspension commits',async()=>{
    const b=await basket(true);await item(b).expect(200);const db=await pool.getConnection();
    try{
      await db.beginTransaction();await db.execute('SELECT id FROM sellers WHERE id=? FOR UPDATE',[users.seller]);
      const pending=new CheckoutService(new BasketRepository(pool)).quote({guestToken:b.token},{basketId:b.id,expectedVersion:2,optionId:ids.ikeja,address},randomUUID());
      await db.execute("UPDATE sellers SET status='suspended' WHERE id=?",[users.seller]);await db.commit();await assert.rejects(pending);
    }finally{await db.rollback();db.release();}
    assert.equal((await rows(pool,'SELECT id FROM checkout_quotes')).length,0);
  });
});
