import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {rows,type Connection} from '../auth/repository.js';
import {digest,seal,unseal,newToken} from '../auth/crypto.js';
import {AuthError,type Principal} from '../auth/service.js';
import {OrderRepository} from '../orders/repository.js';
import {plain} from '../support/validation.js';
export const CONSENT_VERSION='B11-marketing-v1';
export const CONSENT_TEXT='I agree to receive promotional emails from Legit Hair. I can unsubscribe at any time.';
export const consentSchema=z.object({optedIn:z.boolean(),consentVersion:z.literal(CONSENT_VERSION),expectedVersion:z.number().int().min(0).max(4294967294)}).strict();
export const campaignSchema=z.object({clientId:z.uuid(),subject:plain(150),body:plain(2000)}).strict();
export class MarketingService {
  constructor(readonly repository:OrderRepository,readonly key:Buffer){}
  private async audit(db:Connection,code:string,user:string|null,campaign:string|null,actor:string|null){
    await db.execute('INSERT INTO marketing_audit(id,user_id,campaign_id,actor_id,action_code,consent_version) VALUES (?,?,?,?,?,?)',[randomUUID(),user,campaign,actor,code,CONSENT_VERSION]);
  }
  async preference(p:Principal,input?:z.infer<typeof consentSchema>){
    return this.repository.transaction(async db=>{
      await this.repository.authorize(db,p,['customer','seller','administrator','support','finance','operations']);
      const old=(await rows(db,'SELECT * FROM marketing_preferences WHERE user_id=? FOR UPDATE',[p.id]))[0];
      if(input){
        if(Number(old?.version??0)!==input.expectedVersion)throw new AuthError(409,'STALE_CONSENT_VERSION');
        if(old)await db.execute('UPDATE marketing_preferences SET opted_in=?,consent_version=?,version=version+1 WHERE user_id=?',[input.optedIn,CONSENT_VERSION,p.id]);
        else{const token=newToken();await db.execute('INSERT INTO marketing_preferences(user_id,opted_in,consent_version,token_hash,token_cipher) VALUES (?,?,?,?,?)',[p.id,input.optedIn,CONSENT_VERSION,digest(token),seal({token},this.key)]);}
        await this.audit(db,input.optedIn?'opted_in':'opted_out',p.id,null,p.id);
      }
      const v=(await rows(db,'SELECT * FROM marketing_preferences WHERE user_id=?',[p.id]))[0];
      return {optedIn:Boolean(v?.opted_in),suppressed:Boolean(v?.suppressed),version:Number(v?.version??0),consentVersion:CONSENT_VERSION,consentText:CONSENT_TEXT};
    });
  }
  async unsubscribe(token:string){
    return this.repository.transaction(async db=>{
      const v=(await rows(db,'SELECT user_id FROM marketing_preferences WHERE token_hash=?',[digest(token)]))[0];
      if(v){await this.repository.lockUser(db,v.user_id);const current=(await rows(db,'SELECT opted_in FROM marketing_preferences WHERE user_id=? FOR UPDATE',[v.user_id]))[0]!;
        if(current.opted_in){await db.execute('UPDATE marketing_preferences SET opted_in=FALSE,version=version+1 WHERE user_id=?',[v.user_id]);await this.audit(db,'unsubscribed',v.user_id,null,null);}}
      return {unsubscribed:true}; // Generic response prevents account/token enumeration.
    });
  }
  async unsubscribeToken(p:Principal){
    return this.repository.transaction(async db=>{await this.repository.authorize(db,p,['customer','seller','administrator','support','finance','operations']);
      const v=(await rows(db,'SELECT token_cipher FROM marketing_preferences WHERE user_id=?',[p.id]))[0];if(!v)throw new AuthError(404,'NOT_FOUND');
      return unseal(v.token_cipher,this.key) as {token:string};});
  }
  async suppress(p:Principal,id:string){
    return this.repository.transaction(async db=>{await this.repository.authorize(db,p,['administrator']);
      const v=(await rows(db,'SELECT user_id FROM marketing_preferences WHERE user_id=? FOR UPDATE',[id]))[0];if(!v)throw new AuthError(404,'NOT_FOUND');
      await db.execute('UPDATE marketing_preferences SET suppressed=TRUE,version=version+1 WHERE user_id=?',[id]);await this.audit(db,'admin_suppressed',id,null,p.id);return {suppressed:true};});
  }
  async create(p:Principal,input:z.infer<typeof campaignSchema>){
    return this.repository.transaction(async db=>{await this.repository.authorize(db,p,['administrator']);const hash=digest(JSON.stringify(input));
      const prior=(await rows(db,'SELECT id,request_hash,status,version FROM marketing_campaigns WHERE created_by=? AND client_id=?',[p.id,input.clientId]))[0];
      if(prior){if(prior.request_hash!==hash)throw new AuthError(409,'IDEMPOTENCY_CONFLICT');return {id:String(prior.id),status:String(prior.status),version:Number(prior.version)};}
      const id=randomUUID();await db.execute('INSERT INTO marketing_campaigns(id,created_by,client_id,request_hash,payload) VALUES (?,?,?,?,?)',[id,p.id,input.clientId,hash,seal({subject:input.subject,body:input.body},this.key)]);
      await this.audit(db,'campaign_created',null,id,p.id);return {id,status:'draft',version:1};});
  }
  async dispatch(p:Principal,id:string,expectedVersion:number){
    return this.repository.transaction(async db=>{await this.repository.authorize(db,p,['administrator']);
      const c=(await rows(db,'SELECT status,version FROM marketing_campaigns WHERE id=? FOR UPDATE',[id]))[0];if(!c)throw new AuthError(404,'NOT_FOUND');
      if(c.status==='dispatched')return {id,status:'dispatched'};
      if(Number(c.version)!==expectedVersion)throw new AuthError(409,'STALE_CAMPAIGN_VERSION');
      const audience=await rows(db,`SELECT u.id FROM users u JOIN marketing_preferences m ON m.user_id=u.id
        WHERE u.verified=TRUE AND m.opted_in=TRUE AND m.suppressed=FALSE AND m.consent_version=? ORDER BY u.id LIMIT 501`,[CONSENT_VERSION]);
      if(audience.length>500)throw new AuthError(422,'AUDIENCE_TOO_LARGE');
      for(const u of audience)await db.execute('INSERT INTO marketing_deliveries(id,campaign_id,user_id,available_at) VALUES (?,?,?,UTC_TIMESTAMP(6))',[randomUUID(),id,u.id]);
      await db.execute("UPDATE marketing_campaigns SET status='dispatched',version=version+1 WHERE id=?",[id]);await this.audit(db,'campaign_dispatched',null,id,p.id);
      return {id,status:'dispatched',recipients:audience.length};});
  }
  async detail(p:Principal,id:string){
    return this.repository.transaction(async db=>{await this.repository.authorize(db,p,['administrator']);const c=(await rows(db,'SELECT id,status,version FROM marketing_campaigns WHERE id=?',[id]))[0];if(!c)throw new AuthError(404,'NOT_FOUND');
      const states=await rows(db,'SELECT status,COUNT(*) AS count FROM marketing_deliveries WHERE campaign_id=? GROUP BY status',[id]);return {id:c.id,status:c.status,version:Number(c.version),deliveryStates:states};});
  }
  async deliveryMetadata(p:Principal,id:string){
    return this.repository.transaction(async db=>{await this.repository.authorize(db,p,['administrator']);
      const job=(await rows(db,'SELECT id,status,attempts,last_error AS lastError FROM email_jobs WHERE id=?',[id]))[0];if(!job)throw new AuthError(404,'NOT_FOUND');
      const attempts=await rows(db,'SELECT attempt,status FROM email_delivery_attempts WHERE job_id=? ORDER BY attempt',[id]);return {id:job.id,status:job.status,attempts:Number(job.attempts),lastError:job.lastError,attemptsHistory:attempts};});
  }
}
export function marketingPayload(payload:string,key:Buffer){return unseal(payload,key) as {subject:string;body:string};}
