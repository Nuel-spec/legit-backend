import 'dotenv/config';
import {strict as assert} from 'node:assert';
import {createServer,type Server as HttpServer} from 'node:http';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {io,type Socket} from 'socket.io-client';
import request from 'supertest';
import {loadTestDatabase} from '../../src/config.js';
import {createPool,assertMySQL,type DatabasePool} from '../../src/db/database.js';
import {seedTest} from '../../src/db/migrations.js';
import {rows,AuthRepository} from '../../src/auth/repository.js';
import {AuthService,type Principal} from '../../src/auth/service.js';
import {OrderRepository} from '../../src/orders/repository.js';
import {SupportService} from '../../src/support/service.js';
import {attachRealtime} from '../../src/support/realtime.js';
import {supportCleanup} from '../../src/support/schema.js';
import {seedSupportFixtures,supportFixtureIds as ids} from '../../src/support/fixtures.js';
import {createApp} from '../../src/app.js';
import {createLogger} from '../../src/logger.js';
import {seedMerchandisingFixtures} from '../../src/merchandising/fixtures.js';
describe('B11 socket.io-client with real MySQL persistence and access checks',function(){
  this.timeout(30000);let pool:DatabasePool,auth:AuthService,s:SupportService,customer:Principal,staff:Principal,server:HttpServer,rt:ReturnType<typeof attachRealtime>,url:string;
  const key=Buffer.alloc(32,11),tokens:Record<string,string>={},clients:Socket[]=[];
  before(async()=>{pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);await seedTest(pool);});
  async function start(){server=createServer(createApp({auth,payments:false,ready:async()=>{},logger:createLogger('silent')}));rt=attachRealtime(server,auth,s,false);server.listen(0,'127.0.0.1');await once(server,'listening');url=`http://127.0.0.1:${(server.address() as {port:number}).port}`;}
  beforeEach(async()=>{
    for(const t of supportCleanup)await pool.query(`DELETE FROM ${t}`);await pool.execute('DELETE FROM auth_rate_limits');await seedSupportFixtures(pool);
    auth=new AuthService(new AuthRepository(pool),key);s=new SupportService(new OrderRepository(pool),key);
    for(const who of ['customer','other','support','admin','finance'])tokens[who]=(await auth.login(`b11.${who}@example.test`,'Synthetic password 123!')).accessToken;
    customer=await auth.authenticate(tokens.customer!);staff=await auth.authenticate(tokens.support!);await start();
  });
  afterEach(async()=>{for(const c of clients)c.disconnect();clients.length=0;await rt.stop();});
  after(async()=>{if(pool){for(const t of supportCleanup)await pool.query(`DELETE FROM ${t}`);await pool.end();}});
  async function connect(token:string){const c=io(url,{transports:['websocket'],auth:{token},reconnection:false,timeout:2000});clients.push(c);await new Promise<void>((resolve,reject)=>{c.once('connect',()=>resolve());c.once('connect_error',reject);});return c;}
  const messageEvent=(c:Socket)=>new Promise<[{id:string}]>(resolve=>c.once('support:message',data=>resolve([data])));
  const thread=()=>s.create(customer,{clientId:randomUUID(),subject:'Synthetic socket support'});
  it('rejects missing/invalid authentication and finance chat connections',async()=>{
    for(const token of ['','x'.repeat(43),tokens.finance!])await assert.rejects(connect(token));
  });
  it('prevents cross-thread joins, sends and history even when a thread ID is known',async()=>{
    const id=String((await thread()).id),other=await connect(tokens.other!);
    for(const [event,data]of [['support:join',{threadId:id}],['support:send',{threadId:id,clientId:randomUUID(),body:'Forbidden'}],['support:history',{threadId:id,after:'0'}]] as const){const result=await other.timeout(2000).emitWithAck(event,data);assert.equal(result.ok,false);assert.equal(result.error.code,'NOT_FOUND');}
    assert.equal((await rows(pool,'SELECT id FROM support_messages')).length,0);
  });
  it('acknowledges committed messages, retries the same client ID and emits through the outbox only',async()=>{
    const id=String((await thread()).id),buyer=await connect(tokens.customer!),support=await connect(tokens.support!);
    await buyer.timeout(2000).emitWithAck('support:join',{threadId:id});await support.timeout(2000).emitWithAck('support:join',{threadId:id});
    let received=0;support.on('support:message',()=>received++);const body={threadId:id,clientId:randomUUID(),body:'A persisted socket message'};
    const a=await buyer.timeout(2000).emitWithAck('support:send',body),b=await buyer.timeout(2000).emitWithAck('support:send',body);assert.equal(a.data.id,b.data.id);assert.equal(received,0);
    assert.equal((await rows(pool,'SELECT id FROM support_messages')).length,1);const pending=messageEvent(support);await rt.worker.runOne();const [event]=await pending;assert.equal(event.id,a.data.id);
    await rt.worker.runOne();await pause(30);assert.equal(received,1);
  });
  it('fetches disconnected-client history after reconnect and provides the same HTTP fallback',async()=>{
    const id=String((await thread()).id),buyer=await connect(tokens.customer!);await buyer.timeout(2000).emitWithAck('support:join',{threadId:id});buyer.disconnect();
    const first=await s.send(staff,id,{clientId:randomUUID(),body:'While disconnected'});await rt.worker.runOne();
    const reconnected=await connect(tokens.customer!);const result=await reconnected.timeout(2000).emitWithAck('support:history',{threadId:id,after:'0'});assert.equal(result.data.items[0].id,first.id);
    await request(server).get(`/api/v1/support/threads/${id}/messages?after=0`).set('Authorization',`Bearer ${tokens.customer}`).expect(200).then(r=>assert.equal(r.body.data.items[0].id,first.id));
  });
  it('rechecks revoked sessions before delivery to an already-joined socket',async()=>{
    const id=String((await thread()).id),buyer=await connect(tokens.customer!);await buyer.timeout(2000).emitWithAck('support:join',{threadId:id});let received=0;buyer.on('support:message',()=>received++);
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE id=?',[customer.sessionId]);await s.send(staff,id,{clientId:randomUUID(),body:'Must not leak to revoked connection'});await rt.worker.runOne();await pause(30);assert.equal(received,0);assert.equal(buyer.connected,false);
  });
  it('denies stale staff roles for room access and delivery',async()=>{
    const id=String((await thread()).id),support=await connect(tokens.support!);await support.timeout(2000).emitWithAck('support:join',{threadId:id});let received=0;support.on('support:message',()=>received++);
    await pool.execute("UPDATE users SET role='customer' WHERE id=?",[ids.support]);
    try{await s.send(customer,id,{clientId:randomUUID(),body:'Private owner message'});await rt.worker.runOne();await pause(30);assert.equal(received,0);}finally{await pool.execute("UPDATE users SET role='support' WHERE id=?",[ids.support]);}
  });
  it('recovers an abandoned outbox lease after server reconstruction without losing history',async()=>{
    const id=String((await thread()).id),message=await s.send(customer,id,{clientId:randomUUID(),body:'Survives server reconstruction'});
    await pool.execute("UPDATE support_outbox SET status='sending',lease_id=?,lease_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND)",[randomUUID()]);
    await rt.stop();await start();const buyer=await connect(tokens.customer!);await buyer.timeout(2000).emitWithAck('support:join',{threadId:id});const pending=messageEvent(buyer);await rt.worker.runOne();assert.equal((await pending)[0].id,message.id);
    assert.equal((await s.history(customer,id,{after:'0',limit:50})).items.length,1);
  });
  it('shares message throttling between sockets and HTTP without duplicate persistence',async()=>{
    const id=String((await thread()).id),buyer=await connect(tokens.customer!);
    for(let i=0;i<30;i++)await auth.limit('support-send',customer.id,30);
    const result=await buyer.timeout(2000).emitWithAck('support:send',{threadId:id,clientId:randomUUID(),body:'Rate-limited message'});assert.equal(result.error.code,'RATE_LIMITED');
    await request(server).post(`/api/v1/support/threads/${id}/messages`).set('Authorization',`Bearer ${tokens.customer}`).send({clientId:randomUUID(),body:'HTTP also rate limited'}).expect(429);assert.equal((await rows(pool,'SELECT id FROM support_messages')).length,0);
  });
  it('materializes durable order notifications only for the authenticated order owner',async()=>{
    const fixture=await seedMerchandisingFixtures(pool,key);const token=(await auth.login('b10.buyer@example.test','Synthetic password 123!')).accessToken;
    const owner=await connect(token),other=await connect(tokens.other!);let received=0,foreign=0;owner.on('notification',()=>received++);other.on('notification',()=>foreign++);
    for(let i=0;i<20&&await rt.worker.runOne();i++){ /* Drain bounded persisted source events. */ }
    await pause(30);assert.ok(received>0);assert.equal(foreign,0);
    const result=await request(server).get('/api/v1/notifications?after=0').set('Authorization',`Bearer ${token}`).expect(200);
    assert.ok(result.body.data.items.every((n:{orderId:string})=>n.orderId===fixture.reviewOrderId));
    await request(server).get('/api/v1/notifications?after=0').set('Authorization',`Bearer ${tokens.other}`).expect(200).then(r=>assert.equal(r.body.data.items.length,0));
    const count=(await rows(pool,'SELECT id FROM notification_events')).length;await rt.worker.materialize();assert.equal((await rows(pool,'SELECT id FROM notification_events')).length,count);
  });
});
