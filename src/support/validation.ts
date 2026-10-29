import {z} from 'zod';
export const plain=(max:number)=>z.string().trim().min(1).max(max).refine(s=>!/[<>]/u.test(s)&&![...s].some(c=>{const n=c.charCodeAt(0);return (n<32&&![9,10,13].includes(n))||n===127;}));
export const createThread=z.object({clientId:z.uuid(),subject:plain(150)}).strict();
export const sendMessage=z.object({clientId:z.uuid(),body:plain(2000)}).strict();
export const threadDecision=z.object({expectedVersion:z.number().int().min(1).max(4294967294),status:z.enum(['open','closed']),assignedTo:z.uuid().nullable().optional()}).strict();
export const historyQuery=z.object({after:z.string().regex(/^(0|[1-9]\d{0,19})$/).refine(v=>/^[0-9]+$/.test(v)&&BigInt(v)<=18446744073709551615n).default('0'),limit:z.coerce.number().int().min(1).max(50).default(50)}).strict();
export const threadQuery=z.object({after:z.uuid().optional()}).strict();
