import 'dotenv/config';
import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import request from 'supertest';
import {loadTestDatabase} from '../../src/config.js';
import {createPool,assertMySQL,checkReady,type DatabasePool} from '../../src/db/database.js';
import {seedTest,migrate} from '../../src/db/migrations.js';
import {rows,AuthRepository} from '../../src/auth/repository.js';
import {AuthService,type Principal} from '../../src/auth/service.js';
import {seedMerchandisingFixtures} from '../../src/merchandising/fixtures.js';
import {MerchandisingService} from '../../src/merchandising/service.js';
import {ReportingService} from '../../src/reporting/service.js';
import {OrderRepository} from '../../src/orders/repository.js';
import {FakePaymentProvider} from '../../src/payments/fake.js';
import {EarningsService} from '../../src/earnings/service.js';
import {FulfilmentService} from '../../src/fulfilment/service.js';
import {seedCatalogueFixtures} from '../../src/catalogue/fixtures.js';
import {seedBasketFixtures} from '../../src/baskets/fixtures.js';
import {basketCleanup} from '../../src/baskets/schema.js';
import {createApp} from '../../src/app.js';
import {createLogger} from '../../src/logger.js';
describe('B10 real MySQL reviews, banners and financial reports',function(){
  this.timeout(40000);
  let pool:DatabasePool,service:MerchandisingService,reports:ReportingService,auth:AuthService,repo:OrderRepository;
  let fixture:Awaited<ReturnType<typeof seedMerchandisingFixtures>>,app:ReturnType<typeof createApp>,admin:Principal,buyer:Principal,finance:Principal;
  let tokens:Record<string,string>;
  const key=Buffer.alloc(32,9),query=()=>({from:new Date(Date.now()-86400000).toISOString().replace(/\.\d{3}Z$/,'Z'),to:new Date(Date.now()+86400000).toISOString().replace(/\.\d{3}Z$/,'Z'),provider:'fake' as const,format:'json' as const});
  before(async()=>{pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);await seedTest(pool);});
  beforeEach(async()=>{
    for(const t of basketCleanup)await pool.query(`DELETE FROM ${t}`);
    await seedCatalogueFixtures(pool);await seedBasketFixtures(pool);
    await pool.execute("UPDATE products SET paid_units_sold=0,stock=1000,published=TRUE WHERE id='96969696-9696-4696-8696-969696969696'");
    await pool.execute('DELETE FROM auth_rate_limits');fixture=await seedMerchandisingFixtures(pool,key);
    repo=new OrderRepository(pool);auth=new AuthService(new AuthRepository(pool),key);service=new MerchandisingService(repo);reports=new ReportingService(repo);tokens={};
    for(const [name,email]of Object.entries({buyer:'b10.buyer@example.test',other:'b09.other@example.test',admin:'b09.admin@example.test',finance:'b09.finance@example.test',support:'b10.support@example.test'}))tokens[name]=(await auth.login(email,'Synthetic password 123!')).accessToken;
    admin=await auth.authenticate(tokens.admin!);buyer=await auth.authenticate(tokens.buyer!);finance=await auth.authenticate(tokens.finance!);
    app=createApp({auth,payments:new FakePaymentProvider(pool,key),ready:()=>checkReady(pool),logger:createLogger('silent')});
  });
  after(async()=>{if(pool){for(const t of basketCleanup)await pool.query(`DELETE FROM ${t}`);await pool.end();}});
  const content=()=>({orderId:fixture.reviewOrderId,productId:fixture.productId,rating:1,body:'Synthetic honest critical review'});
  const banner=()=>({title:'Synthetic banner',body:'Synthetic merchandising only',imageId:fixture.imageId,targetType:'product' as const,targetId:fixture.productId,status:'published' as const,startsAt:null,endsAt:null});
  const authz=(who:string)=>({Authorization:`Bearer ${tokens[who]}`});
  it('allows a completed purchaser, hides pending/rejected reviews and publishes approved negative ratings',async()=>{
    const review=await service.create(buyer,content());assert.equal((await service.reviews({limit:20},fixture.productId)).items.length,0);
    await service.moderate(admin,review.id,{decision:'approved',expectedVersion:1,reasonCode:'appropriate'});
    let items=(await service.reviews({limit:20},fixture.productId)).items;assert.equal(items[0]!.rating,1);assert.equal('user_id' in items[0]!,false);
    await service.moderate(admin,review.id,{decision:'rejected',expectedVersion:2,reasonCode:'personal_data'});
    items=(await service.reviews({limit:20},fixture.productId)).items;assert.equal(items.length,0);
  });
  it('denies guests, nonpurchasers, wrong products and unpaid/undelivered purchases',async()=>{
    await request(app).post('/api/v1/reviews').send(content()).expect(401);
    await request(app).post('/api/v1/reviews').set(authz('other')).send(content()).expect(403);
    await assert.rejects(service.create(buyer,{...content(),orderId:fixture.eligible.orderId}),{code:'REVIEW_NOT_ELIGIBLE'});
    await pool.execute("UPDATE fulfilment_portions SET status='shipped' WHERE suborder_id=?",[fixture.reviewSuborderId]);
    await assert.rejects(service.create(buyer,content()),{code:'REVIEW_NOT_ELIGIBLE'});
    await pool.execute("UPDATE fulfilment_portions SET status='delivered' WHERE suborder_id=?",[fixture.reviewSuborderId]);
    await pool.execute("UPDATE payments SET status='pending' WHERE order_id=?",[fixture.reviewOrderId]);await assert.rejects(service.create(buyer,content()),{code:'REVIEW_NOT_ELIGIBLE'});
  });
  it('serializes duplicate creates and edits, and returns edits to pending',async()=>{
    const result=await Promise.allSettled([service.create(buyer,content()),service.create(buyer,content())]);assert.equal(result.filter(r=>r.status==='fulfilled').length,1);
    const id=String((await rows(pool,'SELECT id FROM product_reviews'))[0]!.id);await service.moderate(admin,id,{decision:'approved',expectedVersion:1,reasonCode:'appropriate'});
    const edits=await Promise.allSettled([service.edit(buyer,id,{rating:4,body:'Updated synthetic review',expectedVersion:2}),service.edit(buyer,id,{rating:5,body:'Another synthetic review',expectedVersion:2})]);
    assert.equal(edits.filter(r=>r.status==='fulfilled').length,1);assert.equal((await service.reviews({limit:20},fixture.productId)).items.length,0);
    await request(app).patch(`/api/v1/reviews/${id}`).set(authz('other')).send({rating:4,body:'Other customer edit attempt',expectedVersion:3}).expect(404);
  });
  it('separates moderation from finance/support and rechecks revoked sessions',async()=>{
    const r=await service.create(buyer,content());
    for(const who of ['buyer','other','finance','support'])await request(app).patch(`/api/v1/admin/reviews/${r.id}`).set(authz(who)).send({decision:'approved',expectedVersion:1,reasonCode:'appropriate'}).expect(403);
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE id=?',[admin.sessionId]);await assert.rejects(service.moderate(admin,r.id,{decision:'approved',expectedVersion:1,reasonCode:'appropriate'}),{code:'UNAUTHENTICATED'});
  });
  it('blocks full-refund new reviews and edits, but partial refunds retain eligibility',async()=>{
    const f=new FulfilmentService(repo,new FakePaymentProvider(pool,key),key);
    async function refund(quantity:number){const r=await f.request({principal:admin},fixture.reviewOrderId,{suborderId:fixture.reviewSuborderId,kind:'return',reason:'defective',lines:[{productId:fixture.productId,quantity}]},randomUUID(),true);
      await f.review(admin,String(r.id),{decision:'approved',expectedVersion:1,reasonCode:'eligible'});await f.inspect(admin,String(r.id),{expectedVersion:2,disposition:'not_resellable',reasonCode:'damaged'});await f.reconcileRequest(admin,String(r.id));}
    await refund(1);const r=await service.create(buyer,content());await refund(1);await assert.rejects(service.edit(buyer,r.id,{rating:3,body:'Cannot edit after full refund',expectedVersion:1}),{code:'REVIEW_NOT_ELIGIBLE'});
    await pool.execute('DELETE FROM merchandising_audit');await pool.execute('DELETE FROM product_reviews');await assert.rejects(service.create(buyer,content()),{code:'REVIEW_NOT_ELIGIBLE'});
  });
  it('hides reviews and banners when catalogue visibility changes',async()=>{
    const r=await service.create(buyer,content());await service.moderate(admin,r.id,{decision:'approved',expectedVersion:1,reasonCode:'appropriate'});await service.saveBanner(admin,banner());
    assert.equal((await service.banners({limit:20})).items.length,1);
    await pool.execute('UPDATE products SET published=FALSE WHERE id=?',[fixture.productId]);
    assert.equal((await service.banners({limit:20})).items.length,0);await request(app).get(`/api/v1/products/${fixture.productId}/reviews`).expect(404);
  });
  it('enforces banner schedule, versioning and administrator permissions',async()=>{
    for(const who of ['buyer','finance','support'])await request(app).post('/api/v1/admin/banners').set(authz(who)).send(banner()).expect(403);
    const b=await service.saveBanner(admin,{...banner(),startsAt:'2099-01-01T00:00:00Z'});assert.equal((await service.banners({limit:20})).items.length,0);
    await service.saveBanner(admin,{...banner(),expectedVersion:1},b.id);assert.equal((await service.banners({limit:20})).items.length,1);
    await assert.rejects(service.saveBanner(admin,{...banner(),expectedVersion:1},b.id),{code:'STALE_BANNER_VERSION'});
    await service.saveBanner(admin,{...banner(),status:'archived',expectedVersion:2},b.id);assert.equal((await service.banners({limit:20})).items.length,0);
  });
  it('rolls content mutations back when audit fails and persists through service restart',async()=>{
    const failing=new MerchandisingService(repo);Object.defineProperty(failing,'audit',{value:async()=>{throw new Error('Synthetic audit failure');}});
    await assert.rejects(failing.create(buyer,content()));assert.equal((await rows(pool,'SELECT id FROM product_reviews')).length,0);
    const r=await service.create(buyer,content());await migrate(pool);assert.equal((await new MerchandisingService(repo).reviews({limit:20},undefined,admin)).items[0]!.id,r.id);
  });
  it('reconciles captured sales, paid units, refunds and original commissions without join duplication',async()=>{
    const sales=await reports.report(finance,'sales',query());assert.equal(sales.totals.capturedMinor,'14000000');assert.equal(sales.totals.grossItemsMinor,'12500000');assert.equal(sales.totals.paidUnits,'5');
    const commissions=await reports.report(admin,'commissions',query());assert.equal(commissions.totals.commissionMinor,'1250000');
    const f=new FulfilmentService(repo,new FakePaymentProvider(pool,key),key);const r=await f.request({principal:admin},fixture.reviewOrderId,{suborderId:fixture.reviewSuborderId,kind:'return',reason:'defective',lines:[{productId:fixture.productId,quantity:1}]},randomUUID(),true);
    await f.review(admin,String(r.id),{decision:'approved',expectedVersion:1,reasonCode:'eligible'});await f.inspect(admin,String(r.id),{expectedVersion:2,disposition:'not_resellable',reasonCode:'damaged'});await f.reconcileRequest(admin,String(r.id));
    const refunds=await reports.report(finance,'refunds',query());assert.equal(refunds.totals.refundedMinor,'2750000');assert.equal(refunds.totals.commissionReversedMinor,'250000');
    assert.equal((await reports.report(finance,'sales',query())).totals.capturedMinor,'14000000');
  });
  it('reports confirmed transfers/reversals by ledger event date, never request date or pending state',async()=>{
    const earnings=new EarningsService(repo,new FakePaymentProvider(pool,key),key);const seller=await auth.authenticate((await auth.login('b09.seller@example.test','Synthetic password 123!')).accessToken);
    const b=await earnings.submitBank(seller,{bankCode:'058',accountNumber:'0001234567',accountName:'Synthetic Seller'},randomUUID());await earnings.reviewBank(finance,String(b.id),{decision:'approved',expectedVersion:b.version});
    const p=await earnings.createPayout(admin,{sellerId:fixture.sellerId,amountMinor:1000000,suborderIds:[fixture.eligible.suborderId]},randomUUID());
    assert.equal((await reports.report(finance,'payouts',query())).totals.transferredMinor,'0');await earnings.decision(finance,p.id,{decision:'approved',expectedVersion:1});await earnings.reconcileForFinance(admin,p.id);
    assert.equal((await reports.report(finance,'payouts',query())).totals.transferredMinor,'1000000');
    await pool.execute("UPDATE fake_transfers SET status='reversed' WHERE reference=?",[p.reference]);await pool.execute('UPDATE payouts SET next_check_at=UTC_TIMESTAMP(6) WHERE id=?',[p.id]);await earnings.reconcileForFinance(admin,p.id);
    const report=await reports.report(finance,'payouts',query());assert.equal(report.totals.transferredMinor,'0');assert.equal(report.items.length,2);
  });
  it('isolates providers, range boundaries and support/finance privileges with CSV downloads',async()=>{
    const q=query();for(const who of ['buyer','other','support'])await request(app).get('/api/v1/admin/reports/sales').query(q).set(authz(who)).expect(403);
    assert.equal((await reports.report(finance,'sales',{...q,provider:'paystack_live'})).totals.capturedMinor,'0');
    await pool.execute('UPDATE payment_ledger SET created_at=?',[new Date(q.from)]);assert.equal((await reports.report(finance,'sales',q)).items.length,3);
    await pool.execute('UPDATE payment_ledger SET created_at=?',[new Date(q.to)]);assert.equal((await reports.report(finance,'sales',q)).items.length,0);
    await request(app).get('/api/v1/admin/reports/sales').query({...q,format:'csv'}).set(authz('finance')).expect('Content-Type',/text\/csv/).expect('Cache-Control','no-store').expect(200);
    await request(app).get('/api/v1/admin/reports/sales').query({...q,format:'csv',after:randomUUID()}).set(authz('admin')).expect(400);
    await request(app).get('/api/v1/admin/reports/sales').query({...q,to:q.from}).set(authz('admin')).expect(400);
  });
  it('keeps existing paid-unit popularity and category-related product visibility',async()=>{
    const res=await request(app).get('/api/v1/products').query({sort:'popularity'}).expect(200);assert.ok(res.body.data.items.some((p:{id:string;paidUnitsSold:number})=>p.id===fixture.productId&&p.paidUnitsSold===5));
    await request(app).get(`/api/v1/products/${fixture.productId}/related`).expect(200);
  });
  it('reconciles current balances and paid-refund recoveries without doubling B08 observations',async()=>{
    const e=new EarningsService(repo,new FakePaymentProvider(pool,key),key),f=new FulfilmentService(repo,new FakePaymentProvider(pool,key),key);
    const seller=await auth.authenticate((await auth.login('b09.seller@example.test','Synthetic password 123!')).accessToken);
    const b=await e.submitBank(seller,{bankCode:'058',accountNumber:'0001234567',accountName:'Synthetic Seller'},randomUUID());await e.reviewBank(finance,String(b.id),{decision:'approved',expectedVersion:b.version});
    const p=await e.createPayout(admin,{sellerId:fixture.sellerId,amountMinor:4500000,suborderIds:[fixture.eligible.suborderId]},randomUUID());await e.decision(finance,p.id,{decision:'approved',expectedVersion:1});await e.reconcileForFinance(admin,p.id);
    const r=await f.request({principal:admin},fixture.eligible.orderId,{suborderId:fixture.eligible.suborderId,kind:'return',reason:'defective',exceptionReason:'Synthetic late defect',lines:[{productId:fixture.productId,quantity:1}]},randomUUID(),true);
    await f.review(admin,String(r.id),{decision:'approved',expectedVersion:1,reasonCode:'exception'});await f.inspect(admin,String(r.id),{expectedVersion:2,disposition:'not_resellable',reasonCode:'damaged'});await f.reconcileRequest(admin,String(r.id));
    const statement=await e.earnings(admin,fixture.sellerId);const rec=statement.recoveries[0]!;
    await e.approveRecovery(finance,rec.id,{decision:'approved',expectedVersion:rec.version,amountMinor:2250000});
    const recovery=await reports.report(finance,'recoveries',query());assert.equal(recovery.totals.targetDeltaMinor,'2250000');
    const balance=await reports.report(finance,'balances',query());assert.equal(balance.totals.availableMinor,'0');assert.equal(balance.totals.heldMinor,statement.heldMinor);assert.equal(balance.totals.paidMinor,'4500000');
    const earnings=await reports.report(finance,'earnings',query());assert.equal(earnings.totals.sellerDeltaMinor,(await e.earnings(admin,fixture.sellerId)).ledgerBalanceMinor);
  });
  it('bounds exports without silent truncation and paginates JSON with whole-range totals',async()=>{
    const values=Array.from({length:5001},()=>[randomUUID(),fixture.sellerId,`b10-export:${randomUUID()}`,'hold_released','fake',0]);
    await pool.query('INSERT INTO earnings_entries(id,seller_id,source_key,kind,provider,seller_delta_minor,created_at) VALUES '+values.map(()=>'(?,?,?,?,?,?,UTC_TIMESTAMP(6))').join(','),values.flat());
    const first=await reports.report(finance,'earnings',query());assert.equal(first.items.length,50);assert.equal(Number(first.totals.rowCount),5001);
    const second=await reports.report(finance,'earnings',{...query(),after:String(first.nextCursor)});assert.equal(second.items.length,50);
    assert.equal(new Set([...first.items,...second.items].map(r=>r.id)).size,100);
    await assert.rejects(reports.report(finance,'earnings',{...query(),format:'csv'}),{code:'EXPORT_TOO_LARGE'});
    assert.ok((await rows(pool,"SELECT id FROM report_access WHERE report_kind='earnings'")).length>=2);
  });
});

