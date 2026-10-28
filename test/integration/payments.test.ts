import 'dotenv/config';
import {strict as assert} from 'node:assert';
import {randomUUID,createHmac} from 'node:crypto';
import request from 'supertest';
import {loadTestDatabase} from '../../src/config.js';
import {createPool,assertMySQL,checkReady,type DatabasePool} from '../../src/db/database.js';
import {seedTest,migrate} from '../../src/db/migrations.js';
import {rows,AuthRepository,type Connection} from '../../src/auth/repository.js';
import {AuthService} from '../../src/auth/service.js';
import {digest,newToken,unseal} from '../../src/auth/crypto.js';
import {catalogueFixtureIds as users,seedCatalogueFixtures} from '../../src/catalogue/fixtures.js';
import {basketFixtureIds as ids,seedBasketFixtures} from '../../src/baskets/fixtures.js';
import {basketCleanup} from '../../src/baskets/schema.js';
import {BasketService} from '../../src/baskets/service.js';
import {CheckoutService} from '../../src/baskets/checkout-service.js';
import {OrderRepository} from '../../src/orders/repository.js';
import {OrderService,type OrderActor} from '../../src/orders/service.js';
import {PaymentService} from '../../src/payments/service.js';
import {FakePaymentProvider} from '../../src/payments/fake.js';
import type {InitializeInput,VerifiedPayment} from '../../src/payments/provider.js';
import {createApp} from '../../src/app.js';
import {createLogger} from '../../src/logger.js';
import {EmailWorker,type EmailMessage,type EmailTransport} from '../../src/email/worker.js';

const key=Buffer.alloc(32,7),address={recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG' as const};
type Prepared={actor:OrderActor;id:string;orderToken?:string};
describe('B07 real MySQL payments, webhook reconciliation and receipts',function(){
  this.timeout(30000);
  let pool:DatabasePool,repo:OrderRepository,orders:OrderService,payments:PaymentService,provider:StubProvider,app:ReturnType<typeof createApp>,auth:AuthService,logs='';
  const tokens=new Map<string,string>();
  class StubProvider extends FakePaymentProvider{
    inits=0;verifies=0;timeoutInit=false;timeoutVerify=false;pending=false;
    transform:(v:VerifiedPayment)=>VerifiedPayment=v=>v;
    onInitialize?:()=>Promise<void>;onVerify?:()=>Promise<void>;
    override async initialize(input:InitializeInput){this.inits++;await this.onInitialize?.();const result=await super.initialize(input);if(this.timeoutInit)throw new Error('Synthetic lost initialization response');return result;}
    override async verify(reference:string){this.verifies++;await this.onVerify?.();if(this.timeoutVerify)throw new Error('Synthetic verify timeout');const result=await super.verify(reference);return this.transform({...result,status:this.pending?'pending':result.status});}
  }
  before(async()=>{pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);await seedTest(pool);repo=new OrderRepository(pool);orders=new OrderService(repo);auth=new AuthService(new AuthRepository(pool),key);});
  beforeEach(async()=>{
    for(const t of basketCleanup)await pool.query(`DELETE FROM ${t}`);await pool.execute('DELETE FROM email_jobs');await seedCatalogueFixtures(pool);await seedBasketFixtures(pool);await pool.execute('DELETE FROM auth_rate_limits');logs='';tokens.clear();
    provider=new StubProvider(pool,key);payments=new PaymentService(repo,provider,key);
    app=createApp({auth,payments:provider,ready:()=>checkReady(pool),logger:createLogger('info',{write:chunk=>{logs+=chunk;}})});
    for(const id of [users.seller,users.other,users.admin]){const session=randomUUID(),token=newToken();tokens.set(id,token);
      await pool.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 1 HOUR))',[session,id]);
      await pool.execute("INSERT INTO session_tokens(token_hash,session_id,kind,expires_at) VALUES (?,?,'access',DATE_ADD(NOW(6),INTERVAL 1 HOUR))",[digest(token),session]);}
  });
  after(async()=>{if(pool){for(const t of basketCleanup)await pool.query(`DELETE FROM ${t}`);await pool.end();}});
  async function prepare(guest=false):Promise<Prepared>{
    const actor=guest?undefined:await auth.authenticate(tokens.get(users.seller)!);
    const baskets=new BasketService(repo),basket=(await baskets.create(actor)).basket as {id:string;version:number;guestToken?:string};
    const owner=actor?{principal:actor}:{guestToken:basket.guestToken!};
    await baskets.setItem(owner,{basketId:basket.id,productId:ids.sellerProduct,quantity:1,expectedVersion:Number(basket.version),expectedPriceMinor:2500000},randomUUID());
    const q=await new CheckoutService(repo).quote(owner,{basketId:basket.id,expectedVersion:Number(basket.version)+1,optionId:ids.ikeja,address},randomUUID());
    const order=await orders.create(owner,{basketId:basket.id,quoteId:String(q.id),paymentMethod:'online'},randomUUID());
    return {id:String(order.id),actor:actor?{principal:actor}:{orderToken:String(order.orderToken)},...(guest?{orderToken:String(order.orderToken)}:{})};
  }
  const headers=(p:Prepared)=>p.orderToken?{'X-Order-Token':p.orderToken}:{Authorization:`Bearer ${tokens.get(users.seller)}`};
  const init=(p:Prepared,k=randomUUID())=>request(app).post('/api/v1/payments/initialize').set(headers(p)).set('Idempotency-Key',k).send({orderId:p.id,...(p.orderToken?{email:'guest@example.test'}:{})});
  const verify=(p:Prepared,reference:string)=>request(app).post('/api/v1/payments/verify').set(headers(p)).send({orderId:p.id,reference});
  const receipt=(p:Prepared)=>request(app).get(`/api/v1/orders/${p.id}/receipt`).set(headers(p));
  const stock=async()=>Number((await rows(pool,'SELECT stock FROM products WHERE id=?',[ids.sellerProduct]))[0]!.stock);
  const due=(p:Prepared)=>pool.execute('UPDATE orders SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[p.id]);
  const webhook=(raw:string,valid=true)=>request(app).post('/api/v1/payments/webhooks/paystack').set('Content-Type','application/json')
    .set('x-paystack-signature',valid?createHmac('sha512','b07-public-synthetic-webhook-secret').update(raw).digest('hex'):'0'.repeat(128)).send(raw);

  it('initializes one server-authoritative reference under concurrent identical keys and rejects changed retries',async()=>{
    const p=await prepare(),k=randomUUID();const results=await Promise.all([init(p,k),init(p,k)]);assert.deepEqual(results.map(r=>r.status),[200,200]);
    assert.equal(results[0]!.body.data.reference,results[1]!.body.data.reference);assert.equal(provider.inits,1);
    assert.equal(results[0]!.body.data.amountMinor,3000000);assert.equal((await init(p).expect(409)).body.error.code,'IDEMPOTENCY_CONFLICT');
    await request(app).post('/api/v1/payments/initialize').set(headers(p)).set('Idempotency-Key',k).send({orderId:p.id,amount:1}).expect(400);
    assert.equal((await rows(pool,'SELECT * FROM payments')).length,1);
  });
  it('confirms payment atomically with consumed inventory, one receipt, capture ledger, email and paid units',async()=>{
    const p=await prepare(),reference=(await init(p)).body.data.reference;
    assert.equal((await receipt(p).expect(409)).body.error.code,'RECEIPT_NOT_READY');
    const r=(await verify(p,reference).expect(200)).body.data;assert.equal(r.status,'paid');assert.equal(await stock(),99);
    assert.equal((await orders.inspect(p.actor,p.id)).status,'paid');assert.equal((await rows(pool,'SELECT state FROM inventory_reservations WHERE order_id=?',[p.id]))[0]!.state,'consumed');
    for(const table of ['payment_receipts','payment_ledger','payment_email_jobs'])assert.equal((await rows(pool,`SELECT * FROM ${table}`)).length,1);
    assert.equal(Number((await rows(pool,'SELECT paid_units_sold FROM products WHERE id=?',[ids.sellerProduct]))[0]!.paid_units_sold),1);
    const download=await receipt(p).expect(200);assert.match(download.headers['content-disposition']!,/attachment/);assert.equal(download.body.data.provider,'fake');
    const job=(await rows(pool,'SELECT payload FROM email_jobs WHERE id=(SELECT email_job_id FROM payment_email_jobs)'))[0]!;
    const email=unseal(job.payload,key) as EmailMessage;assert.equal(email.purpose,'receipt');assert.ok(!JSON.stringify(email).includes(p.orderToken??'not-a-secret'));
  });
  it('deduplicates concurrent verification, receipt and ledger writes across service reconstruction',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;
    await Promise.all([payments.verify(p.actor,{orderId:p.id,reference}),new PaymentService(new OrderRepository(pool),provider,key).verify(p.actor,{orderId:p.id,reference})]);
    await verify(p,reference).expect(200);assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,1);assert.equal((await rows(pool,'SELECT * FROM payment_ledger')).length,1);
    assert.equal(Number((await rows(pool,'SELECT paid_units_sold FROM products WHERE id=?',[ids.sellerProduct]))[0]!.paid_units_sold),1);
  });
  it('verifies signatures over raw whitespace, rejects forged/tampered payloads and schedules duplicate webhooks durably',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;
    const raw=`{ "event": "charge.success", "data": {"reference":"${reference}","amount":1} }`;
    await webhook(raw,false).expect(401);assert.equal((await rows(pool,'SELECT * FROM payment_webhooks')).length,0);
    await webhook(raw).expect(200);await webhook(raw).expect(200);assert.equal(provider.verifies,0);
    assert.equal((await rows(pool,'SELECT * FROM payment_webhooks')).length,1);assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,0);
    await payments.reconcileOne();assert.equal((await receipt(p)).body.data.totalMinor,3000000);assert.equal(provider.verifies,1);
    await webhook(raw).expect(200);assert.equal(await payments.reconcileOne(),false);
  });
  it('does not trust callback status or a webhook amount and leaves browser-only orders unpaid',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;
    await request(app).post('/api/v1/payments/verify').set(headers(p)).send({orderId:p.id,reference,status:'success',amount:1}).expect(400);
    await request(app).get(`/api/v1/payments/callback?reference=${reference}&status=success`).expect(404);
    assert.equal((await orders.inspect(p.actor,p.id)).status,'pending_payment');assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,0);
  });
  it('quarantines wrong amount, currency, reference, email, order metadata and provider domain without receipts',async()=>{
    const changes:((v:VerifiedPayment)=>VerifiedPayment)[]=[v=>({...v,amountMinor:1}),v=>({...v,currency:'USD'}),v=>({...v,reference:'wrong-ref'}),
      v=>({...v,email:'wrong@example.test'}),v=>({...v,orderId:randomUUID()}),v=>({...v,domain:'live'})];
    for(const change of changes){const p=await prepare(true),reference=(await init(p)).body.data.reference;provider.transform=change;
      const response=(await verify(p,reference).expect(200)).body.data;assert.equal(response.status,'review');assert.equal(response.reviewReason,'PROVIDER_DETAILS_MISMATCH');}
    assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,0);assert.equal((await rows(pool,'SELECT * FROM payment_ledger')).length,0);
    const review=await request(app).get('/api/v1/admin/payments/review').set('Authorization',`Bearer ${tokens.get(users.admin)}`).expect(200);
    assert.equal(review.body.data.items.length,changes.length);assert.ok(review.body.data.items[0].observations.length>0);
    await request(app).get('/api/v1/admin/payments/review').set('Authorization',`Bearer ${tokens.get(users.other)}`).expect(403);
  });
  it('recovers a lost initialization response with the same persisted reference and no second provider initialize',async()=>{
    const p=await prepare(true),k=randomUUID();provider.timeoutInit=true;
    const first=(await init(p,k).expect(200)).body.data;assert.equal(first.status,'initializing');assert.equal(first.authorizationUrl,null);
    assert.equal((await init(p,k)).body.data.reference,first.reference);assert.equal(provider.inits,1);
    const restarted=new PaymentService(new OrderRepository(pool),new FakePaymentProvider(pool,key),key);
    assert.equal((await restarted.verify(p.actor,{orderId:p.id,reference:first.reference})).status,'paid');
  });
  it('keeps verification timeouts retryable without false paid state and recovers via worker',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;provider.timeoutVerify=true;
    await verify(p,reference).expect(503);assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,0);
    await pool.execute('UPDATE payments SET next_check_at=UTC_TIMESTAMP(6) WHERE reference=?',[reference]);await payments.reconcileOne();
    assert.equal((await orders.inspect(p.actor,p.id)).status,'pending_payment');provider.timeoutVerify=false;
    await pool.execute('UPDATE payments SET next_check_at=UTC_TIMESTAMP(6) WHERE reference=?',[reference]);await payments.reconcileOne();assert.equal((await receipt(p)).status,200);
  });
  it('runs initialization and verification network boundaries with no order transaction lock held',async()=>{
    const p=await prepare(true);
    const unlocked=async()=>{const db=await pool.getConnection();try{await db.query('SET innodb_lock_wait_timeout=1');await db.beginTransaction();
      await db.execute('SELECT id FROM orders WHERE id=? FOR UPDATE',[p.id]);await db.commit();}finally{await db.rollback();db.release();}};
    provider.onInitialize=unlocked;provider.onVerify=unlocked;const reference=(await init(p).expect(200)).body.data.reference;await verify(p,reference).expect(200);
  });
  it('flags success after expiry without resurrecting stock or issuing a paid receipt',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;await due(p);
    const response=(await verify(p,reference).expect(200)).body.data;assert.equal(response.status,'review');assert.equal(response.reviewReason,'LATE_OR_TERMINAL_PAYMENT');
    assert.equal(await stock(),100);assert.equal((await orders.inspect(p.actor,p.id)).status,'expired');assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,0);
  });
  it('flags success after cancellation or failure and never re-reserves the released last unit',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;
    await orders.transition(p.actor,p.id,{status:'cancelled',expectedVersion:1,reasonCode:'customer_request'});
    const other=await prepare(true);assert.equal(await stock(),99);
    assert.equal((await verify(p,reference)).body.data.status,'review');assert.equal(await stock(),99);assert.equal((await orders.inspect(other.actor,other.id)).status,'pending_payment');
    const failed=await prepare(true),failedRef=(await init(failed)).body.data.reference;
    const administrator=await auth.authenticate(tokens.get(users.admin)!);
    await orders.transition({principal:administrator},failed.id,{status:'failed',expectedVersion:1,reasonCode:'checkout_failure'},true);
    assert.equal((await verify(failed,failedRef)).body.data.reviewReason,'LATE_OR_TERMINAL_PAYMENT');assert.equal(await stock(),99);
  });
  it('quarantines a provider transaction ID reused for another order',async()=>{
    const first=await prepare(true),firstRef=(await init(first)).body.data.reference;await verify(first,firstRef).expect(200);
    const providerId=String((await rows(pool,'SELECT provider_transaction_id FROM payments WHERE reference=?',[firstRef]))[0]!.provider_transaction_id);
    const second=await prepare(true),secondRef=(await init(second)).body.data.reference;provider.transform=v=>({...v,id:providerId});
    assert.equal((await verify(second,secondRef)).body.data.reviewReason,'PROVIDER_TRANSACTION_REUSED');
    assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,1);assert.equal((await rows(pool,'SELECT * FROM payment_ledger')).length,1);
  });
  it('serializes expiry/cancellation against payment; only the winning lifecycle can consume or release',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;
    const results=await Promise.allSettled([payments.verify(p.actor,{orderId:p.id,reference}),orders.transition(p.actor,p.id,{status:'cancelled',expectedVersion:1,reasonCode:'customer_request'})]);
    assert.ok(results.some(r=>r.status==='fulfilled'));const status=(await orders.inspect(p.actor,p.id)).status;
    assert.ok(status==='paid'||status==='cancelled');assert.equal(await stock(),status==='paid'?99:100);
    assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,status==='paid'?1:0);
  });
  it('rechecks expiry after waiting for a product lock during successful confirmation',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;
    await pool.execute('UPDATE orders SET expires_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 2 SECOND) WHERE id=?',[p.id]);
    const blocker=await pool.getConnection();try{
      await blocker.beginTransaction();await blocker.execute('SELECT id FROM products WHERE id=? FOR UPDATE',[ids.sellerProduct]);
      let complete=false;const pending=payments.verify(p.actor,{orderId:p.id,reference}).then(r=>{complete=true;return r;});
      await new Promise(resolve=>setTimeout(resolve,2100));assert.equal(complete,false);
      await blocker.commit();await pending;
    }finally{await blocker.rollback();blocker.release();}
    assert.equal((await orders.inspect(p.actor,p.id)).status,'expired');assert.equal(await stock(),100);
  });
  it('rolls all settlement effects back on persistence failure and succeeds once after restart',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;
    class FailingRepository extends OrderRepository{
      override transaction<T>(work:(db:Connection)=>Promise<T>):Promise<T>{return super.transaction(db=>{const execute=db.execute.bind(db);db.execute=((sql:string,...args:unknown[])=>{
        if(sql.includes('INSERT INTO payment_email_jobs'))throw new Error('Synthetic settlement outbox failure');return Reflect.apply(execute,db,[sql,...args]);
      })as typeof db.execute;return work(db).finally(()=>{db.execute=execute;});});}
    }
    await assert.rejects(()=>new PaymentService(new FailingRepository(pool),provider,key).verify(p.actor,{orderId:p.id,reference}));
    assert.equal((await orders.inspect(p.actor,p.id)).status,'pending_payment');assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,0);
    assert.equal((await rows(pool,'SELECT state FROM inventory_reservations WHERE order_id=?',[p.id]))[0]!.state,'active');
    await verify(p,reference).expect(200);assert.equal((await rows(pool,'SELECT * FROM payment_email_jobs')).length,1);
  });
  it('protects guest/customer receipts and payment references from other owners, staff and revoked sessions',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;await verify(p,reference).expect(200);
    await request(app).get(`/api/v1/orders/${p.id}/receipt`).expect(401);
    await request(app).get(`/api/v1/orders/${p.id}/receipt`).set('X-Order-Token',newToken()).expect(404);
    for(const user of [users.other,users.admin])await request(app).get(`/api/v1/orders/${p.id}/receipt`).set('Authorization',`Bearer ${tokens.get(user)}`).expect(user===users.admin?403:404);
    const other=await prepare(true);await verify(other,reference).expect(404);
    await request(app).post('/api/v1/payments/verify').set(headers(p)).set('Authorization',`Bearer ${tokens.get(users.seller)}`).send({orderId:p.id,reference}).expect(400);
    assert.ok(!logs.includes(p.orderToken!));
    const c=await prepare();await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE user_id=?',[users.seller]);await receipt(c).expect(401);
  });
  it('leases reconciliation work safely, retries abandoned leases and escalates unresolved attempts after 72 hours',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;provider.pending=true;
    await pool.execute('UPDATE payments SET next_check_at=UTC_TIMESTAMP(6) WHERE reference=?',[reference]);
    const result=await Promise.all([payments.reconcileOne(),payments.reconcileOne()]);assert.equal(result.filter(Boolean).length,1);
    await pool.execute("UPDATE payments SET lease_id=?,lease_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND),next_check_at=UTC_TIMESTAMP(6) WHERE reference=?",[randomUUID(),reference]);
    provider.pending=false;assert.equal(await payments.reconcileOne(),true);assert.equal((await receipt(p)).status,200);
    const other=await prepare(true),otherRef=(await init(other)).body.data.reference;provider.timeoutVerify=true;
    await pool.execute('UPDATE payments SET created_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 73 HOUR),next_check_at=UTC_TIMESTAMP(6) WHERE reference=?',[otherRef]);
    await payments.reconcileOne();assert.equal((await rows(pool,'SELECT review_reason FROM payments WHERE reference=?',[otherRef]))[0]!.review_reason,'PROVIDER_UNRESOLVED');
  });
  it('delivers a paid receipt through the existing encrypted email outbox without duplicating jobs on verify',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;await verify(p,reference).expect(200);
    const sent:EmailMessage[]=[];const transport:EmailTransport={send:async(_id,message)=>{sent.push(message);}};
    assert.equal(await new EmailWorker(new AuthRepository(pool),key,transport).runOne(),true);assert.equal(sent[0]!.purpose,'receipt');
    await verify(p,reference).expect(200);assert.equal(await new EmailWorker(new AuthRepository(pool),key,transport).runOne(),false);
  });
  it('reruns partial migration 008 and preserves payment/receipt state',async()=>{
    const p=await prepare(true),reference=(await init(p)).body.data.reference;await verify(p,reference).expect(200);
    await pool.execute("DELETE FROM schema_migrations WHERE id IN ('008_payments_receipts','009_payment_observations')");await migrate(pool);await checkReady(pool);
    assert.equal((await receipt(p)).body.data.orderId,p.id);assert.equal(await orders.expireOne(),false);assert.equal(await stock(),99);
  });
});
