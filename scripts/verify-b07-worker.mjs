import 'dotenv/config';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {loadTestDatabase} from '../dist/config.js';
import {createPool} from '../dist/db/database.js';
import {seedTest} from '../dist/db/migrations.js';
import {BasketRepository} from '../dist/baskets/repository.js';
import {BasketService} from '../dist/baskets/service.js';
import {CheckoutService} from '../dist/baskets/checkout-service.js';
import {OrderRepository} from '../dist/orders/repository.js';
import {OrderService} from '../dist/orders/service.js';
import {PaymentService} from '../dist/payments/service.js';
import {FakePaymentProvider} from '../dist/payments/fake.js';
import {rows} from '../dist/auth/repository.js';
const config=loadTestDatabase(process.env),pool=createPool(config),key=Buffer.alloc(32,7);
try{
  await seedTest(pool);const repo=new BasketRepository(pool),baskets=new BasketService(repo);
  const b=(await baskets.create()).basket,actor={guestToken:b.guestToken},productId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  await baskets.setItem(actor,{basketId:b.id,productId,quantity:1,expectedVersion:1,expectedPriceMinor:2500000},'b07-worker-item');
  const quote=await new CheckoutService(repo).quote(actor,{basketId:b.id,expectedVersion:2,optionId:'12121212-1212-4212-8212-121212121212',
    address:{recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'}},'b07-worker-quote');
  const order=await new OrderService(new OrderRepository(pool)).create(actor,{basketId:b.id,quoteId:quote.id,paymentMethod:'online'},'b07-worker-order');
  const payment=await new PaymentService(new OrderRepository(pool),new FakePaymentProvider(pool,key),key).initialize({orderToken:order.orderToken},{orderId:order.id,email:'guest@example.test'},'b07-worker-init');
  await pool.execute('UPDATE payments SET next_check_at=UTC_TIMESTAMP(6) WHERE reference=?',[payment.reference]);
  const childEnv={...process.env,NODE_ENV:'test',DB_ENGINE:'mysql',DB_HOST:config.host,DB_PORT:String(config.port),DB_NAME:config.database,
    DB_USER:config.user,DB_PASSWORD:config.password,EMAIL_TRANSPORT:'fake',EMAIL_JOB_KEY:key.toString('hex'),PAYMENT_PROVIDER:'fake'};
  for(const expected of [1,0]){
    const child=spawnSync(process.execPath,['dist/payments/cli.js'],{env:childEnv,encoding:'utf8',windowsHide:true});
    assert.equal(child.status,0);assert.ok(child.stdout.includes(`attempts: ${expected}`));
  }
  for(const table of ['payment_receipts','payment_ledger','payment_email_jobs'])assert.equal((await rows(pool,`SELECT * FROM ${table} WHERE payment_id=?`,[payment.id])).length,1);
  assert.equal((await rows(pool,'SELECT state FROM inventory_reservations WHERE order_id=?',[order.id]))[0].state,'consumed');
  await pool.execute('UPDATE orders SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[order.id]);
  const expiry=spawnSync(process.execPath,['dist/orders/cli.js'],{env:childEnv,encoding:'utf8',windowsHide:true});
  assert.equal(expiry.status,0);assert.ok(expiry.stdout.includes('released: 0'));
  assert.equal(Number((await rows(pool,'SELECT stock FROM products WHERE id=?',[productId]))[0].stock),99);
  assert.equal((await rows(pool,'SELECT status FROM orders WHERE id=?',[order.id]))[0].status,'paid');
  const report={database:'isolated MySQL 8.4',provider:'fake',checks:6,passed:6,failed:0,firstProcessReconciled:1,secondProcessReconciled:0,
    receiptLedgerOutboxUnique:true,reservationConsumed:true,expiryProcessDidNotReleasePaidStock:true,paidStatusAndStockPersisted:true};
  writeFileSync('docs/milestones/evidence/B07/worker-process.json',JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');
}finally{await pool.end();}
