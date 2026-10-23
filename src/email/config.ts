import { ConfigurationError } from '../config.js';
import { z } from 'zod';
export function loadEmailConfig(env: NodeJS.ProcessEnv) {
  const transport = env.EMAIL_TRANSPORT ?? 'fake';
  if (transport === 'fake' && env.NODE_ENV !== 'production') return { transport: 'fake' } as const;
  if (transport !== 'gmail') throw new ConfigurationError();
  const user = z.email().safeParse(env.GMAIL_USER);
  const password = (env.GMAIL_APP_PASSWORD ?? '').replace(/\s/g, '');
  if (!user.success || !/^[a-zA-Z]{16}$/.test(password)) throw new ConfigurationError();
  return { transport: 'gmail', user: user.data, password } as const;
}
export function loadEmailKey(env: NodeJS.ProcessEnv) {
  loadEmailConfig(env);
  if (!/^[a-fA-F0-9]{64}$/.test(env.EMAIL_JOB_KEY ?? '')) throw new ConfigurationError();
  return Buffer.from(env.EMAIL_JOB_KEY!, 'hex');
}
