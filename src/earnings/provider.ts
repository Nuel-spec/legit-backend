import {z} from 'zod';
import type {ProviderMode} from '../payments/provider.js';
export type BankInput={bankCode:string;accountNumber:string;accountName:string};
export type TransferInput={reference:string;recipientCode:string;amountMinor:number};
export type TransferResult={reference:string;recipientCode:string;amountMinor:number;currency:string;domain:string;status:string;transferCode:string};
export interface TransferProvider {
  readonly mode:ProviderMode;
  resolveBank(input:BankInput):Promise<{accountNumber:string;accountName:string}>;
  createRecipient(input:BankInput):Promise<{code:string;accountNumber:string;bankCode:string;currency:string;domain:string;active:boolean}>;
  transfer(input:TransferInput):Promise<TransferResult>;
  verifyTransfer(reference:string):Promise<TransferResult>;
}
export function normalizeTransfer(value:unknown):TransferResult{
  const r=z.object({reference:z.string().regex(/^[a-z0-9_-]{16,50}$/),recipient:z.object({recipient_code:z.string().regex(/^RCP_[a-zA-Z0-9_-]+$/)}),
    amount:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),currency:z.string(),domain:z.string(),status:z.string(),transfer_code:z.string().regex(/^TRF_[a-zA-Z0-9_-]+$/)}).parse(value);
  return {reference:r.reference,recipientCode:r.recipient.recipient_code,amountMinor:r.amount,currency:r.currency,domain:r.domain,status:r.status,transferCode:r.transfer_code};
}
export const canonicalName=(name:string)=>name.normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
