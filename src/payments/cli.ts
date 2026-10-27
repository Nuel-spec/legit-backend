import 'dotenv/config';
import {setTimeout} from 'node:timers/promises';
import {loadConfig} from '../config.js';
import {loadEmailKey} from '../email/config.js';
import {createPool,checkReady} from '../db/database.js';
import {OrderRepository} from '../orders/repository.js';
import {PaymentService} from './service.js';
import {createPaymentProvider} from './config.js';
async function main(){
  const pool=createPool(loadConfig(process.env).db),emailKey=loadEmailKey(process.env);let stopping=false;
  const stop=()=>{stopping=true;};process.once('SIGINT',stop);process.once('SIGTERM',stop);
  try{
    await checkReady(pool);const provider=createPaymentProvider(process.env,pool,emailKey);if(!provider)throw new Error('Payments disabled');
    const service=new PaymentService(new OrderRepository(pool),provider,emailKey);
    do{
      let count=0;while(!stopping&&count<100&&await service.reconcileOne())count++;
      if(count||!process.argv.includes('--watch'))console.log(`Payment reconciliation attempts: ${count}; provider mode: ${provider.mode}`);
      if(!stopping&&process.argv.includes('--watch'))await setTimeout(1000);
    }while(!stopping&&process.argv.includes('--watch'));
  }finally{process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);await pool.end();}
}
main().catch(()=>{console.error('Payment worker failed; check configuration and readiness. No provider secrets are logged.');process.exitCode=1;});
