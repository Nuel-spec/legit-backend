import 'dotenv/config';
import { loadConfig } from '../config.js';
import { loadEmailKey } from './config.js';
import { createPool, checkReady } from '../db/database.js';
import { AuthRepository } from '../auth/repository.js';
import { EmailWorker } from './worker.js';
import { createEmailTransport } from './gmail.js';
import { setTimeout } from 'node:timers/promises';
async function main() {
  const config = loadConfig(process.env);
  const key = loadEmailKey(process.env);
  const pool = createPool(config.db);
  try {
    await checkReady(pool);
    const worker = new EmailWorker(new AuthRepository(pool), key, createEmailTransport(process.env));
    let stopping = false;
    const stop = () => { stopping = true; };
    process.once('SIGINT', stop); process.once('SIGTERM', stop);
    try {
      do {
        let count = 0;
        while (!stopping && count < 100 && await worker.runOne()) count++;
        if (count || !process.argv.includes('--watch')) console.log(`Email jobs attempted: ${count}. Check email_jobs for delivery status.`);
        if (!stopping && process.argv.includes('--watch')) await setTimeout(2000);
      } while (!stopping && process.argv.includes('--watch'));
    } finally { process.removeListener('SIGINT', stop); process.removeListener('SIGTERM', stop); }
  } finally { await pool.end(); }
}
main().catch(() => { console.error('Email worker failed; check email configuration and database availability.'); process.exitCode = 1; });
