import console from 'node:console';
import 'dotenv/config';
import {Buffer} from 'node:buffer';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createPool,assertMySQL} from '../dist/db/database.js';
import {loadTestDatabase} from '../dist/config.js';
import {seedTest} from '../dist/db/migrations.js';
import {seedSupportFixtures} from '../dist/support/fixtures.js';
import {AuthService} from '../dist/auth/service.js';
import {AuthRepository,rows} from '../dist/auth/repository.js';
import {OrderRepository} from '../dist/orders/repository.js';
import {SupportService} from '../dist/support/service.js';
import {MarketingService,CONSENT_VERSION} from '../dist/marketing/service.js';
const key=Buffer.alloc(32,11),pool=createPool(loadTestDatabase(process.env)),directory='.local/b11-worker-'+randomUUID();
try{
  await assertMySQL(pool);await seedTest(pool);await seedSupportFixtures(pool);
  const auth=new AuthService(new AuthRepository(pool),key),buyer=await auth.authenticate((await auth.login('b11.customer@example.test','Synthetic password 123!')).accessToken),admin=await auth.authenticate((await auth.login('b11.admin@example.test','Synthetic password 123!')).accessToken);
  const repo=new OrderRepository(pool),s=new SupportService(repo,key),m=new MarketingService(repo,key);
  const thread=await s.create(buyer,{clientId:randomUUID(),subject:'Synthetic worker recovery'});await s.send(buyer,thread.id,{clientId:randomUUID(),body:'Synthetic durable history'});
  await m.preference(buyer,{optedIn:true,expectedVersion:0,consentVersion:CONSENT_VERSION});const campaign=await m.create(admin,{clientId:randomUUID(),subject:'Synthetic worker',body:'Synthetic no-provider campaign'});await m.dispatch(admin,campaign.id,1);
  const imports=`import 'dotenv/config';import {Buffer} from 'node:buffer';import {createServer} from 'node:http';import {once} from 'node:events';import {createPool,assertMySQL} from './dist/db/database.js';import {loadTestDatabase} from './dist/config.js';import {AuthRepository} from './dist/auth/repository.js';import {AuthService} from './dist/auth/service.js';import {OrderRepository} from './dist/orders/repository.js';import {SupportService} from './dist/support/service.js';import {attachRealtime} from './dist/support/realtime.js';import {MarketingWorker} from './dist/marketing/worker.js';import {FakeEmailTransport} from './dist/email/worker.js';const pool=createPool(loadTestDatabase(process.env));await assertMySQL(pool);const key=Buffer.alloc(32,11),repo=new OrderRepository(pool);`;
  const crash=spawnSync(process.execPath,['--input-type=module','-e',imports+`await pool.execute("UPDATE support_outbox SET status='sending',lease_id='crashed-worker',lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND)");await pool.execute("UPDATE marketing_deliveries SET status='sending',lease_id='crashed-worker',lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 60 SECOND)");process.exit(42);`],{encoding:'utf8',windowsHide:true,timeout:15000});
  assert.equal(crash.status,42,'Controlled worker crash must occur after durable leases');
  await pool.execute('UPDATE support_outbox SET lease_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND)');await pool.execute('UPDATE marketing_deliveries SET lease_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND)');
  const code=imports+`const server=createServer();server.listen(0,'127.0.0.1');await once(server,'listening');const rt=attachRealtime(server,new AuthService(new AuthRepository(pool),key),new SupportService(repo,key),false);await rt.worker.runOne();await new MarketingWorker(repo,key,new FakeEmailTransport(${JSON.stringify(directory)})).runOne();await rt.stop();await pool.end();`;
  for(let i=0;i<2;i++){const run=spawnSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8',windowsHide:true,timeout:20000});assert.equal(run.status,0,'Fresh compiled worker process must complete without provider calls');}
  assert.equal((await rows(pool,'SELECT status FROM support_outbox'))[0].status,'emitted');assert.equal((await s.history(buyer,thread.id,{after:'0',limit:50})).items.length,1);
  assert.equal((await rows(pool,'SELECT status FROM marketing_deliveries'))[0].status,'fake_accepted');assert.equal(readdirSync(directory).length,1);assert.equal(Number((await rows(pool,'SELECT attempts FROM marketing_deliveries'))[0].attempts),1);assert.equal(Number((await rows(pool,'SELECT attempts FROM support_outbox'))[0].attempts),1);
  const report={database:'guarded disposable MySQL 8.4',checks:8,passed:8,failed:0,controlledCrashAfterDurableLease:true,twoFreshCompiledRecoveryProcesses:true,oneSupportMessage:true,outboxRecovered:true,oneFakeMarketingArtifact:true,zeroProviderCalls:true};
  mkdirSync('docs/milestones/evidence/B11',{recursive:true});writeFileSync('docs/milestones/evidence/B11/worker-process.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await pool.end();}
