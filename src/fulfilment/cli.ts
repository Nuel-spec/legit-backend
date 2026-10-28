import 'dotenv/config';
import {setTimeout} from 'node:timers/promises';
import {loadConfig} from '../config.js';
import {loadEmailKey} from '../email/config.js';
import {createPool,checkReady} from '../db/database.js';
import {OrderRepository} from '../orders/repository.js';
import {createPaymentProvider} from '../payments/config.js';
import type {PaymentProvider} from '../payments/provider.js';
import type {RefundProvider} from './provider.js';
import {FulfilmentService} from './service.js';
async function main(){
  const pool=createPool(loadConfig(process.env).db),key=loadEmailKey(process.env);let stopping=false;
  const stop=()=>{stopping=true;};process.once('SIGINT',stop);process.once('SIGTERM',stop);
  try{
    await checkReady(pool);const provider=createPaymentProvider(process.env,pool,key);
    if(!provider||!('createRefund' in provider)||!('findRefund' in provider))throw new Error('Refunds disabled');
    const service=new FulfilmentService(new OrderRepository(pool),provider as PaymentProvider&RefundProvider,key);
    do{
      let count=0;while(!stopping&&count<100&&await service.reconcileOne())count++;
      if(count||!process.argv.includes('--watch'))console.log(`Refund reconciliation attempts: ${count}; provider mode: ${provider.mode}`);
      if(!stopping&&process.argv.includes('--watch'))await setTimeout(1000);
    }while(!stopping&&process.argv.includes('--watch'));
  }finally{process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);await pool.end();}
}
main().catch(()=>{console.error('Refund worker failed; check configuration and readiness.');process.exitCode=1;});
