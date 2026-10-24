import { z } from 'zod';
export const MAX_PRICE = 1_000_000_000_000;
export const MAX_STOCK = 1_000_000_000;
export const keySchema = z.string().regex(/^[A-Za-z0-9_-]{8,80}$/);
const text = (max: number) => z.string().trim().min(1).max(max);
export const categorySchema = z.object({ name: text(100), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100) }).strict();
export const categoryUpdateSchema = categorySchema.extend({ active: z.boolean(), expectedVersion: z.number().int().min(1).max(4294967294) });
export const productSchema = z.object({ categoryId: z.uuid(), name: text(150), description: text(5000),
  priceMinor: z.number().int().min(1).max(MAX_PRICE), brand: text(80), colour: text(80), sizeMetadata: text(80),
  lowStockThreshold: z.number().int().min(0).max(MAX_STOCK).default(0) }).strict();
export const versionSchema = z.number().int().min(1).max(4294967294);
export const productUpdateSchema = productSchema.extend({ expectedVersion: versionSchema });
export const stockSchema = z.object({ delta: z.number().int().min(-MAX_STOCK).max(MAX_STOCK).refine(n => n !== 0),
  expectedVersion: versionSchema, reasonCode: z.enum(['restock','correction','damage']) }).strict();
export const publicationSchema = z.object({ published: z.boolean(), expectedVersion: versionSchema }).strict();
export const browseSchema = z.object({ categoryId: z.uuid().optional(), search: text(100).optional(), brand: text(80).optional(),
  colour: text(80).optional(), size: text(80).optional(), minPrice: z.coerce.number().int().min(0).max(MAX_PRICE).optional(),
  maxPrice: z.coerce.number().int().min(0).max(MAX_PRICE).optional(),
  sort: z.enum(['newest','price_asc','price_desc','popularity']).default('newest'),
  page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(50).default(20)
}).strict().refine(q => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice);
export type ProductInput = z.infer<typeof productSchema>;
export type BrowseInput = z.infer<typeof browseSchema>;
