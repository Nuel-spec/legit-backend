import {z} from 'zod';
import {ConfigurationError} from '../config.js';
import {PaystackProvider} from './provider.js';
import {FakePaymentProvider} from './fake.js';
import type {DatabasePool} from '../db/database.js';

export function createPaymentProvider(env:NodeJS.ProcessEnv,pool:DatabasePool,emailKey:Buffer){
  const mode=env.PAYMENT_PROVIDER??(env.NODE_ENV==='production'?'disabled':'fake');
  if(mode==='disabled')return undefined;
  if(mode==='fake'&&env.NODE_ENV!=='production')return new FakePaymentProvider(pool,emailKey);
  if(!['paystack_test','paystack_live'].includes(mode))throw new ConfigurationError();
  const prefix=mode==='paystack_test'?'sk_test_':'sk_live_';
  if(!env.PAYSTACK_SECRET_KEY?.startsWith(prefix)||env.PAYSTACK_SECRET_KEY.length<20)throw new ConfigurationError();
  const callback=z.url().safeParse(env.PAYSTACK_CALLBACK_URL);if(!callback.success)throw new ConfigurationError();
  const url=new URL(callback.data);if(url.protocol!=='https:'||url.username||url.password)throw new ConfigurationError();
  return new PaystackProvider(mode as 'paystack_test'|'paystack_live',env.PAYSTACK_SECRET_KEY,callback.data);
}
