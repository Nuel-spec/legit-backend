import {createHash} from 'node:crypto';
import {rows} from '../auth/repository.js';
import {seal,unseal} from '../auth/crypto.js';
import {AuthError} from '../auth/service.js';
import type {DatabasePool} from '../db/database.js';
import {type PaymentProvider,type InitializeInput,type VerifiedPayment,verifySignature} from './provider.js';
import type {RefundInput,RefundProvider,RefundResult} from '../fulfilment/provider.js';
import type {BankInput,TransferInput,TransferProvider,TransferResult} from '../earnings/provider.js';

// Persistent synthetic adapter: never contacts or represents Paystack. No fake success on real-provider failure.
export class FakePaymentProvider implements PaymentProvider,RefundProvider,TransferProvider {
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
  async createRefund(input:RefundInput){
    const providerId=BigInt(`0x${createHash('sha256').update(input.intentId).digest('hex').slice(0,15)}`).toString();
    await this.pool.execute(`INSERT INTO fake_refunds(intent_id,provider_id,reference,amount_minor) VALUES (?,?,?,?)
      ON DUPLICATE KEY UPDATE intent_id=intent_id`,[input.intentId,providerId,input.reference,input.amountMinor]);
    return (await this.findRefund(input,providerId))!;
  }
  async findRefund(input:RefundInput,_providerId:string|null):Promise<RefundResult|undefined>{
    const r=(await rows(this.pool,'SELECT * FROM fake_refunds WHERE intent_id=?',[input.intentId]))[0];
    return r?{id:String(r.provider_id),transactionId:input.transactionId,amountMinor:Number(r.amount_minor),currency:'NGN',domain:'test',status:String(r.status),note:`LH-refund-${input.intentId}`}:undefined;
  }
  async resolveBank(input:BankInput){return {accountNumber:input.accountNumber,accountName:'Synthetic Seller'};}
  async createRecipient(input:BankInput){return {code:`RCP_${createHash('sha256').update(input.bankCode+input.accountNumber).digest('hex').slice(0,24)}`,
    accountNumber:input.accountNumber,bankCode:input.bankCode,currency:'NGN',domain:'test',active:true};}
  async transfer(input:TransferInput){
    await this.pool.execute(`INSERT INTO fake_transfers(reference,recipient_code,amount_minor,transfer_code) VALUES (?,?,?,?)
      ON DUPLICATE KEY UPDATE reference=reference`,[input.reference,input.recipientCode,input.amountMinor,`TRF_${createHash('sha256').update(input.reference).digest('hex').slice(0,24)}`]);
    return this.verifyTransfer(input.reference);
  }
  async verifyTransfer(reference:string):Promise<TransferResult>{
    const r=(await rows(this.pool,'SELECT * FROM fake_transfers WHERE reference=?',[reference]))[0];if(!r)throw new AuthError(503,'TRANSFER_PROVIDER_UNCERTAIN');
    return {reference,recipientCode:String(r.recipient_code),amountMinor:Number(r.amount_minor),currency:'NGN',domain:'test',status:String(r.status),transferCode:String(r.transfer_code)};
  }
}
