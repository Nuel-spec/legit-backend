import {randomUUID} from 'node:crypto';
import type {z} from 'zod';
import {rows as readRows,type Connection} from '../auth/repository.js';
import {AuthError,type Principal} from '../auth/service.js';
import {digest,seal,unseal} from '../auth/crypto.js';
import {OrderRepository} from '../orders/repository.js';
import {canonicalName,type TransferProvider,type BankInput,type TransferResult} from './provider.js';
import type {bankSchema,bankDecisionSchema,payoutSchema,payoutDecisionSchema,commissionSchema,recoveryDecisionSchema} from './validation.js';

function rows(db:Connection,sql:string,values:Parameters<typeof readRows>[2]=[]){return readRows(db,/FOR UPDATE|LOCK IN SHARE MODE/i.test(sql)?sql:sql+' LOCK IN SHARE MODE',values);}
type Position={id:string;orderId:string;gross:number;commission:number;delivery:number;net:number;refunded:number;paid:number;reserved:number;offset:number;eligible:boolean;available:number;held:number};
type Payout={id:string;seller_id:string;bank_id:string;provider:string;reference:string;amount_minor:number|string;status:string;requested_by:string;version:number;
  submitted:number;settled:number;restored:number;transfer_code:string|null;review_reason:string|null};
const sum=(values:(number|string)[])=>values.reduce<bigint>((n,v)=>n+BigInt(v),0n).toString();
export class EarningsService {
  constructor(readonly repository:OrderRepository,readonly provider:TransferProvider|undefined,private readonly key:Buffer){}
  private configured(){if(!this.provider)throw new AuthError(503,'PAYOUTS_NOT_CONFIGURED');return this.provider;}
  private async staff(db:Connection,p:Principal,roles=['administrator','finance']){await this.repository.authorize(db,p,roles);}
  private async seller(db:Connection,id:string){const s=(await rows(db,'SELECT id,user_id,status FROM sellers WHERE id=? FOR UPDATE',[id]))[0];if(!s)throw new AuthError(404,'NOT_FOUND');return s;}
  private view(p:Payout){return {id:p.id,sellerId:p.seller_id,bankId:p.bank_id,provider:p.provider,reference:p.reference,amountMinor:Number(p.amount_minor),currency:'NGN',status:p.status,
    version:Number(p.version),submitted:Boolean(p.submitted),settled:Boolean(p.settled),restored:Boolean(p.restored),reviewReason:p.review_reason};}
  private bankView(b:Record<string,unknown>){
    const details=unseal(String(b.payload),this.key) as {accountName:string;resolvedName?:string};
    return {id:b.id,sellerId:b.seller_id,provider:b.provider,status:b.status,version:Number(b.version),lastFour:b.last_four,bankCode:b.bank_code,
      accountName:details.accountName,resolvedName:details.resolvedName??null,nameMatches:Boolean(b.name_matches),current:Boolean(b.is_current)};
  }
  private async entry(db:Connection,sellerId:string,source:string,kind:string,delta:number,opts:{suborderId?:string;payoutId?:string;gross?:number;commission?:number;delivery?:number;recovery?:number}={}){
    const existing=(await rows(db,'SELECT seller_id,seller_delta_minor FROM earnings_entries WHERE source_key=?',[source]))[0];
    if(existing){if(existing.seller_id!==sellerId||BigInt(existing.seller_delta_minor)!==BigInt(delta))throw new AuthError(409,'LEDGER_INCONSISTENT');return;}
    await db.execute(`INSERT INTO earnings_entries(id,seller_id,suborder_id,payout_id,source_key,kind,provider,seller_delta_minor,gross_minor,commission_minor,delivery_minor,recovery_delta_minor,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))`,[randomUUID(),sellerId,opts.suborderId??null,opts.payoutId??null,source,kind,this.configured().mode,delta,opts.gross??0,opts.commission??0,opts.delivery??0,opts.recovery??0]);
  }
  private async event(db:Connection,sellerId:string,code:string,actorId:string|null,ids:{payoutId?:string;bankId?:string;recoveryId?:string},details:unknown){
    const u=(await rows(db,'SELECT u.email FROM users u JOIN sellers s ON s.user_id=u.id WHERE s.id=?',[sellerId]))[0]!;
    const job=randomUUID();await db.execute('INSERT INTO email_jobs(id,payload) VALUES (?,?)',[job,seal({to:u.email,purpose:'payout_update',event:code,provider:this.provider?.mode??'fake',sellerId,...(ids.payoutId?{payoutId:ids.payoutId}:{})},this.key)]);
    await db.execute('INSERT INTO payout_events(id,payout_id,bank_id,recovery_id,event_code,actor_id,details,email_job_id,created_at) VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))',
      [randomUUID(),ids.payoutId??null,ids.bankId??null,ids.recoveryId??null,code,actorId,JSON.stringify(details),job]);
  }
  async submitBank(p:Principal,input:z.infer<typeof bankSchema>,key:string){
    const provider=this.configured();
    const result=await this.repository.transaction(async db=>{
      const sellerId=await this.repository.requireApproved(db,p),hash=digest(JSON.stringify(input));
      const prior=(await rows(db,'SELECT * FROM seller_banks WHERE seller_id=? AND operation_key=?',[sellerId,key]))[0];
      if(prior){if(prior.request_hash!==hash)throw new AuthError(409,'IDEMPOTENCY_CONFLICT');return {bank:prior,resolve:false};}
      await db.execute('UPDATE seller_banks SET is_current=FALSE WHERE seller_id=?',[sellerId]);
      const id=randomUUID();await db.execute(`INSERT INTO seller_banks(id,seller_id,provider,version,request_hash,operation_key,payload,last_four,bank_code,created_at)
        VALUES (?,?,?,1,?,?,?,?,?,UTC_TIMESTAMP(6))`,[id,sellerId,provider.mode,hash,key,seal(input,this.key),input.accountNumber.slice(-4),input.bankCode]);
      await this.event(db,sellerId,'bank_submitted',p.id,{bankId:id},{});
      return {bank:(await rows(db,'SELECT * FROM seller_banks WHERE id=?',[id]))[0]!,resolve:true};
    });
    if(result.resolve)await this.resolveBank(String(result.bank.id));
    return this.repository.transaction(async db=>{await this.repository.requireApproved(db,p);return this.bankView((await rows(db,'SELECT * FROM seller_banks WHERE id=?',[result.bank.id as string]))[0]!);});
  }
  private async resolveBank(id:string){
    const provider=this.configured();
    const b=await this.repository.transaction(async db=>(await rows(db,'SELECT * FROM seller_banks WHERE id=?',[id]))[0]!);
    if(!b.is_current||b.provider!==provider.mode||!['pending','review'].includes(b.status))return;
    const input=unseal(b.payload,this.key) as BankInput;
    try{
      const resolved=await provider.resolveBank(input),matches=resolved.accountNumber===input.accountNumber&&canonicalName(resolved.accountName)===canonicalName(input.accountName);
      const recipient=matches?await provider.createRecipient({...input,accountName:resolved.accountName}):undefined;
      const valid=recipient&&recipient.accountNumber===input.accountNumber&&recipient.bankCode===input.bankCode&&recipient.currency==='NGN'&&recipient.active&&recipient.domain===(provider.mode==='paystack_live'?'live':'test');
      await this.repository.transaction(async db=>{
        const current=(await rows(db,'SELECT * FROM seller_banks WHERE id=? FOR UPDATE',[id]))[0]!;
        if(!current.is_current||current.version!==b.version)return;
        await db.execute('UPDATE seller_banks SET status=?,name_matches=?,recipient_code=?,payload=?,version=version+1 WHERE id=?',
          [valid?'verified':'review',Boolean(matches),valid?recipient.code:null,seal({...input,resolvedName:resolved.accountName},this.key),id]);
      });
    }catch{await this.repository.pool.execute("UPDATE seller_banks SET status='review' WHERE id=? AND version=? AND is_current=TRUE",[id,b.version]);}
  }
  async banks(p:Principal,seller=false){
    return this.repository.transaction(async db=>{
      let id:string|undefined;if(seller)id=await this.repository.requireApproved(db,p);else await this.staff(db,p);
      return {items:(await rows(db,`SELECT * FROM seller_banks WHERE is_current=TRUE ${id?'AND seller_id=?':''} ORDER BY created_at,id LIMIT 50`,id?[id]:[])).map(b=>this.bankView(b))};
    });
  }
  async reviewBank(p:Principal,id:string,input:z.infer<typeof bankDecisionSchema>){
    return this.repository.transaction(async db=>{
      await this.staff(db,p,['finance']);const b=(await rows(db,'SELECT * FROM seller_banks WHERE id=? FOR UPDATE',[id]))[0];if(!b)throw new AuthError(404,'NOT_FOUND');
      if(!b.is_current||Number(b.version)!==input.expectedVersion)throw new AuthError(409,'STALE_BANK_VERSION');
      if(input.decision==='approved'&&(b.status!=='verified'||!b.name_matches||!b.recipient_code))throw new AuthError(409,'BANK_NOT_VERIFIED');
      if(!['verified','review','pending'].includes(b.status))throw new AuthError(409,'INVALID_BANK_TRANSITION');
      await db.execute('UPDATE seller_banks SET status=?,approved_by=?,version=version+1 WHERE id=?',[input.decision,p.id,id]);
      await this.event(db,b.seller_id,'bank_'+input.decision,p.id,{bankId:id},{});
      return this.bankView((await rows(db,'SELECT * FROM seller_banks WHERE id=?',[id]))[0]!);
    });
  }
  async resolveBankForFinance(p:Principal,id:string){
    await this.repository.transaction(async db=>{await this.staff(db,p,['finance']);if(!(await rows(db,'SELECT id FROM seller_banks WHERE id=?',[id]))[0])throw new AuthError(404,'NOT_FOUND');});
    await this.resolveBank(id);return this.banks(p);
  }
  async commission(p:Principal,input?:z.infer<typeof commissionSchema>){
    return this.repository.transaction(async db=>{
      await this.staff(db,p,input?['administrator']:['administrator','finance']);
      const c=(await rows(db,'SELECT version,seller_bps FROM commission_versions ORDER BY version DESC LIMIT 1 FOR UPDATE'))[0]!;
      if(input){if(Number(c.version)!==input.expectedVersion)throw new AuthError(409,'STALE_COMMISSION_VERSION');
        await db.execute('INSERT INTO commission_versions(version,seller_bps,actor_id,created_at) VALUES (?,?,?,UTC_TIMESTAMP(6))',[Number(c.version)+1,input.sellerBps,p.id]);
        return {version:Number(c.version)+1,sellerBps:input.sellerBps,companyBps:0,basis:'items_excluding_delivery'};}
      return {version:Number(c.version),sellerBps:Number(c.seller_bps),companyBps:0,basis:'items_excluding_delivery'};
    });
  }
  private async releaseOffsets(db:Connection,recoveryId:string,sellerId:string,keep:number){
    const offsets=await rows(db,'SELECT * FROM earnings_offsets WHERE recovery_id=? ORDER BY id DESC FOR UPDATE',[recoveryId]);
    let excess=offsets.reduce((n,o)=>n+Number(o.amount_minor)-Number(o.released_minor),0)-keep;
    for(const o of offsets){if(excess<=0)break;const amount=Math.min(excess,Number(o.amount_minor)-Number(o.released_minor));if(!amount)continue;
      await db.execute('UPDATE earnings_offsets SET released_minor=released_minor+?,version=version+1 WHERE id=?',[amount,o.id]);
      await this.entry(db,sellerId,`offset-release:${o.id}:${Number(o.version)+1}`,'recovery_released',amount,{suborderId:o.suborder_id});excess-=amount;
    }
  }
  private async positions(db:Connection,sellerId:string,excludePayout=''):Promise<Position[]>{
    const provider=this.configured();
    const portions=await rows(db,`SELECT s.id,s.order_id,s.snapshot,f.status AS fulfilment_status,
      f.completed_at IS NOT NULL AND f.completed_at<DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 7 DAY) AS hold_elapsed
      FROM order_suborders s JOIN orders o ON o.id=s.order_id JOIN payments p ON p.order_id=o.id
      LEFT JOIN fulfilment_portions f ON f.suborder_id=s.id WHERE s.seller_id=? AND o.status='paid' AND p.status='paid' AND p.provider=? ORDER BY s.id`,[sellerId,provider.mode]);
    const result:Position[]=[];
    for(const s of portions){
      const snapshot=JSON.parse(s.snapshot) as {itemsSubtotalMinor:number;commissionMinor:number;deliveryFeeMinor:number};
      const net=snapshot.itemsSubtotalMinor-snapshot.commissionMinor;
      await this.entry(db,sellerId,`capture:${s.id}`,'capture',net,{suborderId:s.id,gross:snapshot.itemsSubtotalMinor,commission:snapshot.commissionMinor,delivery:snapshot.deliveryFeeMinor});
      const refunds=await rows(db,`SELECT l.*,r.reason FROM refund_ledger l JOIN return_requests r ON r.id=l.request_id WHERE r.suborder_id=? ORDER BY l.created_at,l.refund_id`,[s.id]);
      const allocations=await rows(db,`SELECT a.amount_minor,p.id,p.status,p.settled,p.restored FROM payout_allocations a JOIN payouts p ON p.id=a.payout_id WHERE a.suborder_id=?`,[s.id]);
      const paid=allocations.filter(a=>a.settled&&!a.restored).reduce((n,a)=>n+Number(a.amount_minor),0);
      const reserved=allocations.filter(a=>a.id!==excludePayout&&!a.settled&&!a.restored).reduce((n,a)=>n+Number(a.amount_minor),0);
      let refunded=0,priorDebt=0;
      for(const r of refunds){
        const amount=Number(r.seller_net_minor);refunded+=amount;
        await this.entry(db,sellerId,`refund:${r.refund_id}`,'refund',-amount,{suborderId:s.id,gross:-(Number(r.amount_minor)-Number(r.delivery_minor)),commission:-Number(r.commission_minor),delivery:-Number(r.delivery_minor)});
        const debt=Math.max(0,paid+refunded-net),automatic=debt-priorDebt;priorDebt=debt;
        let recovery=(await rows(db,'SELECT * FROM earnings_recoveries WHERE refund_id=? FOR UPDATE',[r.refund_id]))[0];
        const external=(await rows(db,'SELECT amount_minor FROM finance_recoveries WHERE refund_id=?',[r.refund_id]))[0];
        const target=Math.max(automatic,recovery?.external_rejected?0:Number(external?.amount_minor??0));
        if(!recovery&&target>0){const id=randomUUID();await db.execute('INSERT INTO earnings_recoveries(id,seller_id,refund_id,target_minor,automatic_minor,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(6))',[id,sellerId,r.refund_id,target,automatic]);
          await this.entry(db,sellerId,`recovery:${id}:1`,'recovery_recorded',automatic,{suborderId:s.id,recovery:target});recovery=(await rows(db,'SELECT * FROM earnings_recoveries WHERE id=?',[id]))[0];}
        else if(recovery&&(Number(recovery.target_minor)!==target||Number(recovery.automatic_minor)!==automatic)){
          await db.execute('UPDATE earnings_recoveries SET target_minor=?,automatic_minor=?,approved_minor=LEAST(approved_minor,?),version=version+1 WHERE id=?',[target,automatic,target,recovery.id]);
          await this.entry(db,sellerId,`recovery:${recovery.id}:${Number(recovery.version)+1}`,'recovery_adjusted',automatic-Number(recovery.automatic_minor),{suborderId:s.id,recovery:target-Number(recovery.target_minor)});
        }
        if(recovery)await this.releaseOffsets(db,recovery.id,sellerId,target);
      }
      const offsetRows=await rows(db,'SELECT amount_minor,released_minor FROM earnings_offsets WHERE suborder_id=?',[s.id]);
      const offset=offsetRows.reduce((n,o)=>n+Number(o.amount_minor)-Number(o.released_minor),0);
      const blocked=(await rows(db,"SELECT id FROM return_requests WHERE suborder_id=? AND status NOT IN ('rejected','succeeded') LIMIT 1",[s.id])).length>0;
      const eligible=Number(s.hold_elapsed)===1&&['delivered','collected'].includes(s.fulfilment_status)&&!blocked;
      if(eligible)await this.entry(db,sellerId,`release:${s.id}`,'hold_released',0,{suborderId:s.id});
      const remaining=Math.max(0,net-refunded-paid-reserved-offset);
      result.push({id:s.id,orderId:s.order_id,gross:snapshot.itemsSubtotalMinor,commission:snapshot.commissionMinor,delivery:snapshot.deliveryFeeMinor,net,refunded,paid,reserved,offset,eligible,available:eligible?remaining:0,held:eligible?0:remaining});
    }
    for(const s of result){
      s.offset=Number((await rows(db,'SELECT COALESCE(SUM(amount_minor-released_minor),0) AS n FROM earnings_offsets WHERE suborder_id=?',[s.id]))[0]!.n);
      const remaining=Math.max(0,s.net-s.refunded-s.paid-s.reserved-s.offset);s.available=s.eligible?remaining:0;s.held=s.eligible?0:remaining;
    }
    const recoveries=await rows(db,`SELECT r.* FROM earnings_recoveries r JOIN refund_ledger l ON l.refund_id=r.refund_id
      JOIN payments p ON p.id=l.payment_id WHERE r.seller_id=? AND p.provider=? ORDER BY r.created_at,r.id FOR UPDATE`,[sellerId,provider.mode]);
    for(const r of recoveries){
      const applied=Number((await rows(db,'SELECT COALESCE(SUM(amount_minor-released_minor),0) AS n FROM earnings_offsets WHERE recovery_id=?',[r.id]))[0]!.n);
      let due=Math.max(0,Math.min(Number(r.target_minor),Number(r.approved_minor))-applied);
      for(const s of result){if(due<=0)break;const amount=Math.min(due,s.available);if(!amount)continue;
        const id=randomUUID();await db.execute('INSERT INTO earnings_offsets(id,recovery_id,suborder_id,amount_minor) VALUES (?,?,?,?)',[id,r.id,s.id,amount]);
        await this.entry(db,sellerId,`offset:${id}`,'recovery_offset',-amount,{suborderId:s.id});s.offset+=amount;s.available-=amount;due-=amount;
      }
    }
    return result;
  }
  async earnings(p:Principal,sellerId?:string,after=''){
    return this.repository.transaction(async db=>{
      const id=sellerId?(await this.staff(db,p),sellerId):await this.repository.requireApproved(db,p);await this.seller(db,id);
      const positions=await this.positions(db,id);
      const recoveries=await rows(db,`SELECT r.*,COALESCE((SELECT SUM(o.amount_minor-o.released_minor) FROM earnings_offsets o WHERE o.recovery_id=r.id),0) AS applied
        FROM earnings_recoveries r JOIN refund_ledger l ON l.refund_id=r.refund_id JOIN payments p ON p.id=l.payment_id
        WHERE r.seller_id=? AND p.provider=? ORDER BY r.created_at,r.id`,[id,this.provider!.mode]);
      const entries=await rows(db,`SELECT id,suborder_id AS suborderId,payout_id AS payoutId,source_key AS source,kind,
        CAST(seller_delta_minor AS CHAR) AS sellerDeltaMinor,CAST(gross_minor AS CHAR) AS grossMinor,CAST(commission_minor AS CHAR) AS commissionMinor,
        CAST(delivery_minor AS CHAR) AS deliveryMinor,CAST(recovery_delta_minor AS CHAR) AS recoveryDeltaMinor FROM earnings_entries WHERE seller_id=? AND provider=? AND id>? ORDER BY id LIMIT 51`,[id,this.provider!.mode,after]);
      const ledgerBalanceMinor=String((await rows(db,'SELECT CAST(COALESCE(SUM(seller_delta_minor),0) AS CHAR) AS n FROM earnings_entries WHERE seller_id=? AND provider=?',[id,this.provider!.mode]))[0]!.n);
      return {sellerId:id,provider:this.provider!.mode,currency:'NGN',heldMinor:sum(positions.map(s=>s.held)),availableMinor:sum(positions.map(s=>s.available)),reservedMinor:sum(positions.map(s=>s.reserved)),
        paidMinor:sum(positions.map(s=>s.paid)),grossMinor:sum(positions.map(s=>s.gross)),commissionMinor:sum(positions.map(s=>s.commission)),deliveryMinor:sum(positions.map(s=>s.delivery)),
        refundedNetMinor:sum(positions.map(s=>s.refunded)),sellerFeesMinor:'0',outstandingRecoveryMinor:sum(recoveries.map(r=>Math.max(0,Number(r.target_minor)-Number(r.applied)))),
        recoveries:recoveries.map(r=>({id:r.id,refundId:r.refund_id,targetMinor:Number(r.target_minor),approvedMinor:Number(r.approved_minor),appliedMinor:Number(r.applied),version:Number(r.version)})),
        ledgerBalanceMinor,portions:positions,entries:entries.slice(0,50),nextCursor:entries.length>50?String(entries[49]!.id):null};
    });
  }
  async approveRecovery(p:Principal,id:string,input:z.infer<typeof recoveryDecisionSchema>){
    return this.repository.transaction(async db=>{
      await this.staff(db,p,['finance']);const r=(await rows(db,'SELECT * FROM earnings_recoveries WHERE id=? FOR UPDATE',[id]))[0];if(!r)throw new AuthError(404,'NOT_FOUND');
      await this.positions(db,r.seller_id);const current=(await rows(db,'SELECT * FROM earnings_recoveries WHERE id=? FOR UPDATE',[id]))[0]!;
      if(Number(current.version)!==input.expectedVersion)throw new AuthError(409,'STALE_RECOVERY_VERSION');
      const applied=Number((await rows(db,'SELECT COALESCE(SUM(amount_minor-released_minor),0) AS n FROM earnings_offsets WHERE recovery_id=?',[id]))[0]!.n);
      const amount=input.decision==='approved'?input.amountMinor:0;
      if(amount>Number(current.target_minor)||amount<applied)throw new AuthError(409,'RECOVERY_LIMIT_EXCEEDED');
      await db.execute('UPDATE earnings_recoveries SET approved_minor=?,approved_by=?,external_rejected=?,version=version+1 WHERE id=?',[amount,p.id,input.decision==='rejected',id]);
      await this.event(db,r.seller_id,'recovery_'+input.decision,p.id,{recoveryId:id},{amountMinor:amount});
      await this.positions(db,r.seller_id);return {id,approvedMinor:amount};
    });
  }
  private async ensureAllocations(db:Connection,p:Payout){
    const positions=await this.positions(db,p.seller_id,p.id),allocations=await rows(db,'SELECT * FROM payout_allocations WHERE payout_id=?',[p.id]);
    return allocations.every(a=>{const s=positions.find(s=>s.id===a.suborder_id);return s?.eligible&&s.available>=Number(a.amount_minor);});
  }
  async createPayout(p:Principal,input:z.infer<typeof payoutSchema>,key:string){
    const provider=this.configured();
    return this.repository.transaction(async db=>{
      await this.staff(db,p,['administrator']);const hash=digest(JSON.stringify(input));
      const prior=(await rows(db,'SELECT * FROM payouts WHERE requested_by=? AND operation_key=?',[p.id,key]))[0] as Payout|undefined;
      if(prior){if((prior as Payout&{request_hash:string}).request_hash!==hash)throw new AuthError(409,'IDEMPOTENCY_CONFLICT');return this.view(prior);}
      const seller=await this.seller(db,input.sellerId);if(seller.status!=='approved')throw new AuthError(409,'SELLER_NOT_APPROVED');
      const bank=(await rows(db,"SELECT * FROM seller_banks WHERE seller_id=? AND is_current=TRUE AND status='approved' AND provider=?",[input.sellerId,provider.mode]))[0];
      if(!bank)throw new AuthError(409,'BANK_NOT_APPROVED');
      let positions=await this.positions(db,input.sellerId);
      if(input.suborderIds){if(input.suborderIds.some(id=>!positions.some(s=>s.id===id)))throw new AuthError(404,'NOT_FOUND');positions=positions.filter(s=>input.suborderIds!.includes(s.id));}
      if(BigInt(sum(positions.map(s=>s.available)))<BigInt(input.amountMinor))throw new AuthError(409,'INSUFFICIENT_AVAILABLE_EARNINGS');
      const id=randomUUID(),reference=`lhp_${randomUUID()}`;
      await db.execute(`INSERT INTO payouts(id,seller_id,bank_id,provider,reference,operation_key,request_hash,amount_minor,requested_by,next_check_at,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))`,[id,input.sellerId,bank.id,provider.mode,reference,key,hash,input.amountMinor,p.id]);
      let remaining=input.amountMinor;for(const s of positions){const amount=Math.min(remaining,s.available);if(amount){await db.execute('INSERT INTO payout_allocations(payout_id,suborder_id,amount_minor) VALUES (?,?,?)',[id,s.id,amount]);remaining-=amount;}if(!remaining)break;}
      await this.event(db,input.sellerId,'payout_requested',p.id,{payoutId:id},{amountMinor:input.amountMinor});
      return this.view((await rows(db,'SELECT * FROM payouts WHERE id=?',[id]))[0] as Payout);
    });
  }
  async decision(p:Principal,id:string,input:z.infer<typeof payoutDecisionSchema>){
    return this.repository.transaction(async db=>{
      await this.staff(db,p,['finance']);const row=(await rows(db,'SELECT * FROM payouts WHERE id=? FOR UPDATE',[id]))[0] as Payout|undefined;if(!row)throw new AuthError(404,'NOT_FOUND');
      if(row.requested_by===p.id)throw new AuthError(403,'SELF_APPROVAL_FORBIDDEN');
      if(Number(row.version)!==input.expectedVersion)throw new AuthError(409,'STALE_PAYOUT_VERSION');
      if(row.submitted||!['requested','approved','review'].includes(row.status))throw new AuthError(409,'INVALID_PAYOUT_TRANSITION');
      if(input.decision==='approved'){
        const bank=(await rows(db,"SELECT id FROM seller_banks WHERE id=? AND status='approved' AND is_current=TRUE",[row.bank_id]))[0];
        if(!bank||!await this.ensureAllocations(db,row))throw new AuthError(409,'PAYOUT_NO_LONGER_ELIGIBLE');
      }
      await db.execute('UPDATE payouts SET status=?,approved_by=?,restored=?,version=version+1,next_check_at=UTC_TIMESTAMP(6) WHERE id=?',
        [input.decision,p.id,input.decision==='rejected',id]);
      await this.event(db,row.seller_id,'payout_'+input.decision,p.id,{payoutId:id},{});
      return this.view((await rows(db,'SELECT * FROM payouts WHERE id=?',[id]))[0] as Payout);
    });
  }
  async payout(p:Principal,id:string,seller=false){
    return this.repository.transaction(async db=>{
      const sellerId=seller?await this.repository.requireApproved(db,p):undefined;if(!seller)await this.staff(db,p);
      const row=(await rows(db,'SELECT * FROM payouts WHERE id=?',[id]))[0] as Payout|undefined;
      if(!row||(sellerId&&row.seller_id!==sellerId))throw new AuthError(404,'NOT_FOUND');
      const events=await rows(db,'SELECT event_code AS event,details FROM payout_events WHERE payout_id=? ORDER BY created_at,id LIMIT 100',[id]);
      return {...this.view(row),events:events.map(e=>({event:e.event,details:JSON.parse(e.details) as unknown}))};
    });
  }
  async list(p:Principal,seller=false,after=''){
    return this.repository.transaction(async db=>{
      const sellerId=seller?await this.repository.requireApproved(db,p):undefined;if(!seller)await this.staff(db,p);
      const found=(await rows(db,`SELECT * FROM payouts WHERE id>? ${sellerId?'AND seller_id=?':''} ORDER BY id LIMIT 51`,sellerId?[after,sellerId]:[after])) as Payout[];
      return {items:found.slice(0,50).map(r=>this.view(r)),nextCursor:found.length>50?found[49]!.id:null};
    });
  }
  async reconcileForFinance(p:Principal,id:string){
    await this.payout(p,id);await this.reconcileOne(id);return this.payout(p,id);
  }
  async reconcileOne(id=''){
    const provider=this.configured(),lease=randomUUID();
    const attempt=await this.repository.transaction(async db=>{
      const p=(await rows(db,`SELECT * FROM payouts WHERE provider=? AND (?='' OR id=?) AND next_check_at<=UTC_TIMESTAMP(6)
        AND (lease_until IS NULL OR lease_until<=UTC_TIMESTAMP(6)) AND (status IN ('approved','pending','submitting','succeeded') OR (status='review' AND submitted=TRUE))
        ORDER BY next_check_at,id LIMIT 1 FOR UPDATE`,[provider.mode,id,id]))[0] as Payout|undefined;
      if(!p)return undefined;
      const bank=(await rows(db,'SELECT * FROM seller_banks WHERE id=?',[p.bank_id]))[0]!;
      const create=!p.submitted;
      if(create){
        const seller=await this.seller(db,p.seller_id);
        if(seller.status!=='approved'||!bank.is_current||bank.status!=='approved'||!await this.ensureAllocations(db,p)){
          await db.execute("UPDATE payouts SET status='review',review_reason='ELIGIBILITY_CHANGED',version=version+1 WHERE id=?",[p.id]);
          await this.event(db,p.seller_id,'payout_review',null,{payoutId:p.id},{reason:'ELIGIBILITY_CHANGED'});return {blocked:true} as const;
        }
      }
      await db.execute(`UPDATE payouts SET status=IF(submitted=FALSE,'submitting',status),submitted=TRUE,lease_id=?,lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND),attempts=attempts+1 WHERE id=?`,[lease,p.id]);
      return {p,create,recipientCode:String(bank.recipient_code),blocked:false} as const;
    });
    if(!attempt)return false;if(attempt.blocked)return true;
    const {p,create,recipientCode}=attempt;
    try{
      const result=create?await provider.transfer({reference:p.reference,recipientCode,amountMinor:Number(p.amount_minor)}):await provider.verifyTransfer(p.reference);
      await this.apply(p,recipientCode,lease,result);
    }catch{
      await this.repository.pool.execute(`UPDATE payouts SET status=IF(settled=FALSE,'pending',status),lease_id=NULL,lease_until=NULL,next_check_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 60 SECOND)
        WHERE id=? AND lease_id=?`,[p.id,lease]);
    }
    await this.repository.transaction(async db=>{
      const overdue=(await rows(db,`SELECT id FROM payouts WHERE id=? AND submitted=TRUE AND settled=FALSE AND restored=FALSE AND lease_id IS NULL
        AND review_reason IS NULL AND created_at<=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 72 HOUR)`,[p.id]))[0];
      if(overdue){await db.execute("UPDATE payouts SET review_reason='PROVIDER_UNRESOLVED' WHERE id=?",[p.id]);await this.event(db,p.seller_id,'payout_review',null,{payoutId:p.id},{reason:'PROVIDER_UNRESOLVED'});}
    });
    return true;
  }
  private async apply(before:Payout,recipientCode:string,lease:string,v:TransferResult){
    await this.repository.transaction(async db=>{
      const p=(await rows(db,'SELECT * FROM payouts WHERE id=? FOR UPDATE',[before.id]))[0] as Payout&{lease_id:string|null};
      if(p.lease_id!==lease)return;
      const mismatch=v.reference!==p.reference||v.recipientCode!==recipientCode||v.amountMinor!==Number(p.amount_minor)||v.currency!=='NGN'||v.domain!==(p.provider==='paystack_live'?'live':'test')||
        (p.transfer_code&&p.transfer_code!==v.transferCode);
      const reused=(await rows(db,'SELECT id FROM payouts WHERE transfer_code=? AND id<>?',[v.transferCode,p.id]))[0];
      let status='pending',reason:string|null=null;
      if(mismatch||reused){status='review';reason='PROVIDER_DETAILS_MISMATCH';}
      else if(v.status==='success')status='succeeded';
      else if(['failed','rejected','abandoned','blocked','reversed'].includes(v.status))status=v.status;
      else if(!['pending','otp','received'].includes(v.status)){status='review';reason='PROVIDER_STATUS_REVIEW';}
      if(p.settled&&!p.restored&&status!=='succeeded'&&status!=='reversed'){status='review';reason='SETTLED_STATUS_CONFLICT';}
      if(status==='succeeded'&&!p.settled){await this.entry(db,p.seller_id,`payout:${p.id}`,'payout_paid',-Number(p.amount_minor),{payoutId:p.id});p.settled=1;}
      const restore=['failed','rejected','abandoned','blocked','reversed'].includes(status);
      if(restore&&!p.restored){if(p.settled)await this.entry(db,p.seller_id,`payout-return:${p.id}`,'payout_restored',Number(p.amount_minor),{payoutId:p.id});p.restored=1;}
      if(status!==p.status)await this.event(db,p.seller_id,'payout_'+status,null,{payoutId:p.id},{reason});
      await db.execute(`UPDATE payouts SET status=?,settled=?,restored=?,transfer_code=COALESCE(transfer_code,?),review_reason=?,lease_id=NULL,lease_until=NULL,
        version=version+1,next_check_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL ? SECOND) WHERE id=?`,
        [status,Boolean(p.settled),Boolean(p.restored),mismatch||reused?null:v.transferCode,reason,status==='succeeded'?21600:60,p.id]);
      await this.positions(db,p.seller_id);
    });
  }
}
