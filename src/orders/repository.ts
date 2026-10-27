import type { Connection } from '../auth/repository.js';
import { BasketRepository } from '../baskets/repository.js';
// Only fully rolled-back transactions are retried; uncertain commit errors propagate to client idempotent retry.
export class OrderRepository extends BasketRepository {
  override async transaction<T>(work:(db:Connection)=>Promise<T>):Promise<T>{
    for(let attempt=0;;attempt++){
      try{return await super.transaction(work);}
      catch(error){if(attempt>=2 || (error as {code?:string}).code!=='ER_LOCK_DEADLOCK')throw error;}
    }
  }
}
