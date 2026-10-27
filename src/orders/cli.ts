import 'dotenv/config';
import { setTimeout } from 'node:timers/promises';
import { loadConfig } from '../config.js';
import { createPool,checkReady } from '../db/database.js';
import { OrderRepository } from './repository.js';
import { OrderService } from './service.js';
async function main(){
  const pool=createPool(loadConfig(process.env).db);let stopping=false;
  const stop=()=>{stopping=true;};process.once('SIGINT',stop);process.once('SIGTERM',stop);
  try{
    await checkReady(pool);const service=new OrderService(new OrderRepository(pool));
    do{
      let count=0;while(!stopping&&count<100&&await service.expireOne())count++;
      if(count||!process.argv.includes('--watch'))console.log(`Expired reservations released: ${count}`);
      if(!stopping&&process.argv.includes('--watch'))await setTimeout(1000);
    }while(!stopping&&process.argv.includes('--watch'));
  }finally{process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);await pool.end();}
}
main().catch(()=>{console.error('Reservation worker failed; check database readiness. No credentials are logged.');process.exitCode=1;});
