import {z} from 'zod';
export const reportKind=z.enum(['sales','refunds','commissions','earnings','payouts','recoveries','balances']);
export const reportQuery=z.object({from:z.iso.datetime({precision:0}),to:z.iso.datetime({precision:0}),
  provider:z.enum(['fake','paystack_test','paystack_live']),after:z.uuid().optional(),format:z.enum(['json','csv']).default('json')}).strict()
  .refine(v=>Date.parse(v.to)>Date.parse(v.from)&&Date.parse(v.to)-Date.parse(v.from)<=31*86400000);
