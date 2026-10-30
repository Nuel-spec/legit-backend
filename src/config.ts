import { z } from 'zod';
import {isIP} from 'node:net';

const database = z.object({
  engine: z.enum(['mysql', 'mariadb']).default('mysql'),
  host: z.string().min(1), port: z.coerce.number().int().min(1).max(65535),
  database: z.string().regex(/^[a-zA-Z0-9_]+$/), user: z.string().min(1), password: z.string().min(1),
  tlsCaPath: z.string().min(1).optional()
});
const schema = z.object({
  environment: z.enum(['development', 'test', 'production']),
  host:z.enum(['127.0.0.1','::1','0.0.0.0']).default('127.0.0.1'),
  trustProxy:z.enum(['none','loopback']).default('none'),
  port: z.coerce.number().int().min(1).max(65535),
  logLevel: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']), db: database
});
export type DatabaseConfig = z.infer<typeof database>;
export type Config = z.infer<typeof schema>;
export class ConfigurationError extends Error {
  constructor() { super('Invalid or missing configuration. Check the documented environment variables.'); }
}
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const parsed = schema.safeParse({ environment: env.NODE_ENV ?? 'development', host:env.HOST,trustProxy:env.TRUST_PROXY,port: env.PORT ?? 4000,
    logLevel: env.LOG_LEVEL ?? 'info', db: { host: env.DB_HOST, port: env.DB_PORT ?? 3306,
      database: env.DB_NAME, user: env.DB_USER, password: env.DB_PASSWORD, engine: env.DB_ENGINE,
      tlsCaPath:env.DB_SSL_CA || undefined } });
  if (!parsed.success) throw new ConfigurationError();
  if (parsed.data.db.engine === 'mariadb' && (parsed.data.environment !== 'development'
    || !['localhost', '127.0.0.1', '::1'].includes(parsed.data.db.host))) throw new ConfigurationError();
  // mysql2 verifies DNS server identity; require the managed endpoint rather than an IP literal.
  if(parsed.data.environment==='production'&&!['localhost','127.0.0.1','::1'].includes(parsed.data.db.host)
    &&(!parsed.data.db.tlsCaPath||isIP(parsed.data.db.host)))throw new ConfigurationError();
  return parsed.data;
}
export function loadTestDatabase(env: NodeJS.ProcessEnv): DatabaseConfig {
  // No fallback to application credentials; guard executes before any connection or DDL.
  if (env.NODE_ENV === 'production' || env.TEST_DB_NAME !== 'legit_hair_b01_test') throw new ConfigurationError();
  const parsed = database.safeParse({ host: env.TEST_DB_HOST, port: env.TEST_DB_PORT ?? 3306,
    database: env.TEST_DB_NAME, user: env.TEST_DB_USER, password: env.TEST_DB_PASSWORD });
  if (!parsed.success) throw new ConfigurationError();
  if (env.DB_NAME === parsed.data.database) throw new ConfigurationError();
  return parsed.data;
}
