import 'dotenv/config';
import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import request from 'supertest';
import {loadTestDatabase} from '../../src/config.js';
import {createPool,assertMySQL,checkReady,type DatabasePool} from '../../src/db/database.js';
import {seedTest,migrate} from '../../src/db/migrations.js';
import {rows,AuthRepository} from '../../src/auth/repository.js';
import {AuthService,type Principal} from '../../src/auth/service.js';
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
import {FulfilmentService} from '../../src/fulfilment/service.js';
import type {RefundInput,RefundResult} from '../../src/fulfilment/provider.js';
import {createApp} from '../../src/app.js';
import {createLogger} from '../../src/logger.js';
import {EmailWorker,type EmailMessage} from '../../src/email/worker.js';

const key=Buffer.alloc(32,8),address={recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG' as const};
type Prepared={actor:OrderActor;id:string;suborderId:string;orderToken?:string;reference:string};
describe('B08 real MySQL fulfilment, returns and refund recovery',function(){
  this.timeout(30000);
  let pool:DatabasePool,repo:OrderRepository,orders:OrderService,payments:PaymentService,provider:Stub,service:FulfilmentService,auth:AuthService,admin:Principal;
  let app:ReturnType<typeof createApp>;const tokens=new Map<string,string>();
  class Stub extends FakePaymentProvider{
    creates=0;lost=false;pending=false;fail=false;timeout=false;
    transform:(r:RefundResult)=>RefundResult=r=>r;onCreate?:()=>Promise<void>;
    override async createRefund(input:RefundInput){this.creates++;await this.onCreate?.();const r=await super.createRefund(input);
      if(this.pending)await pool.execute("UPDATE fake_refunds SET status='processing' WHERE intent_id=?",[input.intentId]);
      if(this.lost)throw new Error('Lost refund response');return this.transform({...r,status:this.pending?'processing':this.fail?'failed':r.status});}
    override async findRefund(input:RefundInput,id:string|null){if(this.timeout)throw new Error('Verify timeout');const r=await super.findRefund(input,id);return r?this.transform(r):r;}
  }
  before(async()=>{pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);await seedTest(pool);repo=new OrderRepository(pool);orders=new OrderService(repo);auth=new AuthService(new AuthRepository(pool),key);});
  beforeEach(async()=>{
    for(const t of basketCleanup)await pool.query(`DELETE FROM ${t}`);await pool.execute('DELETE FROM email_jobs');await seedCatalogueFixtures(pool);await seedBasketFixtures(pool);await pool.execute('DELETE FROM auth_rate_limits');
    tokens.clear();provider=new Stub(pool,key);payments=new PaymentService(repo,provider,key);service=new FulfilmentService(repo,provider,key);
    app=createApp({auth,payments:provider,ready:()=>checkReady(pool),logger:createLogger('silent')});
    for(const id of [users.seller,users.other,users.admin]){const session=randomUUID(),token=newToken();tokens.set(id,token);
      await pool.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 1 HOUR))',[session,id]);
      await pool.execute("INSERT INTO session_tokens(token_hash,session_id,kind,expires_at) VALUES (?,?,'access',DATE_ADD(NOW(6),INTERVAL 1 HOUR))",[digest(token),session]);}
    admin=await auth.authenticate(tokens.get(users.admin)!);
  });
  after(async()=>{if(pool){for(const t of basketCleanup)await pool.query(`DELETE FROM ${t}`);await pool.end();}});
  async function prepare(quantity=1,guest=true,paid=true,pickup=false,mixed=false):Promise<Prepared>{
    const actor=guest?undefined:await auth.authenticate(tokens.get(users.seller)!);
    const baskets=new BasketService(repo),basket=(await baskets.create(actor)).basket as {id:string;version:number;guestToken?:string};
    const owner=actor?{principal:actor}:{guestToken:basket.guestToken!};
    await baskets.setItem(owner,{basketId:basket.id,productId:ids.sellerProduct,quantity,expectedVersion:Number(basket.version),expectedPriceMinor:2500000},randomUUID());
    if(mixed)await baskets.setItem(owner,{basketId:basket.id,productId:ids.otherProduct,quantity:1,expectedVersion:Number(basket.version)+1,expectedPriceMinor:1000000},randomUUID());
    if(pickup)await pool.execute("UPDATE delivery_options SET active=TRUE,fee_minor=10000,address='Synthetic test pickup' WHERE id=?",[ids.pickup]);
    const q=await new CheckoutService(repo).quote(owner,{basketId:basket.id,expectedVersion:Number(basket.version)+(mixed?2:1),optionId:pickup?ids.pickup:ids.ikeja,...(!pickup?{address}:{})},randomUUID());
    const o=await orders.create(owner,{basketId:basket.id,quoteId:String(q.id),paymentMethod:'online'},randomUUID());
    const orderActor:OrderActor=actor?{principal:actor}:{orderToken:String(o.orderToken)};
    const payment=await payments.initialize(orderActor,{orderId:String(o.id),...(guest?{email:'guest@example.test'}:{})},randomUUID());
    if(paid)await payments.verify(orderActor,{orderId:String(o.id),reference:payment.reference});
    return {actor:orderActor,id:String(o.id),suborderId:(o.suborders as {id:string}[])[0]!.id,reference:payment.reference,...(guest?{orderToken:String(o.orderToken)}:{})};
  }
  const ah=()=>({Authorization:`Bearer ${tokens.get(users.admin)}`});
  const ownerHeaders=(p:Prepared)=>p.orderToken?{'X-Order-Token':p.orderToken}:{Authorization:`Bearer ${tokens.get(users.seller)}`};
  const stock=async()=>Number((await rows(pool,'SELECT stock FROM products WHERE id=?',[ids.sellerProduct]))[0]!.stock);
  async function transition(p:Prepared,status:'processing'|'shipped'|'delivered'|'ready_for_pickup'|'collected',v:number){return service.transition(admin,p.suborderId,{status,expectedVersion:v,reasonCode:'company_update'},true);}
  async function complete(p:Prepared){await transition(p,'processing',1);await transition(p,'shipped',2);await transition(p,'delivered',3);}
  const body=(p:Prepared,kind:'return'|'cancellation'='return',quantity=1,reason:'defective'|'change_of_mind'|'customer_request'='defective')=>({suborderId:p.suborderId,kind,reason,lines:[{productId:ids.sellerProduct,quantity}]});
  const approve=(id:string)=>service.review(admin,id,{decision:'approved',expectedVersion:1,reasonCode:'eligible'});
  const inspect=(id:string,resellable=true)=>service.inspect(admin,id,{expectedVersion:2,disposition:resellable?'resellable':'not_resellable',reasonCode:resellable?'inspection_passed':'damaged'});
  const due=()=>pool.execute('UPDATE refund_intents SET next_check_at=UTC_TIMESTAMP(6),lease_until=NULL');

  it('rejects unpaid fulfilment, delivery jumps and stale versions; derives coherent progress',async()=>{
    const p=await prepare(1,true,false);
    await assert.rejects(transition(p,'processing',1),{code:'ORDER_NOT_FULFILLABLE'});
    await payments.verify(p.actor,{orderId:p.id,reference:p.reference});
    await assert.rejects(transition(p,'delivered',1),{code:'INVALID_FULFILMENT_TRANSITION'});
    await transition(p,'processing',1);await assert.rejects(transition(p,'shipped',1),{code:'STALE_FULFILMENT_VERSION'});
    await transition(p,'shipped',2);await transition(p,'delivered',3);
    const progress=await service.progress(p.actor,p.id);assert.equal(progress.status,'completed');assert.equal(progress.paymentStatus,'paid');
    assert.equal((await orders.inspect(p.actor,p.id)).status,'paid');assert.equal(await stock(),99);
  });
  it('isolates owner, guest basket secret, staff and cross-seller operations through HTTP',async()=>{
    const p=await prepare();
    await request(app).get(`/api/v1/orders/${p.id}/fulfilment`).set('X-Guest-Token',p.orderToken!).expect(401);
    await request(app).get(`/api/v1/orders/${p.id}/fulfilment`).set('Authorization',`Bearer ${tokens.get(users.other)}`).expect(404);
    await request(app).get(`/api/v1/orders/${p.id}/fulfilment`).set(ah()).expect(403);
    await request(app).get(`/api/v1/orders/${p.id}/fulfilment`).set(ownerHeaders(p)).expect(200);
    await request(app).patch(`/api/v1/seller/orders/${p.suborderId}/status`).set('Authorization',`Bearer ${tokens.get(users.other)}`).send({status:'processing',expectedVersion:1,reasonCode:'seller_ready'}).expect(404);
    const sellerToken=tokens.get(users.seller)!;
    await request(app).patch(`/api/v1/seller/orders/${p.suborderId}/status`).set('Authorization',`Bearer ${sellerToken}`).send({status:'processing',expectedVersion:1,reasonCode:'seller_ready'}).expect(200);
    await request(app).patch(`/api/v1/seller/orders/${p.suborderId}/status`).set('Authorization',`Bearer ${sellerToken}`).send({status:'shipped',expectedVersion:2,reasonCode:'seller_ready'}).expect(403);
    const list=await request(app).get('/api/v1/seller/orders').set('Authorization',`Bearer ${tokens.get(users.other)}`).expect(200);assert.equal(list.body.data.items.length,0);
    await request(app).get('/api/v1/admin/returns').set('Authorization',`Bearer ${sellerToken}`).expect(403);
  });
  it('follows pickup states and prevents using shipment states for pickup',async()=>{
    const p=await prepare(1,true,true,true);await transition(p,'processing',1);
    await assert.rejects(transition(p,'shipped',2),{code:'INVALID_FULFILMENT_TRANSITION'});
    await transition(p,'ready_for_pickup',2);await transition(p,'collected',3);
    assert.equal((await service.progress(p.actor,p.id)).status,'completed');
  });
  it('rejects premature/out-of-window returns and permits audited administrator exception',async()=>{
    const p=await prepare();await assert.rejects(service.request(p.actor,p.id,body(p),randomUUID()),{code:'RETURN_NOT_DELIVERED'});
    await complete(p);await pool.execute('UPDATE fulfilment_portions SET completed_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 8 DAY)');
    await assert.rejects(service.request(p.actor,p.id,body(p),randomUUID()),{code:'RETURN_WINDOW_CLOSED'});
    await request(app).post(`/api/v1/orders/${p.id}/returns`).set(ownerHeaders(p)).set('Idempotency-Key',randomUUID()).send({...body(p),exceptionReason:'Synthetic exception'}).expect(403);
    const r=await service.request({principal:admin},p.id,{...body(p),exceptionReason:'Synthetic defect exception'},randomUUID(),true);assert.equal(r.status,'requested');
  });
  it('deduplicates concurrent return requests and caps quantities across different keys',async()=>{
    const p=await prepare();await complete(p);const k=randomUUID();
    const [a,b]=await Promise.all([service.request(p.actor,p.id,body(p),k),service.request(p.actor,p.id,body(p),k)]);assert.equal(a.id,b.id);
    await assert.rejects(service.request(p.actor,p.id,body(p),randomUUID()),{code:'RETURN_QUANTITY_EXCEEDED'});
    await assert.rejects(service.request(p.actor,p.id,{...body(p),reason:'change_of_mind'},k),{code:'IDEMPOTENCY_CONFLICT'});
    await service.review(admin,a.id,{decision:'rejected',expectedVersion:1,reasonCode:'ineligible'});
    assert.equal((await service.request(p.actor,p.id,body(p),randomUUID())).status,'requested');
  });
  it('approves partial then full fault refunds with exact delivery and commission reversals',async()=>{
    const p=await prepare(3);await complete(p);
    for(const qty of [1,2]){const r=await service.request(p.actor,p.id,body(p,'return',qty),randomUUID());await approve(r.id);await inspect(r.id,false);assert.equal(await service.reconcileOne(),true);}
    const sum=(await rows(pool,'SELECT SUM(amount_minor) AS amount,SUM(delivery_minor) AS delivery,SUM(commission_minor) AS commission,SUM(seller_net_minor) AS net FROM refund_ledger'))[0]!;
    assert.equal(Number(sum.amount),8000000);assert.equal(Number(sum.delivery),500000);assert.equal(Number(sum.commission),750000);assert.equal(Number(sum.net),6750000);
    assert.equal(await stock(),97);assert.equal(provider.creates,2);assert.equal(await service.reconcileOne(),false);
  });
  it('does not refund outbound delivery on change of mind and restocks once after inspection',async()=>{
    const p=await prepare();await complete(p);const r=await service.request(p.actor,p.id,body(p,'return',1,'change_of_mind'),randomUUID());
    const a=await approve(r.id);assert.equal(a.amountMinor,2500000);assert.equal(a.deliveryMinor,0);assert.equal(await stock(),99);
    await inspect(r.id);assert.equal(await stock(),100);await assert.rejects(inspect(r.id),{code:'STALE_RETURN_VERSION'});
    await service.reconcileOne();await service.reconcileOne();assert.equal(await stock(),100);assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,1);
  });
  it('requires receipt inspection and refuses missing goods as a refund-ready return',async()=>{
    const p=await prepare();await complete(p);const r=await service.request(p.actor,p.id,body(p),randomUUID());await approve(r.id);
    assert.equal(await service.reconcileOne(),false);
    await assert.rejects(service.inspect(admin,r.id,{expectedVersion:2,disposition:'not_resellable',reasonCode:'missing'}),{code:'RETURN_NOT_RECEIVED'});
    assert.equal((await rows(pool,'SELECT * FROM refund_intents')).length,0);
  });
  it('serializes cancellation with dispatch and restores consumed stock once on approval',async()=>{
    const p=await prepare();const r=await service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID());
    await assert.rejects(transition(p,'processing',1),{code:'CANCELLATION_PENDING'});
    const [a,b]=await Promise.allSettled([approve(r.id),approve(r.id)]);assert.equal([a,b].filter(x=>x.status==='fulfilled').length,1);
    assert.equal(await stock(),100);assert.equal((await service.progress(p.actor,p.id)).status,'cancelled');
    await service.reconcileOne();assert.equal(await orders.expireOne(),false);assert.equal(await stock(),100);
    assert.equal((await rows(pool,'SELECT state FROM inventory_reservations'))[0]!.state,'consumed');
  });
  it('rejects cancellation after dispatch without restoring stock',async()=>{
    const p=await prepare();await transition(p,'processing',1);await transition(p,'shipped',2);
    await assert.rejects(service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID()),{code:'CANCELLATION_CLOSED'});assert.equal(await stock(),99);
  });
  it('recovers lost provider response after service reconstruction without a second POST',async()=>{
    const p=await prepare();const r=await service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID());await approve(r.id);
    provider.lost=true;await service.reconcileOne();assert.equal(provider.creates,1);assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,0);
    await due();const restarted=new FulfilmentService(new OrderRepository(pool),provider,key);await restarted.reconcileOne();
    assert.equal(provider.creates,1);assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,1);
  });
  it('leaves delayed/timeout refunds pending and reconciles once across concurrent workers',async()=>{
    const p=await prepare();const r=await service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID());await approve(r.id);
    provider.pending=true;await Promise.all([service.reconcileOne(),service.reconcileOne()]);assert.equal(provider.creates,1);
    assert.equal((await rows(pool,'SELECT status FROM refund_intents'))[0]!.status,'pending');
    provider.timeout=true;await due();await service.reconcileOne();assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,0);
    provider.timeout=false;await pool.execute("UPDATE fake_refunds SET status='processed'");await due();await service.reconcileOne();
    assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,1);assert.equal(await stock(),100);
  });
  it('quarantines mismatched refund results without financial reversal',async()=>{
    const p=await prepare();const r=await service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID());await approve(r.id);
    provider.transform=v=>({...v,amountMinor:1});await service.reconcileOne();assert.equal((await rows(pool,'SELECT status FROM refund_intents'))[0]!.status,'review');
    assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,0);
  });
  it('records provider failures without claiming success or retrying a new refund',async()=>{
    const p=await prepare();const r=await service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID());await approve(r.id);
    provider.fail=true;await service.reconcileOne();assert.equal((await rows(pool,'SELECT status FROM refund_intents'))[0]!.status,'failed');
    await due();assert.equal(await service.reconcileOne(),false);assert.equal(provider.creates,1);
  });
  it('makes network calls outside order locks and recovers expired submitting leases',async()=>{
    const p=await prepare();const r=await service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID());await approve(r.id);
    provider.onCreate=async()=>{const db=await pool.getConnection();try{await db.query('SET innodb_lock_wait_timeout=1');await db.beginTransaction();await db.execute('SELECT id FROM orders WHERE id=? FOR UPDATE',[p.id]);await db.commit();}finally{await db.rollback();db.release();}};
    provider.lost=true;await service.reconcileOne();await pool.execute("UPDATE refund_intents SET lease_id=?,lease_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND),next_check_at=UTC_TIMESTAMP(6)",[randomUUID()]);
    await service.reconcileOne();assert.equal(provider.creates,1);assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,1);
  });
  it('refunds verified late payment once without a paid receipt or inventory resurrection',async()=>{
    const p=await prepare(1,true,false);await pool.execute('UPDATE orders SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[p.id]);
    assert.equal((await payments.verify(p.actor,{orderId:p.id,reference:p.reference})).status,'review');assert.equal(await stock(),100);
    const a=await service.lateRefund(admin,p.id,randomUUID()),b=await service.lateRefund(admin,p.id,randomUUID());assert.equal(a.id,b.id);
    await service.reconcileOne();assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,1);assert.equal((await rows(pool,'SELECT * FROM payment_receipts')).length,0);assert.equal(await stock(),100);
  });
  it('caps finance recovery at seller net reversal and records idempotent finance review',async()=>{
    const p=await prepare();const r=await service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID());await approve(r.id);await service.reconcileOne();
    const id=String((await rows(pool,'SELECT refund_id FROM refund_ledger'))[0]!.refund_id),input={amountMinor:2250000,reason:'Previously paid outside B08; finance review'};
    await service.recovery(admin,id,input);await service.recovery(admin,id,input);assert.equal((await rows(pool,'SELECT * FROM finance_recoveries')).length,1);
    await assert.rejects(service.recovery(admin,id,{...input,amountMinor:2250001}),{code:'RECOVERY_LIMIT_EXCEEDED'});
    const list=await request(app).get('/api/v1/admin/refunds/recoveries').set(ah()).expect(200);assert.equal(list.body.data.totalOpenMinor,'2250000');assert.equal(list.body.data.items.length,1);
    await request(app).get('/api/v1/admin/refunds/recoveries').set('Authorization',`Bearer ${tokens.get(users.other)}`).expect(403);
  });
  it('encrypts unique lifecycle notifications and sends them through the existing outbox',async()=>{
    const p=await prepare();await complete(p);const r=await service.request(p.actor,p.id,body(p),randomUUID());await approve(r.id);await inspect(r.id,false);await service.reconcileOne();
    const events=await rows(pool,'SELECT email_job_id FROM fulfilment_events');assert.equal(new Set(events.map(e=>e.email_job_id)).size,events.length);
    const jobs=await rows(pool,'SELECT payload FROM email_jobs');assert.ok(jobs.every(j=>!String(j.payload).includes('guest@example.test')));
    assert.ok(jobs.some(j=>(unseal(j.payload,key) as EmailMessage).purpose==='order_update'));
    const sent:EmailMessage[]=[];const worker=new EmailWorker(new AuthRepository(pool),key,{send:async(_id,m)=>{sent.push(m);}});
    while(await worker.runOne()){/* deterministic fake transport */}assert.equal(sent.length,jobs.length);
  });
  it('retains additive migration recovery and disabled COD',async()=>{
    await pool.execute("DELETE FROM schema_migrations WHERE id='010_fulfilment_refunds'");await migrate(pool);await checkReady(pool);
    const baskets=new BasketService(repo),b=(await baskets.create()).basket as {id:string;guestToken?:string};
    await assert.rejects(orders.create({guestToken:b.guestToken!},{basketId:b.id,quoteId:randomUUID(),paymentMethod:'cod'},randomUUID()),{code:'COD_DISABLED'});
  });
  it('keeps approval valid after a timely request ages beyond the return window',async()=>{
    const p=await prepare();await complete(p);const r=await service.request(p.actor,p.id,body(p),randomUUID());
    await pool.execute('UPDATE fulfilment_portions SET completed_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 8 DAY)');
    assert.equal((await approve(r.id)).status,'approved');
  });
  it('rolls back refund ledger/outbox persistence failure and recovers the same provider refund',async()=>{
    const p=await prepare();const r=await service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID());await approve(r.id);
    const original=repo.transaction.bind(repo);let injected=false;
    repo.transaction=async work=>original(async db=>{
      const execute=db.execute.bind(db);
      db.execute=(async(sql:unknown,...args:unknown[])=>{
        if(!injected&&String(sql).includes('INSERT INTO refund_ledger')){injected=true;throw new Error('Synthetic persistence failure');}
        return (execute as (...a:unknown[])=>Promise<unknown>)(sql,...args);
      }) as typeof db.execute;
      try{return await work(db);}finally{db.execute=execute;}
    });
    try{await service.reconcileOne();}finally{repo.transaction=original;}
    assert.equal(injected,true);assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,0);
    await due();await service.reconcileOne();assert.equal(provider.creates,1);assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,1);assert.equal(await stock(),100);
  });
  it('escalates unresolved refund after 72 hours with an audited owner-visible review state',async()=>{
    const p=await prepare();const r=await service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID());await approve(r.id);
    provider.lost=true;await service.reconcileOne();provider.timeout=true;
    await pool.execute('UPDATE refund_intents SET created_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 73 HOUR),next_check_at=UTC_TIMESTAMP(6)');
    await service.reconcileOne();const progress=await service.progress(p.actor,p.id);
    assert.equal(progress.requests[0]!.status,'review');assert.ok(progress.events.some(e=>e.event==='refund_review'));
  });
  it('rejects amount injection, forged refund callbacks and revoked administrator sessions',async()=>{
    const p=await prepare();await complete(p);
    await request(app).post(`/api/v1/orders/${p.id}/returns`).set(ownerHeaders(p)).set('Idempotency-Key',randomUUID()).send({...body(p),amountMinor:1}).expect(400);
    await request(app).post('/api/v1/payments/webhooks/paystack').set('Content-Type','application/json').send({event:'refund.processed',data:{reference:p.reference}}).expect(401);
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE id=?',[admin.sessionId]);
    await assert.rejects(service.list(admin),{code:'UNAUTHENTICATED'});
  });
  it('handles administrator failed delivery without falsely recording customer delivery or early restocking',async()=>{
    const p=await prepare();await transition(p,'processing',1);await transition(p,'shipped',2);
    const r=await service.request({principal:admin},p.id,{...body(p),reason:'failed_delivery'},randomUUID(),true);
    await approve(r.id);assert.equal(await stock(),99);await assert.rejects(transition(p,'delivered',3),{code:'CANCELLATION_PENDING'});
    await inspect(r.id);assert.equal(await stock(),100);await service.reconcileOne();
    const progress=await service.progress(p.actor,p.id);assert.equal(progress.status,'cancelled');assert.equal(progress.portions[0]!.completedAt,null);
  });
  it('keeps mixed-seller progress incomplete until every portion completes and scopes seller lists',async()=>{
    const p=await prepare(1,true,true,false,true);await complete(p);
    let progress=await service.progress(p.actor,p.id);assert.equal(progress.status,'in_progress');assert.equal(progress.portions.length,2);
    const seller=await auth.authenticate(tokens.get(users.seller)!);assert.equal((await service.sellerList(seller)).items.length,1);
    const otherId=String(progress.portions.find(x=>x.suborderId!==p.suborderId)!.suborderId);
    await complete({...p,suborderId:otherId});progress=await service.progress(p.actor,p.id);assert.equal(progress.status,'completed');
  });
  it('serializes a real cancellation-request/dispatch race without both conflicting operations succeeding',async()=>{
    const p=await prepare();await transition(p,'processing',1);
    const results=await Promise.allSettled([transition(p,'shipped',2),service.request(p.actor,p.id,body(p,'cancellation',1,'customer_request'),randomUUID())]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(await stock(),99);
  });
});
