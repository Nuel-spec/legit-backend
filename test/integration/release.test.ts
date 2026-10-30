import 'dotenv/config';
import {strict as assert} from 'node:assert';
import request from 'supertest';
import {createPool,assertMySQL,checkReady} from '../../src/db/database.js';
import {loadTestDatabase} from '../../src/config.js';
import {createApp} from '../../src/app.js';
import {AuthRepository} from '../../src/auth/repository.js';
import {AuthService} from '../../src/auth/service.js';
import {createLogger} from '../../src/logger.js';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {setTimeout} from 'node:timers/promises';
import {attachRealtime} from '../../src/support/realtime.js';
import {SupportService} from '../../src/support/service.js';
import {OrderRepository} from '../../src/orders/repository.js';

describe('B12 bounded database admission',()=>{
  it('uses forwarded IP rate buckets only for the explicitly trusted loopback proxy',async()=>{
    const pool=createPool(loadTestDatabase(process.env));
    try{
      for(const trustProxy of ['none','loopback'] as const){
        const auth=new AuthService(new AuthRepository(pool),Buffer.alloc(32,12));
        const observed:string[]=[];const limit=auth.limit.bind(auth);
        auth.limit=async(scope,key,max)=>{if(scope==='ip')observed.push(key);return limit(scope,key,max);};
        const app=createApp({auth,payments:false,logger:createLogger('silent'),ready:()=>checkReady(pool),trustProxy});
        await request(app).post('/api/v1/auth/login').set('X-Forwarded-For','198.51.100.12').send({}).expect(400);
        assert.equal(observed.length,1);
        assert.equal(observed[0]==='198.51.100.12',trustProxy==='loopback');
      }
    }finally{await pool.end();}
  });
  it('queues bursts and returns a safe retryable response when its bounded queue is full',async()=>{
    const pool=createPool(loadTestDatabase(process.env));
    const held=[];
    try{
      await assertMySQL(pool);
      for(let i=0;i<5;i++)held.push(await pool.getConnection());
      const queued=Array.from({length:100},()=>pool.query('SELECT 1 AS healthy'));
      const app=createApp({auth:new AuthService(new AuthRepository(pool),Buffer.alloc(32,12)),payments:false,logger:createLogger('silent'),ready:()=>checkReady(pool)});
      try{
        const r=await request(app).get('/api/v1/categories').expect(503);
        assert.equal(r.body.error.code,'DATABASE_BUSY');assert.equal(r.headers['retry-after'],'1');
        assert.ok(!JSON.stringify(r.body).includes('Queue limit'));
      }finally{for(const connection of held.splice(0))connection.release();await Promise.all(queued);}
      await request(app).get('/api/v1/categories').expect(200);
    }finally{for(const connection of held)connection.release();await pool.end();}
  });
  it('drains an active realtime database operation before closing its server and pool',async()=>{
    const pool=createPool(loadTestDatabase(process.env));
    const server=createServer();server.listen(0,'127.0.0.1');await once(server,'listening');
    const auth=new AuthService(new AuthRepository(pool),Buffer.alloc(32,12));
    const blocker=await pool.getConnection();await blocker.beginTransaction();await blocker.query('SELECT id FROM finance_mutex WHERE id=1 FOR UPDATE');
    const rt=attachRealtime(server,auth,new SupportService(new OrderRepository(pool),Buffer.alloc(32,12)));
    try{
      let signal!:()=>void;const started=new Promise<void>(resolve=>{signal=resolve;});
      const run=rt.worker.runOne.bind(rt.worker);rt.worker.runOne=()=>{signal();return run();};
      await started;let stopped=false;const stop=rt.stop().then(()=>{stopped=true;});
      await setTimeout(25);assert.equal(stopped,false);
      await blocker.commit();await stop;assert.equal(server.listening,false);
      await checkReady(pool);
    }finally{await blocker.rollback();blocker.release();await rt.stop();await pool.end();}
  });
});
