import 'dotenv/config';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {Buffer} from 'node:buffer';
import {createPool,checkReady} from '../dist/db/database.js';
import {loadTestDatabase} from '../dist/config.js';
import {seedTest} from '../dist/db/migrations.js';
import {seedEarningsFixtures} from '../dist/earnings/fixtures.js';
import {AuthRepository} from '../dist/auth/repository.js';
import {AuthService} from '../dist/auth/service.js';
import {createApp} from '../dist/app.js';
import {createLogger} from '../dist/logger.js';
import {FakePaymentProvider} from '../dist/payments/fake.js';
if(!process.env.NEWMAN_MODULE_PATH)throw new Error('Set NEWMAN_MODULE_PATH to the independently installed Newman index.js.');
const {default:newman}=await import(pathToFileURL(process.env.NEWMAN_MODULE_PATH).href);
const pool=createPool(loadTestDatabase(process.env));let server;
try{
  await seedTest(pool);
  const fixture=await seedEarningsFixtures(pool,Buffer.alloc(32,9));
  server=createApp({auth:new AuthService(new AuthRepository(pool),Buffer.alloc(32,9)),payments:new FakePaymentProvider(pool,Buffer.alloc(32,9)),logger:createLogger('silent'),ready:()=>checkReady(pool)}).listen(0,'127.0.0.1');
  await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  const summary=await new Promise((resolve,reject)=>newman.run({
    collection:JSON.parse(readFileSync('postman/Legit_Hair_Backend.postman_collection.json','utf8')),
    environment:JSON.parse(readFileSync('postman/Local.postman_environment.json','utf8')),
    folder:'B09',workingDir:process.cwd(),envVar:[...Object.entries({b09SellerId:fixture.sellerId,b09ProductId:fixture.productId,b09EligibleOrderId:fixture.eligible.orderId,b09EligibleSuborderId:fixture.eligible.suborderId,b09HeldOrderId:fixture.held.orderId,b09HeldSuborderId:fixture.held.suborderId}).map(([key,value])=>({key,value})),{key:'baseUrl',value:`http://127.0.0.1:${server.address().port}`}],reporters:['cli']
  },(error,result)=>error?reject(error):resolve(result)));
  const report={database:'MySQL 8.4 guarded disposable schema',scope:'B09 synthetic fake payments; no real provider acceptance; synthetic data only',
    stats:summary.run.stats,failures:summary.run.failures.map(f=>({test:f.error.test,name:f.error.name})),
    executions:summary.run.executions.map(e=>({name:e.item.name,status:e.response?.code,assertions:e.assertions?.map(a=>({name:a.assertion,passed:!a.error}))}))};
  mkdirSync('docs/milestones/evidence/B09',{recursive:true});writeFileSync('docs/milestones/evidence/B09/postman.json',JSON.stringify(report,null,2)+'\n');
  if(summary.run.failures.length)process.exitCode=1;
}finally{if(server)await new Promise(resolve=>server.close(resolve));await pool.end();}
