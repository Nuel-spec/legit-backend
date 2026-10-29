import { createHash, randomUUID } from 'node:crypto';
import { rows, type Connection } from '../auth/repository.js';
import type { DatabasePool } from '../db/database.js';
import { AuthError, type Principal } from '../auth/service.js';
import { CatalogueRepository, checkVersion, serializeProduct, productProjection, joins, visible } from './repository.js';
import { MAX_STOCK, type ProductInput, type BrowseInput } from './validation.js';
import type { normalizeImage } from './images.js';

const hash = (input: unknown) => createHash('sha256').update(JSON.stringify(input)).digest('hex');
export class CatalogueService {
  constructor(readonly repository: CatalogueRepository) {}
  async categories() {
    return rows(this.repository.pool, 'SELECT id,name,slug,version FROM categories WHERE active=TRUE ORDER BY slug,id');
  }
  async saveCategory(p: Principal, input: { name: string; slug: string; active?: boolean; expectedVersion?: number }, id?: string) {
    try {
      return await this.repository.transaction(async db => {
        await this.repository.authorize(db, p, ['administrator']);
        const categoryId = id ?? randomUUID();
        let version = 1;
        if (id) {
          const existing = (await rows(db, 'SELECT version FROM categories WHERE id=? FOR UPDATE', [id]))[0];
          if (!existing) throw new AuthError(404, 'NOT_FOUND');
          checkVersion(existing.version, input.expectedVersion!); version = Number(existing.version) + 1;
          await db.execute('UPDATE categories SET name=?,slug=?,active=?,version=? WHERE id=?', [input.name, input.slug, input.active!, version, id]);
        } else await db.execute('INSERT INTO categories(id,name,slug) VALUES (?,?,?)', [categoryId, input.name, input.slug]);
        await this.repository.audit(db, p.id, id ? 'category_updated' : 'category_created', version, null, categoryId);
        return { id: categoryId, name: input.name, slug: input.slug, active: input.active ?? true, version };
      });
    } catch (e) { if ((e as { code?: string }).code === 'ER_DUP_ENTRY') throw new AuthError(409, 'CATEGORY_EXISTS'); throw e; }
  }
  async create(p: Principal, input: ProductInput, key: string, admin = false) {
    return this.repository.transaction(async db => {
      const sellerId = await this.repository.access(db, p, admin);
      const fingerprint = hash({ input, sellerId });
      const prior = (await rows(db, `SELECT ${productProjection},p.creation_hash AS creationHash FROM products p WHERE p.created_by=? AND p.creation_key=?`, [p.id, key]))[0];
      if (prior) {
        if (prior.creationHash !== fingerprint) throw new AuthError(409, 'IDEMPOTENCY_CONFLICT');
        delete prior.creationHash; return serializeProduct(prior);
      }
      if (!(await rows(db, 'SELECT id FROM categories WHERE id=? AND active=TRUE', [input.categoryId])).length) throw new AuthError(400, 'INVALID_CATEGORY');
      const id = randomUUID();
      await db.execute(`INSERT INTO products(id,seller_id,created_by,creation_key,creation_hash,category_id,name,description,
        price_minor,brand,colour,size_metadata,low_stock_threshold) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, sellerId, p.id, key, fingerprint, input.categoryId, input.name, input.description, input.priceMinor, input.brand, input.colour, input.sizeMetadata, input.lowStockThreshold]);
      await this.repository.audit(db, p.id, 'product_created', 1, id);
      return serializeProduct((await rows(db, `SELECT ${productProjection} FROM products p WHERE p.id=?`, [id]))[0]!);
    });
  }
  async update(p: Principal, id: string, input: ProductInput & { expectedVersion: number }, admin = false) {
    return this.repository.transaction(async db => {
      const product = await this.repository.lockedProduct(db, p, id, admin); checkVersion(product.version, input.expectedVersion);
      if (!(await rows(db, 'SELECT id FROM categories WHERE id=? AND active=TRUE', [input.categoryId])).length) throw new AuthError(400, 'INVALID_CATEGORY');
      // Content changes always need administrator publication again.
      await db.execute(`UPDATE products SET category_id=?,name=?,description=?,price_minor=?,brand=?,colour=?,size_metadata=?,
        low_stock_threshold=?,published=FALSE,version=version+1,updated_at=NOW(6) WHERE id=?`,
      [input.categoryId,input.name,input.description,input.priceMinor,input.brand,input.colour,input.sizeMetadata,input.lowStockThreshold,id]);
      await this.repository.audit(db, p.id, 'product_updated', Number(product.version)+1, id);
      return serializeProduct((await rows(db, `SELECT ${productProjection} FROM products p WHERE p.id=?`, [id]))[0]!);
    });
  }
  async stock(p: Principal, id: string, input: { delta: number; expectedVersion: number; reasonCode: string }, key: string, admin = false) {
    return this.repository.transaction(async db => {
      const product = await this.repository.lockedProduct(db, p, id, admin);
      const fingerprint = hash({ actor: p.id, input });
      const prior = (await rows(db, 'SELECT request_hash,stock_after,resulting_version FROM stock_adjustments WHERE product_id=? AND idempotency_key=?', [id,key]))[0];
      if (prior) {
        if (prior.request_hash !== fingerprint) throw new AuthError(409, 'IDEMPOTENCY_CONFLICT');
        return { productId: id, stock: Number(prior.stock_after), version: Number(prior.resulting_version) };
      }
      checkVersion(product.version, input.expectedVersion);
      const stock = Number(product.stock)+input.delta;
      const held = await rows(db,"SELECT quantity FROM inventory_reservations WHERE product_id=? AND state='active' LOCK IN SHARE MODE",[id]);
      const reserved = held.reduce((sum,row)=>sum+Number(row.quantity),0);
      if (stock < 0 || stock+reserved > MAX_STOCK) throw new AuthError(409, 'STOCK_OUT_OF_RANGE');
      const version = Number(product.version)+1;
      await db.execute('UPDATE products SET stock=?,version=?,updated_at=NOW(6) WHERE id=?', [stock,version,id]);
      await db.execute(`INSERT INTO stock_adjustments(id,product_id,actor_id,idempotency_key,request_hash,delta,stock_before,stock_after,resulting_version,reason_code)
        VALUES (?,?,?,?,?,?,?,?,?,?)`, [randomUUID(),id,p.id,key,fingerprint,input.delta,product.stock,stock,version,input.reasonCode]);
      await this.repository.audit(db,p.id,'stock_adjusted',version,id);
      return { productId:id, stock, version };
    });
  }
  async publish(p: Principal, id: string, input: { published: boolean; expectedVersion: number }) {
    return this.repository.transaction(async db => {
      const product = await this.repository.lockedProduct(db,p,id,true); checkVersion(product.version,input.expectedVersion);
      if (input.published) {
        const category = (await rows(db,'SELECT active FROM categories WHERE id=?',[product.categoryId]))[0];
        const seller = product.sellerId ? (await rows(db,'SELECT status FROM sellers WHERE id=?',[product.sellerId]))[0] : null;
        if (!category?.active || (product.sellerId && seller?.status !== 'approved')) throw new AuthError(409,'PRODUCT_NOT_ELIGIBLE');
        if (!(await rows(db,'SELECT id FROM product_images WHERE product_id=? LIMIT 1',[id])).length) throw new AuthError(409,'PRODUCT_IMAGE_REQUIRED');
      }
      const version=Number(product.version)+1;
      await db.execute('UPDATE products SET published=?,version=?,updated_at=NOW(6) WHERE id=?',[input.published,version,id]);
      await this.repository.audit(db,p.id,input.published?'product_published':'product_unpublished',version,id);
      return { id, published:input.published, version };
    });
  }
  async manage(p: Principal, id: string | undefined, admin = false, after = '', lowStock = false) {
    return this.repository.transaction(async db => {
      const sellerId = await this.repository.access(db,p,admin);
      const result = await rows(db, `SELECT ${productProjection} FROM products p WHERE ${admin?'1=1':'p.seller_id=?'} ${id?'AND p.id=?':'AND p.id>?'} ${lowStock?'AND p.stock<=p.low_stock_threshold':''} ORDER BY p.id LIMIT 51`,
        [...(admin?[]:[sellerId]),...(id?[id]:[after])]);
      if(id && !result.length) throw new AuthError(404,'NOT_FOUND');
      const items = result.map(serializeProduct);
      if(id) return { ...items[0], images: await this.imageMetadata(id,db) };
      return { items:items.slice(0,50),nextCursor:items.length>50?items[49]!.id:null };
    });
  }
  async imageMetadata(id: string, db: Pick<DatabasePool,'execute'> | Connection = this.repository.pool) {
    return rows(db, `SELECT id,alt,mime,byte_size AS byteSize,width,height,content_hash AS contentHash
      FROM product_images WHERE product_id=? ORDER BY id`,[id]);
  }
  async browse(q: BrowseInput, related?: string) {
    const where=[visible], values:(string|number)[]=[];
    if(related) { where.push('p.id<>?'); values.push(related); }
    for(const [value,column] of [[q.categoryId,'p.category_id'],[q.brand,'p.brand'],[q.colour,'p.colour'],[q.size,'p.size_metadata']] as const)
      if(value) { where.push(`${column}=?`); values.push(value); }
    if(q.search) { where.push("p.name LIKE ? ESCAPE '='"); values.push(`%${q.search.replace(/[=%_]/g, ch=>'='+ch)}%`); }
    if(q.minPrice!==undefined) { where.push('p.price_minor>=?'); values.push(q.minPrice); }
    if(q.maxPrice!==undefined) { where.push('p.price_minor<=?'); values.push(q.maxPrice); }
    const order={newest:'p.created_at DESC,p.id DESC',price_asc:'p.price_minor ASC,p.id ASC',price_desc:'p.price_minor DESC,p.id DESC',popularity:'p.paid_units_sold DESC,p.id DESC'}[q.sort];
    const result=await rows(this.repository.pool,`SELECT ${productProjection} ${joins} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${q.limit+1} OFFSET ${(q.page-1)*q.limit}`,values);
    return { items:result.slice(0,q.limit).map(serializeProduct),page:q.page,limit:q.limit,hasMore:result.length>q.limit };
  }
  async detail(id:string):Promise<Record<string,unknown>> {
    const product=(await rows(this.repository.pool,`SELECT ${productProjection} ${joins} WHERE p.id=? AND ${visible}`,[id]))[0];
    if(!product) throw new AuthError(404,'NOT_FOUND');
    return {...serializeProduct(product),images:await this.imageMetadata(id)};
  }
  async upload(p:Principal,id:string,image:Awaited<ReturnType<typeof normalizeImage>>,alt:string,expectedVersion:number,admin=false) {
    return this.repository.transaction(async db=>{
      const product=await this.repository.lockedProduct(db,p,id,admin); checkVersion(product.version,expectedVersion);
      if((await rows(db,'SELECT id FROM product_images WHERE product_id=?',[id])).length>=8) throw new AuthError(409,'IMAGE_LIMIT_REACHED');
      const imageId=randomUUID(), version=Number(product.version)+1;
      await db.execute(`INSERT INTO product_images(id,product_id,alt,mime,byte_size,width,height,content_hash,content) VALUES (?,?,?,?,?,?,?,?,?)`,
        [imageId,id,alt,image.mime,image.byteSize,image.width,image.height,image.contentHash,image.data]);
      await db.execute('UPDATE products SET published=FALSE,version=?,updated_at=NOW(6) WHERE id=?',[version,id]);
      await this.repository.audit(db,p.id,'image_uploaded',version,id);
      return {id:imageId,productId:id,alt,mime:image.mime,byteSize:image.byteSize,width:image.width,height:image.height,version};
    });
  }
  async removeImage(p:Principal,id:string,imageId:string,expectedVersion:number,admin=false) {
    return this.repository.transaction(async db=>{
      const product=await this.repository.lockedProduct(db,p,id,admin);checkVersion(product.version,expectedVersion);
      if(!(await rows(db,'SELECT id FROM product_images WHERE id=? AND product_id=?',[imageId,id])).length) throw new AuthError(404,'NOT_FOUND');
      if((await rows(db,'SELECT id FROM banners WHERE image_id=? LIMIT 1',[imageId])).length)throw new AuthError(409,'IMAGE_IN_USE');
      await db.execute('DELETE FROM product_images WHERE id=? AND product_id=?',[imageId,id]);
      await db.execute('UPDATE products SET published=FALSE,version=version+1,updated_at=NOW(6) WHERE id=?',[id]);
      await this.repository.audit(db,p.id,'image_deleted',Number(product.version)+1,id);
    });
  }
  async image(id:string,imageId:string,p?:Principal,admin=false) {
    if(p) await this.manage(p,id,admin); else await this.detail(id);
    const image=(await rows(this.repository.pool,'SELECT content,mime,content_hash FROM product_images WHERE id=? AND product_id=?',[imageId,id]))[0];
    if(!image) throw new AuthError(404,'NOT_FOUND'); return image;
  }
}
