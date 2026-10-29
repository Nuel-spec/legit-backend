import type {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {rows} from '../auth/repository.js';
import {AuthError,type Principal} from '../auth/service.js';
import {OrderRepository} from '../orders/repository.js';
import type {reportKind,reportQuery} from './validation.js';
type Kind=Exclude<z.infer<typeof reportKind>,'balances'>;
export const reportColumns:Record<z.infer<typeof reportKind>,string[]>={
  sales:['id','orderId','capturedMinor','grossItemsMinor','paidUnits','occurredAt'],
  refunds:['id','requestId','refundedMinor','deliveryMinor','commissionReversedMinor','sellerNetReversedMinor','occurredAt'],
  commissions:['id','orderId','sellerId','commissionMinor','grossItemsMinor','occurredAt'],
  earnings:['id','sellerId','suborderId','payoutId','kind','source','sellerDeltaMinor','grossMinor','commissionMinor','deliveryMinor','recoveryDeltaMinor','occurredAt'],
  payouts:['id','payoutId','sellerId','reference','kind','transferredMinor','occurredAt'],
  recoveries:['id','sellerId','kind','source','targetDeltaMinor','sellerDeltaMinor','occurredAt'],
  balances:['id','sellerId','netMinor','refundedNetMinor','paidMinor','reservedMinor','offsetMinor','availableMinor','heldMinor']
};
// Fixed projections and identifiers; all client values remain bound parameters.
const sources:Record<Kind,{select:string;from:string;date:string;id:string;mode:string;money:string[]}>={
  sales:{select:`l.id,l.order_id AS orderId,CAST(l.amount_minor AS CHAR) AS capturedMinor,
    CAST((SELECT COALESCE(SUM(ol.line_total_minor),0) FROM order_lines ol WHERE ol.order_id=l.order_id) AS CHAR) AS grossItemsMinor,
    CAST((SELECT COALESCE(SUM(ol.quantity),0) FROM order_lines ol WHERE ol.order_id=l.order_id) AS CHAR) AS paidUnits,
    DATE_FORMAT(l.created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS occurredAt`,from:'payment_ledger l JOIN payments p ON p.id=l.payment_id',date:'l.created_at',id:'l.id',mode:'p.provider',money:['capturedMinor','grossItemsMinor','paidUnits']},
  refunds:{select:`l.refund_id AS id,l.request_id AS requestId,CAST(l.amount_minor AS CHAR) AS refundedMinor,
    CAST(l.delivery_minor AS CHAR) AS deliveryMinor,CAST(l.commission_minor AS CHAR) AS commissionReversedMinor,
    CAST(l.seller_net_minor AS CHAR) AS sellerNetReversedMinor,DATE_FORMAT(l.created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS occurredAt`,from:'refund_ledger l JOIN payments p ON p.id=l.payment_id',date:'l.created_at',id:'l.refund_id',mode:'p.provider',money:['refundedMinor','deliveryMinor','commissionReversedMinor','sellerNetReversedMinor']},
  commissions:{select:`s.id,s.order_id AS orderId,s.seller_id AS sellerId,
    CAST(JSON_UNQUOTE(JSON_EXTRACT(s.snapshot,'$.commissionMinor')) AS CHAR) AS commissionMinor,
    CAST(JSON_UNQUOTE(JSON_EXTRACT(s.snapshot,'$.itemsSubtotalMinor')) AS CHAR) AS grossItemsMinor,
    DATE_FORMAT(l.created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS occurredAt`,from:'order_suborders s JOIN payment_ledger l ON l.order_id=s.order_id JOIN payments p ON p.id=l.payment_id',date:'l.created_at',id:'s.id',mode:'p.provider',money:['commissionMinor','grossItemsMinor']},
  earnings:{select:`e.id,e.seller_id AS sellerId,e.suborder_id AS suborderId,e.payout_id AS payoutId,e.kind,e.source_key AS source,
    CAST(e.seller_delta_minor AS CHAR) AS sellerDeltaMinor,CAST(e.gross_minor AS CHAR) AS grossMinor,
    CAST(e.commission_minor AS CHAR) AS commissionMinor,CAST(e.delivery_minor AS CHAR) AS deliveryMinor,
    CAST(e.recovery_delta_minor AS CHAR) AS recoveryDeltaMinor,DATE_FORMAT(e.created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS occurredAt`,from:'earnings_entries e',date:'e.created_at',id:'e.id',mode:'e.provider',money:['sellerDeltaMinor','grossMinor','commissionMinor','deliveryMinor','recoveryDeltaMinor']},
  payouts:{select:`e.id,e.payout_id AS payoutId,e.seller_id AS sellerId,p.reference,e.kind,
    CAST(-e.seller_delta_minor AS CHAR) AS transferredMinor,DATE_FORMAT(e.created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS occurredAt`,from:"earnings_entries e JOIN payouts p ON p.id=e.payout_id",date:'e.created_at',id:'e.id',mode:'e.provider',money:['transferredMinor']},
  recoveries:{select:`e.id,e.seller_id AS sellerId,e.kind,e.source_key AS source,
    CAST(e.recovery_delta_minor AS CHAR) AS targetDeltaMinor,CAST(e.seller_delta_minor AS CHAR) AS sellerDeltaMinor,
    DATE_FORMAT(e.created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS occurredAt`,from:'earnings_entries e',date:'e.created_at',id:'e.id',mode:'e.provider',money:['targetDeltaMinor','sellerDeltaMinor']}
};
export class ReportingService {
  constructor(readonly repository:OrderRepository){}
  async report(p:Principal,kind:z.infer<typeof reportKind>,q:z.infer<typeof reportQuery>){
    return this.repository.transaction(async db=>{
      await this.repository.authorize(db,p,['administrator','finance']);
      await db.execute('INSERT INTO report_access(id,actor_id,report_kind,provider,range_from,range_to,output_format) VALUES (?,?,?,?,?,?,?)',
        [randomUUID(),p.id,kind,q.provider,q.from.slice(0,19).replace('T',' '),q.to.slice(0,19).replace('T',' '),q.format]);
      if(kind==='balances'){
        if(q.after)throw new AuthError(400,'INVALID_INPUT');
        const portions=await rows(db,`SELECT s.id,s.seller_id AS sellerId,s.snapshot,
          f.completed_at IS NOT NULL AND f.completed_at<DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 7 DAY)
          AND f.status IN ('delivered','collected') AND NOT EXISTS(SELECT 1 FROM return_requests r WHERE r.suborder_id=s.id AND r.status NOT IN ('rejected','succeeded')) AS eligible,
          (SELECT COALESCE(SUM(l.seller_net_minor),0) FROM refund_ledger l JOIN return_requests r ON r.id=l.request_id WHERE r.suborder_id=s.id) AS refunded,
          (SELECT COALESCE(SUM(a.amount_minor),0) FROM payout_allocations a JOIN payouts p ON p.id=a.payout_id WHERE a.suborder_id=s.id AND p.settled=TRUE AND p.restored=FALSE) AS paid,
          (SELECT COALESCE(SUM(a.amount_minor),0) FROM payout_allocations a JOIN payouts p ON p.id=a.payout_id WHERE a.suborder_id=s.id AND p.settled=FALSE AND p.restored=FALSE) AS reserved,
          (SELECT COALESCE(SUM(o.amount_minor-o.released_minor),0) FROM earnings_offsets o WHERE o.suborder_id=s.id) AS offsets
          FROM order_suborders s JOIN orders o ON o.id=s.order_id JOIN payments p ON p.order_id=o.id
          JOIN payment_ledger cap ON cap.payment_id=p.id LEFT JOIN fulfilment_portions f ON f.suborder_id=s.id
          WHERE s.seller_id IS NOT NULL AND o.status='paid' AND p.status='paid' AND p.provider=? ORDER BY s.id LIMIT 5001`,[q.provider]);
        if(portions.length>5000)throw new AuthError(422,'REPORT_TOO_LARGE');
        const items=portions.map(r=>{
          const snap=JSON.parse(r.snapshot) as {itemsSubtotalMinor:number;commissionMinor:number};
          const net=BigInt(snap.itemsSubtotalMinor)-BigInt(snap.commissionMinor),remaining=net-BigInt(r.refunded)-BigInt(r.paid)-BigInt(r.reserved)-BigInt(r.offsets);
          const positive=remaining>0n?remaining:0n;
          return {id:String(r.id),sellerId:String(r.sellerId),netMinor:String(net),refundedNetMinor:String(r.refunded),paidMinor:String(r.paid),reservedMinor:String(r.reserved),offsetMinor:String(r.offsets),
            availableMinor:Number(r.eligible)===1?String(positive):'0',heldMinor:Number(r.eligible)===1?'0':String(positive)};
        });
        const totals:Record<string,string>={rowCount:String(items.length)};
        for(const field of ['netMinor','refundedNetMinor','paidMinor','reservedMinor','offsetMinor','availableMinor','heldMinor'])totals[field]=items.reduce((n,r)=>n+BigInt(r[field as keyof typeof r]),0n).toString();
        return {kind,provider:q.provider,currency:'NGN',from:q.from,to:q.to,timezone:'UTC',basis:'current_source_positions_not_period_flows',observedAt:new Date().toISOString(),totals,items,nextCursor:null};
      }
      const s=sources[kind];
      const filter=kind==='payouts'?" AND e.kind IN ('payout_paid','payout_restored')":kind==='recoveries'?" AND e.kind IN ('recovery_recorded','recovery_adjusted','recovery_offset','recovery_released')":'';
      const predicate=`${s.mode}=? AND ${s.date}>=? AND ${s.date}<?${filter}`;
      const values=[q.provider,q.from.slice(0,19).replace('T',' '),q.to.slice(0,19).replace('T',' ')];
      const totalsSelect=s.money.map(c=>`CAST(COALESCE(SUM(t.${c}),0) AS CHAR) AS ${c}`).join(',');
      const totals=(await rows(db,`SELECT COUNT(*) AS rowCount,${totalsSelect} FROM (SELECT ${s.select} FROM ${s.from} WHERE ${predicate}) t`,values))[0]!;
      // JSON is cursor-paged; CSV is a complete bounded export and refuses overflow.
      if(q.format==='csv'&&Number(totals.rowCount)>5000)throw new AuthError(422,'EXPORT_TOO_LARGE');
      if(q.format==='csv'&&q.after)throw new AuthError(400,'INVALID_INPUT');
      const limit=q.format==='csv'?5000:50;
      const items=await rows(db,`SELECT ${s.select} FROM ${s.from} WHERE ${predicate} AND ${s.id}>? ORDER BY ${s.id} LIMIT ?`,[...values,q.after??'',limit+1]);
      return {kind,provider:q.provider,currency:'NGN',from:q.from,to:q.to,timezone:'UTC',basis:'persisted_source_events',
        totals,items:items.slice(0,limit),nextCursor:items.length>limit?items[limit-1]!.id:null};
    });
  }
}
