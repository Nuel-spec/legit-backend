import 'dotenv/config';
import { loadConfig, loadTestDatabase } from '../config.js';
import { createPool } from './database.js';
import { migrate, seedTest } from './migrations.js';
async function main() {
  const command = process.argv[2];
  if (command !== 'migrate' && command !== 'seed:test') throw new Error('Unknown command');
  const pool = createPool(command === 'seed:test' ? loadTestDatabase(process.env) : loadConfig(process.env).db);
  try { if (command === 'migrate') await migrate(pool); else await seedTest(pool); }
  finally { await pool.end(); }
  process.stdout.write(`${command} completed\n`);
}
main().catch(() => { process.stderr.write('Database command failed. Check configuration, MySQL availability and migration state.\n'); process.exitCode = 1; });
