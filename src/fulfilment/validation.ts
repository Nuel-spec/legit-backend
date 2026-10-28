import {z} from 'zod';
export const statusSchema=z.object({status:z.enum(['processing','ready_for_handoff','shipped','delivered','ready_for_pickup','collected']),
  expectedVersion:z.number().int().positive().max(4294967294),reasonCode:z.enum(['company_update','seller_ready','delivery_confirmed','pickup_confirmed']),
  estimate:z.string().trim().min(1).max(200).optional()}).strict();
const line=z.object({productId:z.uuid(),quantity:z.number().int().min(1).max(99)}).strict();
export const requestSchema=z.object({suborderId:z.uuid(),kind:z.enum(['return','cancellation']),
  reason:z.enum(['change_of_mind','wrong_item','damaged','defective','misdescribed','customer_request','failed_delivery']),
  lines:z.array(line).min(1).max(50),exceptionReason:z.string().trim().min(5).max(200).optional()}).strict()
  .refine(v=>new Set(v.lines.map(l=>l.productId)).size===v.lines.length);
export const reviewSchema=z.object({decision:z.enum(['approved','rejected']),expectedVersion:z.number().int().positive(),
  reasonCode:z.enum(['eligible','ineligible','exception','cancel_approved'])}).strict();
export const inspectionSchema=z.object({expectedVersion:z.number().int().positive(),
  disposition:z.enum(['resellable','not_resellable']),reasonCode:z.enum(['inspection_passed','damaged','hygiene','missing'])}).strict();
export const lateSchema=z.object({reasonCode:z.literal('late_verified_payment')}).strict();
export const recoverySchema=z.object({amountMinor:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),reason:z.string().trim().min(5).max(200)}).strict();
