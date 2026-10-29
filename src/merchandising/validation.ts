import {z} from 'zod';
const version=z.number().int().min(1).max(4294967294);
const plain=(min:number,max:number)=>z.string().trim().min(min).max(max).refine(s=>!/[<>]/u.test(s)&&![...s].some(c=>{const n=c.charCodeAt(0);return (n<32&&![9,10,13].includes(n))||n===127;}));
export const reviewContent=z.object({rating:z.number().int().min(1).max(5),body:plain(10,2000)}).strict();
export const reviewCreate=reviewContent.extend({productId:z.uuid(),orderId:z.uuid()});
export const reviewEdit=reviewContent.extend({expectedVersion:version});
export const moderation=z.object({decision:z.enum(['approved','rejected']),expectedVersion:version,
  reasonCode:z.enum(['appropriate','spam','abuse','personal_data','irrelevant'])}).strict()
  .refine(v=>v.decision==='approved'?v.reasonCode==='appropriate':v.reasonCode!=='appropriate');
export const pageSchema=z.object({after:z.uuid().optional(),limit:z.coerce.number().int().min(1).max(50).default(20)}).strict();
const instant=z.iso.datetime({precision:0});
export const bannerContent=z.object({title:plain(1,150),body:plain(1,500),imageId:z.uuid(),targetType:z.enum(['product','category']),
  targetId:z.uuid(),status:z.enum(['draft','published','archived']),startsAt:instant.nullable(),endsAt:instant.nullable()}).strict();
const schedule=(v:{startsAt:string|null;endsAt:string|null})=>!v.startsAt||!v.endsAt||v.startsAt<v.endsAt;
export const bannerCreate=bannerContent.refine(schedule);
export const bannerEdit=bannerContent.extend({expectedVersion:version}).refine(schedule);
