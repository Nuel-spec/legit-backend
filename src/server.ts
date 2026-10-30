import 'dotenv/config';
import {attachRealtime} from './support/realtime.js';
import {SupportService} from './support/service.js';
import {OrderRepository} from './orders/repository.js';
import { loadConfig } from './config.js';
import { createLogger } from './logger.js';
import { createApp } from './app.js';
import { assertDatabase, checkReady, createPool } from './db/database.js';
import { AuthRepository } from './auth/repository.js';
import { AuthService } from './auth/service.js';
import { loadEmailKey } from './email/config.js';
try {
  const config = loadConfig(process.env);
  const emailKey = loadEmailKey(process.env);
  const logger = createLogger(config.logLevel);
  const pool = createPool(config.db);
  const auth=new AuthService(new AuthRepository(pool),emailKey);
  let stopping = false;
  const server = createApp({ logger,trustProxy:config.trustProxy, ready: () => {
    if(stopping)return Promise.reject(new Error('Draining'));
    return checkReady(pool);
  }, auth }).listen(config.port,config.host, () => {
    logger.info({ port: config.port }, 'server listening');
    void assertDatabase(pool)
      .then(() => logger.info('Database connected successfully'))
      .catch(() => logger.error('Database connection failed. Check database configuration and availability.'));
  });
  const realtime=attachRealtime(server,auth,new SupportService(new OrderRepository(pool),emailKey),true,
    ()=>logger.error('Realtime dispatch failed; inspect database readiness and queue age.'));
  server.on('error', () => { logger.fatal('Server failed to listen'); void pool.end(); process.exitCode = 1; });
  const stop = () => {
    if (stopping) return;
    stopping = true;
    const deadline = setTimeout(() => process.exit(1), 10000); deadline.unref();
    void realtime.stop().then(()=>pool.end()).then(()=>clearTimeout(deadline)).catch(()=>{process.exitCode=1;});
  };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
} catch { process.stderr.write('Startup failed: invalid or missing configuration. Check .env.example.\n'); process.exitCode = 1; }
