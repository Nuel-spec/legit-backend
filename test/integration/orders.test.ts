import 'dotenv/config';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { loadTestDatabase } from '../../src/config.js';
import { createPool,assertMySQL,checkReady,type DatabasePool } from '../../src/db/database.js';
import { seedTest,migrate,migrations } from '../../src/db/migrations.js';
import { rows,type Connection,AuthRepository } from '../../src/auth/repository.js';
import { AuthService } from '../../src/auth/service.js';
import { digest,newToken } from '../../src/auth/crypto.js';
import { catalogueFixtureIds as users,seedCatalogueFixtures } from '../../src/catalogue/fixtures.js';
import { basketFixtureIds as ids,seedBasketFixtures } from '../../src/baskets/fixtures.js';
import { basketCleanup } from '../../src/baskets/schema.js';
import { OrderRepository } from '../../src/orders/repository.js';
import { OrderService } from '../../src/orders/service.js';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';

type Owner={id:string;token:string;guest:boolean};
const address={recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'};
describe('B06 real MySQL orders and inventory reservations',function(){
  this.timeout(30000);
  let pool:DatabasePool,app:ReturnType<typeof createApp>,auth:AuthService,service:OrderService,logs='';
  const tokens=new Map<string,string>();
  before(async()=>{
    pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);await seedTest(pool);
    auth=new AuthService(new AuthRepository(pool),Buffer.alloc(32,7));
    app=createApp({auth,ready:()=>checkReady(pool),logger:createLogger('info',{write:chunk=>{logs+=chunk;}})});
    service=new OrderService(new OrderRepository(pool));
  });
  beforeEach(async()=>{
    for(const table of basketCleanup)await pool.query(`DELETE FROM ${table}`);
    await seedCatalogueFixtures(pool);await seedBasketFixtures(pool);await pool.execute('DELETE FROM auth_rate_limits');tokens.clear();logs='';
    for(const id of [users.seller,users.other,users.admin]){
      const session=randomUUID(),token=newToken();tokens.set(id,token);
      await pool.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 1 HOUR))',[session,id]);
      await pool.execute("INSERT INTO session_tokens(token_hash,session_id,kind,expires_at) VALUES (?,?,'access',DATE_ADD(NOW(6),INTERVAL 1 HOUR))",[digest(token),session]);
    }
  });
  after(async()=>{if(pool){for(const table of basketCleanup)await pool.query(`DELETE FROM ${table}`);await pool.end();}});
  const headers=(o:Owner)=>o.guest?{'X-Guest-Token':o.token}:{Authorization:`Bearer ${o.token}`};
  const admin=()=>({Authorization:`Bearer ${tokens.get(users.admin)}`});
  async function basket(guest=false,user:string=users.seller):Promise<Owner>{
    const r=await request(app).post('/api/v1/baskets').set(guest?{}:{Authorization:`Bearer ${tokens.get(user)}`}).send({}).expect(201);
    return {id:r.body.data.id,token:guest?r.body.data.guestToken:tokens.get(user)!,guest};
  }
  const item=(o:Owner,id:string=ids.sellerProduct,version=1,price=2500000)=>request(app).post('/api/v1/baskets/items').set(headers(o)).set('Idempotency-Key',randomUUID())
    .send({basketId:o.id,productId:id,quantity:1,expectedVersion:version,expectedPriceMinor:price});
  async function quote(o:Owner,version=2){return (await request(app).post('/api/v1/checkout/quotes').set(headers(o)).set('Idempotency-Key',randomUUID())
    .send({basketId:o.id,expectedVersion:version,optionId:ids.ikeja,address}).expect(201)).body.data;}
  const checkout=(o:Owner,q:string,key=randomUUID(),paymentMethod='online')=>request(app).post('/api/v1/orders').set(headers(o)).set('Idempotency-Key',key)
    .send({basketId:o.id,quoteId:q,paymentMethod});
  const orderHeader=(o:Owner,tracking?:string)=>o.guest?{'X-Order-Token':tracking!}:{Authorization:`Bearer ${o.token}`};
  const inspect=(o:Owner,id:string,tracking?:string)=>request(app).get(`/api/v1/orders/${id}`).set(orderHeader(o,tracking));
  async function prepared(guest=false){const o=await basket(guest);await item(o).expect(200);return {o,q:await quote(o)};}
  const stock=async()=>Number((await rows(pool,'SELECT stock FROM products WHERE id=?',[ids.sellerProduct]))[0]!.stock);
  const due=async(id:string)=>pool.execute('UPDATE orders SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[id]);

  it('atomically snapshots a mixed order, commissions and one delivery fee, then empties the basket',async()=>{
    const o=await basket();await item(o).expect(200);await item(o,ids.companyProduct,2,750000).expect(200);const q=await quote(o,3);
    const r=(await checkout(o,q.id).expect(201)).body.data;
    assert.equal(r.totalMinor,3750000);assert.equal(r.suborders.length,2);assert.equal(r.status,'pending_payment');
    assert.equal(r.suborders.find((s:{sellerId:string|null})=>s.sellerId!==null).commissionMinor,250000);
    assert.equal(r.suborders.find((s:{sellerId:string|null})=>s.sellerId===null).commissionMinor,0);
    assert.equal(r.suborders.reduce((sum:number,s:{deliveryFeeMinor:number})=>sum+s.deliveryFeeMinor,0),500000);
    assert.equal(await stock(),99);assert.equal((await rows(pool,'SELECT * FROM inventory_reservations WHERE order_id=?',[r.id])).length,2);
    assert.equal((await request(app).get(`/api/v1/baskets/${o.id}`).set(headers(o))).body.data.items.length,0);
    await pool.execute('UPDATE products SET price_minor=1,name=\'Changed\' WHERE id=?',[ids.sellerProduct]);
    assert.equal((await inspect(o,r.id)).body.data.suborders.find((s:{sellerId:string|null})=>s.sellerId!==null).items[0].unitPriceMinor,2500000);
  });
  it('returns one order for concurrent identical checkout keys and conflicts on changed reuse',async()=>{
    const {o,q}=await prepared(),key=randomUUID();const responses=await Promise.all([checkout(o,q.id,key),checkout(o,q.id,key)]);
    assert.deepEqual(responses.map(r=>r.status),[201,201]);assert.deepEqual(responses[0]!.body.data,responses[1]!.body.data);
    assert.equal(await stock(),99);assert.equal((await rows(pool,'SELECT id FROM orders')).length,1);
    assert.equal((await checkout(o,randomUUID(),key).expect(409)).body.error.code,'IDEMPOTENCY_CONFLICT');
    await checkout(o,q.id).expect(409);
  });
  it('lets exactly one competing guest reserve the last unit',async()=>{
    await pool.execute('UPDATE products SET stock=1 WHERE id=?',[ids.sellerProduct]);
    const a=await prepared(true),b=await prepared(true);
    const results=await Promise.all([checkout(a.o,a.q.id),checkout(b.o,b.q.id)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);assert.equal(await stock(),0);
    assert.equal((await rows(pool,"SELECT * FROM inventory_reservations WHERE state='active'")).length,1);
  });
  it('rolls back all order records, stock and basket changes if event persistence fails',async()=>{
    const {o,q}=await prepared(true);
    class FailingRepository extends OrderRepository{
      override transaction<T>(work:(db:Connection)=>Promise<T>):Promise<T>{
        return super.transaction(db=>{const execute=db.execute.bind(db);db.execute=((sql:string,...args:unknown[])=>{
          if(sql.includes('INSERT INTO order_events'))throw new Error('Synthetic event failure');
          return Reflect.apply(execute,db,[sql,...args]);
        }) as typeof db.execute;return work(db).finally(()=>{db.execute=execute;});});
      }
    }
    await assert.rejects(()=>new OrderService(new FailingRepository(pool)).create({guestToken:o.token},{basketId:o.id,quoteId:q.id,paymentMethod:'online'},randomUUID()));
    for(const table of ['orders','order_suborders','order_lines','inventory_reservations','order_events'])assert.equal((await rows(pool,`SELECT * FROM ${table}`)).length,0);
    assert.equal(await stock(),100);assert.equal((await rows(pool,'SELECT * FROM basket_items WHERE basket_id=?',[o.id])).length,1);
    await checkout(o,q.id).expect(201);
  });
  it('replays guest checkout after service restart without storing plaintext tracking secrets',async()=>{
    const {o,q}=await prepared(true),key=randomUUID();const first=(await checkout(o,q.id,key).expect(201)).body.data;
    const replay=await new OrderService(new OrderRepository(pool)).create({guestToken:o.token},{basketId:o.id,quoteId:q.id,paymentMethod:'online'},key);
    assert.deepEqual(replay,first);assert.equal((await inspect(o,first.id,first.orderToken)).status,200);
    const stored=(await rows(pool,'SELECT guest_token_hash,snapshot FROM orders WHERE id=?',[first.id]))[0]!;
    assert.equal(stored.guest_token_hash,digest(first.orderToken));assert.ok(!stored.snapshot.includes(first.orderToken));assert.ok(!logs.includes(first.orderToken));
    assert.ok(!JSON.stringify(await rows(pool,'SELECT result_json FROM basket_operations WHERE operation_key=?',[key])).includes(first.orderToken));
  });
  it('isolates order credentials, other customers, staff and revoked sessions',async()=>{
    const {o,q}=await prepared(true),r=(await checkout(o,q.id)).body.data;
    await request(app).get(`/api/v1/orders/${r.id}`).expect(401);
    await inspect(o,r.id,newToken()).expect(404);
    await request(app).get(`/api/v1/orders/${r.id}`).set('X-Guest-Token',o.token).expect(401);
    await request(app).get(`/api/v1/orders/${r.id}`).set('Authorization',`Bearer ${tokens.get(users.other)}`).expect(404);
    await request(app).get(`/api/v1/orders/${r.id}`).set(admin()).expect(403);
    await request(app).get(`/api/v1/admin/orders/${r.id}`).set(admin()).expect(200);
    await request(app).get(`/api/v1/orders/${r.id}`).set(admin()).set('X-Order-Token',r.orderToken).expect(400);
    const other=await basket(false,users.other);await item(other).expect(200);const oq=await quote(other);const order=(await checkout(other,oq.id)).body.data;
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE user_id=?',[users.other]);await inspect(other,order.id).expect(401);
  });
  it('rejects expired quotes and stock, price, publication, category, seller or configuration changes',async()=>{
    const {o,q}=await prepared(true);
    const changes=[
      ['UPDATE products SET stock=0 WHERE id=?',[ids.sellerProduct],'UPDATE products SET stock=100 WHERE id=?',[ids.sellerProduct]],
      ['UPDATE products SET price_minor=1 WHERE id=?',[ids.sellerProduct],'UPDATE products SET price_minor=2500000 WHERE id=?',[ids.sellerProduct]],
      ['UPDATE products SET published=FALSE WHERE id=?',[ids.sellerProduct],'UPDATE products SET published=TRUE WHERE id=?',[ids.sellerProduct]],
      ['UPDATE categories SET active=FALSE WHERE id=?',[users.category],'UPDATE categories SET active=TRUE WHERE id=?',[users.category]],
      ["UPDATE sellers SET status='suspended' WHERE id=?",[users.seller],"UPDATE sellers SET status='approved' WHERE id=?",[users.seller]],
      ['UPDATE checkout_settings SET version=2 WHERE id=1',[],'UPDATE checkout_settings SET version=1 WHERE id=1',[]],
      ['UPDATE delivery_options SET active=FALSE WHERE id=?',[ids.ikeja],'UPDATE delivery_options SET active=TRUE WHERE id=?',[ids.ikeja]]
    ] as const;
    for(const [sql,args,undo,undoArgs]of changes){await pool.execute(sql,[...args]);await checkout(o,q.id).expect(409);await pool.execute(undo,[...undoArgs]);}
    await pool.execute('UPDATE checkout_quotes SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[q.id]);
    assert.equal((await checkout(o,q.id).expect(409)).body.error.code,'QUOTE_EXPIRED');assert.equal(await stock(),100);
  });
  it('disables COD and rejects injected totals and unauthorised failure/paid transitions',async()=>{
    const {o,q}=await prepared();assert.equal((await checkout(o,q.id,randomUUID(),'cod').expect(400)).body.error.code,'COD_DISABLED');
    await request(app).post('/api/v1/orders').set(headers(o)).set('Idempotency-Key',randomUUID()).send({basketId:o.id,quoteId:q.id,paymentMethod:'online',totalMinor:1}).expect(400);
    const r=(await checkout(o,q.id)).body.data;
    await request(app).patch(`/api/v1/orders/${r.id}/status`).set(headers(o)).send({status:'failed',reasonCode:'checkout_failure',expectedVersion:1}).expect(403);
    await request(app).patch(`/api/v1/admin/orders/${r.id}/status`).set(admin()).send({status:'paid',reasonCode:'administrative',expectedVersion:1}).expect(400);
  });
  it('cancels once, persists release across restart and rejects invalid/stale transitions',async()=>{
    const {o,q}=await prepared();const r=(await checkout(o,q.id)).body.data;
    const cancel=()=>request(app).patch(`/api/v1/orders/${r.id}/status`).set(headers(o)).send({status:'cancelled',reasonCode:'customer_request',expectedVersion:1});
    await cancel().expect(200);await cancel().expect(409);assert.equal(await stock(),100);
    assert.equal(await new OrderService(new OrderRepository(pool)).expireOne(),false);
    assert.equal((await inspect(o,r.id)).body.data.status,'cancelled');
    await request(app).patch(`/api/v1/orders/${r.id}/status`).set(headers(o)).send({status:'cancelled',reasonCode:'customer_request',expectedVersion:2}).expect(409);
  });
  it('releases administrative failure and races expiry workers exactly once',async()=>{
    const a=await prepared(true),ar=(await checkout(a.o,a.q.id)).body.data;
    await request(app).patch(`/api/v1/admin/orders/${ar.id}/status`).set(admin()).send({status:'failed',reasonCode:'checkout_failure',expectedVersion:1}).expect(200);
    assert.equal(await stock(),100);
    const b=await prepared(true),br=(await checkout(b.o,b.q.id)).body.data;await due(br.id);
    const results=await Promise.all([service.expireOne(),new OrderService(new OrderRepository(pool)).expireOne()]);
    assert.equal(results.filter(Boolean).length,1);assert.equal(await stock(),100);
    assert.equal((await rows(pool,'SELECT * FROM order_events WHERE order_id=?',[br.id])).length,2);
  });
  it('serializes cancellation against expiry and lazily releases overdue reads',async()=>{
    const {o,q}=await prepared(true),r=(await checkout(o,q.id)).body.data;await due(r.id);
    const results=await Promise.all([service.expireOne(),request(app).patch(`/api/v1/orders/${r.id}/status`).set('X-Order-Token',r.orderToken)
      .send({status:'cancelled',reasonCode:'customer_request',expectedVersion:1})]);
    assert.ok([200,409].includes((results[1] as request.Response).status));assert.equal(await stock(),100);
    const b=await prepared(true),br=(await checkout(b.o,b.q.id)).body.data;await due(br.id);
    assert.equal((await inspect(b.o,br.id,br.orderToken)).body.data.status,'expired');assert.equal(await stock(),100);
  });
  it('protects reservation release capacity against administrator stock corrections',async()=>{
    const {o,q}=await prepared(),r=(await checkout(o,q.id)).body.data;
    const version=Number((await rows(pool,'SELECT version FROM products WHERE id=?',[ids.sellerProduct]))[0]!.version);
    const result=await request(app).patch(`/api/v1/admin/products/${ids.sellerProduct}/stock`).set(admin()).set('Idempotency-Key',randomUUID())
      .send({delta:999999901,expectedVersion:version,reasonCode:'restock'}).expect(409);
    assert.equal(result.body.error.code,'STOCK_OUT_OF_RANGE');await due(r.id);await service.expireOne();assert.equal(await stock(),100);
  });
  it('rolls back a failed release and recovers it exactly once after restart',async()=>{
    const {o,q}=await prepared(true),r=(await checkout(o,q.id)).body.data;await due(r.id);
    class FailingReleaseRepository extends OrderRepository{
      override transaction<T>(work:(db:Connection)=>Promise<T>):Promise<T>{
        return super.transaction(db=>{const execute=db.execute.bind(db);db.execute=((sql:string,...args:unknown[])=>{
          if(sql.includes('INSERT INTO order_events'))throw new Error('Synthetic release event failure');
          return Reflect.apply(execute,db,[sql,...args]);
        }) as typeof db.execute;return work(db).finally(()=>{db.execute=execute;});});
      }
    }
    await assert.rejects(()=>new OrderService(new FailingReleaseRepository(pool)).expireOne());
    assert.equal(await stock(),99);assert.equal((await rows(pool,'SELECT status FROM orders WHERE id=?',[r.id]))[0]!.status,'pending_payment');
    assert.equal((await rows(pool,'SELECT state FROM inventory_reservations WHERE order_id=?',[r.id]))[0]!.state,'active');
    assert.equal(await new OrderService(new OrderRepository(pool)).expireOne(),true);assert.equal(await stock(),100);assert.equal(await service.expireOne(),false);
  });
  it('waits for a catalogue stock lock and rechecks committed stock before reservation',async()=>{
    const {o,q}=await prepared(true),blocker=await pool.getConnection();
    try{
      await blocker.beginTransaction();await blocker.execute('SELECT id FROM products WHERE id=? FOR UPDATE',[ids.sellerProduct]);
      let completed=false;const pending=checkout(o,q.id).then(r=>{completed=true;return r;});
      await new Promise(resolve=>setTimeout(resolve,80));assert.equal(completed,false);
      await blocker.execute('UPDATE products SET stock=0 WHERE id=?',[ids.sellerProduct]);await blocker.commit();
      assert.equal((await pending).status,409);assert.equal((await rows(pool,'SELECT id FROM orders')).length,0);
    }finally{await blocker.rollback();blocker.release();}
  });
  it('recovers partial migration 007 and retains immutable applied checksums and order data',async()=>{
    const {o,q}=await prepared(true),r=(await checkout(o,q.id)).body.data;
    await pool.execute("DELETE FROM schema_migrations WHERE id='007_orders_reservations'");await migrate(pool);await checkReady(pool);
    assert.equal((await inspect(o,r.id,r.orderToken)).body.data.id,r.id);
    for(const m of migrations)assert.equal((await rows(pool,'SELECT checksum FROM schema_migrations WHERE id=?',[m.id]))[0]!.checksum,m.checksum);
  });
});
