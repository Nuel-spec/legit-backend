import type {Server as HttpServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {Server} from 'socket.io';
import {z} from 'zod';
import {rows} from '../auth/repository.js';
import {AuthError,type AuthService} from '../auth/service.js';
import {SupportService} from './service.js';
import {sendMessage,historyQuery} from './validation.js';
export function attachRealtime(server:HttpServer,auth:AuthService,service:SupportService,auto=true,onWorkerError:()=>void=()=>{}){
  const io=new Server(server,{serveClient:false,maxHttpBufferSize:16384,transports:['websocket'],allowUpgrades:false});
  // No connection-state recovery bypass: database history is authoritative after fresh auth.
  io.use(async(socket,next)=>{
    try{const token=z.string().regex(/^[A-Za-z0-9_-]{43}$/).parse(socket.handshake.auth.token);await service.list(await auth.authenticate(token));socket.data.token=token;next();}
    catch{next(new Error('UNAUTHENTICATED'));}
  });
  io.on('connection',socket=>{
    const handle=(name:string,work:(data:unknown)=>Promise<unknown>)=>socket.on(name,async(data,ack)=>{
      if(typeof ack!=='function')return;
      try{ack({ok:true,data:await work(data)});}catch(error){ack({ok:false,error:{code:error instanceof AuthError?error.code:'INVALID_INPUT'}});}
    });
    handle('support:join',async data=>{
      const id=z.object({threadId:z.uuid()}).strict().parse(data).threadId,p=await auth.authenticate(socket.data.token);
      await service.detail(p,id);await socket.join('support:'+id);return {threadId:id};
    });
    handle('support:send',async data=>{
      const input=sendMessage.extend({threadId:z.uuid()}).parse(data),p=await auth.authenticate(socket.data.token);
      await auth.limit('support-send',p.id,30);return service.send(p,input.threadId,{clientId:input.clientId,body:input.body});
    });
    handle('support:history',async data=>{
      const input=historyQuery.extend({threadId:z.uuid()}).parse(data),p=await auth.authenticate(socket.data.token);
      return service.history(p,input.threadId,{after:input.after,limit:input.limit});
    });
  });
  const worker=new RealtimeWorker(io,auth,service);let inFlight:Promise<void>|undefined;
  const timer=auto?setInterval(()=>{if(!inFlight){inFlight=worker.runOne().then(()=>{},()=>onWorkerError()).finally(()=>{inFlight=undefined;});}},500):undefined;
  timer?.unref();io.on('close',()=>{if(timer)clearInterval(timer);});
  return {io,worker,stop:async()=>{if(timer)clearInterval(timer);await inFlight;await new Promise<void>(resolve=>io.close(()=>resolve()));}};
}
export class RealtimeWorker {
  constructor(readonly io:Server,readonly auth:AuthService,readonly service:SupportService){}
  async materialize(){
    await this.service.repository.transaction(async db=>{
      for(const [table,prefix]of [['order_events','order'],['fulfilment_events','fulfilment']]){
        // Fixed internal identifiers only. Sources survive worker crashes; uniqueness makes scans replay safe.
        await db.query(`INSERT IGNORE INTO notification_events(user_id,order_id,source_key,event_code,created_at)
          SELECT o.user_id,e.order_id,CONCAT('${prefix}:',e.id),e.event_code,e.created_at FROM ${table} e JOIN orders o ON o.id=e.order_id
          WHERE o.user_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM notification_events n WHERE n.source_key=CONCAT('${prefix}:',e.id)) ORDER BY e.id LIMIT 100`);
      }
    });
  }
  async runOne(){
    await this.materialize();const lease=randomUUID();
    const job=await this.service.repository.transaction(async db=>{
      const r=(await rows(db,"SELECT * FROM support_outbox WHERE status='pending' OR (status='sending' AND lease_until<=UTC_TIMESTAMP(6)) ORDER BY message_id LIMIT 1 FOR UPDATE"))[0];
      if(!r)return undefined;if(Number(r.attempts)>=5){await db.execute("UPDATE support_outbox SET status='failed',lease_id=NULL,lease_until=NULL WHERE id=?",[r.id]);return undefined;}await db.execute("UPDATE support_outbox SET status='sending',lease_id=?,lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND),attempts=attempts+1 WHERE id=?",[lease,r.id]);return r;
    });
    if(job){
      const m=(await rows(this.service.repository.pool,'SELECT * FROM support_messages WHERE id=?',[job.message_id]))[0]!;
      for(const socket of this.io.sockets.sockets.values()){
        if(!socket.rooms.has('support:'+job.thread_id))continue;
        try{const p=await this.auth.authenticate(socket.data.token);await this.service.detail(p,job.thread_id);socket.emit('support:message',this.service.messageView(m));}
        catch{await socket.leave('support:'+job.thread_id);socket.disconnect(true);}
      }
      await this.service.repository.pool.execute("UPDATE support_outbox SET status='emitted',lease_id=NULL,lease_until=NULL WHERE id=? AND lease_id=?",[job.id,lease]);
    }
    const notification=await this.service.repository.transaction(async db=>{
      const n=(await rows(db,"SELECT * FROM notification_events WHERE status='pending' OR (status='sending' AND lease_until<=UTC_TIMESTAMP(6)) ORDER BY id LIMIT 1 FOR UPDATE"))[0];
      if(!n)return undefined;await db.execute("UPDATE notification_events SET status='sending',lease_id=?,lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND) WHERE id=?",[lease,n.id]);return n;
    });
    if(notification){
      for(const socket of this.io.sockets.sockets.values()){
        try{const p=await this.auth.authenticate(socket.data.token);if(p.id!==notification.user_id)continue;
          const list=await this.service.notifications(p,{after:(BigInt(notification.id)-1n).toString(),limit:1});
          if(list.items[0]?.id===String(notification.id))socket.emit('notification',list.items[0]);
        }catch{socket.disconnect(true);}
      }
      await this.service.repository.pool.execute("UPDATE notification_events SET status='emitted',lease_id=NULL,lease_until=NULL WHERE id=? AND lease_id=?",[notification.id,lease]);
    }
    return Boolean(job||notification);
  }
}
