import {z} from 'zod';
export const bankSchema=z.object({bankCode:z.string().regex(/^\d{3,12}$/),accountNumber:z.string().regex(/^\d{10}$/),accountName:z.string().trim().min(2).max(150)}).strict();
export const bankDecisionSchema=z.object({decision:z.enum(['approved','rejected']),expectedVersion:z.number().int().positive()}).strict();
export const payoutSchema=z.object({sellerId:z.uuid(),amountMinor:z.number().int().min(100000).max(50000000),suborderIds:z.array(z.uuid()).min(1).max(50).optional()}).strict()
  .refine(v=>!v.suborderIds||new Set(v.suborderIds).size===v.suborderIds.length);
export const payoutDecisionSchema=z.object({decision:z.enum(['approved','rejected']),expectedVersion:z.number().int().positive()}).strict();
export const commissionSchema=z.object({sellerBps:z.number().int().min(0).max(10000),expectedVersion:z.number().int().positive()}).strict();
export const recoveryDecisionSchema=z.object({decision:z.enum(['approved','rejected']),expectedVersion:z.number().int().positive(),amountMinor:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)}).strict();
