import {createHmac,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {AuthError} from '../auth/service.js';
import {normalizeRefund,type RefundInput,type RefundProvider} from '../fulfilment/provider.js';
import {normalizeTransfer,type BankInput,type TransferInput,type TransferProvider} from '../earnings/provider.js';

export type ProviderMode='fake'|'paystack_test'|'paystack_live';
export type InitializeInput={reference:string;orderId:string;amountMinor:number;email:string};
export type VerifiedPayment={id:string;reference:string;amountMinor:number;currency:string;status:string;orderId:string|null;email:string;domain:string};
export interface PaymentProvider {
  readonly mode:ProviderMode;
  initialize(input:InitializeInput):Promise<{reference:string;authorizationUrl:string}>;
  verify(reference:string):Promise<VerifiedPayment>;
  authentic(raw:Buffer,signature:string|undefined):boolean;
}
export function verifySignature(secret:string,raw:Buffer,signature:string|undefined){
  if(!signature||!/^[a-fA-F0-9]{128}$/.test(signature))return false;
  return timingSafeEqual(createHmac('sha512',secret).update(raw).digest(),Buffer.from(signature,'hex'));
}
const transactionSchema=z.object({id:z.union([z.string().regex(/^\d{1,20}$/),z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]),
  reference:z.string().min(1).max(80),amount:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),currency:z.string(),status:z.string(),
  domain:z.enum(['test','live']),metadata:z.unknown(),customer:z.object({email:z.email()})});
export function normalizeTransaction(input:unknown):VerifiedPayment{
  const p=transactionSchema.parse(input);
  if(BigInt(p.id)>18446744073709551615n)throw new AuthError(503,'PAYMENT_PROVIDER_UNCERTAIN');
  let metadata=p.metadata;
  if(typeof metadata==='string'){try{metadata=JSON.parse(metadata);}catch{metadata=null;}}
  const orderId=metadata&&typeof metadata==='object'&&'orderId'in metadata&&typeof metadata.orderId==='string'?metadata.orderId:null;
  return {id:String(p.id),reference:p.reference,amountMinor:p.amount,currency:p.currency,status:p.status,domain:p.domain,orderId,email:p.customer.email.toLowerCase()};
}
export class PaystackProvider implements PaymentProvider,RefundProvider,TransferProvider {
  constructor(readonly mode:'paystack_test'|'paystack_live',private readonly secret:string,private readonly callbackUrl:string,
    private readonly request:typeof fetch=fetch){}
  authentic(raw:Buffer,signature:string|undefined){return verifySignature(this.secret,raw,signature);}
  private async call(path:string,body?:unknown){
    try{
      const response=await this.request(`https://api.paystack.co${path}`,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${this.secret}`,'Content-Type':'application/json'},
        ...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(10000)});
      const text=await response.text();if(text.length>262144)throw new Error('Oversized provider response');
      // Preserve unsigned 64-bit Paystack IDs without rounding through a JavaScript Number.
      const value=JSON.parse(text.replace(/("(?:id|transaction)"\s*:\s*)(\d{16,})(?=\s*[,}])/g,'$1"$2"')) as {status?:boolean;data?:unknown};
      if(!response.ok||value.status!==true)throw new Error('Provider unavailable');
      return value.data;
    }catch{throw new AuthError(503,'PAYMENT_PROVIDER_UNCERTAIN');}
  }
  async initialize(input:InitializeInput){
    const value=z.object({reference:z.string(),authorization_url:z.url().max(500)}).parse(await this.call('/transaction/initialize',{
      email:input.email,amount:String(input.amountMinor),currency:'NGN',reference:input.reference,metadata:JSON.stringify({orderId:input.orderId}),
      channels:['card','bank_transfer'],callback_url:this.callbackUrl}));
    const url=new URL(value.authorization_url);
    if(value.reference!==input.reference||url.protocol!=='https:'||url.hostname!=='checkout.paystack.com'||url.username||url.password)
      throw new AuthError(503,'PAYMENT_PROVIDER_UNCERTAIN');
    return {reference:value.reference,authorizationUrl:value.authorization_url};
  }
  async verify(reference:string){return normalizeTransaction(await this.call(`/transaction/verify/${encodeURIComponent(reference)}`));}
  async createRefund(input:RefundInput){
    return normalizeRefund(await this.call('/refund',{transaction:input.reference,amount:input.amountMinor,currency:'NGN',merchant_note:`LH-refund-${input.intentId}`}));
  }
  async findRefund(input:RefundInput,providerId:string|null){
    if(providerId)return normalizeRefund(await this.call(`/refund/${encodeURIComponent(providerId)}`));
    // No documented create idempotency key: reconcile a lost response by our merchant note, never repeat POST.
    for(let page=1;page<=100;page++){
      const list=z.array(z.unknown()).parse(await this.call(`/refund?transaction=${encodeURIComponent(input.transactionId)}&perPage=100&page=${page}`));
      const matches=list.map(normalizeRefund).filter(r=>r.note===`LH-refund-${input.intentId}`);
      if(matches.length>1)throw new AuthError(503,'REFUND_PROVIDER_UNCERTAIN');
      if(matches[0])return matches[0];
      if(list.length<100)return undefined;
    }
    throw new AuthError(503,'REFUND_PROVIDER_UNCERTAIN');
  }
  async resolveBank(input:BankInput){
    const r=z.object({account_number:z.string(),account_name:z.string().min(1).max(150)}).parse(await this.call(`/bank/resolve?account_number=${encodeURIComponent(input.accountNumber)}&bank_code=${encodeURIComponent(input.bankCode)}`));
    return {accountNumber:r.account_number,accountName:r.account_name};
  }
  async createRecipient(input:BankInput){
    const r=z.object({recipient_code:z.string().regex(/^RCP_[a-zA-Z0-9_-]+$/),details:z.object({account_number:z.string(),bank_code:z.string()}),currency:z.string(),domain:z.string(),active:z.boolean()})
      .parse(await this.call('/transferrecipient',{type:'nuban',name:input.accountName,account_number:input.accountNumber,bank_code:input.bankCode,currency:'NGN'}));
    return {code:r.recipient_code,accountNumber:r.details.account_number,bankCode:r.details.bank_code,currency:r.currency,domain:r.domain,active:r.active};
  }
  async transfer(input:TransferInput){
    // Initiation may return only a numeric recipient; fetch original reference for authoritative full association.
    await this.call('/transfer',{source:'balance',amount:input.amountMinor,currency:'NGN',recipient:input.recipientCode,reference:input.reference,reason:'Legit Hair seller payout'});
    return this.verifyTransfer(input.reference);
  }
  async verifyTransfer(reference:string){return normalizeTransfer(await this.call(`/transfer/verify/${encodeURIComponent(reference)}`));}
}
