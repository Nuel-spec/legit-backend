import 'dotenv/config';
import { readFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createApp } from '../dist/app.js';
import { createPool, checkReady } from '../dist/db/database.js';
import { createLogger } from '../dist/logger.js';
import { loadConfig } from '../dist/config.js';

// Optional external tooling, deliberately excluded from the application dependency tree.
if (!process.env.NEWMAN_MODULE_PATH) throw new Error('Set NEWMAN_MODULE_PATH to an independently installed Newman index.js; see README.');
const { default: newman } = await import(pathToFileURL(process.env.NEWMAN_MODULE_PATH).href);

// A real closed loopback port produces an actual database failure, never a simulated success.
const pool = createPool({ host: '127.0.0.1', port: 1, database: 'legit_hair_b01_test', user: 'synthetic', password: 'synthetic-secret' });
const livePool = createPool(loadConfig(process.env).db);
const app = createApp({ logger: createLogger('silent'), ready: () => checkReady(livePool) });
const outageApp = createApp({ logger: createLogger('silent'), ready: () => checkReady(pool) });
const listen = async (application) => {
  const server = application.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  return server;
};
const server = await listen(app);
const outageServer = await listen(outageApp);
try {
  const url = `http://127.0.0.1:${server.address().port}`;
  const outageUrl = `http://127.0.0.1:${outageServer.address().port}`;
  const evidence = process.env.B01_EVIDENCE_DIR ?? 'docs/milestones/evidence/B01';
  mkdirSync(evidence, { recursive: true });
  const summary = await new Promise((resolve, reject) => newman.run({
    collection: JSON.parse(readFileSync('postman/Legit_Hair_Backend.postman_collection.json', 'utf8')),
    environment: JSON.parse(readFileSync('postman/Local.postman_environment.json', 'utf8')),
    envVar: [{ key: 'baseUrl', value: url }, { key: 'unavailableBaseUrl', value: outageUrl }],
    folder: ['B01', 'B01 outage'], reporters: ['cli', 'json'],
    reporter: { json: { export: `${evidence}/postman.json` } }
  }, (error, result) => error ? reject(error) : resolve(result)));
  if (summary.run.failures.length) process.exitCode = 1;
} finally {
  await new Promise(resolve => server.close(resolve));
  await new Promise(resolve => outageServer.close(resolve));
  await pool.end();
  await livePool.end();
}
