import {randomUUID} from 'node:crypto';
import type {z} from 'zod';
import {rows as readRows,type Connection} from '../auth/repository.js';
import {digest,seal,unseal} from '../auth/crypto.js';
import {AuthError,type Principal} from '../auth/service.js';
import {OrderService,type OrderActor} from '../orders/service.js';
import {OrderRepository} from '../orders/repository.js';
import type {PaymentProvider} from '../payments/provider.js';
import type {RefundProvider,RefundInput,RefundResult} from './provider.js';
import {faultReasons,proportional,returnPolicy} from './policy.js';
import type {statusSchema,requestSchema,reviewSchema,inspectionSchema,recoverySchema} from './validation.js';

type Portion={id:string;sellerId:string|null;itemsSubtotalMinor:number;deliveryFeeMinor:number;commissionMinor:number;
  items:{productId:string;quantity:number;unitPriceMinor:number}[]};
type Snapshot={fulfilment:{kind:string;estimate:string};suborders:Portion[]};
type ReturnRow={id:string;order_id:string;suborder_id:string|null;kind:string;reason:string;status:string;version:number;
  amount_minor:string|number;delivery_minor:string|number;commission_minor:string|number;seller_net_minor:string|number};
type Intent={id:string;request_id:string;payment_id:string;status:string;provider_id:string|null;provider:string;reference:string;
  provider_transaction_id:string;amount_minor:string|number;order_id:string;created_at:Date};
const terminal=new Set(['rejected','succeeded']);
// Authorisation/link lookups can establish a REPEATABLE READ snapshot before the order lock wait.
// Lifecycle decisions must see commits made during that wait. The order lock serializes quantities/amounts;
// current locking reads below prevent stale snapshot decisions without changing pooled session isolation.
function rows(db:Connection,sql:string,values:Parameters<typeof readRows>[2]=[]){
  return readRows(db,/\b(FOR UPDATE|LOCK IN SHARE MODE)\b/i.test(sql)?sql:sql+' LOCK IN SHARE MODE',values);
}

export class FulfilmentService {
  readonly orders:OrderService;
  constructor(readonly repository:OrderRepository,readonly provider:(PaymentProvider&RefundProvider)|undefined,private readonly key:Buffer){
    this.orders=new OrderService(repository);
  }
  private async staff(db:Connection,p:Principal){await this.repository.authorize(db,p,['administrator']);}
  private async lockOrder(db:Connection,id:string){
    const o=(await rows(db,'SELECT * FROM orders WHERE id=? FOR UPDATE',[id]))[0];
    if(!o)throw new AuthError(404,'NOT_FOUND');return o;
  }
  private async portions(db:Connection,orderId:string,snapshot:Snapshot){
    for(const p of snapshot.suborders)await db.execute(`INSERT INTO fulfilment_portions(suborder_id,order_id,estimate) VALUES (?,?,?)
      ON DUPLICATE KEY UPDATE suborder_id=suborder_id`,[p.id,orderId,snapshot.fulfilment.estimate]);
    return rows(db,`SELECT suborder_id AS suborderId,status,version,estimate,
      DATE_FORMAT(completed_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS completedAt FROM fulfilment_portions WHERE order_id=? ORDER BY suborder_id`,[orderId]);
  }
  private view(r:ReturnRow){return {id:r.id,orderId:r.order_id,suborderId:r.suborder_id,kind:r.kind,reason:r.reason,status:r.status,
    version:Number(r.version),amountMinor:Number(r.amount_minor),deliveryMinor:Number(r.delivery_minor),commissionMinor:Number(r.commission_minor),sellerNetMinor:Number(r.seller_net_minor)};}
  private async event(db:Connection,orderId:string,suborderId:string|null,requestId:string|null,code:string,actorId:string|null,details:unknown){
    const payment=(await rows(db,'SELECT email_cipher,provider FROM payments WHERE order_id=?',[orderId]))[0];
    const job=payment?randomUUID():null;
    if(payment)await db.execute('INSERT INTO email_jobs(id,payload) VALUES (?,?)',[job,seal({to:(unseal(payment.email_cipher,this.key) as {email:string}).email,
      purpose:'order_update',orderId,event:code,provider:payment.provider},this.key)]);
    await db.execute('INSERT INTO fulfilment_events(id,order_id,suborder_id,request_id,event_code,actor_id,details,email_job_id,created_at) VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))',
      [randomUUID(),orderId,suborderId,requestId,code,actorId,JSON.stringify(details),job]);
  }
  async progress(actor:OrderActor,id:string,admin=false){
    return this.repository.transaction(async db=>{
      const o=await this.orders.owned(db,actor,id,admin),snapshot=JSON.parse(o.snapshot) as Snapshot;
      const portions=o.status==='paid'?await this.portions(db,id,snapshot):[];
      const states=portions.map(p=>p.status);
      const status=states.length&&states.every(s=>s==='cancelled')?'cancelled':states.length&&states.every(s=>['delivered','collected','cancelled'].includes(s))?'completed':
        states.length&&states.every(s=>s==='paid')?'paid':states.length?'in_progress':o.status;
      const requests=(await rows(db,'SELECT * FROM return_requests WHERE order_id=? ORDER BY created_at,id',[id])) as ReturnRow[];
      const events=(await rows(db,`SELECT suborder_id AS suborderId,request_id AS requestId,event_code AS event,details,
        DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt FROM fulfilment_events WHERE order_id=? ORDER BY created_at,id LIMIT 200`,[id]))
        .map(e=>({suborderId:e.suborderId as string|null,requestId:e.requestId as string|null,event:String(e.event),createdAt:String(e.createdAt),details:JSON.parse(e.details) as Record<string,unknown>}));
      return {orderId:id,paymentStatus:o.status,status,portions,requests:requests.map(r=>this.view(r)),events,policy:returnPolicy};
    });
  }
  async sellerList(p:Principal,after=''){
    return this.repository.transaction(async db=>{
      await this.repository.authorize(db,p,['customer','seller']);
      const sellerId=await this.repository.requireApproved(db,p);
      const list=await rows(db,`SELECT s.id AS suborderId,s.order_id AS orderId,s.snapshot,COALESCE(f.status,'paid') AS status,COALESCE(f.version,1) AS version
        FROM order_suborders s JOIN orders o ON o.id=s.order_id LEFT JOIN fulfilment_portions f ON f.suborder_id=s.id
        WHERE s.seller_id=? AND o.status='paid' AND s.id>? ORDER BY s.id LIMIT 51`,[sellerId,after]);
      return {items:list.slice(0,50).map(r=>({...r,snapshot:JSON.parse(r.snapshot) as Portion})),nextCursor:list.length>50?String(list[49]!.suborderId):null};
    });
  }
  async transition(p:Principal,suborderId:string,input:z.infer<typeof statusSchema>,admin=false){
    return this.repository.transaction(async db=>{
      await this.repository.authorize(db,p,admin?['administrator']:['customer','seller']);
      const link=(await rows(db,'SELECT order_id,seller_id FROM order_suborders WHERE id=?',[suborderId]))[0];
      if(!link)throw new AuthError(404,'NOT_FOUND');
      if(!admin){const sellerId=await this.repository.requireApproved(db,p);if(link.seller_id!==sellerId)throw new AuthError(404,'NOT_FOUND');
        if(!['processing','ready_for_handoff'].includes(input.status)||input.estimate)throw new AuthError(403,'FORBIDDEN');}
      const o=await this.lockOrder(db,link.order_id),snapshot=JSON.parse(o.snapshot) as Snapshot;
      if(o.status!=='paid')throw new AuthError(409,'ORDER_NOT_FULFILLABLE');
      await this.portions(db,o.id,snapshot);
      const f=(await rows(db,'SELECT * FROM fulfilment_portions WHERE suborder_id=? FOR UPDATE',[suborderId]))[0]!;
      if(Number(f.version)!==input.expectedVersion)throw new AuthError(409,'STALE_FULFILMENT_VERSION');
      const pickup=snapshot.fulfilment.kind==='pickup';
      const next:Record<string,string[]>=pickup?{paid:['processing'],processing:['ready_for_handoff','ready_for_pickup'],ready_for_handoff:['ready_for_pickup'],ready_for_pickup:['collected']}:
        {paid:['processing'],processing:['ready_for_handoff','shipped'],ready_for_handoff:['shipped'],shipped:['delivered']};
      if(!next[f.status]?.includes(input.status))throw new AuthError(409,'INVALID_FULFILMENT_TRANSITION');
      if((await rows(db,`SELECT id FROM return_requests WHERE suborder_id=? AND
        ((kind='cancellation' AND status='requested') OR (reason='failed_delivery' AND status<>'rejected')) LIMIT 1`,[suborderId])).length)
        throw new AuthError(409,'CANCELLATION_PENDING');
      await db.execute(`UPDATE fulfilment_portions SET status=?,version=version+1,estimate=COALESCE(?,estimate),
        completed_at=IF(? IN ('delivered','collected'),UTC_TIMESTAMP(6),completed_at) WHERE suborder_id=?`,[input.status,input.estimate??null,input.status,suborderId]);
      await this.event(db,o.id,suborderId,null,'fulfilment_'+input.status,p.id,{reasonCode:input.reasonCode,estimate:input.estimate});
      return {suborderId,status:input.status,version:Number(f.version)+1};
    });
  }
  private async eligible(db:Connection,r:{kind:string;suborderId:string;reason?:string;exceptionReason?:string},admin:boolean){
    const f=(await rows(db,`SELECT *,completed_at IS NOT NULL AND completed_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 7 DAY) AS in_window
      FROM fulfilment_portions WHERE suborder_id=? FOR UPDATE`,[r.suborderId]))[0]!;
    if(r.kind==='cancellation'){
      if(!['paid','processing','ready_for_handoff','ready_for_pickup'].includes(f.status))throw new AuthError(409,'CANCELLATION_CLOSED');
    }else{
      if(admin&&r.reason==='failed_delivery'&&['shipped','ready_for_pickup'].includes(f.status))return f;
      if(!['delivered','collected'].includes(f.status))throw new AuthError(409,'RETURN_NOT_DELIVERED');
      if(!Number(f.in_window)&&!(admin&&r.exceptionReason))throw new AuthError(409,'RETURN_WINDOW_CLOSED');
    }
    return f;
  }
  async request(actor:OrderActor,orderId:string,input:z.infer<typeof requestSchema>,key:string,admin=false){
    return this.repository.transaction(async db=>{
      const o=await this.orders.owned(db,actor,orderId,admin),hash=digest(JSON.stringify(input));
      const prior=(await rows(db,'SELECT * FROM return_requests WHERE order_id=? AND operation_key=?',[orderId,key]))[0] as ReturnRow|undefined;
      if(prior){if((prior as ReturnRow&{request_hash:string}).request_hash!==hash)throw new AuthError(409,'IDEMPOTENCY_CONFLICT');return this.view(prior);}
      if(o.status!=='paid')throw new AuthError(409,'ORDER_NOT_FULFILLABLE');
      if(input.exceptionReason&&!admin)throw new AuthError(403,'FORBIDDEN');
      if(input.reason==='failed_delivery'&&!admin)throw new AuthError(403,'FORBIDDEN');
      const snapshot=JSON.parse(o.snapshot) as Snapshot,portion=snapshot.suborders.find(s=>s.id===input.suborderId);
      if(!portion)throw new AuthError(404,'NOT_FOUND');
      await this.portions(db,orderId,snapshot);await this.eligible(db,input,admin);
      for(const l of input.lines){
        const original=portion.items.find(i=>i.productId===l.productId);
        const used=(await rows(db,`SELECT COALESCE(SUM(l.quantity),0) AS used FROM return_lines l JOIN return_requests r ON r.id=l.request_id
          WHERE r.order_id=? AND l.product_id=? AND r.status<>'rejected'`,[orderId,l.productId]))[0]!;
        if(!original||Number(used.used)+l.quantity>original.quantity)throw new AuthError(409,'RETURN_QUANTITY_EXCEEDED');
      }
      const id=randomUUID();
      await db.execute('INSERT INTO return_requests(id,order_id,suborder_id,operation_key,request_hash,kind,reason,exception_reason,created_at) VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))',
        [id,orderId,input.suborderId,key,hash,input.kind,input.reason,input.exceptionReason??null]);
      for(const l of input.lines)await db.execute('INSERT INTO return_lines(request_id,product_id,quantity,item_minor) VALUES (?,?,?,?)',
        [id,l.productId,l.quantity,portion.items.find(i=>i.productId===l.productId)!.unitPriceMinor*l.quantity]);
      await this.event(db,orderId,input.suborderId,id,'return_requested',actor.principal?.id??null,{kind:input.kind,reason:input.reason,exceptionReason:input.exceptionReason});
      return this.view((await rows(db,'SELECT * FROM return_requests WHERE id=?',[id]))[0] as ReturnRow);
    });
  }
  private async lockedRequest(db:Connection,p:Principal,id:string){
    await this.staff(db,p);
    const link=(await rows(db,'SELECT order_id FROM return_requests WHERE id=?',[id]))[0];if(!link)throw new AuthError(404,'NOT_FOUND');
    const order=await this.lockOrder(db,link.order_id);
    const r=(await rows(db,'SELECT * FROM return_requests WHERE id=? FOR UPDATE',[id]))[0] as ReturnRow;
    return {order,r};
  }
  async review(p:Principal,id:string,input:z.infer<typeof reviewSchema>){
    return this.repository.transaction(async db=>{
      const {order,r}=await this.lockedRequest(db,p,id);
      if(Number(r.version)!==input.expectedVersion)throw new AuthError(409,'STALE_RETURN_VERSION');
      if(r.status!=='requested')throw new AuthError(409,'INVALID_RETURN_TRANSITION');
      if(input.decision==='rejected'){
        await db.execute("UPDATE return_requests SET status='rejected',version=version+1,approved_by=? WHERE id=?",[p.id,id]);
      }else{
        const exception=(await rows(db,'SELECT exception_reason FROM return_requests WHERE id=?',[id]))[0]!.exception_reason;
        if(r.kind==='cancellation')await this.eligible(db,{kind:r.kind,suborderId:r.suborder_id!,...(exception?{exceptionReason:String(exception)}:{})},true);
        const payment=(await rows(db,"SELECT * FROM payments WHERE order_id=? AND status='paid' FOR UPDATE",[order.id]))[0];
        if(!payment)throw new AuthError(409,'PAYMENT_NOT_REFUNDABLE');
        const portion=(JSON.parse(order.snapshot) as Snapshot).suborders.find(s=>s.id===r.suborder_id)!;
        const lineSum=Number((await rows(db,'SELECT SUM(item_minor) AS total FROM return_lines WHERE request_id=?',[id]))[0]!.total);
        const previous=await rows(db,"SELECT amount_minor,delivery_minor,reason FROM return_requests WHERE suborder_id=? AND status NOT IN ('requested','rejected')",[r.suborder_id]);
        const priorItems=previous.reduce((n,a)=>n+Number(a.amount_minor)-Number(a.delivery_minor),0);
        const priorFaultItems=previous.filter(a=>faultReasons.has(a.reason)).reduce((n,a)=>n+Number(a.amount_minor)-Number(a.delivery_minor),0);
        const delivery=faultReasons.has(r.reason)?proportional(portion.deliveryFeeMinor,priorFaultItems+lineSum,portion.itemsSubtotalMinor)-proportional(portion.deliveryFeeMinor,priorFaultItems,portion.itemsSubtotalMinor):0;
        const commission=proportional(portion.commissionMinor,priorItems+lineSum,portion.itemsSubtotalMinor)-proportional(portion.commissionMinor,priorItems,portion.itemsSubtotalMinor);
        const amount=lineSum+delivery;
        const allocated=Number((await rows(db,"SELECT COALESCE(SUM(amount_minor),0) AS n FROM return_requests WHERE order_id=? AND status NOT IN ('requested','rejected')",[order.id]))[0]!.n);
        if(allocated+amount>Number(payment.amount_minor))throw new AuthError(409,'REFUND_LIMIT_EXCEEDED');
        await db.execute(`UPDATE return_requests SET status='approved',version=version+1,approved_by=?,amount_minor=?,delivery_minor=?,commission_minor=?,seller_net_minor=? WHERE id=?`,
          [p.id,amount,delivery,commission,portion.sellerId?lineSum-commission:0,id]);
        if(r.kind==='cancellation'){
          await this.restock(db,id);
          const cancelled=Number((await rows(db,`SELECT COALESCE(SUM(l.quantity),0) AS n FROM return_lines l JOIN return_requests r ON r.id=l.request_id
            WHERE r.suborder_id=? AND r.kind='cancellation' AND r.status NOT IN ('requested','rejected')`,[r.suborder_id]))[0]!.n);
          if(cancelled===portion.items.reduce((n,l)=>n+l.quantity,0))await db.execute("UPDATE fulfilment_portions SET status='cancelled',version=version+1 WHERE suborder_id=?",[r.suborder_id]);
          await this.intent(db,id,payment.id);
        }
      }
      await this.event(db,order.id,r.suborder_id,id,'return_'+input.decision,p.id,{reasonCode:input.reasonCode});
      return this.view((await rows(db,'SELECT * FROM return_requests WHERE id=?',[id]))[0] as ReturnRow);
    });
  }
  private async restock(db:Connection,id:string){
    const lines=await rows(db,'SELECT * FROM return_lines WHERE request_id=? ORDER BY product_id FOR UPDATE',[id]);
    for(const l of lines)if(!l.restocked){
      const product=(await rows(db,'SELECT stock,paid_units_sold FROM products WHERE id=? FOR UPDATE',[l.product_id]))[0]!;
      if(Number(product.stock)+Number(l.quantity)>1000000000)throw new AuthError(409,'STOCK_CAPACITY');
      await db.execute('UPDATE products SET stock=stock+?,version=LEAST(version+1,4294967295),updated_at=UTC_TIMESTAMP(6) WHERE id=?',[l.quantity,l.product_id]);
      await db.execute('UPDATE return_lines SET restocked=TRUE WHERE request_id=? AND product_id=?',[id,l.product_id]);
    }
  }
  private async intent(db:Connection,requestId:string,paymentId:string){
    await db.execute("INSERT INTO refund_intents(id,request_id,payment_id,next_check_at,created_at) VALUES (?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",[randomUUID(),requestId,paymentId]);
    await db.execute("UPDATE return_requests SET status='refund_pending' WHERE id=?",[requestId]);
  }
  async inspect(p:Principal,id:string,input:z.infer<typeof inspectionSchema>){
    return this.repository.transaction(async db=>{
      const {order,r}=await this.lockedRequest(db,p,id);
      if(Number(r.version)!==input.expectedVersion)throw new AuthError(409,'STALE_RETURN_VERSION');
      if(r.kind!=='return'||r.status!=='approved')throw new AuthError(409,'INVALID_RETURN_TRANSITION');
      if(input.reasonCode==='missing')throw new AuthError(409,'RETURN_NOT_RECEIVED');
      if(input.disposition==='resellable')await this.restock(db,id);
      const payment=(await rows(db,"SELECT id FROM payments WHERE order_id=? AND status='paid' FOR UPDATE",[order.id]))[0]!;
      await this.intent(db,id,payment.id);
      await db.execute('UPDATE return_requests SET version=version+1 WHERE id=?',[id]);
      if(r.reason==='failed_delivery'){
        const total=Number((await rows(db,'SELECT SUM(quantity) AS n FROM order_lines WHERE suborder_id=?',[r.suborder_id]))[0]!.n);
        const returned=Number((await rows(db,`SELECT COALESCE(SUM(l.quantity),0) AS n FROM return_lines l JOIN return_requests r ON r.id=l.request_id
          WHERE r.suborder_id=? AND r.status NOT IN ('requested','rejected','approved')`,[r.suborder_id]))[0]!.n);
        if(returned===total)await db.execute("UPDATE fulfilment_portions SET status='cancelled',version=version+1 WHERE suborder_id=?",[r.suborder_id]);
      }
      await this.event(db,order.id,r.suborder_id,id,'return_inspected',p.id,input);
      return this.view((await rows(db,'SELECT * FROM return_requests WHERE id=?',[id]))[0] as ReturnRow);
    });
  }
  async list(p:Principal,after=''){
    return this.repository.transaction(async db=>{await this.staff(db,p);
      const list=(await rows(db,'SELECT * FROM return_requests WHERE id>? ORDER BY id LIMIT 51',[after])) as ReturnRow[];
      return {items:list.slice(0,50).map(r=>this.view(r)),nextCursor:list.length>50?list[49]!.id:null};});
  }
  async lateRefund(p:Principal,orderId:string,key:string){
    const before=await this.repository.transaction(async db=>{await this.staff(db,p);await this.lockOrder(db,orderId);
      const payment=(await rows(db,"SELECT * FROM payments WHERE order_id=? AND status='review' AND review_reason='LATE_OR_TERMINAL_PAYMENT'",[orderId]))[0];
      if(!payment)throw new AuthError(409,'PAYMENT_NOT_REFUNDABLE');return payment;});
    if(!this.provider||before.provider!==this.provider.mode)throw new AuthError(503,'REFUNDS_NOT_CONFIGURED');
    const v=await this.provider.verify(before.reference);
    const email=(unseal(before.email_cipher,this.key) as {email:string}).email;
    if(v.status!=='success'||v.amountMinor!==Number(before.amount_minor)||v.currency!=='NGN'||v.reference!==before.reference||v.orderId!==orderId||v.email.toLowerCase()!==email||
      v.domain!==(before.provider==='paystack_live'?'live':'test'))throw new AuthError(409,'PAYMENT_NOT_REFUNDABLE');
    return this.repository.transaction(async db=>{
      await this.staff(db,p);const o=await this.lockOrder(db,orderId);
      const payment=(await rows(db,'SELECT * FROM payments WHERE id=? FOR UPDATE',[before.id]))[0]!;
      const prior=(await rows(db,"SELECT * FROM return_requests WHERE order_id=? AND kind='late_payment'",[orderId]))[0] as ReturnRow|undefined;
      if(prior)return this.view(prior);
      if(o.status==='paid'||payment.status!=='review'||payment.review_reason!=='LATE_OR_TERMINAL_PAYMENT')throw new AuthError(409,'PAYMENT_NOT_REFUNDABLE');
      const used=(await rows(db,'SELECT id FROM payments WHERE provider_transaction_id=? AND id<>? FOR UPDATE',[v.id,payment.id]))[0];
      if(used)throw new AuthError(409,'PAYMENT_NOT_REFUNDABLE');
      await db.execute('UPDATE payments SET provider_transaction_id=? WHERE id=?',[v.id,payment.id]);
      const id=randomUUID();await db.execute(`INSERT INTO return_requests(id,order_id,operation_key,request_hash,kind,reason,status,amount_minor,approved_by,created_at)
        VALUES (?,?,?,?,'late_payment','late_verified_payment','approved',?,?,UTC_TIMESTAMP(6))`,[id,orderId,key,digest('late_payment'),v.amountMinor,p.id]);
      await this.intent(db,id,payment.id);await this.event(db,orderId,null,id,'late_refund_approved',p.id,{});
      return this.view((await rows(db,'SELECT * FROM return_requests WHERE id=?',[id]))[0] as ReturnRow);
    });
  }
  private refundInput(i:Intent):RefundInput{return {intentId:i.id,reference:i.reference,transactionId:i.provider_transaction_id,amountMinor:Number(i.amount_minor)};}
  async reconcileRequest(p:Principal,id:string){
    await this.repository.transaction(async db=>{await this.staff(db,p);
      if(!(await rows(db,'SELECT id FROM return_requests WHERE id=?',[id]))[0])throw new AuthError(404,'NOT_FOUND');});
    await this.reconcileOne(id);
    return this.repository.transaction(async db=>{await this.staff(db,p);
      const r=(await rows(db,'SELECT * FROM return_requests WHERE id=?',[id]))[0] as ReturnRow;
      const refund=(await rows(db,'SELECT id,status,review_reason AS reviewReason FROM refund_intents WHERE request_id=?',[id]))[0]??null;
      return {...this.view(r),refund};});
  }
  async reconcileOne(requestId=''){
    if(!this.provider)return false;
    const lease=randomUUID();
    const attempt=await this.repository.transaction(async db=>{
      const i=(await rows(db,`SELECT f.*,p.provider,p.reference,p.provider_transaction_id,r.amount_minor,r.order_id FROM refund_intents f
        JOIN payments p ON p.id=f.payment_id JOIN return_requests r ON r.id=f.request_id
        WHERE p.provider=? AND (?='' OR f.request_id=?) AND f.status IN ('approved','submitting','pending') AND f.next_check_at<=UTC_TIMESTAMP(6)
        AND (f.lease_until IS NULL OR f.lease_until<=UTC_TIMESTAMP(6)) ORDER BY f.next_check_at,f.id LIMIT 1 FOR UPDATE`,[this.provider!.mode,requestId,requestId]))[0] as Intent|undefined;
      if(!i)return undefined;
      const create=i.status==='approved';
      await db.execute("UPDATE refund_intents SET status=IF(status='approved','submitting',status),lease_id=?,lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND),attempts=attempts+1 WHERE id=?",[lease,i.id]);
      return {i,create};
    });
    if(!attempt)return false;
    const {i,create}=attempt;
    try{
      const result=create?await this.provider.createRefund(this.refundInput(i)):await this.provider.findRefund(this.refundInput(i),i.provider_id);
      await this.applyRefund(i,lease,result);
    }catch{
      await this.repository.pool.execute(`UPDATE refund_intents SET lease_id=NULL,lease_until=NULL,next_check_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 60 SECOND)
        WHERE id=? AND lease_id=?`,[i.id,lease]);
    }
    await this.repository.transaction(async db=>{
      await this.lockOrder(db,i.order_id);
      const overdue=(await rows(db,`SELECT id FROM refund_intents WHERE id=? AND status IN ('submitting','pending')
        AND created_at<=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 72 HOUR) AND lease_id IS NULL FOR UPDATE`,[i.id]))[0];
      if(overdue){
        await db.execute("UPDATE refund_intents SET status='review',review_reason='PROVIDER_UNRESOLVED' WHERE id=?",[i.id]);
        await db.execute("UPDATE return_requests SET status='review',version=version+1 WHERE id=?",[i.request_id]);
        await this.event(db,i.order_id,null,i.request_id,'refund_review',null,{refundId:i.id,reason:'PROVIDER_UNRESOLVED'});
      }
    });
    return true;
  }
  private async applyRefund(i:Intent,lease:string,v:RefundResult|undefined){
    return this.repository.transaction(async db=>{
      await this.lockOrder(db,i.order_id);
      const f=(await rows(db,'SELECT * FROM refund_intents WHERE id=? FOR UPDATE',[i.id]))[0]!;
      if(f.lease_id!==lease||terminal.has(f.status)||['failed','review'].includes(f.status))return;
      let status='pending',reason:string|null=null;
      if(v){
        const mismatch=v.amountMinor!==Number(i.amount_minor)||v.currency!=='NGN'||v.transactionId!==i.provider_transaction_id||
          v.domain!==(i.provider==='paystack_live'?'live':'test')||v.note!==`LH-refund-${i.id}`||(f.provider_id&&f.provider_id!==v.id);
        const other=(await rows(db,'SELECT id FROM refund_intents WHERE provider_id=? AND id<>? FOR UPDATE',[v.id,i.id]))[0];
        if(mismatch||other){status='review';reason='PROVIDER_DETAILS_MISMATCH';}
        else if(v.status==='processed')status='succeeded';
        else if(v.status==='failed')status='failed';
        else if(!['pending','processing'].includes(v.status)){status='review';reason='PROVIDER_STATUS_REVIEW';}
      }
      await db.execute(`UPDATE refund_intents SET status=?,provider_id=COALESCE(provider_id,?),review_reason=?,lease_id=NULL,lease_until=NULL,
        next_check_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 60 SECOND) WHERE id=?`,[status,status==='review'?null:v?.id??null,reason,i.id]);
      if(['succeeded','failed','review'].includes(status)){
        const r=(await rows(db,'SELECT * FROM return_requests WHERE id=? FOR UPDATE',[i.request_id]))[0] as ReturnRow;
        await db.execute('UPDATE return_requests SET status=?,version=version+1 WHERE id=?',[status,i.request_id]);
        if(status==='succeeded')await db.execute(`INSERT INTO refund_ledger(refund_id,request_id,payment_id,amount_minor,delivery_minor,commission_minor,seller_net_minor,created_at)
          VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP(6))`,[i.id,r.id,i.payment_id,r.amount_minor,r.delivery_minor,r.commission_minor,r.seller_net_minor]);
        await this.event(db,i.order_id,r.suborder_id,r.id,'refund_'+status,null,{refundId:i.id,reason});
      }
    });
  }
  async recovery(p:Principal,refundId:string,input:z.infer<typeof recoverySchema>){
    return this.repository.transaction(async db=>{
      await this.staff(db,p);
      const r=(await rows(db,`SELECT l.*,s.seller_id FROM refund_ledger l JOIN return_requests r ON r.id=l.request_id
        JOIN order_suborders s ON s.id=r.suborder_id WHERE l.refund_id=? FOR UPDATE`,[refundId]))[0];
      if(!r||!r.seller_id)throw new AuthError(404,'NOT_FOUND');
      if(input.amountMinor>Number(r.seller_net_minor))throw new AuthError(409,'RECOVERY_LIMIT_EXCEEDED');
      const prior=(await rows(db,'SELECT * FROM finance_recoveries WHERE refund_id=?',[refundId]))[0];
      if(prior){if(Number(prior.amount_minor)!==input.amountMinor||prior.reason!==input.reason)throw new AuthError(409,'IDEMPOTENCY_CONFLICT');return {refundId,amountMinor:input.amountMinor,status:'open'};}
      await db.execute('INSERT INTO finance_recoveries(refund_id,seller_id,amount_minor,recorded_by,reason,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6))',
        [refundId,r.seller_id,input.amountMinor,p.id,input.reason]);
      return {refundId,amountMinor:input.amountMinor,status:'open'};
    });
  }
  async recoveries(p:Principal,after=''){
    return this.repository.transaction(async db=>{
      await this.staff(db,p);
      const found=await rows(db,`SELECT refund_id AS refundId,seller_id AS sellerId,amount_minor AS amountMinor,reason,status,
        recorded_by AS recordedBy FROM finance_recoveries WHERE refund_id>? ORDER BY refund_id LIMIT 51`,[after]);
      // Cross-order totals can exceed the safe Number range; expose the exact decimal integer string.
      const total=(await rows(db,"SELECT CAST(COALESCE(SUM(amount_minor),0) AS CHAR) AS total FROM finance_recoveries WHERE status='open'"))[0]!;
      return {items:found.slice(0,50).map(r=>({...r,amountMinor:Number(r.amountMinor)})),nextCursor:found.length>50?String(found[49]!.refundId):null,totalOpenMinor:String(total.total)};
    });
  }
}
