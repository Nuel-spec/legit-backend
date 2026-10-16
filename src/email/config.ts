import { ConfigurationError } from '../config.js';
export function loadEmailKey(env: NodeJS.ProcessEnv) {
  // Live sender/provider is an owner gate. Never silently send fake mail in production.
  if (env.NODE_ENV === 'production' || (env.EMAIL_TRANSPORT ?? 'fake') !== 'fake'
    || !/^[a-fA-F0-9]{64}$/.test(env.EMAIL_JOB_KEY ?? '')) throw new ConfigurationError();
  return Buffer.from(env.EMAIL_JOB_KEY!, 'hex');
}
