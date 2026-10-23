import 'dotenv/config';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Buffer } from 'node:buffer';
import { createPool, checkReady } from '../dist/db/database.js';
import { loadTestDatabase } from '../dist/config.js';
import { seedTest } from '../dist/db/migrations.js';
import { AuthRepository } from '../dist/auth/repository.js';
import { AuthService } from '../dist/auth/service.js';
import { EmailWorker } from '../dist/email/worker.js';
import { createApp } from '../dist/app.js';
import { createLogger } from '../dist/logger.js';

if (!process.env.NEWMAN_MODULE_PATH) throw new Error('Set NEWMAN_MODULE_PATH to the independently installed Newman index.js.');
const { default: newman } = await import(pathToFileURL(process.env.NEWMAN_MODULE_PATH).href);
const pool = createPool(loadTestDatabase(process.env));
let server;
try {
  await seedTest(pool);
  const key = Buffer.alloc(32, 9); // Synthetic test key; no application secrets or live transport.
  const repo = new AuthRepository(pool);
  const app = createApp({ logger: createLogger('silent'), ready: () => checkReady(pool), auth: new AuthService(repo, key) });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const summary = await new Promise((resolve, reject) => newman.run({
    collection: JSON.parse(readFileSync('postman/Legit_Hair_Backend.postman_collection.json', 'utf8')),
    environment: JSON.parse(readFileSync('postman/Local.postman_environment.json', 'utf8')),
    folder: 'B02', envVar: [{ key: 'baseUrl', value: `http://127.0.0.1:${server.address().port}` }], reporters: ['cli']
  }, (error, result) => error ? reject(error) : resolve(result)));
  let delivered = 0;
  const worker = new EmailWorker(repo, key, { send: async () => { delivered++; } });
  while (await worker.runOne()) { /* local fake adapter; never export raw token payloads */ }
  mkdirSync('docs/milestones/evidence/B02', { recursive: true });
  // Newman full reports embed credentials/tokens. Persist only redacted metrics and assertion names.
  const report = { database: 'MySQL 8.4 disposable schema', transport: 'in-process fake', fakeMessagesDelivered: delivered,
    stats: summary.run.stats, failures: summary.run.failures.map(failure => ({ test: failure.error.test, name: failure.error.name })),
    executions: summary.run.executions.map(execution => ({ name: execution.item.name, status: execution.response?.code,
      assertions: execution.assertions?.map(assertion => ({ name: assertion.assertion, passed: !assertion.error })) })) };
  writeFileSync('docs/milestones/evidence/B02/postman.json', JSON.stringify(report, null, 2) + '\n');
  if (summary.run.failures.length) process.exitCode = 1;
} finally {
  if (server) await new Promise(resolve => server.close(resolve));
  await pool.end();
}
