// Explicit fake-only fixture server: never reads a Paystack key or contacts Paystack.
import 'dotenv/config';
import {Buffer} from 'node:buffer';
import {createPool,checkReady} from '../dist/db/database.js';
import {loadTestDatabase} from '../dist/config.js';
import {createApp} from '../dist/app.js';
import {createLogger} from '../dist/logger.js';
import {AuthRepository} from '../dist/auth/repository.js';
import {AuthService} from '../dist/auth/service.js';
import {FakePaymentProvider} from '../dist/payments/fake.js';
const pool=createPool(loadTestDatabase(process.env)),key=Buffer.alloc(32,9);
try{
  await checkReady(pool);
  const server=createApp({auth:new AuthService(new AuthRepository(pool),key),payments:new FakePaymentProvider(pool,key),logger:createLogger('info'),ready:()=>checkReady(pool)})
    .listen(4002,'127.0.0.1',()=>process.stdout.write('B07 synthetic fake payments; disposable MySQL fixture server on http://127.0.0.1:4002\n'));
  server.on('error',()=>{process.stderr.write('Fixture server failed to listen.\n');void pool.end();process.exitCode=1;});
  const stop=()=>server.close(()=>{void pool.end();});process.once('SIGTERM',stop);process.once('SIGINT',stop);
}catch{await pool.end();process.stderr.write('Run guarded seed:test before the fixture server.\n');process.exitCode=1;}
