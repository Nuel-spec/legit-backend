import 'dotenv/config';
import { loadConfig } from '../config.js';
import { loadEmailKey } from './config.js';
import { createPool, checkReady } from '../db/database.js';
import { AuthRepository } from '../auth/repository.js';
import { EmailWorker, FakeEmailTransport } from './worker.js';
async function main() {
  const config = loadConfig(process.env);
  const key = loadEmailKey(process.env);
  const pool = createPool(config.db);
  try {
    await checkReady(pool);
    const worker = new EmailWorker(new AuthRepository(pool), key, new FakeEmailTransport());
    let count = 0;
    while (count < 100 && await worker.runOne()) count++;
    console.log(`Local fake email jobs processed: ${count}`);
  } finally { await pool.end(); }
}
main().catch(() => { console.error('Local email worker failed; check configuration and database availability.'); process.exitCode = 1; });
