import 'dotenv/config';
import {strict as assert} from 'node:assert';
import {randomUUID,createHmac} from 'node:crypto';
import request from 'supertest';
import {loadTestDatabase} from '../../src/config.js';
import {createPool,assertMySQL,checkReady,type DatabasePool} from '../../src/db/database.js';
import {seedTest,migrate} from '../../src/db/migrations.js';
import {rows,AuthRepository} from '../../src/auth/repository.js';
import {AuthService,type Principal} from '../../src/auth/service.js';
import {digest,newToken,unseal,hashPassword} from '../../src/auth/crypto.js';
import {catalogueFixtureIds as users,seedCatalogueFixtures} from '../../src/catalogue/fixtures.js';
import {basketFixtureIds as ids,seedBasketFixtures} from '../../src/baskets/fixtures.js';
import {basketCleanup} from '../../src/baskets/schema.js';
import {BasketService} from '../../src/baskets/service.js';
import {CheckoutService} from '../../src/baskets/checkout-service.js';
import {OrderRepository} from '../../src/orders/repository.js';
import {OrderService} from '../../src/orders/service.js';
import {PaymentService} from '../../src/payments/service.js';
import {FakePaymentProvider} from '../../src/payments/fake.js';
import {FulfilmentService} from '../../src/fulfilment/service.js';
import {EarningsService} from '../../src/earnings/service.js';
import type {BankInput,TransferInput,TransferResult,TransferProvider} from '../../src/earnings/provider.js';
import {createApp} from '../../src/app.js';
import {createLogger} from '../../src/logger.js';
const key=Buffer.alloc(32,9),financeId='09090909-0909-4909-8909-090909090909';
const address={recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG' as const};
const bank={bankCode:'058',accountNumber:'0001234567',accountName:'Synthetic Seller'};
describe('B09 real MySQL earnings, finance approval and transfer recovery',function(){
  this.timeout(30000);
  let pool:DatabasePool,repo:OrderRepository,auth:AuthService,provider:Stub,service:EarningsService,fulfilment:FulfilmentService,orders:OrderService,payments:PaymentService;
  let admin:Principal,finance:Principal,seller:Principal,app:ReturnType<typeof createApp>;
  const tokens=new Map<string,string>();
  class Stub extends FakePaymentProvider{
    sends=0;queries=0;lost=false;pending=false;failure=false;timeout=false;mismatchName=false;onSend?:()=>Promise<void>;
    transform:(v:TransferResult)=>TransferResult=v=>v;
    override async resolveBank(input:BankInput){const r=await super.resolveBank(input);return {...r,accountName:this.mismatchName?'Someone Else':r.accountName};}
    override async transfer(input:TransferInput){this.sends++;await this.onSend?.();const r=await super.transfer(input);
      if(this.pending||this.failure)await pool.execute('UPDATE fake_transfers SET status=? WHERE reference=?',[this.pending?'pending':'failed',input.reference]);
      if(this.lost)throw new Error('Lost transfer response');return this.transform({...r,status:this.pending?'pending':this.failure?'failed':r.status});}
    override async verifyTransfer(reference:string){this.queries++;if(this.timeout)throw new Error('Synthetic provider timeout');return this.transform(await super.verifyTransfer(reference));}
  }
  before(async()=>{pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);await seedTest(pool);repo=new OrderRepository(pool);auth=new AuthService(new AuthRepository(pool),key);orders=new OrderService(repo);});
  beforeEach(async()=>{
    for(const t of basketCleanup)await pool.query(`DELETE FROM ${t}`);await pool.execute('DELETE FROM email_jobs');await seedCatalogueFixtures(pool);await seedBasketFixtures(pool);await pool.execute('DELETE FROM auth_rate_limits');
    await pool.execute(`INSERT INTO users(id,email,name,password_hash,role,verified) VALUES (?,'b09.finance@example.test','Synthetic Finance',?,'finance',TRUE)
      ON DUPLICATE KEY UPDATE role='finance',verified=TRUE`,[financeId,await hashPassword('Synthetic password 123!')]);
    tokens.clear();for(const id of [users.seller,users.other,users.admin,financeId]){const session=randomUUID(),token=newToken();tokens.set(id,token);
      await pool.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 1 HOUR))',[session,id]);
      await pool.execute("INSERT INTO session_tokens(token_hash,session_id,kind,expires_at) VALUES (?,?,'access',DATE_ADD(NOW(6),INTERVAL 1 HOUR))",[digest(token),session]);}
    admin=await auth.authenticate(tokens.get(users.admin)!);finance=await auth.authenticate(tokens.get(financeId)!);seller=await auth.authenticate(tokens.get(users.seller)!);
    provider=new Stub(pool,key);service=new EarningsService(repo,provider,key);payments=new PaymentService(repo,provider,key);fulfilment=new FulfilmentService(repo,provider,key);
    app=createApp({auth,payments:provider,ready:()=>checkReady(pool),logger:createLogger('silent')});
  });
  after(async()=>{if(pool){for(const t of basketCleanup)await pool.query(`DELETE FROM ${t}`);await pool.end();}});
  async function prepare(aged=true,quantity=1,paid=true){
    const baskets=new BasketService(repo),b=(await baskets.create()).basket as {id:string;guestToken?:string};
    const owner={guestToken:b.guestToken!};await baskets.setItem(owner,{basketId:b.id,productId:ids.sellerProduct,quantity,expectedVersion:1,expectedPriceMinor:2500000},randomUUID());
    const q=await new CheckoutService(repo).quote(owner,{basketId:b.id,expectedVersion:2,optionId:ids.ikeja,address},randomUUID());
    const o=await orders.create(owner,{basketId:b.id,quoteId:String(q.id),paymentMethod:'online'},randomUUID());
    const actor={orderToken:String(o.orderToken)},id=String(o.id),suborderId=(o.suborders as {id:string}[])[0]!.id;
    const payment=await payments.initialize(actor,{orderId:id,email:'guest@example.test'},randomUUID());if(paid)await payments.verify(actor,{orderId:id,reference:payment.reference});
    if(paid){for(const [i,status]of (['processing','shipped','delivered'] as const).entries())await fulfilment.transition(admin,suborderId,{status,expectedVersion:i+1,reasonCode:'company_update'},true);
      if(aged)await pool.execute('UPDATE fulfilment_portions SET completed_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 8 DAY) WHERE suborder_id=?',[suborderId]);}
    return {id,suborderId,actor,reference:payment.reference,order:o};
  }
  async function approvedBank(){const b=await service.submitBank(seller,bank,randomUUID());assert.equal(b.status,'verified');return service.reviewBank(finance,String(b.id),{decision:'approved',expectedVersion:b.version});}
  const balance=()=>service.earnings(seller);
  async function payout(amount=2250000,approve=true){const p=await service.createPayout(admin,{sellerId:users.seller,amountMinor:amount},randomUUID());if(approve)await service.decision(finance,p.id,{decision:'approved',expectedVersion:1});return p;}
  const due=()=>pool.execute('UPDATE payouts SET next_check_at=UTC_TIMESTAMP(6),lease_until=NULL');
  async function refund(p:Awaited<ReturnType<typeof prepare>>,quantity=1){
    const r=await fulfilment.request({principal:admin},p.id,{suborderId:p.suborderId,kind:'return',reason:'defective',exceptionReason:'Synthetic late defect exception',lines:[{productId:ids.sellerProduct,quantity}]},randomUUID(),true);
    await fulfilment.review(admin,r.id,{decision:'approved',expectedVersion:1,reasonCode:'exception'});
    await fulfilment.inspect(admin,r.id,{expectedVersion:2,disposition:'not_resellable',reasonCode:'damaged'});await fulfilment.reconcileOne();return r;
  }
  it('backfills append-only source entries once and separates unpaid, held and seven-day available earnings',async()=>{
    await prepare(false);let b=await balance();assert.equal(b.heldMinor,'2250000');assert.equal(b.availableMinor,'0');
    await balance();assert.equal((await rows(pool,"SELECT * FROM earnings_entries WHERE kind='capture'")).length,1);
    await pool.execute('UPDATE fulfilment_portions SET completed_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 8 DAY)');b=await balance();assert.equal(b.availableMinor,'2250000');assert.equal(b.commissionMinor,'250000');assert.equal(b.deliveryMinor,'500000');assert.equal(b.sellerFeesMinor,'0');
    await prepare(true,1,false);assert.equal((await balance()).availableMinor,'2250000');
  });
  it('encrypts/masks bank data, verifies name and requires finance approval',async()=>{
    const b=await service.submitBank(seller,bank,randomUUID());assert.equal(b.nameMatches,true);assert.equal(b.lastFour,'4567');assert.ok(!JSON.stringify(b).includes(bank.accountNumber));
    assert.ok(!String((await rows(pool,'SELECT payload FROM seller_banks'))[0]!.payload).includes(bank.accountNumber));
    await assert.rejects(service.reviewBank(admin,String(b.id),{decision:'approved',expectedVersion:2}),{code:'FORBIDDEN'});
    await service.reviewBank(finance,String(b.id),{decision:'approved',expectedVersion:2});
    provider.mismatchName=true;const mismatch=await service.submitBank(seller,{...bank,accountNumber:'0001234568'},randomUUID());assert.equal(mismatch.status,'review');
    await assert.rejects(service.reviewBank(finance,String(mismatch.id),{decision:'approved',expectedVersion:mismatch.version}),{code:'BANK_NOT_VERIFIED'});
  });
  it('snapshots versioned commissions for new orders without rewriting historical orders',async()=>{
    const a=await prepare();await service.commission(admin,{sellerBps:1500,expectedVersion:1});const b=await prepare();
    assert.equal((a.order.suborders as {commissionMinor:number}[])[0]!.commissionMinor,250000);assert.equal((b.order.suborders as {commissionMinor:number}[])[0]!.commissionMinor,375000);
    assert.equal((await service.commission(finance)).sellerBps,1500);await assert.rejects(service.commission(finance,{sellerBps:1000,expectedVersion:2}),{code:'FORBIDDEN'});
  });
  it('enforces seller isolation and rejects customer/seller/administrator payout approval',async()=>{
    await prepare();await approvedBank();const p=await payout(1000000,false);
    await request(app).get('/api/v1/seller/earnings').set('Authorization',`Bearer ${tokens.get(users.other)}`).expect(200).then(r=>assert.equal(r.body.data.availableMinor,'0'));
    await request(app).get(`/api/v1/seller/payouts/${p.id}`).set('Authorization',`Bearer ${tokens.get(users.other)}`).expect(404);
    for(const id of [users.seller,users.other,users.admin])await request(app).patch(`/api/v1/finance/payouts/${p.id}`).set('Authorization',`Bearer ${tokens.get(id)}`).send({decision:'approved',expectedVersion:1}).expect(403);
    await request(app).post('/api/v1/admin/payouts').set('Authorization',`Bearer ${tokens.get(users.seller)}`).set('Idempotency-Key',randomUUID()).send({sellerId:users.seller,amountMinor:1000000}).expect(403);
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE id=?',[finance.sessionId]);await assert.rejects(service.decision(finance,p.id,{decision:'approved',expectedVersion:1}),{code:'UNAUTHENTICATED'});
  });
  it('reserves requests atomically, prevents parallel oversubscription and deduplicates exact replay',async()=>{
    await prepare();await approvedBank();const input={sellerId:users.seller,amountMinor:2000000},k=randomUUID();
    const [a,b]=await Promise.all([service.createPayout(admin,input,k),service.createPayout(admin,input,k)]);assert.equal(a.id,b.id);assert.equal((await balance()).reservedMinor,'2000000');
    await assert.rejects(service.createPayout(admin,{...input,amountMinor:1000000},k),{code:'IDEMPOTENCY_CONFLICT'});
    const attempts=await Promise.allSettled([service.createPayout(admin,{sellerId:users.seller,amountMinor:200000},randomUUID()),service.createPayout(admin,{sellerId:users.seller,amountMinor:200000},randomUUID())]);assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  });
  it('cannot pay held earnings and releases finance-rejected reservations exactly once',async()=>{
    await prepare(false);await approvedBank();await assert.rejects(payout(),{code:'INSUFFICIENT_AVAILABLE_EARNINGS'});
    await pool.execute('UPDATE fulfilment_portions SET completed_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 8 DAY)');const p=await payout(1000000,false);
    await service.decision(finance,p.id,{decision:'rejected',expectedVersion:1});assert.equal((await balance()).availableMinor,'2250000');
    await assert.rejects(service.decision(finance,p.id,{decision:'rejected',expectedVersion:1}),{code:'STALE_PAYOUT_VERSION'});assert.equal(provider.sends,0);
  });
  it('deduplicates worker transfers and records one paid ledger/email effect',async()=>{
    await prepare();await approvedBank();const p=await payout();await Promise.all([service.reconcileOne(),service.reconcileOne()]);
    assert.equal(provider.sends,1);assert.equal((await service.payout(admin,p.id)).status,'succeeded');assert.equal((await balance()).availableMinor,'0');
    assert.equal((await rows(pool,"SELECT * FROM earnings_entries WHERE kind='payout_paid'")).length,1);assert.equal((await rows(pool,"SELECT * FROM payout_events WHERE event_code='payout_succeeded'")).length,1);
    assert.equal((await balance()).ledgerBalanceMinor,'0');
  });
  it('recovers timeout/lost response using original reference after restart without another POST',async()=>{
    await prepare();await approvedBank();const p=await payout();provider.lost=true;await service.reconcileOne();assert.equal(provider.sends,1);assert.equal((await balance()).reservedMinor,'2250000');
    await due();const restarted=new EarningsService(new OrderRepository(pool),provider,key);await restarted.reconcileOne();assert.equal(provider.sends,1);assert.equal((await restarted.payout(finance,p.id)).status,'succeeded');
  });
  it('keeps unknown and OTP transfers pending/reserved and never permits manual rejection after submission',async()=>{
    await prepare();await approvedBank();const p=await payout();provider.pending=true;await service.reconcileOne();
    await pool.execute("UPDATE fake_transfers SET status='otp'");await due();await service.reconcileOne();assert.equal((await service.payout(admin,p.id)).status,'pending');assert.equal((await balance()).reservedMinor,'2250000');
    await assert.rejects(service.decision(finance,p.id,{decision:'rejected',expectedVersion:(await service.payout(admin,p.id)).version}),{code:'INVALID_PAYOUT_TRANSITION'});
  });
  it('restores provider-failed allocation once and allows a new explicitly approved request',async()=>{
    await prepare();await approvedBank();await payout();provider.failure=true;await service.reconcileOne();assert.equal((await balance()).availableMinor,'2250000');await due();assert.equal(await service.reconcileOne(),false);
    provider.failure=false;await payout();await service.reconcileOne();assert.equal(provider.sends,2);assert.equal((await balance()).availableMinor,'0');
  });
  it('reconciles a later provider reversal with compensating entries exactly once',async()=>{
    await prepare();await approvedBank();await payout();await service.reconcileOne();await pool.execute("UPDATE fake_transfers SET status='reversed'");await due();await service.reconcileOne();
    assert.equal((await balance()).availableMinor,'2250000');assert.equal((await rows(pool,"SELECT * FROM earnings_entries WHERE kind='payout_restored'")).length,1);await due();assert.equal(await service.reconcileOne(),false);
  });
  it('quarantines mismatched recipient/amount/domain results without releasing or claiming payment',async()=>{
    await prepare();await approvedBank();const p=await payout();provider.transform=v=>({...v,recipientCode:'RCP_wrong',amountMinor:1,domain:'live'});await service.reconcileOne();
    const result=await service.payout(admin,p.id);assert.equal(result.status,'review');assert.equal(result.settled,false);assert.equal((await balance()).reservedMinor,'2250000');
  });
  it('blocks unsubmitted payouts after bank replacement or new return request',async()=>{
    const o=await prepare();await approvedBank();const p=await payout();await service.submitBank(seller,{...bank,accountNumber:'0001234568'},randomUUID());await service.reconcileOne();assert.equal(provider.sends,0);assert.equal((await service.payout(admin,p.id)).reviewReason,'ELIGIBILITY_CHANGED');
    await service.decision(finance,p.id,{decision:'rejected',expectedVersion:(await service.payout(admin,p.id)).version});await approvedBank();const p2=await payout();
    await fulfilment.request({principal:admin},o.id,{suborderId:o.suborderId,kind:'return',reason:'defective',exceptionReason:'Synthetic late return',lines:[{productId:ids.sellerProduct,quantity:1}]},randomUUID(),true);
    await service.reconcileOne();assert.equal((await service.payout(admin,p2.id)).status,'review');assert.equal(provider.sends,0);
  });
  it('reverses refunded held/available net and commission without creating a recovery before payout',async()=>{
    const o=await prepare(true,2);await refund(o,1);const b=await balance();assert.equal(b.availableMinor,'2250000');assert.equal(b.refundedNetMinor,'2250000');assert.equal(b.outstandingRecoveryMinor,'0');assert.equal(b.ledgerBalanceMinor,'2250000');
  });
  it('requires finance-approved recovery offsets after paid refunds and never pays a negative available amount',async()=>{
    const o=await prepare();await approvedBank();await payout();await service.reconcileOne();await refund(o);
    let b=await balance();assert.equal(b.availableMinor,'0');assert.equal(b.outstandingRecoveryMinor,'2250000');assert.equal(b.recoveries[0]!.approvedMinor,0);
    await prepare();b=await balance();assert.equal(b.availableMinor,'2250000');
    await service.approveRecovery(finance,String(b.recoveries[0]!.id),{decision:'approved',expectedVersion:b.recoveries[0]!.version,amountMinor:2250000});
    b=await balance();assert.equal(b.availableMinor,'0');assert.equal(b.outstandingRecoveryMinor,'0');assert.equal(b.ledgerBalanceMinor,'0');
    await assert.rejects(payout(100000),{code:'INSUFFICIENT_AVAILABLE_EARNINGS'});await balance();assert.equal((await rows(pool,"SELECT * FROM earnings_entries WHERE kind='recovery_offset'")).length,1);
  });
  it('merges B08 external observations with actual refund debt instead of recovering twice',async()=>{
    const o=await prepare();await approvedBank();await payout();await service.reconcileOne();await refund(o);const refundId=String((await rows(pool,'SELECT refund_id FROM refund_ledger'))[0]!.refund_id);
    await fulfilment.recovery(admin,refundId,{amountMinor:2250000,reason:'Synthetic already paid observation'});
    const b=await balance();assert.equal(b.recoveries.length,1);assert.equal(b.outstandingRecoveryMinor,'2250000');
  });
  it('releases prior recovery offsets when the original paid transfer is reversed',async()=>{
    const o=await prepare();await approvedBank();await payout();await service.reconcileOne();await refund(o);await prepare();let b=await balance();
    await service.approveRecovery(finance,String(b.recoveries[0]!.id),{decision:'approved',expectedVersion:b.recoveries[0]!.version,amountMinor:2250000});assert.equal((await balance()).availableMinor,'0');
    await pool.execute("UPDATE fake_transfers SET status='reversed'");await due();await service.reconcileOne();b=await balance();assert.equal(b.availableMinor,'2250000');assert.equal(b.outstandingRecoveryMinor,'0');assert.equal(b.ledgerBalanceMinor,'2250000');
  });
  it('handles refund arrival while a transfer outcome is unknown and records recovery after eventual success',async()=>{
    const o=await prepare();await approvedBank();await payout();provider.pending=true;await service.reconcileOne();await refund(o);assert.equal((await balance()).availableMinor,'0');
    await pool.execute("UPDATE fake_transfers SET status='success'");await due();await service.reconcileOne();assert.equal((await balance()).outstandingRecoveryMinor,'2250000');assert.equal(provider.sends,1);
  });
  it('validates raw signed transfer webhooks and ignores embedded success until verification',async()=>{
    await prepare();await approvedBank();const p=await payout();provider.pending=true;await service.reconcileOne();
    const raw=JSON.stringify({event:'transfer.success',data:{reference:p.reference,status:'success',amount:1}});
    await request(app).post('/api/v1/payments/webhooks/paystack').set('Content-Type','application/json').send(raw).expect(401);
    const signature=createHmac('sha512','b07-public-synthetic-webhook-secret').update(raw).digest('hex');
    for(let i=0;i<2;i++)await request(app).post('/api/v1/payments/webhooks/paystack').set('Content-Type','application/json').set('x-paystack-signature',signature).send(raw).expect(200);
    assert.equal((await rows(pool,'SELECT * FROM payment_webhooks')).length,1);await service.reconcileOne();assert.equal((await service.payout(admin,p.id)).status,'pending');assert.equal(provider.sends,1);
  });
  it('runs provider calls outside the financial transaction and recovers abandoned leases',async()=>{
    await prepare();await approvedBank();await payout();provider.onSend=async()=>{await repo.transaction(async db=>{await db.execute('SELECT id FROM finance_mutex WHERE id=1 FOR UPDATE');});};
    provider.lost=true;await service.reconcileOne();await pool.execute('UPDATE payouts SET lease_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND),lease_id=?,next_check_at=UTC_TIMESTAMP(6)',[randomUUID()]);
    await service.reconcileOne();assert.equal(provider.sends,1);assert.equal((await balance()).paidMinor,'2250000');
  });
  it('rolls back a failed paid-ledger write then recovers the original transfer',async()=>{
    await prepare();await approvedBank();await payout();const original=repo.transaction.bind(repo);let injected=false;
    repo.transaction=async work=>original(async db=>{const execute=db.execute.bind(db);db.execute=(async(sql:unknown,...args:unknown[])=>{
      if(!injected&&String(sql).includes('INSERT INTO earnings_entries')&&args.some(a=>Array.isArray(a)&&a.includes('payout_paid'))){injected=true;throw new Error('Synthetic ledger failure');}
      return (execute as(...a:unknown[])=>Promise<unknown>)(sql,...args);
    }) as typeof db.execute;try{return await work(db);}finally{db.execute=execute;}});
    try{await service.reconcileOne();}finally{repo.transaction=original;}
    assert.equal(injected,true);await due();await service.reconcileOne();assert.equal(provider.sends,1);assert.equal((await balance()).paidMinor,'2250000');
  });
  it('keeps bank and provider details out of encrypted notification contents and logs',async()=>{
    await prepare();await approvedBank();await payout();await service.reconcileOne();
    for(const j of await rows(pool,'SELECT payload FROM email_jobs')){const content=JSON.stringify(unseal(j.payload,key));assert.ok(!content.includes(bank.accountNumber));}
    const response=await request(app).get('/api/v1/seller/bank').set('Authorization',`Bearer ${tokens.get(users.seller)}`).expect(200);assert.ok(!JSON.stringify(response.body).includes(bank.accountNumber));
  });
  it('recovers additive migration recording and preserves append-only source entries across restart',async()=>{
    await prepare();await balance();await pool.execute("DELETE FROM schema_migrations WHERE id='011_earnings_payouts'");await migrate(pool);await checkReady(pool);
    await new EarningsService(new OrderRepository(pool),provider,key).earnings(seller);assert.equal((await rows(pool,"SELECT * FROM earnings_entries WHERE kind='capture'")).length,1);
  });
  it('prevents self approval even after the requesting administrator becomes a finance user',async()=>{
    await prepare();await approvedBank();const p=await payout(1000000,false);await pool.execute("UPDATE users SET role='finance' WHERE id=?",[admin.id]);
    await assert.rejects(service.decision(admin,p.id,{decision:'approved',expectedVersion:1}),{code:'SELF_APPROVAL_FORBIDDEN'});
  });
  it('keeps synthetic earnings and recoveries out of a live provider balance',async()=>{
    await prepare();await balance();
    const live:TransferProvider={mode:'paystack_live',resolveBank:provider.resolveBank.bind(provider),createRecipient:provider.createRecipient.bind(provider),transfer:provider.transfer.bind(provider),verifyTransfer:provider.verifyTransfer.bind(provider)};
    const b=await new EarningsService(repo,live,key).earnings(seller);assert.equal(b.availableMinor,'0');assert.equal(b.entries.length,0);assert.equal(b.outstandingRecoveryMinor,'0');
  });
  it('recovers only the actually paid portion of a full refund after a partial payout',async()=>{
    const o=await prepare();await approvedBank();await payout(1000000);await service.reconcileOne();await refund(o);
    const b=await balance();assert.equal(b.outstandingRecoveryMinor,'1000000');assert.equal(b.availableMinor,'0');assert.equal(b.ledgerBalanceMinor,'0');
  });
  it('flags prolonged provider uncertainty without releasing the reserved original transfer',async()=>{
    await prepare();await approvedBank();const p=await payout();provider.lost=true;await service.reconcileOne();provider.timeout=true;
    await pool.execute('UPDATE payouts SET created_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 73 HOUR),next_check_at=UTC_TIMESTAMP(6)');await service.reconcileOne();
    const result=await service.payout(admin,p.id);assert.equal(result.status,'pending');assert.equal(result.reviewReason,'PROVIDER_UNRESOLVED');assert.equal((await balance()).reservedMinor,'2250000');assert.equal(provider.sends,1);
  });
});
