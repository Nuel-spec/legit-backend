import {randomUUID} from 'node:crypto';
import {rows,AuthRepository} from '../auth/repository.js';
import {AuthService} from '../auth/service.js';
import {hashPassword} from '../auth/crypto.js';
import type {DatabasePool} from '../db/database.js';
import {seedEarningsFixtures} from '../earnings/fixtures.js';
import {OrderRepository} from '../orders/repository.js';
import {BasketService} from '../baskets/service.js';
import {CheckoutService} from '../baskets/checkout-service.js';
import {OrderService} from '../orders/service.js';
import {PaymentService} from '../payments/service.js';
import {FakePaymentProvider} from '../payments/fake.js';
import {FulfilmentService} from '../fulfilment/service.js';
export const buyerId='10101010-1010-4010-8010-101010101010';
export async function seedMerchandisingFixtures(pool:DatabasePool,key:Buffer,retained=false){
  // The B09 integration suite and B09 manual fixtures use different synthetic finance IDs
  // with the same email. Resolve only that known harness collision in the disposable schema.
  const schema=(await rows(pool,'SELECT DATABASE() AS name'))[0]!.name;
  if(!retained&&schema==='legit_hair_b01_test')await pool.execute(`UPDATE users SET email='b09.integration.finance@example.test'
    WHERE id='09090909-0909-4909-8909-090909090909' AND email='b09.finance@example.test' AND name='Synthetic Finance' AND role='finance'`);
  const f=await seedEarningsFixtures(pool,key,retained);
  for(const [id,email,name,role]of [[buyerId,'b10.buyer@example.test','Synthetic B10 buyer','customer'],
    ['10303030-1030-4030-8030-103030303030','b10.support@example.test','Synthetic B10 support','support']]){
    const old=(await rows(pool,'SELECT email,name,role FROM users WHERE id=?',[id!]))[0];
    if(old&&(old.email!==email||old.name!==name||old.role!==role))throw new Error('B10 fixture collision');
    if(!old)await pool.execute('INSERT INTO users(id,email,name,password_hash,role,verified) VALUES (?,?,?,?,?,TRUE)',[id!,email!,name!,await hashPassword('Synthetic password 123!'),role!]);
  }
  const auth=new AuthService(new AuthRepository(pool),key);
  const buyer=await auth.authenticate((await auth.login('b10.buyer@example.test','Synthetic password 123!')).accessToken);
  const admin=await auth.authenticate((await auth.login('b09.admin@example.test','Synthetic password 123!')).accessToken);
  const repo=new OrderRepository(pool),actor={principal:buyer},baskets=new BasketService(repo),provider=new FakePaymentProvider(pool,key);
  const b=(await baskets.create(buyer)).basket as {id:string};
  await baskets.setItem(actor,{basketId:b.id,productId:f.productId,quantity:2,expectedVersion:1,expectedPriceMinor:2500000},randomUUID());
  const option=(await rows(pool,"SELECT id FROM delivery_options WHERE active=TRUE AND kind='delivery' AND city='Ikeja' ORDER BY id LIMIT 1"))[0]!;
  const quote=await new CheckoutService(repo).quote(actor,{basketId:b.id,expectedVersion:2,optionId:option.id,address:{recipient:'Synthetic B10',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'}},randomUUID());
  const order=await new OrderService(repo).create(actor,{basketId:b.id,quoteId:String(quote.id),paymentMethod:'online'},randomUUID());
  const payment=await new PaymentService(repo,provider,key).initialize(actor,{orderId:String(order.id),email:'b10.buyer@example.test'},randomUUID());
  await new PaymentService(repo,provider,key).verify(actor,{orderId:String(order.id),reference:payment.reference});
  const suborderId=(order.suborders as {id:string}[])[0]!.id;
  const fulfilment=new FulfilmentService(repo,provider,key);
  for(const [i,status]of (['processing','shipped','delivered'] as const).entries())await fulfilment.transition(admin,suborderId,{status,expectedVersion:i+1,reasonCode:'company_update'},true);
  const image=(await rows(pool,'SELECT id FROM product_images WHERE product_id=? ORDER BY id LIMIT 1',[f.productId]))[0]!;
  return {...f,buyerId,reviewOrderId:String(order.id),reviewSuborderId:suborderId,imageId:String(image.id)};
}
