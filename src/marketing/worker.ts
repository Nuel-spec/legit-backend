import {randomUUID} from 'node:crypto';
import {rows} from '../auth/repository.js';
import {unseal} from '../auth/crypto.js';
import {OrderRepository} from '../orders/repository.js';
import {FakeEmailTransport} from '../email/worker.js';
import {CONSENT_VERSION,marketingPayload} from './service.js';
export class MarketingWorker {
  // Only an explicit fake adapter is supported in B11. A live marketing adapter requires separate approval.
  constructor(readonly repository:OrderRepository,readonly key:Buffer,readonly transport:FakeEmailTransport|undefined){}
  async runOne(){
    if(!this.transport)return false;const lease=randomUUID();
    const job=await this.repository.transaction(async db=>{
      const j=(await rows(db,`SELECT * FROM marketing_deliveries WHERE (status='queued' AND available_at<=UTC_TIMESTAMP(6))
        OR (status='sending' AND lease_until<=UTC_TIMESTAMP(6)) ORDER BY id LIMIT 1 FOR UPDATE`))[0];
      if(!j)return undefined;
      if(Number(j.attempts)>=5){await db.execute("UPDATE marketing_deliveries SET status='failed',lease_id=NULL,lease_until=NULL WHERE id=?",[j.id]);return undefined;}
      await db.execute("UPDATE marketing_deliveries SET status='sending',attempts=attempts+1,lease_id=?,lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 60 SECOND) WHERE id=?",[lease,j.id]);return j;
    });
    if(!job)return false;
    try{
      const message=await this.repository.transaction(async db=>{
        // Serialize unsubscribe/suppression with final send authorization. Network remains outside transactions.
        const u=await this.repository.lockUser(db,job.user_id),m=(await rows(db,'SELECT * FROM marketing_preferences WHERE user_id=? FOR UPDATE',[job.user_id]))[0];
        const current=(await rows(db,'SELECT lease_id FROM marketing_deliveries WHERE id=? FOR UPDATE',[job.id]))[0];if(current?.lease_id!==lease)return undefined;
        if(!u?.verified||!m?.opted_in||m.suppressed||m.consent_version!==CONSENT_VERSION){
          await db.execute("UPDATE marketing_deliveries SET status='suppressed',lease_id=NULL,lease_until=NULL WHERE id=? AND lease_id=?",[job.id,lease]);return undefined;}
        const c=(await rows(db,"SELECT payload FROM marketing_campaigns WHERE id=? AND status='dispatched'",[job.campaign_id]))[0];if(!c)throw new Error('Campaign unavailable');
        const content=marketingPayload(c.payload,this.key),token=(unseal(m.token_cipher,this.key) as {token:string}).token;
        return {to:u.email,purpose:'marketing' as const,...content,unsubscribeToken:token};
      });
      if(!message)return true;
      await this.transport.send(job.id,message);
      await this.repository.pool.execute("UPDATE marketing_deliveries SET status='fake_accepted',lease_id=NULL,lease_until=NULL WHERE id=? AND lease_id=?",[job.id,lease]);
    }catch{
      await this.repository.pool.execute(`UPDATE marketing_deliveries SET status=?,lease_id=NULL,lease_until=NULL,available_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL ? SECOND)
        WHERE id=? AND lease_id=?`,[Number(job.attempts)+1>=5?'failed':'queued',Math.min(3600,30*2**Number(job.attempts)),job.id,lease]);
    }
    return true;
  }
}
