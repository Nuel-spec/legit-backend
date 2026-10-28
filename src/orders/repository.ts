import {rows,type Connection} from '../auth/repository.js';
import { BasketRepository } from '../baskets/repository.js';
// Only fully rolled-back transactions are retried; uncertain commit errors propagate to client idempotent retry.
export class OrderRepository extends BasketRepository {
  override async transaction<T>(work:(db:Connection)=>Promise<T>):Promise<T>{
    for(let attempt=0;;attempt++){
      try{return await super.transaction(async db=>{
        // One operator/pilot: short lifecycle transactions share a financial mutex so refunds,
        // delivery changes and payout eligibility cannot race. Never hold it across provider calls.
        if(!(await rows(db,'SELECT id FROM finance_mutex WHERE id=1 FOR UPDATE'))[0])throw new Error('Financial transaction lock unavailable');
        return work(db);
      });}
      catch(error){if(attempt>=2 || (error as {code?:string}).code!=='ER_LOCK_DEADLOCK')throw error;}
    }
  }
}
