import 'dotenv/config';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {Buffer} from 'node:buffer';
import {createPool,checkReady} from '../dist/db/database.js';
import {loadTestDatabase} from '../dist/config.js';
import {seedTest} from '../dist/db/migrations.js';
import {AuthRepository} from '../dist/auth/repository.js';
import {AuthService} from '../dist/auth/service.js';
import {createApp} from '../dist/app.js';
import {createLogger} from '../dist/logger.js';
if(!process.env.NEWMAN_MODULE_PATH)throw new Error('Set NEWMAN_MODULE_PATH to the independently installed Newman index.js.');
const {default:newman}=await import(pathToFileURL(process.env.NEWMAN_MODULE_PATH).href);
const pool=createPool(loadTestDatabase(process.env));let server;
try{
  await seedTest(pool);
  await pool.execute('DELETE FROM baskets'); // loadTestDatabase + seedTest guard the disposable schema.
  server=createApp({auth:new AuthService(new AuthRepository(pool),Buffer.alloc(32,9)),logger:createLogger('silent'),ready:()=>checkReady(pool)}).listen(0,'127.0.0.1');
  await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  const summary=await new Promise((resolve,reject)=>newman.run({
    collection:JSON.parse(readFileSync('postman/Legit_Hair_Backend.postman_collection.json','utf8')),
    environment:JSON.parse(readFileSync('postman/Local.postman_environment.json','utf8')),
    folder:'B05 foundation',workingDir:process.cwd(),envVar:[{key:'baseUrl',value:`http://127.0.0.1:${server.address().port}`}],reporters:['cli']
  },(error,result)=>error?reject(error):resolve(result)));
  const report={database:'MySQL 8.4 guarded disposable schema',scope:'Basket credential/ownership foundations only; no item/merge/quote acceptance',
    stats:summary.run.stats,failures:summary.run.failures.map(f=>({test:f.error.test,name:f.error.name})),
    executions:summary.run.executions.map(e=>({name:e.item.name,status:e.response?.code,assertions:e.assertions?.map(a=>({name:a.assertion,passed:!a.error}))}))};
  mkdirSync('docs/milestones/evidence/B05',{recursive:true});
  writeFileSync('docs/milestones/evidence/B05/postman.json',JSON.stringify(report,null,2)+'\n');
  if(summary.run.failures.length)process.exitCode=1;
}finally{if(server)await new Promise(resolve=>server.close(resolve));await pool.end();}
