import { randomUUID, timingSafeEqual } from 'node:crypto';
import { rows, type Connection } from '../auth/repository.js';
import { AuthError, type Principal } from '../auth/service.js';
import { digest } from '../auth/crypto.js';
import { BasketRepository, type BasketActor } from '../baskets/repository.js';
import { operationHash } from '../baskets/service.js';
import type { QuoteSnapshot } from '../baskets/checkout-service.js';
import { commissionMinor, orderPolicy, trackingToken } from './policy.js';
import type { CreateOrderInput, TransitionInput } from './validation.js';

export type OrderActor = {principal:Principal;orderToken?:never}|{principal?:never;orderToken:string};
export type OrderRow = {id:string;user_id:string|null;guest_token_hash:string|null;status:string;version:number;snapshot:string};

export class OrderService {
  constructor(readonly repository:BasketRepository) {}

  async create(actor:BasketActor,input:CreateOrderInput,key:string) {
    if(input.paymentMethod==='cod') throw new AuthError(400,'COD_DISABLED');
    return this.repository.transaction(async db=>{
      const basket=await this.repository.owned(db,actor,input.basketId);
      const hash=operationHash(actor,'order.create',input);
      const replay=await this.repository.replay(db,basket.id,key,hash);
      if(replay) return this.creationResponse(actor,replay);
      const quote=(await rows(db,'SELECT snapshot,basket_id FROM checkout_quotes WHERE id=? LOCK IN SHARE MODE',[input.quoteId]))[0];
      if(!quote || quote.basket_id!==basket.id) throw new AuthError(404,'NOT_FOUND');
      if((await rows(db,'SELECT id FROM orders WHERE quote_id=? LOCK IN SHARE MODE',[input.quoteId])).length) throw new AuthError(409,'QUOTE_ALREADY_ORDERED');
      const snapshot=JSON.parse(quote.snapshot) as QuoteSnapshot;
      if(Number(basket.version)!==snapshot.basketVersion) throw new AuthError(409,'QUOTE_STALE');
      const products=await this.repository.products(db,snapshot.items.map(p=>p.productId),true);
      for(const line of snapshot.items){
        const p=products.get(line.productId);
        if(!p?.visible || Number(p.stock)<line.quantity || Number(p.version)!==line.productVersion || Number(p.priceMinor)!==line.unitPriceMinor)
          throw new AuthError(409,'QUOTE_STALE');
        if(Number(p.version)>=4294967294) throw new AuthError(409,'VERSION_EXHAUSTED');
      }
      const option=(await rows(db,'SELECT active,version FROM delivery_options WHERE id=? LOCK IN SHARE MODE',[snapshot.fulfilment.optionId]))[0];
      const settings=(await rows(db,'SELECT version FROM checkout_settings WHERE id=1 LOCK IN SHARE MODE'))[0];
      if(!option?.active || Number(option.version)!==snapshot.optionVersion || Number(settings?.version)!==snapshot.settingsVersion) throw new AuthError(409,'QUOTE_STALE');
      // Check database time after all eligibility and stock lock waits.
      if(Number((await rows(db,'SELECT expires_at<=UTC_TIMESTAMP(6) AS expired FROM checkout_quotes WHERE id=? LOCK IN SHARE MODE',[input.quoteId]))[0]?.expired))
        throw new AuthError(409,'QUOTE_EXPIRED');
      const clock=(await rows(db,`SELECT DATE_FORMAT(UTC_TIMESTAMP(6),'%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt,
        DATE_FORMAT(DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 15 MINUTE),'%Y-%m-%dT%H:%i:%s.%fZ') AS expiresAt`))[0]!;
      const id=randomUUID();
      const config=(await rows(db,'SELECT version,seller_bps FROM commission_versions ORDER BY version DESC LIMIT 1 LOCK IN SHARE MODE'))[0]!;
      const policy={...orderPolicy,version:`commission-${config.version}`,commissionVersion:Number(config.version),sellerCommissionBps:Number(config.seller_bps)};
      const suborders=snapshot.allocations.map(a=>{
        const rate=a.sellerId===null?policy.companyCommissionBps:policy.sellerCommissionBps;
        return {id:randomUUID(),...a,commissionBps:rate,commissionMinor:commissionMinor(a.itemsSubtotalMinor,rate),
          items:snapshot.items.filter(p=>p.sellerId===a.sellerId)};
      });
      const receipt={id,quoteId:input.quoteId,basketId:basket.id,currency:'NGN',paymentMethod:'online',
        itemsSubtotalMinor:snapshot.itemsSubtotalMinor,deliveryFeeMinor:snapshot.deliveryFeeMinor,totalMinor:snapshot.totalMinor,
        fulfilment:snapshot.fulfilment,allocationPolicy:snapshot.allocationPolicy,policy,suborders,
        quoteSnapshot:snapshot,createdAt:String(clock.createdAt),expiresAt:String(clock.expiresAt),status:'pending_payment',version:1};
      await db.execute(`INSERT INTO orders(id,basket_id,quote_id,user_id,guest_token_hash,snapshot,expires_at)
        VALUES (?,?,?,?,?,?,STR_TO_DATE(?,'%Y-%m-%dT%H:%i:%s.%fZ'))`,
        [id,basket.id,input.quoteId,basket.user_id,actor.guestToken?digest(trackingToken(actor.guestToken,id)):null,JSON.stringify(receipt),receipt.expiresAt]);
      for(const portion of suborders){
        await db.execute('INSERT INTO order_suborders(id,order_id,seller_id,portion_key,snapshot) VALUES (?,?,?,?,?)',
          [portion.id,id,portion.sellerId,portion.sellerId??'company',JSON.stringify(portion)]);
        for(const line of portion.items) await db.execute('INSERT INTO order_lines(order_id,suborder_id,product_id,quantity,unit_price_minor,line_total_minor) VALUES (?,?,?,?,?,?)',
          [id,portion.id,line.productId,line.quantity,line.unitPriceMinor,line.lineTotalMinor]);
      }
      for(const line of [...snapshot.items].sort((a,b)=>a.productId.localeCompare(b.productId))){
        await db.execute('UPDATE products SET stock=stock-?,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?',[line.quantity,line.productId]);
        await db.execute('INSERT INTO inventory_reservations(order_id,product_id,quantity) VALUES (?,?,?)',[id,line.productId,line.quantity]);
      }
      await this.event(db,id,'reserved',actor.principal?.id??null,1);
      await db.execute('DELETE FROM basket_items WHERE basket_id=?',[basket.id]);
      await this.repository.bump(db,basket);
      await this.repository.remember(db,basket.id,key,hash,receipt);
      return this.creationResponse(actor,receipt);
    });
  }

  private creationResponse(actor:BasketActor,receipt:Record<string,unknown>){
    return actor.guestToken?{...receipt,orderToken:trackingToken(actor.guestToken,String(receipt.id))}:receipt;
  }

  async owned(db:Connection,actor:OrderActor,id:string,admin=false):Promise<OrderRow>{
    if(actor.principal) await this.repository.authorize(db,actor.principal,admin?['administrator']:['customer']);
    else if(admin) throw new AuthError(401,'UNAUTHENTICATED');
    const row=(await rows(db,'SELECT id,user_id,guest_token_hash,status,version,snapshot FROM orders WHERE id=? FOR UPDATE',[id]))[0];
    const allowed=row && (admin || (actor.principal?row.user_id===actor.principal.id:
      row.user_id===null && typeof row.guest_token_hash==='string' && timingSafeEqual(Buffer.from(row.guest_token_hash,'hex'),Buffer.from(digest(actor.orderToken),'hex'))));
    if(!allowed) throw new AuthError(404,'NOT_FOUND');
    return row as OrderRow;
  }

  private detail(row:OrderRow){return {...JSON.parse(row.snapshot) as Record<string,unknown>,status:row.status,version:Number(row.version)};}

  async inspect(actor:OrderActor,id:string,admin=false){
    return this.repository.transaction(async db=>{
      const row=await this.owned(db,actor,id,admin);
      await this.expireLocked(db,row);
      return this.detail(row);
    });
  }

  async transition(actor:OrderActor,id:string,input:TransitionInput,admin=false){
    return this.repository.transaction(async db=>{
      const row=await this.owned(db,actor,id,admin);
      if(!admin && (input.status!=='cancelled'||input.reasonCode!=='customer_request')) throw new AuthError(403,'FORBIDDEN');
      // Return committed expiry instead of rolling the release back with a subsequent error.
      if(await this.expireLocked(db,row)) return this.detail(row);
      if(Number(row.version)!==input.expectedVersion) throw new AuthError(409,'STALE_ORDER_VERSION');
      if(row.status!=='pending_payment') throw new AuthError(409,'INVALID_ORDER_TRANSITION');
      await this.release(db,row,input.status,actor.principal?.id??null,input.reasonCode);
      return this.detail(row);
    });
  }

  private async event(db:Connection,id:string,code:string,actorId:string|null,version:number){
    await db.execute('INSERT INTO order_events(id,order_id,event_code,actor_id,order_version) VALUES (?,?,?,?,?)',[randomUUID(),id,code,actorId,version]);
  }

  async expireLocked(db:Connection,row:OrderRow){
    if(row.status!=='pending_payment')return false;
    const due=(await rows(db,'SELECT expires_at<=UTC_TIMESTAMP(6) AS due FROM orders WHERE id=?',[row.id]))[0];
    if(!Number(due?.due))return false;
    await this.release(db,row,'expired',null);return true;
  }

  private async release(db:Connection,row:OrderRow,status:string,actorId:string|null,reason?:string){
    const reservations=await rows(db,'SELECT product_id,quantity FROM inventory_reservations WHERE order_id=? AND state=\'active\' ORDER BY product_id',[row.id]);
    // All lifecycle paths lock the order first, then products in UUID order. The order guards one release.
    for(const r of reservations){
      await rows(db,'SELECT id FROM products WHERE id=? FOR UPDATE',[r.product_id]);
      await db.execute('UPDATE products SET stock=stock+?,version=LEAST(version+1,4294967295),updated_at=UTC_TIMESTAMP(6) WHERE id=?',[r.quantity,r.product_id]);
    }
    await db.execute("UPDATE inventory_reservations SET state='released',released_at=UTC_TIMESTAMP(6) WHERE order_id=? AND state='active'",[row.id]);
    await db.execute('UPDATE orders SET status=?,version=version+1 WHERE id=?',[status,row.id]);
    row.status=status;row.version=Number(row.version)+1;
    await this.event(db,row.id,reason?`${status}_${reason}`:status,actorId,row.version);
  }

  async expireOne(){
    return this.repository.transaction(async db=>{
      const row=(await rows(db,`SELECT id,user_id,guest_token_hash,status,version,snapshot FROM orders
        WHERE status='pending_payment' AND expires_at<=UTC_TIMESTAMP(6) ORDER BY expires_at,id LIMIT 1 FOR UPDATE`))[0] as OrderRow|undefined;
      if(!row)return false;
      return this.expireLocked(db,row);
    });
  }
}
