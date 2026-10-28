import {z} from 'zod';
import {AuthError} from '../auth/service.js';
import type {ProviderMode} from '../payments/provider.js';

export type RefundInput={intentId:string;reference:string;transactionId:string;amountMinor:number};
export type RefundResult={id:string;transactionId:string;amountMinor:number;currency:string;domain:string;status:string;note:string};
export interface RefundProvider {
  readonly mode:ProviderMode;
  createRefund(input:RefundInput):Promise<RefundResult>;
  findRefund(input:RefundInput,providerId:string|null):Promise<RefundResult|undefined>;
}
const id=z.union([z.string().regex(/^\d{1,20}$/),z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]).transform(String);
export function normalizeRefund(value:unknown):RefundResult{
  const r=z.object({id,transaction:z.union([id,z.object({id})]),amount:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    currency:z.string(),domain:z.string(),status:z.string(),merchant_note:z.string()}).parse(value);
  const transactionId=typeof r.transaction==='string'?r.transaction:r.transaction.id;
  if(BigInt(r.id)>18446744073709551615n||BigInt(transactionId)>18446744073709551615n)throw new AuthError(503,'REFUND_PROVIDER_UNCERTAIN');
  return {id:r.id,transactionId,amountMinor:r.amount,currency:r.currency,domain:r.domain,status:r.status,note:r.merchant_note};
}
