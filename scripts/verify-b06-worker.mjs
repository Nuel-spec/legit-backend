import 'dotenv/config';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {loadTestDatabase} from '../dist/config.js';
import {createPool} from '../dist/db/database.js';
import {seedTest} from '../dist/db/migrations.js';
import {BasketRepository} from '../dist/baskets/repository.js';
import {BasketService} from '../dist/baskets/service.js';
import {CheckoutService} from '../dist/baskets/checkout-service.js';
import {OrderRepository} from '../dist/orders/repository.js';
import {OrderService} from '../dist/orders/service.js';
import {rows} from '../dist/auth/repository.js';
const config=loadTestDatabase(process.env),pool=createPool(config);
try{
  await seedTest(pool);const repo=new BasketRepository(pool),baskets=new BasketService(repo);
  const b=(await baskets.create()).basket,actor={guestToken:b.guestToken};
  const productId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  await baskets.setItem(actor,{basketId:b.id,productId,quantity:1,expectedVersion:1,expectedPriceMinor:2500000},'worker-item');
  const quote=await new CheckoutService(repo).quote(actor,{basketId:b.id,expectedVersion:2,optionId:'12121212-1212-4212-8212-121212121212',
    address:{recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',city:'Ikeja',state:'Lagos',country:'NG'}},'worker-quote');
  const order=await new OrderService(new OrderRepository(pool)).create(actor,{basketId:b.id,quoteId:quote.id,paymentMethod:'online'},'worker-order');
  assert.equal((Date.parse(order.expiresAt)-Date.parse(order.createdAt))/1000,900);
  await pool.execute('UPDATE orders SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[order.id]);
  const childEnv={...process.env,NODE_ENV:'test',DB_ENGINE:'mysql',DB_HOST:config.host,DB_PORT:String(config.port),DB_NAME:config.database,DB_USER:config.user,DB_PASSWORD:config.password};
  for(const expected of [1,0]){
    const child=spawnSync(process.execPath,['dist/orders/cli.js'],{env:childEnv,encoding:'utf8',windowsHide:true});
    assert.equal(child.status,0,'worker process must exit successfully');assert.ok(child.stdout.includes(`released: ${expected}`));
  }
  assert.equal(Number((await rows(pool,'SELECT stock FROM products WHERE id=?',[productId]))[0].stock),100);
  assert.equal((await rows(pool,'SELECT status FROM orders WHERE id=?',[order.id]))[0].status,'expired');
  assert.equal((await rows(pool,'SELECT * FROM order_events WHERE order_id=?',[order.id])).length,2);
  const report={database:'isolated MySQL 8.4',checks:5,passed:5,failed:0,reservationLifetimeSeconds:900,
    processFirstDrainReleased:1,processSecondDrainReleased:0,stockRestoredOnce:true,terminalStatusAndEventsPersisted:true};
  writeFileSync('docs/milestones/evidence/B06/worker-process.json',JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');
}finally{await pool.end();}
