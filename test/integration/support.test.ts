import 'dotenv/config';
import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import request from 'supertest';
import {loadTestDatabase} from '../../src/config.js';
import {createPool,assertMySQL,type DatabasePool} from '../../src/db/database.js';
import {seedTest,migrate} from '../../src/db/migrations.js';
import {rows,AuthRepository} from '../../src/auth/repository.js';
import {AuthService,type Principal} from '../../src/auth/service.js';
import {seal,unseal} from '../../src/auth/crypto.js';
import {OrderRepository} from '../../src/orders/repository.js';
import {SupportService} from '../../src/support/service.js';
import {supportCleanup} from '../../src/support/schema.js';
import {seedSupportFixtures,supportFixtureIds as ids} from '../../src/support/fixtures.js';
import {MarketingService,CONSENT_VERSION} from '../../src/marketing/service.js';
import {MarketingWorker} from '../../src/marketing/worker.js';
import {EmailWorker,FakeEmailTransport,type EmailMessage} from '../../src/email/worker.js';
import {createApp} from '../../src/app.js';
import {createLogger} from '../../src/logger.js';
describe('B11 real MySQL support, consent, suppression and email attempts',function(){
  this.timeout(30000);let pool:DatabasePool,repo:OrderRepository,auth:AuthService,s:SupportService,m:MarketingService,app:ReturnType<typeof createApp>;
  let customer:Principal,staff:Principal,admin:Principal,other:Principal,finance:Principal;
  const key=Buffer.alloc(32,11),tokens:Record<string,string>={};
  before(async()=>{pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);await seedTest(pool);});
  beforeEach(async()=>{
    for(const t of supportCleanup)await pool.query(`DELETE FROM ${t}`);await pool.execute('DELETE FROM email_jobs');await pool.execute('DELETE FROM auth_rate_limits');
    await seedSupportFixtures(pool);repo=new OrderRepository(pool);auth=new AuthService(new AuthRepository(pool),key);s=new SupportService(repo,key);m=new MarketingService(repo,key);
    for(const who of ['customer','other','support','admin','finance','seller'])tokens[who]=(await auth.login(`b11.${who}@example.test`,'Synthetic password 123!')).accessToken;
    [customer,staff,admin,other,finance]=await Promise.all(['customer','support','admin','other','finance'].map(w=>auth.authenticate(tokens[w]!))) as [Principal,Principal,Principal,Principal,Principal];
    app=createApp({auth,payments:false,ready:async()=>{},logger:createLogger('silent')});
  });
  after(async()=>{if(pool){for(const t of supportCleanup)await pool.query(`DELETE FROM ${t}`);await pool.end();}});
  const header=(who:string)=>({Authorization:`Bearer ${tokens[who]}`});
  const create=()=>s.create(customer,{clientId:randomUUID(),subject:'Synthetic support thread'});
  const consent=(version=0,optedIn=true)=>({optedIn,expectedVersion:version,consentVersion:CONSENT_VERSION} as const);
  async function campaign(){const c=await m.create(admin,{clientId:randomUUID(),subject:'Synthetic offer',body:'Synthetic campaign only'});await m.dispatch(admin,c.id,1);return c;}
  class Capture extends FakeEmailTransport{ids:string[]=[];fail=false;override async send(id:string,_message:EmailMessage){this.ids.push(id);if(this.fail)throw new Error('Synthetic transport failure');}}
  it('deduplicates concurrent thread creation and rejects changed client-key reuse',async()=>{
    const input={clientId:randomUUID(),subject:'Synthetic thread'};const results=await Promise.all([s.create(customer,input),s.create(customer,input)]);assert.equal(results[0].id,results[1].id);
    await assert.rejects(s.create(customer,{...input,subject:'Changed subject'}),{code:'IDEMPOTENCY_CONFLICT'});
    assert.equal((await rows(pool,'SELECT id FROM support_audit')).length,1);
  });
  it('isolates owner threads, admits approved sellers and staff, and denies guests/finance',async()=>{
    const t=await create();await request(app).get(`/api/v1/support/threads/${t.id}`).set(header('other')).expect(404);
    await request(app).get('/api/v1/support/threads').expect(401);await request(app).get('/api/v1/support/threads').set(header('finance')).expect(403);
    assert.equal((await s.list(staff)).items.length,1);assert.equal((await s.list(other)).items.length,0);
    const seller=await auth.authenticate(tokens.seller!);await s.create(seller,{clientId:randomUUID(),subject:'Seller support'});
    await pool.execute("UPDATE sellers SET status='suspended' WHERE id=?",[ids.seller]);try{await assert.rejects(s.list(seller),{code:'SELLER_NOT_APPROVED'});}finally{await pool.execute("UPDATE sellers SET status='approved' WHERE id=?",[ids.seller]);}
  });
  it('persists encrypted messages/outbox atomically and deduplicates concurrent retries',async()=>{
    const t=await create(),input={clientId:randomUUID(),body:'Synthetic confidential support body'};
    const result=await Promise.all([s.send(customer,String(t.id),input),s.send(customer,String(t.id),input)]);assert.equal(result[0].id,result[1].id);
    assert.equal((await rows(pool,'SELECT id FROM support_outbox')).length,1);assert.ok(!(await rows(pool,'SELECT payload FROM support_messages'))[0]!.payload.includes(input.body));
    await assert.rejects(s.send(customer,String(t.id),{...input,body:'Changed retry'}),{code:'IDEMPOTENCY_CONFLICT'});
    const failing=new SupportService(repo,key);Object.defineProperty(failing,'messageView',{value:()=>{throw new Error('Synthetic persistence failure');}});
    await assert.rejects(failing.send(customer,String(t.id),{clientId:randomUUID(),body:'Rolled back'}));assert.equal((await rows(pool,'SELECT id FROM support_messages')).length,1);
  });
  it('handles staff assignment/close, owner reopen, stale decisions and closed-thread replay',async()=>{
    const t=await create(),id=String(t.id),msg={clientId:randomUUID(),body:'Before closing'};await s.send(customer,id,msg);
    await assert.rejects(s.decision(customer,id,{status:'closed',expectedVersion:1}),{code:'FORBIDDEN'});
    await s.decision(staff,id,{status:'closed',assignedTo:ids.support,expectedVersion:1});assert.equal((await s.send(customer,id,msg)).body,msg.body);
    await assert.rejects(s.send(customer,id,{clientId:randomUUID(),body:'New message while closed'}),{code:'THREAD_CLOSED'});
    await assert.rejects(s.decision(staff,id,{status:'open',expectedVersion:1}),{code:'STALE_THREAD_VERSION'});
    await s.decision(customer,id,{status:'open',expectedVersion:2});await s.send(customer,id,{clientId:randomUUID(),body:'After reopening'});
  });
  it('keeps chronological cursor history across service reconstruction and rejects stale roles/sessions',async()=>{
    const id=String((await create()).id);const a=await s.send(customer,id,{clientId:randomUUID(),body:'First'});await s.send(staff,id,{clientId:randomUUID(),body:'Second'});
    const page=await new SupportService(repo,key).history(customer,id,{after:a.id,limit:50});assert.equal(page.items[0]!.body,'Second');
    await pool.execute("UPDATE users SET role='customer' WHERE id=?",[ids.support]);try{await assert.rejects(s.detail(staff,id),{code:'UNAUTHENTICATED'});}finally{await pool.execute("UPDATE users SET role='support' WHERE id=?",[ids.support]);}
    await pool.execute('UPDATE auth_sessions SET revoked=TRUE WHERE id=?',[customer.sessionId]);await assert.rejects(s.history(customer,id,{after:'0',limit:50}),{code:'UNAUTHENTICATED'});
    await migrate(pool);
  });
  it('requires explicit current consent and atomically freezes/deduplicates campaign audiences',async()=>{
    assert.equal((await m.preference(customer)).optedIn,false);await m.preference(customer,consent());
    await assert.rejects(m.preference(customer,consent()),{code:'STALE_CONSENT_VERSION'});
    const input={clientId:randomUUID(),subject:'Synthetic offer',body:'Synthetic campaign'};const a=await m.create(admin,input),b=await m.create(admin,input);assert.equal(a.id,b.id);
    await Promise.all([m.dispatch(admin,a.id,1),m.dispatch(admin,a.id,1)]);await m.preference(other,consent());
    assert.equal((await rows(pool,'SELECT id FROM marketing_deliveries')).length,1);
    await assert.rejects(m.create(finance,input),{code:'FORBIDDEN'});
  });
  it('suppresses queued recipients on unsubscribe and never silently clears administrator suppression',async()=>{
    await m.preference(customer,consent());await campaign();const token=(await m.unsubscribeToken(customer)).token;
    await m.unsubscribe(token);await m.unsubscribe(token);const fake=new Capture();await new MarketingWorker(repo,key,fake).runOne();assert.equal(fake.ids.length,0);
    assert.equal((await rows(pool,'SELECT status FROM marketing_deliveries'))[0]!.status,'suppressed');
    await m.preference(customer,consent(2));await m.suppress(admin,customer.id);await m.preference(customer,consent(4));assert.equal((await m.preference(customer)).suppressed,true);
    assert.deepEqual(await m.unsubscribe('x'.repeat(43)),{unsubscribed:true});
  });
  it('checks consent again after an abandoned lease and retries with stable logical IDs',async()=>{
    await m.preference(customer,consent());await campaign();const fake=new Capture();fake.fail=true;await new MarketingWorker(repo,key,fake).runOne();
    await pool.execute('UPDATE marketing_deliveries SET available_at=UTC_TIMESTAMP(6)');fake.fail=false;await new MarketingWorker(repo,key,fake).runOne();assert.equal(fake.ids[0],fake.ids[1]);
    await campaign();await pool.execute("UPDATE marketing_deliveries SET status='sending',lease_id=?,lease_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE status='queued'",[randomUUID()]);
    await m.preference(customer,consent(1,false));const before=fake.ids.length;await new MarketingWorker(repo,key,fake).runOne();assert.equal(fake.ids.length,before);
  });
  it('disables actual marketing transport and prevents concurrent workers from sending duplicate jobs',async()=>{
    await m.preference(customer,consent());await campaign();assert.equal(await new MarketingWorker(repo,key,undefined).runOne(),false);
    const fake=new Capture();await Promise.all([new MarketingWorker(repo,key,fake).runOne(),new MarketingWorker(repo,key,fake).runOne()]);assert.equal(fake.ids.length,1);
    await request(app).post('/api/v1/admin/marketing/suppressions').set(header('support')).send({userId:customer.id}).expect(403);
  });
  it('records transactional email attempts without exposing payloads or claiming recipient delivery',async()=>{
    const id=randomUUID();await pool.execute('INSERT INTO email_jobs(id,payload) VALUES (?,?)',[id,seal({to:'synthetic@example.test',purpose:'verify',token:'x'.repeat(43)},key)]);
    const fake=new Capture();fake.fail=true;await new EmailWorker(new AuthRepository(pool),key,fake).runOne();fake.fail=false;await pool.execute('UPDATE email_jobs SET available_at=UTC_TIMESTAMP(6)');await new EmailWorker(new AuthRepository(pool),key,fake).runOne();
    const data=await m.deliveryMetadata(admin,id);assert.equal(data.status,'sent');assert.deepEqual(data.attemptsHistory.map(a=>a.status),['failed','transport_accepted']);assert.equal('payload' in data,false);assert.equal(fake.ids[0],fake.ids[1]);
    await assert.rejects(m.deliveryMetadata(staff,id),{code:'FORBIDDEN'});
  });
  it('serializes opt-out against final send authorization and rejects unverified consent',async()=>{
    await m.preference(customer,consent());await campaign();await m.preference(customer,consent(1,false));const fake=new Capture();await new MarketingWorker(repo,key,fake).runOne();assert.equal(fake.ids.length,0);
    await pool.execute('UPDATE users SET verified=FALSE WHERE id=?',[ids.other]);try{await assert.rejects(m.preference(other,consent()),{code:'UNAUTHENTICATED'});}finally{await pool.execute('UPDATE users SET verified=TRUE WHERE id=?',[ids.other]);}
  });
  it('stores only hashed public unsubscribe lookup and encrypted campaign/token bodies',async()=>{
    await m.preference(customer,consent());const token=(await m.unsubscribeToken(customer)).token;const c=await campaign();
    const pref=(await rows(pool,'SELECT token_hash,token_cipher FROM marketing_preferences'))[0]!;assert.notEqual(pref.token_hash,token);assert.ok(!pref.token_cipher.includes(token));
    const payload=(await rows(pool,'SELECT payload FROM marketing_campaigns WHERE id=?',[c.id]))[0]!.payload;assert.ok(!payload.includes('Synthetic offer'));assert.equal((unseal(payload,key) as {subject:string}).subject,'Synthetic offer');
  });
  it('rejects audiences above 500 atomically without partial dispatch',async()=>{
    const hash=(await rows(pool,'SELECT password_hash FROM users WHERE id=?',[ids.customer]))[0]!.password_hash;
    for(let i=0;i<501;i++){
      const id=`b7000000-0000-4000-8000-${String(i).padStart(12,'0')}`;
      await pool.execute("INSERT IGNORE INTO users(id,email,name,password_hash,role,verified) VALUES (?,?,'Synthetic B11 bound',?,'customer',TRUE)",[id,`b11.bound${i}@example.test`,hash]);
      await pool.execute("INSERT INTO marketing_preferences(user_id,opted_in,consent_version,token_hash,token_cipher) VALUES (?,TRUE,?,?,?)",[id,CONSENT_VERSION,randomUUID().replaceAll('-','').padEnd(64,'0'),seal({token:'x'.repeat(43)},key)]);
    }
    const c=await m.create(admin,{clientId:randomUUID(),subject:'Synthetic bound',body:'Synthetic only'});await assert.rejects(m.dispatch(admin,c.id,1),{code:'AUDIENCE_TOO_LARGE'});
    assert.equal((await rows(pool,'SELECT id FROM marketing_deliveries')).length,0);assert.equal((await m.detail(admin,c.id)).status,'draft');
  });
});
