import 'dotenv/config';
import { Buffer } from 'node:buffer';
import { createPool, checkReady } from '../dist/db/database.js';
import { loadTestDatabase } from '../dist/config.js';
import { createApp } from '../dist/app.js';
import { createLogger } from '../dist/logger.js';
import { AuthRepository } from '../dist/auth/repository.js';
import { AuthService } from '../dist/auth/service.js';
const pool = createPool(loadTestDatabase(process.env)); // Exact disposable schema guard, no application fallback.
try {
  await checkReady(pool);
  const server = createApp({ logger: createLogger('info'), ready: () => checkReady(pool),
    auth: new AuthService(new AuthRepository(pool), Buffer.alloc(32, 9)) }).listen(4002, '127.0.0.1', () => {
    process.stdout.write('B02 disposable MySQL fixture server: http://127.0.0.1:4002. Local fake email only.\n');
  });
  server.on('error', () => { process.stderr.write('Test server failed to listen.\n'); void pool.end(); process.exitCode = 1; });
  const stop = () => server.close(() => { void pool.end(); });
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
} catch { await pool.end(); process.stderr.write('Test server unavailable; run guarded seed:test first.\n'); process.exitCode = 1; }
