import {randomUUID} from 'node:crypto';
import type {z} from 'zod';
import {rows,type Connection} from '../auth/repository.js';
import {digest,seal,unseal} from '../auth/crypto.js';
import {AuthError,type Principal} from '../auth/service.js';
import {OrderRepository} from '../orders/repository.js';
import type {createThread,sendMessage,threadDecision,historyQuery} from './validation.js';
export class SupportService {
  constructor(readonly repository:OrderRepository,readonly key:Buffer){}
  private async identity(db:Connection,p:Principal){
    await this.repository.authorize(db,p,['customer','seller','support','administrator']);
    if((await rows(db,'SELECT role FROM users WHERE id=?',[p.id]))[0]!.role!==p.role)throw new AuthError(401,'UNAUTHENTICATED');
    if(p.role==='seller')await this.repository.requireApproved(db,p);
  }
  async access(db:Connection,p:Principal,id:string){
    await this.identity(db,p);const t=(await rows(db,'SELECT * FROM support_threads WHERE id=? FOR UPDATE',[id]))[0];
    if(!t||(!['support','administrator'].includes(p.role)&&t.owner_id!==p.id))throw new AuthError(404,'NOT_FOUND');return t;
  }
  private view(t:Record<string,unknown>){return {id:t.id,ownerId:t.owner_id,assignedTo:t.assigned_to,subject:t.subject,status:t.status,version:Number(t.version)};}
  private async audit(db:Connection,p:Principal,id:string,code:string,version:number){await db.execute('INSERT INTO support_audit(id,thread_id,actor_id,action_code,resource_version) VALUES (?,?,?,?,?)',[randomUUID(),id,p.id,code,version]);}
  async create(p:Principal,input:z.infer<typeof createThread>){
    return this.repository.transaction(async db=>{
      await this.identity(db,p);if(['support','administrator'].includes(p.role))throw new AuthError(403,'FORBIDDEN');
      const hash=digest(JSON.stringify(input)),prior=(await rows(db,'SELECT * FROM support_threads WHERE owner_id=? AND client_id=?',[p.id,input.clientId]))[0];
      if(prior){if(prior.request_hash!==hash)throw new AuthError(409,'IDEMPOTENCY_CONFLICT');return this.view(prior);}
      const id=randomUUID();await db.execute('INSERT INTO support_threads(id,owner_id,client_id,request_hash,subject) VALUES (?,?,?,?,?)',[id,p.id,input.clientId,hash,input.subject]);
      await this.audit(db,p,id,'thread_created',1);return this.view((await rows(db,'SELECT * FROM support_threads WHERE id=?',[id]))[0]!);
    });
  }
  async list(p:Principal,after=''){
    return this.repository.transaction(async db=>{await this.identity(db,p);const staff=['support','administrator'].includes(p.role);
      const items=await rows(db,`SELECT * FROM support_threads WHERE id>? ${staff?'':'AND owner_id=?'} ORDER BY id LIMIT 51`,staff?[after]:[after,p.id]);
      return {items:items.slice(0,50).map(t=>this.view(t)),nextCursor:items.length>50?items[49]!.id:null};});
  }
  async detail(p:Principal,id:string){return this.repository.transaction(async db=>this.view(await this.access(db,p,id)));}
  messageView(m:Record<string,unknown>){const payload=unseal(String(m.payload),this.key) as {body:string};return {id:String(m.id),threadId:m.thread_id,authorId:m.author_id,clientId:m.client_id,body:payload.body};}
  async send(p:Principal,id:string,input:z.infer<typeof sendMessage>){
    return this.repository.transaction(async db=>{
      const t=await this.access(db,p,id),hash=digest(JSON.stringify(input));
      const old=(await rows(db,'SELECT * FROM support_messages WHERE thread_id=? AND author_id=? AND client_id=?',[id,p.id,input.clientId]))[0];
      if(old){if(old.request_hash!==hash)throw new AuthError(409,'IDEMPOTENCY_CONFLICT');return this.messageView(old);}
      if(t.status!=='open')throw new AuthError(409,'THREAD_CLOSED');
      await db.execute('INSERT INTO support_messages(thread_id,author_id,client_id,request_hash,payload) VALUES (?,?,?,?,?)',[id,p.id,input.clientId,hash,seal({body:input.body},this.key)]);
      const m=(await rows(db,'SELECT * FROM support_messages WHERE thread_id=? AND author_id=? AND client_id=?',[id,p.id,input.clientId]))[0]!;
      await db.execute('INSERT INTO support_outbox(id,thread_id,message_id) VALUES (?,?,?)',[randomUUID(),id,m.id]);return this.messageView(m);
    });
  }
  async history(p:Principal,id:string,q:z.infer<typeof historyQuery>){
    return this.repository.transaction(async db=>{await this.access(db,p,id);
      const m=await rows(db,'SELECT * FROM support_messages WHERE thread_id=? AND id>? ORDER BY id LIMIT ?',[id,q.after,q.limit+1]);
      return {items:m.slice(0,q.limit).map(v=>this.messageView(v)),nextCursor:m.length>q.limit?String(m[q.limit-1]!.id):null};});
  }
  async decision(p:Principal,id:string,input:z.infer<typeof threadDecision>){
    return this.repository.transaction(async db=>{
      const t=await this.access(db,p,id),staff=['support','administrator'].includes(p.role);
      if(!staff&&(input.status!=='open'||input.assignedTo!==undefined))throw new AuthError(403,'FORBIDDEN');
      if(Number(t.version)!==input.expectedVersion)throw new AuthError(409,'STALE_THREAD_VERSION');
      if(input.assignedTo){const u=(await rows(db,"SELECT id FROM users WHERE id=? AND verified=TRUE AND role IN ('support','administrator') FOR UPDATE",[input.assignedTo]))[0];if(!u)throw new AuthError(400,'INVALID_ASSIGNEE');}
      await db.execute('UPDATE support_threads SET status=?,assigned_to=?,version=version+1 WHERE id=?',[input.status,input.assignedTo===undefined?t.assigned_to:input.assignedTo,id]);
      await this.audit(db,p,id,'thread_updated',input.expectedVersion+1);return this.view((await rows(db,'SELECT * FROM support_threads WHERE id=?',[id]))[0]!);
    });
  }
  async notifications(p:Principal,q:z.infer<typeof historyQuery>){
    return this.repository.transaction(async db=>{await this.repository.authorize(db,p,['customer','seller']);
      const items=await rows(db,`SELECT CAST(n.id AS CHAR) AS id,n.order_id AS orderId,n.event_code AS event FROM notification_events n
        JOIN orders o ON o.id=n.order_id WHERE n.user_id=? AND o.user_id=? AND n.id>? ORDER BY n.id LIMIT ?`,[p.id,p.id,q.after,q.limit+1]);
      return {items:items.slice(0,q.limit),nextCursor:items.length>q.limit?String(items[q.limit-1]!.id):null};});
  }
}
