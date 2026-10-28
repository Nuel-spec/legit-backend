import 'dotenv/config';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {randomUUID} from 'node:crypto';
import {loadTestDatabase} from '../dist/config.js';
import {createPool} from '../dist/db/database.js';
import {seedTest} from '../dist/db/migrations.js';
import {BasketService} from '../dist/baskets/service.js';
import {CheckoutService} from '../dist/baskets/checkout-service.js';
import {OrderRepository} from '../dist/orders/repository.js';
import {OrderService} from '../dist/orders/service.js';
import {PaymentService} from '../dist/payments/service.js';
import {FakePaymentProvider} from '../dist/payments/fake.js';
import {FulfilmentService} from '../dist/fulfilment/service.js';
import {rows} from '../dist/auth/repository.js';
import {AuthRepository} from '../dist/auth/repository.js';
import {AuthService} from '../dist/auth/service.js';
const config=loadTestDatabase(process.env),pool=createPool(config),key=Buffer.alloc(32,8);
try{
  await seedTest(pool);const repo=new OrderRepository(pool),baskets=new BasketService(repo),provider=new FakePaymentProvider(pool,key);
  const b=(await baskets.create()).basket,actor={guestToken:b.guestToken},productId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  await baskets.setItem(actor,{basketId:b.id,productId,quantity:1,expectedVersion:1,expectedPriceMinor:2500000},'b08-worker-item');
  const quote=await new CheckoutService(repo).quote(actor,{basketId:b.id,expectedVersion:2,optionId:'12121212-1212-4212-8212-121212121212',
    address:{recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'}},'b08-worker-quote');
  const order=await new OrderService(repo).create(actor,{basketId:b.id,quoteId:quote.id,paymentMethod:'online'},'b08-worker-order');
  const owner={orderToken:order.orderToken},payments=new PaymentService(repo,provider,key);
  const payment=await payments.initialize(owner,{orderId:order.id,email:'guest@example.test'},'b08-worker-init');await payments.verify(owner,{orderId:order.id,reference:payment.reference});
  const auth=new AuthService(new AuthRepository(pool),key),login=await auth.login('b04.admin@example.test','Synthetic password 123!');
  const admin=await auth.authenticate(login.accessToken),service=new FulfilmentService(repo,provider,key);
  const ret=await service.request(owner,order.id,{suborderId:order.suborders[0].id,kind:'cancellation',reason:'customer_request',lines:[{productId,quantity:1}]},randomUUID());
  await service.review(admin,ret.id,{decision:'approved',expectedVersion:1,reasonCode:'cancel_approved'});
  // Simulate a provider POST accepted just before the original process lost its response.
  const intent=(await rows(pool,'SELECT id FROM refund_intents WHERE request_id=?',[ret.id]))[0];
  const transaction=await provider.verify(payment.reference);
  await provider.createRefund({intentId:intent.id,reference:payment.reference,transactionId:transaction.id,amountMinor:2500000});
  await pool.execute("UPDATE refund_intents SET status='submitting',lease_id=?,lease_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND),next_check_at=UTC_TIMESTAMP(6)",[randomUUID()]);
  const childEnv={...process.env,NODE_ENV:'test',DB_ENGINE:'mysql',DB_HOST:config.host,DB_PORT:String(config.port),DB_NAME:config.database,
    DB_USER:config.user,DB_PASSWORD:config.password,EMAIL_TRANSPORT:'fake',EMAIL_JOB_KEY:key.toString('hex'),PAYMENT_PROVIDER:'fake'};
  for(const expected of [1,0]){
    const child=spawnSync(process.execPath,['dist/fulfilment/cli.js'],{env:childEnv,encoding:'utf8',windowsHide:true});
    assert.equal(child.status,0);assert.ok(child.stdout.includes(`attempts: ${expected}`));
  }
  assert.equal((await rows(pool,'SELECT * FROM fake_refunds')).length,1);
  assert.equal((await rows(pool,'SELECT * FROM refund_ledger')).length,1);
  assert.equal((await rows(pool,"SELECT * FROM fulfilment_events WHERE event_code='refund_succeeded'")).length,1);
  assert.equal(Number((await rows(pool,'SELECT stock FROM products WHERE id=?',[productId]))[0].stock),100);
  assert.equal((await rows(pool,'SELECT state FROM inventory_reservations'))[0].state,'consumed');
  const report={database:'isolated MySQL 8.4',provider:'fake',checks:7,passed:7,failed:0,lostResponseRecoveredByNewProcess:true,
    secondProcessNoWork:true,singleProviderRefund:true,singleRefundLedger:true,singleSuccessNotification:true,stockRestoredOnce:true,consumedReservationRetained:true};
  writeFileSync('docs/milestones/evidence/B08/worker-process.json',JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');
}finally{await pool.end();}
