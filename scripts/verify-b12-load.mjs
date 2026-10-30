import 'dotenv/config';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {cpus,totalmem} from 'node:os';
import {mkdirSync,writeFileSync} from 'node:fs';
import console from 'node:console';
import mysql from 'mysql2/promise';
import {once} from 'node:events';
import {loadTestDatabase} from '../dist/config.js';
import {createPool,assertMySQL,checkReady} from '../dist/db/database.js';
import {seedTest} from '../dist/db/migrations.js';
import {rows,AuthRepository} from '../dist/auth/repository.js';
import {AuthService} from '../dist/auth/service.js';
import {catalogueFixtureIds as users,seedCatalogueFixtures} from '../dist/catalogue/fixtures.js';
import {basketFixtureIds as ids,seedBasketFixtures} from '../dist/baskets/fixtures.js';
import {createApp} from '../dist/app.js';
import {createLogger} from '../dist/logger.js';
import {attachRealtime} from '../dist/support/realtime.js';
import {SupportService} from '../dist/support/service.js';
import {OrderRepository} from '../dist/orders/repository.js';
const {fetch,AbortSignal}=globalThis;

const baseline=process.argv.includes('--baseline');
const config=loadTestDatabase(process.env),{engine:unusedEngine,...connection}=config;
void unusedEngine;
// Reproduce the accepted B11 pool settings for a controlled before/after comparison.
const pool=baseline?mysql.createPool({...connection,connectionLimit:5,waitForConnections:false,connectTimeout:2000,multipleStatements:false,supportBigNumbers:true,bigNumberStrings:true}):createPool(config),key=Buffer.alloc(32,12);
let server,realtime;
const report={kind:'local synthetic pilot; no provider time/calls',node:process.version,cpu:cpus()[0]?.model,logicalCpus:cpus().length,memoryBytes:totalmem(),browsingUsers:50,checkoutConcurrency:10,rounds:10,readTargetMs:1000};
try{
  await assertMySQL(pool);await seedTest(pool);
  for(const table of ['stock_adjustments','product_images','catalogue_audit','products'])await pool.query('DELETE FROM '+table);
  await seedCatalogueFixtures(pool);await seedBasketFixtures(pool);
  // Exactly twenty approved synthetic sellers; 500 products, each with a normalized image.
  const sellers=(await rows(pool,"SELECT id,user_id FROM sellers WHERE status='approved' ORDER BY (id IN ('88888888-8888-4888-8888-888888888888','99999999-9999-4999-8999-999999999999')) DESC,id LIMIT 20")).map(r=>({id:r.id,user:r.user_id}));
  while(sellers.length<20){const id=randomUUID();await pool.execute(`INSERT INTO users(id,email,name,password_hash,role,verified) SELECT ?,?,'Synthetic B12 Seller',password_hash,'customer',TRUE FROM users WHERE id=?`,[id,`b12.${id}@example.test`,users.seller]);await pool.execute("INSERT INTO sellers(id,user_id,seller_type,display_name,phone,status) VALUES (?,?,'individual','Synthetic B12 Seller','+2348000000000','approved')",[id,id]);sellers.push({id,user:id});}
  await pool.execute("UPDATE sellers SET status='suspended' WHERE id NOT IN ("+sellers.map(()=>'?').join(',')+')',sellers.map(s=>s.id));
  const productIds=[ids.sellerProduct,ids.otherProduct,ids.companyProduct];
  for(let n=3;n<500;n++){
    const id=randomUUID(),seller=sellers[n%20];
    await pool.execute(`INSERT INTO products(id,seller_id,created_by,creation_key,creation_hash,category_id,name,description,price_minor,brand,colour,size_metadata,stock,published) VALUES (?,?,?,? ,?,? ,?,'Synthetic pilot fixture',2500000,'Test','Black','Long',100,TRUE)`,[id,seller.id,seller.user,`b12-${id}`,'0'.repeat(64),users.category,`Synthetic B12 Wig ${n}`]);
    await pool.execute(`INSERT INTO product_images(id,product_id,alt,mime,byte_size,width,height,content_hash,content) SELECT ?,? ,alt,mime,byte_size,width,height,content_hash,content FROM product_images WHERE product_id=? LIMIT 1`,[randomUUID(),id,ids.sellerProduct]);productIds.push(id);
  }
  assert.equal(Number((await rows(pool,'SELECT COUNT(*) AS n FROM products'))[0].n),500);
  assert.equal(Number((await rows(pool,"SELECT COUNT(*) AS n FROM sellers WHERE status='approved'"))[0].n),20);
  const auth=new AuthService(new AuthRepository(pool),key);
  server=createApp({auth,payments:false,logger:createLogger('silent'),ready:()=>checkReady(pool)}).listen(0,'127.0.0.1');await once(server,'listening');
  realtime=attachRealtime(server,auth,new SupportService(new OrderRepository(pool),key));
  const base=`http://127.0.0.1:${server.address().port}`;
  async function call(path,method='GET',body,headers={}){
    const start=performance.now();const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});const value=await r.json();return {status:r.status,data:value.data,code:value.error?.code,ms:performance.now()-start};
  }
  // Setup happens outside the measured phase, serially, with independent guest credentials.
  const baskets=[];
  for(let n=0;n<10;n++){
    const b=await call('/api/v1/baskets','POST',{});assert.equal(b.status,201);
    const headers={'X-Guest-Token':b.data.guestToken};
    const p=productIds[n+10];
    assert.equal((await call('/api/v1/baskets/items','POST',{basketId:b.data.id,productId:p,quantity:1,expectedVersion:1,expectedPriceMinor:2500000},{...headers,'Idempotency-Key':randomUUID()})).status,200);
    baskets.push({id:b.data.id,headers});
  }
  const reads=[],quotes=[],orders=[];
  const readPaths=['/api/v1/products?limit=20','/api/v1/categories',`/api/v1/products/${ids.sellerProduct}`,`/api/v1/products/${ids.sellerProduct}/related`,'/api/v1/products?sort=popularity'];
  const start=performance.now();
  await Promise.all([
    ...Array.from({length:50},async(_,user)=>{for(let n=0;n<10;n++)reads.push(await call(readPaths[(n+user)%readPaths.length]));}),
    ...baskets.map(async b=>{
      const q=await call('/api/v1/checkout/quotes','POST',{basketId:b.id,expectedVersion:2,optionId:ids.ikeja,address:{recipient:'Synthetic B12 Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'}},{...b.headers,'Idempotency-Key':randomUUID()});quotes.push(q);
      if(q.status===201)orders.push(await call('/api/v1/orders','POST',{basketId:b.id,quoteId:q.data.id,paymentMethod:'online'},{...b.headers,'Idempotency-Key':randomUUID()}));
    })
  ]);
  const summarize=list=>{const times=list.map(r=>r.ms).sort((a,b)=>a-b);return {requests:list.length,statuses:list.reduce((a,r)=>(a[r.status]=(a[r.status]??0)+1,a),{}),p50Ms:times[Math.ceil(times.length*.5)-1],p95Ms:times[Math.ceil(times.length*.95)-1],maxMs:times.at(-1),errors:list.filter(r=>r.status>=400).map(r=>({status:r.status,code:r.code}))};};
  Object.assign(report,{products:500,approvedSellers:20,elapsedMs:performance.now()-start,reads:summarize(reads),quotes:summarize(quotes),orders:summarize(orders),realtimeMaterializerRunning:true});
  report.passed=reads.every(r=>r.status===200)&&report.reads.p95Ms<1000&&quotes.length===10&&quotes.every(r=>r.status===201)&&orders.length===10&&orders.every(r=>r.status===201);
  mkdirSync('docs/milestones/evidence/B12',{recursive:true});writeFileSync(`docs/milestones/evidence/B12/load${baseline?'-baseline':''}.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
  if(!baseline)assert.equal(report.passed,true,'Pilot workload must meet success and read p95 targets');
}finally{if(realtime)await realtime.stop();else if(server)await new Promise(resolve=>server.close(resolve));await pool.end();}
