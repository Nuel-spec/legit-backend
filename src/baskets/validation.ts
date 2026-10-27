import { z } from 'zod';
import { addressSchema } from '../auth/router.js';

export const versionSchema = z.number().int().min(1).max(4294967294);
export const keySchema = z.string().regex(/^[A-Za-z0-9_-]{8,80}$/);
export const priceSchema = z.number().int().min(1).max(1000000000000);
export const itemSchema = z.object({ basketId: z.uuid(), productId: z.uuid(), quantity: z.number().int().min(1).max(99),
  expectedVersion: versionSchema, expectedPriceMinor: priceSchema }).strict();
export const removeSchema = z.object({ expectedVersion: versionSchema }).strict();
export const mergeSchema = z.object({ basketId: z.uuid(), guestBasketId: z.uuid(), guestToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  expectedVersion: versionSchema, expectedGuestVersion: versionSchema }).strict();
export const quoteSchema = z.object({ basketId: z.uuid(), expectedVersion: versionSchema, optionId: z.uuid(), address: addressSchema.optional() }).strict();
export const optionSchema = z.object({ code: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80), kind: z.enum(['delivery','pickup']),
  name: z.string().trim().min(1).max(150), city: z.string().trim().min(1).max(80), address: z.string().trim().min(1).max(500).nullable(),
  feeMinor: z.number().int().min(0).max(1000000000000).nullable(), estimate: z.string().trim().min(1).max(150), active: z.boolean()
}).strict().superRefine((v, ctx) => {
  if (v.active && (v.feeMinor === null || (v.kind === 'pickup' && v.address === null))) ctx.addIssue({ code:'custom',message:'Active option needs fee and pickup address' });
  if (v.kind === 'delivery' && v.feeMinor === 0) ctx.addIssue({ code:'custom',message:'Free home delivery is outside scope' });
});
export const updateOptionSchema = optionSchema.safeExtend({ expectedVersion: versionSchema });
export const rateSchema = z.object({ ngnMinorPerUsd: priceSchema.nullable(), expectedVersion: versionSchema }).strict();
export type ItemInput = z.infer<typeof itemSchema>;
export type MergeInput = z.infer<typeof mergeSchema>;
export type QuoteInput = z.infer<typeof quoteSchema>;
export type OptionInput = z.infer<typeof optionSchema>;
