import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {rows,type Connection} from '../auth/repository.js';
import {digest,seal,unseal} from '../auth/crypto.js';
import {AuthError} from '../auth/service.js';
import type {Principal} from '../auth/service.js';
import {OrderService,type OrderActor} from '../orders/service.js';
import {OrderRepository} from '../orders/repository.js';
import type {PaymentProvider,VerifiedPayment} from './provider.js';

export const initializeSchema=z.object({orderId:z.uuid(),email:z.email().max(254).transform(v=>v.toLowerCase()).optional()}).strict();
export const verifySchema=z.object({orderId:z.uuid(),reference:z.string().regex(/^[A-Za-z0-9.=-]{8,80}$/)}).strict();
type PaymentRow={id:string;order_id:string;reference:string;init_key:string;request_hash:string;provider:string;amount_minor:string|number;
  email_cipher:string;status:string;authorization_url:string|null;review_reason:string|null;provider_transaction_id:string|null};
export class PaymentService {
  readonly orders:OrderService;
  constructor(readonly repository:OrderRepository,readonly provider:PaymentProvider,private readonly emailKey:Buffer){this.orders=new OrderService(repository);}
  private view(p:PaymentRow){return {id:p.id,orderId:p.order_id,reference:p.reference,provider:p.provider,status:p.status,
    authorizationUrl:p.authorization_url,reviewReason:p.review_reason,currency:'NGN',amountMinor:Number(p.amount_minor)};}

  async initialize(actor:OrderActor,input:z.infer<typeof initializeSchema>,key:string){
    const attempt=await this.repository.transaction(async db=>{
      const order=await this.orders.owned(db,actor,input.orderId);
      await this.orders.expireLocked(db,order);
      const email=actor.principal?actor.principal.email.toLowerCase():input.email;
      if(!email || (actor.principal&&input.email&&input.email!==email))throw new AuthError(400,'PAYMENT_EMAIL_REQUIRED');
      const fingerprint=digest(JSON.stringify({orderId:order.id,email}));
      const previous=(await rows(db,'SELECT * FROM payments WHERE order_id=? FOR UPDATE',[order.id]))[0] as PaymentRow|undefined;
      if(previous){
        if(previous.init_key!==key || previous.request_hash!==fingerprint)throw new AuthError(409,'IDEMPOTENCY_CONFLICT');
        if(previous.provider!==this.provider.mode)throw new AuthError(409,'PAYMENT_PROVIDER_CHANGED');
        return {payment:previous,call:false};
      }
      if(order.status!=='pending_payment')return {payment:undefined,call:false};
      const snapshot=JSON.parse(order.snapshot) as {totalMinor:number};
      const id=randomUUID(),reference=`LH-${randomUUID()}`;
      await db.execute(`INSERT INTO payments(id,order_id,reference,init_key,request_hash,provider,amount_minor,email_cipher,lease_id,lease_until)
        VALUES (?,?,?,?,?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND))`,
        [id,order.id,reference,key,fingerprint,this.provider.mode,snapshot.totalMinor,seal({email},this.emailKey),id]);
      return {payment:(await rows(db,'SELECT * FROM payments WHERE id=?',[id]))[0] as PaymentRow,call:true};
    });
    if(!attempt.payment)throw new AuthError(409,'ORDER_NOT_PAYABLE');
    const p=attempt.payment;
    if(attempt.call){
      // The initialization intent/reference is committed before the external request. Never reinitialize blindly after uncertainty.
      try{
        const result=await this.provider.initialize({reference:p.reference,orderId:p.order_id,amountMinor:Number(p.amount_minor),
          email:(unseal(p.email_cipher,this.emailKey) as {email:string}).email});
        if(result.reference!==p.reference)throw new AuthError(503,'PAYMENT_PROVIDER_UNCERTAIN');
        await this.repository.pool.execute(`UPDATE payments SET authorization_url=?,status=IF(status='initializing','pending',status),
          lease_id=NULL,lease_until=NULL,updated_at=UTC_TIMESTAMP(6),next_check_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND) WHERE id=?`,[result.authorizationUrl,p.id]);
      }catch{
        await this.repository.pool.execute('UPDATE payments SET lease_id=NULL,lease_until=NULL,next_check_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND) WHERE id=?',[p.id]);
        // Still return the persisted reference, not a false failure that encourages creating a second charge.
      }
    }
    return this.view((await rows(this.repository.pool,'SELECT * FROM payments WHERE id=?',[p.id]))[0] as PaymentRow);
  }

  async verify(actor:OrderActor,input:z.infer<typeof verifySchema>){
    const p=await this.repository.transaction(async db=>{
      await this.orders.owned(db,actor,input.orderId);
      const row=(await rows(db,'SELECT * FROM payments WHERE order_id=? AND reference=? FOR UPDATE',[input.orderId,input.reference]))[0] as PaymentRow|undefined;
      if(!row)throw new AuthError(404,'NOT_FOUND');return row;
    });
    if(p.provider!==this.provider.mode)throw new AuthError(409,'PAYMENT_PROVIDER_CHANGED');
    if(p.status==='paid'||p.status==='review')return this.view(p);
    return this.reconcile(p.reference);
  }

  private async review(db:Connection,p:PaymentRow,reason:string){
    await db.execute("UPDATE payments SET status='review',review_reason=?,lease_id=NULL,lease_until=NULL,updated_at=UTC_TIMESTAMP(6) WHERE id=?",[reason,p.id]);
    p.status='review';p.review_reason=reason;return this.view(p);
  }

  async reconcile(reference:string){
    const before=(await rows(this.repository.pool,'SELECT * FROM payments WHERE reference=?',[reference]))[0] as PaymentRow|undefined;
    if(!before)throw new AuthError(404,'NOT_FOUND');
    if(before.provider!==this.provider.mode)throw new AuthError(409,'PAYMENT_PROVIDER_CHANGED');
    if(before.status==='paid'||before.status==='review')return this.view(before);
    let verified:VerifiedPayment;
    try{verified=await this.provider.verify(reference);}catch{throw new AuthError(503,'PAYMENT_PROVIDER_UNCERTAIN');}
    return this.apply(before,verified);
  }

  private async apply(before:PaymentRow,v:VerifiedPayment){
    return this.repository.transaction(async db=>{
      // Order -> payment -> products is shared with cancellation/expiry. No verified result can resurrect released inventory.
      const order=(await rows(db,'SELECT id,user_id,guest_token_hash,status,version,snapshot FROM orders WHERE id=? FOR UPDATE',[before.order_id]))[0];
      if(!order)throw new AuthError(404,'NOT_FOUND');
      const p=(await rows(db,'SELECT * FROM payments WHERE id=? FOR UPDATE',[before.id]))[0] as PaymentRow;
      if(p.status==='paid'||p.status==='review')return this.view(p);
      const email=(unseal(p.email_cipher,this.emailKey) as {email:string}).email;
      const observation={providerTransactionId:v.id,reference:v.reference,orderId:v.orderId,amountMinor:v.amountMinor,currency:v.currency,
        status:v.status,domain:v.domain,emailMatches:v.email.toLowerCase()===email};
      const observationJson=JSON.stringify(observation);
      await db.execute(`INSERT INTO payment_observations(id,payment_id,observation_hash,snapshot) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE observation_hash=observation_hash`,[randomUUID(),p.id,digest(observationJson),observationJson]);
      const mismatch=v.reference!==p.reference||v.orderId!==p.order_id||v.currency!=='NGN'||v.amountMinor!==Number(p.amount_minor)||v.email.toLowerCase()!==email
        ||v.domain!==(p.provider==='paystack_live'?'live':'test')||!/^\d{1,20}$/.test(v.id);
      if(mismatch)return this.review(db,p,'PROVIDER_DETAILS_MISMATCH');
      if(v.status!=='success'){
        await db.execute("UPDATE payments SET status='pending',lease_id=NULL,lease_until=NULL,next_check_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 60 SECOND) WHERE id=?",[p.id]);
        p.status='pending';return this.view(p);
      }
      await this.orders.expireLocked(db,order as Parameters<OrderService['expireLocked']>[1]);
      if(order.status!=='pending_payment')return this.review(db,p,'LATE_OR_TERMINAL_PAYMENT');
      const lines=await rows(db,'SELECT product_id,quantity FROM order_lines WHERE order_id=? ORDER BY product_id',[order.id]);
      const held=await rows(db,'SELECT product_id,quantity,state FROM inventory_reservations WHERE order_id=? ORDER BY product_id',[order.id]);
      if(!lines.length||lines.length!==held.length||lines.some((l,i)=>l.product_id!==held[i]!.product_id||Number(l.quantity)!==Number(held[i]!.quantity)||held[i]!.state!=='active'))
        return this.review(db,p,'RESERVATION_INCONSISTENT');
      for(const line of lines){
        const product=(await rows(db,'SELECT paid_units_sold FROM products WHERE id=? FOR UPDATE',[line.product_id]))[0];
        if(!product||BigInt(product.paid_units_sold)+BigInt(line.quantity)>BigInt(Number.MAX_SAFE_INTEGER))return this.review(db,p,'POPULARITY_CAPACITY');
      }
      const other=(await rows(db,'SELECT id FROM payments WHERE provider_transaction_id=? FOR UPDATE',[v.id]))[0];
      if(other&&other.id!==p.id)return this.review(db,p,'PROVIDER_TRANSACTION_REUSED');
      // Re-evaluate expiry after product lock waits. The persisted receipt is never proof that an expired reservation is valid.
      await this.orders.expireLocked(db,order as Parameters<OrderService['expireLocked']>[1]);
      if(order.status!=='pending_payment')return this.review(db,p,'LATE_OR_TERMINAL_PAYMENT');
      await db.execute("UPDATE inventory_reservations SET state='consumed' WHERE order_id=? AND state='active'",[order.id]);
      for(const line of lines)await db.execute('UPDATE products SET paid_units_sold=paid_units_sold+? WHERE id=?',[line.quantity,line.product_id]);
      await db.execute("UPDATE orders SET status='paid',version=version+1 WHERE id=?",[order.id]);
      await db.execute("UPDATE payments SET status='paid',provider_transaction_id=?,lease_id=NULL,lease_until=NULL,updated_at=UTC_TIMESTAMP(6) WHERE id=?",[v.id,p.id]);
      const clock=(await rows(db,"SELECT DATE_FORMAT(UTC_TIMESTAMP(6),'%Y-%m-%dT%H:%i:%s.%fZ') AS paidAt"))[0]!;
      const snapshot=JSON.parse(order.snapshot) as {totalMinor:number;itemsSubtotalMinor:number;deliveryFeeMinor:number;suborders:unknown[]};
      const receiptId=randomUUID(),receipt={id:receiptId,orderId:order.id,reference:p.reference,provider:p.provider,currency:'NGN',totalMinor:snapshot.totalMinor,
        itemsSubtotalMinor:snapshot.itemsSubtotalMinor,deliveryFeeMinor:snapshot.deliveryFeeMinor,suborders:snapshot.suborders,paidAt:String(clock.paidAt)};
      await db.execute('INSERT INTO payment_receipts(id,order_id,payment_id,snapshot) VALUES (?,?,?,?)',[receiptId,order.id,p.id,JSON.stringify(receipt)]);
      await db.execute("INSERT INTO payment_ledger(id,payment_id,order_id,amount_minor,currency) VALUES (?,?,?,?,'NGN')",[randomUUID(),p.id,order.id,p.amount_minor]);
      await db.execute("INSERT INTO order_events(id,order_id,event_code,order_version) VALUES (?,?,'paid',?)",[randomUUID(),order.id,Number(order.version)+1]);
      const job=randomUUID();
      await db.execute('INSERT INTO email_jobs(id,payload) VALUES (?,?)',[job,seal({to:email,purpose:'receipt',orderId:order.id,receiptId,reference:p.reference,totalMinor:snapshot.totalMinor,provider:p.provider},this.emailKey)]);
      await db.execute('INSERT INTO payment_email_jobs(payment_id,email_job_id) VALUES (?,?)',[p.id,job]);
      p.status='paid';p.provider_transaction_id=v.id;return this.view(p);
    });
  }

  async receipt(actor:OrderActor,id:string){
    return this.repository.transaction(async db=>{
      await this.orders.owned(db,actor,id);
      const receipt=(await rows(db,'SELECT snapshot FROM payment_receipts WHERE order_id=?',[id]))[0];
      if(!receipt)throw new AuthError(409,'RECEIPT_NOT_READY');return JSON.parse(receipt.snapshot) as Record<string,unknown>;
    });
  }

  async reviews(principal:Principal,after=''){
    return this.repository.transaction(async db=>{
      await this.repository.authorize(db,principal,['administrator']);
      const found=await rows(db,"SELECT id,order_id,reference,status,provider,amount_minor,review_reason FROM payments WHERE status='review' AND id>? ORDER BY id LIMIT 51",[after]);
      const items=[];
      for(const p of found.slice(0,50))items.push({id:p.id,orderId:p.order_id,reference:p.reference,provider:p.provider,amountMinor:Number(p.amount_minor),
        reviewReason:p.review_reason,observations:(await rows(db,'SELECT snapshot FROM payment_observations WHERE payment_id=? ORDER BY created_at,id LIMIT 50',[p.id])).map(o=>JSON.parse(o.snapshot) as Record<string,unknown>)});
      return {items,nextCursor:found.length>50?String(found[49]!.id):null};
    });
  }

  async webhook(raw:Buffer,signature:string|undefined){
    if(!this.provider.authentic(raw,signature))throw new AuthError(401,'INVALID_WEBHOOK_SIGNATURE');
    let value:unknown;try{value=JSON.parse(raw.toString('utf8'));}catch{throw new AuthError(400,'INVALID_INPUT');}
    const event=z.object({event:z.string().min(1).max(80),data:z.object({reference:z.string().regex(/^[A-Za-z0-9._=-]{8,80}$/).optional()}).passthrough()}).passthrough().parse(value);
    await this.repository.transaction(async db=>{
      await db.execute(`INSERT INTO payment_webhooks(payload_hash,reference,event_code) VALUES (?,?,?) ON DUPLICATE KEY UPDATE payload_hash=payload_hash`,
        [digest(raw.toString('base64')),event.data.reference??null,event.event]);
      if(event.event==='charge.success'&&event.data.reference)await db.execute(`UPDATE payments SET next_check_at=UTC_TIMESTAMP(6)
        WHERE reference=? AND provider=? AND status IN ('initializing','pending')`,[event.data.reference,this.provider.mode]);
      if(event.event.startsWith('transfer.')&&event.data.reference)await db.execute(`UPDATE payouts SET next_check_at=UTC_TIMESTAMP(6)
        WHERE reference=? AND provider=? AND submitted=TRUE AND restored=FALSE`,[event.data.reference,this.provider.mode]);
    });
    // Durable scheduling precedes acknowledgement; provider verification and fulfillment are worker work.
    return {received:true};
  }

  async reconcileOne(){
    const lease=randomUUID();
    const p=await this.repository.transaction(async db=>{
      const p=(await rows(db,`SELECT * FROM payments WHERE provider=? AND status IN ('initializing','pending') AND next_check_at<=UTC_TIMESTAMP(6)
        AND (lease_until IS NULL OR lease_until<=UTC_TIMESTAMP(6)) ORDER BY next_check_at,id LIMIT 1 FOR UPDATE`,[this.provider.mode]))[0] as PaymentRow|undefined;
      if(!p)return undefined;
      await db.execute('UPDATE payments SET lease_id=?,lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND),checks=checks+1 WHERE id=?',[lease,p.id]);return p;
    });
    if(!p)return false;
    try{
      await this.reconcile(p.reference);
    }catch{
      await this.repository.pool.execute(`UPDATE payments SET lease_id=NULL,lease_until=NULL,next_check_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 60 SECOND)
        WHERE id=? AND lease_id=?`,[p.id,lease]);
    }
    await this.repository.pool.execute(`UPDATE payments SET status='review',review_reason='PROVIDER_UNRESOLVED',lease_id=NULL,lease_until=NULL
      WHERE id=? AND status IN ('initializing','pending') AND created_at<=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 72 HOUR)`,[p.id]);
    return true;
  }
}
