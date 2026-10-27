import {createHash} from 'node:crypto';
import {rows} from '../auth/repository.js';
import {seal,unseal} from '../auth/crypto.js';
import {AuthError} from '../auth/service.js';
import type {DatabasePool} from '../db/database.js';
import {type PaymentProvider,type InitializeInput,type VerifiedPayment,verifySignature} from './provider.js';

// Persistent synthetic adapter: never contacts or represents Paystack. No fake success on real-provider failure.
export class FakePaymentProvider implements PaymentProvider {
  readonly mode='fake' as const;
  constructor(readonly pool:DatabasePool,private readonly key:Buffer){}
  authentic(raw:Buffer,signature:string|undefined){return verifySignature('b07-public-synthetic-webhook-secret',raw,signature);}
  async initialize(input:InitializeInput){
    await this.pool.execute(`INSERT INTO fake_payment_transactions(reference,order_id,amount_minor,email_cipher) VALUES (?,?,?,?)
      ON DUPLICATE KEY UPDATE reference=reference`,[input.reference,input.orderId,input.amountMinor,seal({email:input.email},this.key)]);
    return {reference:input.reference,authorizationUrl:`https://example.invalid/fake-payment/${input.reference}`};
  }
  async verify(reference:string):Promise<VerifiedPayment>{
    const p=(await rows(this.pool,'SELECT order_id,amount_minor,email_cipher FROM fake_payment_transactions WHERE reference=?',[reference]))[0];
    if(!p)throw new AuthError(503,'PAYMENT_PROVIDER_UNCERTAIN');
    return {id:BigInt(`0x${createHash('sha256').update(reference).digest('hex').slice(0,15)}`).toString(),reference,orderId:String(p.order_id),
      amountMinor:Number(p.amount_minor),currency:'NGN',status:'success',domain:'test',email:(unseal(p.email_cipher,this.key) as {email:string}).email};
  }
}
