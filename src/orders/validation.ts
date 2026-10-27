import { z } from 'zod';
export const createOrderSchema = z.object({basketId:z.uuid(),quoteId:z.uuid(),paymentMethod:z.enum(['online','cod'])}).strict();
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export const transitionSchema = z.object({status:z.enum(['cancelled','failed']),expectedVersion:z.number().int().min(1).max(4294967294),
  reasonCode:z.enum(['customer_request','administrative','checkout_failure'])}).strict();
export type TransitionInput = z.infer<typeof transitionSchema>;
