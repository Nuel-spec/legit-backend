import 'dotenv/config';
import {setTimeout} from 'node:timers/promises';
import {loadConfig} from '../config.js';
import {loadEmailKey} from '../email/config.js';
import {createPool,checkReady} from '../db/database.js';
import {OrderRepository} from '../orders/repository.js';
import {FakeEmailTransport} from '../email/worker.js';
import {MarketingWorker} from './worker.js';
async function main(){
  const config=loadConfig(process.env),mode=process.env.MARKETING_TRANSPORT??'disabled';
  if(mode!=='disabled'&&(mode!=='fake'||config.environment==='production'))throw new Error('Live marketing disabled');
  const pool=createPool(config.db);try{
    await checkReady(pool);const worker=new MarketingWorker(new OrderRepository(pool),loadEmailKey(process.env),mode==='fake'?new FakeEmailTransport('.local/marketing-mail'):undefined);
    let stop=false;const signal=()=>{stop=true;};process.once('SIGINT',signal);process.once('SIGTERM',signal);
    try{do{let count=0;while(!stop&&count<100&&await worker.runOne())count++;if(!process.argv.includes('--watch'))console.log(`Marketing fake jobs attempted: ${count}; live sending disabled.`);
      if(!stop&&process.argv.includes('--watch'))await setTimeout(2000);}while(!stop&&process.argv.includes('--watch'));}
    finally{process.removeListener('SIGINT',signal);process.removeListener('SIGTERM',signal);}
  }finally{await pool.end();}
}
main().catch(()=>{console.error('Marketing worker failed; verify guarded fake/disabled configuration.');process.exitCode=1;});
