import {randomUUID} from 'node:crypto';
import type {z} from 'zod';
import {rows,type Connection} from '../auth/repository.js';
import {AuthError,type Principal} from '../auth/service.js';
import {OrderRepository} from '../orders/repository.js';
import {joins,visible} from '../catalogue/repository.js';
import type {reviewCreate,reviewEdit,moderation,bannerContent,pageSchema} from './validation.js';
export class MerchandisingService {
  constructor(readonly repository:OrderRepository){}
  private async audit(db:Connection,p:Principal,id:string,kind:'review'|'banner',action:string,version:number,reason:string|null=null){
    await db.execute(`INSERT INTO merchandising_audit(id,actor_id,review_id,banner_id,action_code,reason_code,resource_version) VALUES (?,?,?,?,?,?,?)`,
      [randomUUID(),p.id,kind==='review'?id:null,kind==='banner'?id:null,action,reason,version]);
  }
  private async eligible(db:Connection,p:Principal,orderId:string,productId:string){
    const purchase=(await rows(db,`SELECT l.quantity,l.suborder_id FROM order_lines l JOIN orders o ON o.id=l.order_id
      JOIN payments pay ON pay.order_id=o.id JOIN payment_ledger cap ON cap.payment_id=pay.id
      JOIN fulfilment_portions f ON f.suborder_id=l.suborder_id
      WHERE o.id=? AND o.user_id=? AND l.product_id=? AND o.status='paid' AND pay.status='paid'
      AND f.status IN ('delivered','collected') AND f.completed_at IS NOT NULL FOR UPDATE`,[orderId,p.id,productId]))[0];
    if(!purchase)throw new AuthError(403,'REVIEW_NOT_ELIGIBLE');
    const refunded=(await rows(db,`SELECT COALESCE(SUM(l.quantity),0) AS n FROM return_lines l JOIN return_requests r ON r.id=l.request_id
      JOIN refund_ledger f ON f.request_id=r.id WHERE r.order_id=? AND l.product_id=?`,[orderId,productId]))[0]!;
    if(Number(refunded.n)>=Number(purchase.quantity))throw new AuthError(403,'REVIEW_NOT_ELIGIBLE');
  }
  async create(p:Principal,input:z.infer<typeof reviewCreate>){
    return this.repository.transaction(async db=>{
      await this.repository.authorize(db,p,['customer']);await this.eligible(db,p,input.orderId,input.productId);
      if((await rows(db,'SELECT id FROM product_reviews WHERE user_id=? AND product_id=? FOR UPDATE',[p.id,input.productId])).length)throw new AuthError(409,'REVIEW_EXISTS');
      const id=randomUUID();await db.execute('INSERT INTO product_reviews(id,user_id,product_id,order_id,rating,body) VALUES (?,?,?,?,?,?)',[id,p.id,input.productId,input.orderId,input.rating,input.body]);
      await this.audit(db,p,id,'review','review_created',1);return {id,status:'pending',version:1};
    });
  }
  async edit(p:Principal,id:string,input:z.infer<typeof reviewEdit>){
    return this.repository.transaction(async db=>{
      await this.repository.authorize(db,p,['customer']);const r=(await rows(db,'SELECT * FROM product_reviews WHERE id=? AND user_id=? FOR UPDATE',[id,p.id]))[0];
      if(!r)throw new AuthError(404,'NOT_FOUND');if(Number(r.version)!==input.expectedVersion)throw new AuthError(409,'STALE_REVIEW_VERSION');
      await this.eligible(db,p,r.order_id,r.product_id);
      await db.execute("UPDATE product_reviews SET rating=?,body=?,status='pending',version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?",[input.rating,input.body,id]);
      await this.audit(db,p,id,'review','review_edited',input.expectedVersion+1);return {id,status:'pending',version:input.expectedVersion+1};
    });
  }
  async moderate(p:Principal,id:string,input:z.infer<typeof moderation>){
    return this.repository.transaction(async db=>{
      await this.repository.authorize(db,p,['administrator']);const r=(await rows(db,'SELECT version FROM product_reviews WHERE id=? FOR UPDATE',[id]))[0];
      if(!r)throw new AuthError(404,'NOT_FOUND');if(Number(r.version)!==input.expectedVersion)throw new AuthError(409,'STALE_REVIEW_VERSION');
      await db.execute('UPDATE product_reviews SET status=?,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?',[input.decision,id]);
      await this.audit(db,p,id,'review','review_'+input.decision,input.expectedVersion+1,input.reasonCode);return {id,status:input.decision,version:input.expectedVersion+1};
    });
  }
  async reviews(q:z.infer<typeof pageSchema>,productId?:string,p?:Principal){
    return this.repository.transaction(async db=>{
      if(p)await this.repository.authorize(db,p,['administrator']);
      else if(!(await rows(db,`SELECT p.id ${joins} WHERE p.id=? AND ${visible}`,[productId!])).length)throw new AuthError(404,'NOT_FOUND');
      const items=await rows(db,`SELECT id,product_id AS productId,rating,body,status,version FROM product_reviews
        WHERE id>? ${p?'':"AND product_id=? AND status='approved'"} ORDER BY id LIMIT ?`,p?[q.after??'',q.limit+1]:[q.after??'',productId!,q.limit+1]);
      return {items:items.slice(0,q.limit),nextCursor:items.length>q.limit?items[q.limit-1]!.id:null};
    });
  }
  async saveBanner(p:Principal,input:z.infer<typeof bannerContent>&{expectedVersion?:number},id?:string){
    return this.repository.transaction(async db=>{
      await this.repository.authorize(db,p,['administrator']);
      if(!(await rows(db,'SELECT id FROM product_images WHERE id=? LOCK IN SHARE MODE',[input.imageId])).length)throw new AuthError(404,'NOT_FOUND');
      const target=await rows(db,input.targetType==='product'?'SELECT id FROM products WHERE id=? LOCK IN SHARE MODE':'SELECT id FROM categories WHERE id=? LOCK IN SHARE MODE',[input.targetId]);
      if(!target.length)throw new AuthError(404,'NOT_FOUND');
      let version=1;const bannerId=id??randomUUID();
      if(id){const b=(await rows(db,'SELECT version FROM banners WHERE id=? FOR UPDATE',[id]))[0];if(!b)throw new AuthError(404,'NOT_FOUND');
        if(Number(b.version)!==input.expectedVersion)throw new AuthError(409,'STALE_BANNER_VERSION');version=input.expectedVersion!+1;}
      const values=[input.title,input.body,input.imageId,input.targetType,input.targetId,input.status,input.startsAt?input.startsAt.slice(0,19).replace('T',' '):null,input.endsAt?input.endsAt.slice(0,19).replace('T',' '):null,version,bannerId];
      if(id)await db.execute('UPDATE banners SET title=?,body=?,image_id=?,target_type=?,target_id=?,status=?,starts_at=?,ends_at=?,version=? WHERE id=?',values);
      else await db.execute('INSERT INTO banners(title,body,image_id,target_type,target_id,status,starts_at,ends_at,version,id) VALUES (?,?,?,?,?,?,?,?,?,?)',values);
      await this.audit(db,p,bannerId,'banner',id?'banner_updated':'banner_created',version);return {id:bannerId,status:input.status,version};
    });
  }
  async banners(q:z.infer<typeof pageSchema>,p?:Principal){
    return this.repository.transaction(async db=>{
      if(p)await this.repository.authorize(db,p,['administrator']);
      const items=await rows(db,`SELECT b.id,b.title,b.body,b.status,b.version,b.starts_at AS startsAt,b.ends_at AS endsAt,
        b.target_type AS targetType,b.target_id AS targetId,i.id AS imageId,i.product_id AS imageProductId
        FROM banners b JOIN product_images i ON i.id=b.image_id JOIN products p ON p.id=i.product_id
        JOIN categories c ON c.id=p.category_id LEFT JOIN sellers s ON s.id=p.seller_id
        WHERE b.id>? ${p?'':`AND b.status='published' AND (b.starts_at IS NULL OR b.starts_at<=UTC_TIMESTAMP(6)) AND (b.ends_at IS NULL OR b.ends_at>UTC_TIMESTAMP(6)) AND ${visible}
        AND ((b.target_type='product' AND EXISTS(SELECT 1 FROM products tp JOIN categories tc ON tc.id=tp.category_id LEFT JOIN sellers ts ON ts.id=tp.seller_id WHERE tp.id=b.target_id AND tp.published=TRUE AND tc.active=TRUE AND (tp.seller_id IS NULL OR ts.status='approved')))
        OR (b.target_type='category' AND EXISTS(SELECT 1 FROM categories tc WHERE tc.id=b.target_id AND tc.active=TRUE)))`}
        ORDER BY b.id LIMIT ?`,[q.after??'',q.limit+1]);
      return {items:items.slice(0,q.limit),nextCursor:items.length>q.limit?items[q.limit-1]!.id:null};
    });
  }
}
