import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {rows,AuthRepository} from '../auth/repository.js';
import {AuthService} from '../auth/service.js';
import {hashPassword} from '../auth/crypto.js';
import {assertDatabase,type DatabasePool} from '../db/database.js';
import {normalizeImage} from '../catalogue/images.js';
import {BasketService} from '../baskets/service.js';
import {CheckoutService} from '../baskets/checkout-service.js';
import {OrderRepository} from '../orders/repository.js';
import {OrderService} from '../orders/service.js';
import {PaymentService} from '../payments/service.js';
import {FakePaymentProvider} from '../payments/fake.js';
import {FulfilmentService} from '../fulfilment/service.js';
export const earningsFixtureIds={seller:'91919191-9191-4191-8191-919191919191',other:'92929292-9292-4292-8292-929292929292',
  admin:'93939393-9393-4393-8393-939393939393',finance:'94949494-9494-4494-8494-949494949494',category:'95959595-9595-4595-8595-959595959595',product:'96969696-9696-4696-8696-969696969696'};
// Explicit synthetic additive fixtures, never a reset of retained data. Caller must enforce loopback dev configuration.
export async function seedEarningsFixtures(pool:DatabasePool,key:Buffer,retained=false){
  await assertDatabase(pool);const schema=String((await rows(pool,'SELECT DATABASE() AS name'))[0]!.name);
  if(schema!=='legit_hair_b01_test'&&!(retained&&schema==='legit_hair_dev'))throw new Error('Approved local fixture schema required');
  const password=await hashPassword('Synthetic password 123!');
  for(const name of ['seller','other','admin','finance'] as const){
    const id=earningsFixtureIds[name],email=`b09.${name}@example.test`,role=name==='admin'?'administrator':name==='finance'?'finance':'customer';
    const existing=(await rows(pool,'SELECT email,role,name FROM users WHERE id=?',[id]))[0];
    if(existing&&(existing.email!==email||existing.role!==role||existing.name!==`Synthetic B09 ${name}`))throw new Error('Fixture ID collision; no existing user changed');
    if(!existing)await pool.execute('INSERT INTO users(id,email,name,password_hash,role,verified) VALUES (?,?,?,?,?,TRUE)',[id,email,`Synthetic B09 ${name}`,password,role]);
    if(name==='seller'||name==='other')await pool.execute(`INSERT IGNORE INTO sellers(id,user_id,seller_type,display_name,phone,status) VALUES (?,?,'individual','Synthetic B09 Seller','+2348000000000','approved')`,[id,id]);
  }
  await pool.execute("INSERT IGNORE INTO categories(id,name,slug) VALUES (?,'Synthetic B09','synthetic-b09')",[earningsFixtureIds.category]);
  const product=(await rows(pool,'SELECT created_by,creation_key FROM products WHERE id=?',[earningsFixtureIds.product]))[0];
  if(product&&(product.created_by!==earningsFixtureIds.seller||product.creation_key!=='b09-synthetic-fixture'))throw new Error('Fixture product collision');
  if(!product){
    await pool.execute(`INSERT INTO products(id,seller_id,created_by,creation_key,creation_hash,category_id,name,description,price_minor,brand,colour,size_metadata,stock,published)
      VALUES (?,?,?,'b09-synthetic-fixture',?,?,'Synthetic B09 Wig','SYNTHETIC development fixture',2500000,'Test','Black','Long',1000,TRUE)`,
      [earningsFixtureIds.product,earningsFixtureIds.seller,earningsFixtureIds.seller,'0'.repeat(64),earningsFixtureIds.category]);
    const image=await normalizeImage(await readFile(new URL('../../postman/fixtures/synthetic.png',import.meta.url)),'image/png');
    await pool.execute(`INSERT INTO product_images(id,product_id,alt,mime,byte_size,width,height,content_hash,content) VALUES (?,?,'Synthetic B09',?,?,?,?,?,?)`,
      [randomUUID(),earningsFixtureIds.product,image.mime,image.byteSize,image.width,image.height,image.contentHash,image.data]);
  }
  const option=(await rows(pool,"SELECT id FROM delivery_options WHERE active=TRUE AND kind='delivery' AND city='Ikeja' ORDER BY id LIMIT 1"))[0];if(!option)throw new Error('Active Ikeja delivery option required');
  const optionId=String(option.id);
  const auth=new AuthService(new AuthRepository(pool),key),login=await auth.login('b09.admin@example.test','Synthetic password 123!'),admin=await auth.authenticate(login.accessToken);
  const repo=new OrderRepository(pool),baskets=new BasketService(repo),provider=new FakePaymentProvider(pool,key),payments=new PaymentService(repo,provider,key),fulfilment=new FulfilmentService(repo,provider,key);
  async function create(aged:boolean,quantity:number){
    const b=(await baskets.create()).basket as {id:string;guestToken?:string},actor={guestToken:b.guestToken!};
    await baskets.setItem(actor,{basketId:b.id,productId:earningsFixtureIds.product,quantity,expectedVersion:1,expectedPriceMinor:2500000},randomUUID());
    const quote=await new CheckoutService(repo).quote(actor,{basketId:b.id,expectedVersion:2,optionId,address:{recipient:'Synthetic B09',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'}},randomUUID());
    const order=await new OrderService(repo).create(actor,{basketId:b.id,quoteId:String(quote.id),paymentMethod:'online'},randomUUID());
    const owner={orderToken:String(order.orderToken)},payment=await payments.initialize(owner,{orderId:String(order.id),email:'guest@example.test'},randomUUID());await payments.verify(owner,{orderId:String(order.id),reference:payment.reference});
    const suborderId=(order.suborders as {id:string}[])[0]!.id;
    for(const [i,status]of (['processing','shipped','delivered'] as const).entries())await fulfilment.transition(admin,suborderId,{status,expectedVersion:i+1,reasonCode:'company_update'},true);
    // This backdate affects only this newly created synthetic order. It is never production delivery evidence.
    if(aged)await pool.execute('UPDATE fulfilment_portions SET completed_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 8 DAY) WHERE suborder_id=?',[suborderId]);
    return {orderId:String(order.id),suborderId};
  }
  return {sellerId:earningsFixtureIds.seller,productId:earningsFixtureIds.product,eligible:await create(true,2),held:await create(false,1)};
}
