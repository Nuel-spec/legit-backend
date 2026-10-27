import { randomUUID } from 'node:crypto';
import { rows, type Connection } from '../auth/repository.js';
import { AuthError, type Principal } from '../auth/service.js';
import { BasketRepository, type BasketActor } from './repository.js';
import { assertAvailable, basketVersion, operationHash } from './service.js';
import { allocateDelivery, indicativeUsdMinor, subtotalMinor, totalMinor } from './money.js';
import type { OptionInput, QuoteInput } from './validation.js';

const optionProjection = 'id,code,kind,name,city,address,fee_minor AS feeMinor,estimate,active,version';
type Option = { id:string;code:string;kind:'delivery'|'pickup';name:string;city:string;address:string|null;feeMinor:number|null;estimate:string;active:boolean;version:number };
function option(row: Record<string, unknown>): Option {
  return {id:String(row.id),code:String(row.code),kind:row.kind as Option['kind'],name:String(row.name),city:String(row.city),
    address:row.address === null ? null : String(row.address),feeMinor:row.feeMinor === null ? null : Number(row.feeMinor),
    estimate:String(row.estimate),active:Boolean(row.active),version:Number(row.version)};
}
type QuoteLine = {productId:string;name:string;sellerId:string|null;quantity:number;unitPriceMinor:number;lineTotalMinor:number;productVersion:number};
export type QuoteSnapshot = {id:string;basketId:string;basketVersion:number;currency:'NGN';items:QuoteLine[];itemsSubtotalMinor:number;deliveryFeeMinor:number;totalMinor:number;
  allocations:{sellerId:string|null;itemsSubtotalMinor:number;deliveryFeeMinor:number}[];allocationPolicy:string;
  fulfilment: {optionId:string;kind:'delivery'|'pickup';name:string;city:string;estimate:string;address:QuoteInput['address']|string|null};
  optionVersion:number;settingsVersion:number;expiresAt:string;createdAt:string;
  indicativeUsd?:{currency:'USD';totalMinor:number;ngnMinorPerUsd:number;rateUpdatedAt:string;indicative:true}};

export class CheckoutService {
  constructor(readonly repository: BasketRepository) {}

  async configuration() {
    return this.repository.transaction(async db => ({
      options:(await rows(db,`SELECT ${optionProjection} FROM delivery_options WHERE active=TRUE ORDER BY code,id`)).map(option),
      settings:await this.settings(db),currency:'NGN',quoteLifetimeSeconds:900,deliveryFeeBasis:'once_per_basket',allocationPolicy:'item_subtotal_largest_remainder'
    }));
  }

  private async settings(db: Connection, lock = false) {
    const row = (await rows(db,`SELECT ngn_minor_per_usd AS rate,version,
      DATE_FORMAT(updated_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS updatedAt FROM checkout_settings WHERE id=1${lock ? ' LOCK IN SHARE MODE' : ''}`))[0];
    if (!row) throw new AuthError(503,'CHECKOUT_NOT_CONFIGURED');
    return { ngnMinorPerUsd:row.rate === null ? null : Number(row.rate),version:Number(row.version),updatedAt:String(row.updatedAt) };
  }

  async manageOptions(principal: Principal) {
    return this.repository.transaction(async db => {
      await this.repository.authorize(db,principal,['administrator']);
      return (await rows(db,`SELECT ${optionProjection} FROM delivery_options ORDER BY code,id`)).map(option);
    });
  }

  async saveOption(principal: Principal, input: OptionInput & {expectedVersion?:number}, id?:string) {
    try {
      return await this.repository.transaction(async db => {
        await this.repository.authorize(db,principal,['administrator']);
        const optionId = id ?? randomUUID(); let version = 1;
        if (id) {
          const prior = (await rows(db,'SELECT version FROM delivery_options WHERE id=? FOR UPDATE',[id]))[0];
          if (!prior) throw new AuthError(404,'NOT_FOUND');
          if (Number(prior.version) !== input.expectedVersion) throw new AuthError(409,'STALE_CONFIGURATION_VERSION');
          if (Number(prior.version) >= 4294967295) throw new AuthError(409,'VERSION_EXHAUSTED');
          version = Number(prior.version)+1;
          await db.execute(`UPDATE delivery_options SET code=?,kind=?,name=?,city=?,address=?,fee_minor=?,estimate=?,active=?,version=? WHERE id=?`,
            [input.code,input.kind,input.name,input.city,input.address,input.feeMinor,input.estimate,input.active,version,id]);
        } else await db.execute(`INSERT INTO delivery_options(id,code,kind,name,city,address,fee_minor,estimate,active) VALUES (?,?,?,?,?,?,?,?,?)`,
          [optionId,input.code,input.kind,input.name,input.city,input.address,input.feeMinor,input.estimate,input.active]);
        await this.audit(db,principal,'delivery_option_saved',optionId,version);
        return option((await rows(db,`SELECT ${optionProjection} FROM delivery_options WHERE id=?`,[optionId]))[0]!);
      });
    } catch (error) { if ((error as {code?:string}).code === 'ER_DUP_ENTRY') throw new AuthError(409,'DELIVERY_CODE_EXISTS'); throw error; }
  }

  async adminSettings(principal: Principal) {
    return this.repository.transaction(async db => {
      await this.repository.authorize(db,principal,['administrator']); return this.settings(db);
    });
  }

  async saveRate(principal: Principal, input:{ngnMinorPerUsd:number|null;expectedVersion:number}) {
    return this.repository.transaction(async db => {
      await this.repository.authorize(db,principal,['administrator']);
      const prior = (await rows(db,'SELECT version FROM checkout_settings WHERE id=1 FOR UPDATE'))[0];
      if (!prior) throw new AuthError(503,'CHECKOUT_NOT_CONFIGURED');
      if (Number(prior.version) !== input.expectedVersion) throw new AuthError(409,'STALE_CONFIGURATION_VERSION');
      if (Number(prior.version) >= 4294967295) throw new AuthError(409,'VERSION_EXHAUSTED');
      await db.execute('UPDATE checkout_settings SET ngn_minor_per_usd=?,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=1',[input.ngnMinorPerUsd]);
      await this.audit(db,principal,'indicative_rate_saved','00000000-0000-4000-8000-000000000001',Number(prior.version)+1);
      return this.settings(db);
    });
  }

  private async audit(db:Connection, principal:Principal, action:string, id:string, version:number) {
    await db.execute('INSERT INTO checkout_audit(id,actor_id,action_code,resource_id,resource_version) VALUES (?,?,?,?,?)',
      [randomUUID(),principal.id,action,id,version]);
  }

  async quote(actor: BasketActor, input: QuoteInput, key:string) {
    return this.repository.transaction(async db => {
      const basket = await this.repository.owned(db,actor,input.basketId), fingerprint = operationHash(actor,'quote',input);
      const replay = await this.repository.replay(db,basket.id,key,fingerprint); if (replay) return replay;
      basketVersion(basket,input.expectedVersion);
      const stored = await this.repository.items(db,basket.id);
      if (!stored.length) throw new AuthError(409,'EMPTY_BASKET');
      const products = await this.repository.products(db,stored.map(p => p.productId));
      const items:QuoteLine[] = stored.map(p => {
        const product = products.get(p.productId); assertAvailable(product,Number(p.quantity),Number(p.priceMinor));
        return {productId:p.productId,name:String(product!.name),sellerId:product!.sellerId as string|null,quantity:Number(p.quantity),
          unitPriceMinor:Number(product!.priceMinor),lineTotalMinor:subtotalMinor([{priceMinor:Number(product!.priceMinor),quantity:Number(p.quantity)}]),productVersion:Number(product!.version)};
      });
      const row = (await rows(db,`SELECT ${optionProjection} FROM delivery_options WHERE id=? LOCK IN SHARE MODE`,[input.optionId]))[0];
      if (!row || !row.active || row.feeMinor === null) throw new AuthError(400,'DELIVERY_OPTION_UNAVAILABLE');
      const selected = option(row);
      if (selected.kind === 'delivery') {
        const address = input.address;
        if (!address || address.country !== 'NG' || address.state.toLowerCase() !== 'lagos' || address.city.toLowerCase() !== selected.city.toLowerCase())
          throw new AuthError(400,'UNSUPPORTED_ADDRESS');
      } else if (input.address) throw new AuthError(400,'INVALID_INPUT');
      const settings = await this.settings(db,true);
      const portions = new Map<string,number>();
      for (const p of items) { const group = p.sellerId ?? 'company'; portions.set(group,totalMinor([portions.get(group) ?? 0,p.lineTotalMinor])); }
      const allocations = allocateDelivery(selected.feeMinor!,[...portions].map(([key,subtotalMinor]) => ({key,subtotalMinor})))
        .map(p => ({sellerId:p.key === 'company' ? null : p.key,itemsSubtotalMinor:portions.get(p.key)!,deliveryFeeMinor:p.deliveryFeeMinor}));
      const clock = (await rows(db,`SELECT DATE_FORMAT(UTC_TIMESTAMP(6),'%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt,
        DATE_FORMAT(DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 15 MINUTE),'%Y-%m-%dT%H:%i:%s.%fZ') AS expiresAt`))[0]!;
      const itemsSubtotalMinor = totalMinor(items.map(p => p.lineTotalMinor)), deliveryFeeMinor = selected.feeMinor!, total = totalMinor([itemsSubtotalMinor,deliveryFeeMinor]);
      const snapshot:QuoteSnapshot = {id:randomUUID(),basketId:basket.id,basketVersion:Number(basket.version),currency:'NGN',items,itemsSubtotalMinor,deliveryFeeMinor,totalMinor:total,
        allocations,allocationPolicy:'item_subtotal_largest_remainder',fulfilment:{optionId:selected.id,kind:selected.kind,name:selected.name,city:selected.city,estimate:selected.estimate,
          address:selected.kind === 'delivery' ? input.address! : selected.address},optionVersion:selected.version,settingsVersion:settings.version,
        createdAt:String(clock.createdAt),expiresAt:String(clock.expiresAt),
        ...(settings.ngnMinorPerUsd === null ? {} : {indicativeUsd:{currency:'USD',totalMinor:indicativeUsdMinor(total,settings.ngnMinorPerUsd),
          ngnMinorPerUsd:settings.ngnMinorPerUsd,rateUpdatedAt:settings.updatedAt,indicative:true}})};
      // Parse the SQL-produced timestamp on insert, avoiding host/driver timezone conversion.
      await db.execute(`INSERT INTO checkout_quotes(id,basket_id,basket_version,option_id,snapshot,expires_at)
        VALUES (?,?,?,?,?,STR_TO_DATE(?,'%Y-%m-%dT%H:%i:%s.%fZ'))`,[snapshot.id,basket.id,basket.version,selected.id,JSON.stringify(snapshot),snapshot.expiresAt]);
      await this.repository.remember(db,basket.id,key,fingerprint,snapshot); return snapshot;
    });
  }

  async inspectQuote(actor: BasketActor,id:string) {
    return this.repository.transaction(async db => {
      const quote = (await rows(db,'SELECT basket_id,snapshot FROM checkout_quotes WHERE id=?',[id]))[0];
      if (!quote) throw new AuthError(404,'NOT_FOUND');
      const basket = await this.repository.owned(db,actor,quote.basket_id);
      const snapshot = JSON.parse(quote.snapshot) as QuoteSnapshot;
      if (Number(basket.version) !== snapshot.basketVersion) throw new AuthError(409,'QUOTE_STALE');
      const products = await this.repository.products(db,snapshot.items.map(p => p.productId));
      for (const p of snapshot.items) {
        const current = products.get(p.productId);
        if (!current?.visible || Number(current.stock) < p.quantity || Number(current.version) !== p.productVersion || Number(current.priceMinor) !== p.unitPriceMinor)
          throw new AuthError(409,'QUOTE_STALE');
      }
      const selected = (await rows(db,'SELECT active,version FROM delivery_options WHERE id=? LOCK IN SHARE MODE',[snapshot.fulfilment.optionId]))[0];
      const settings = await this.settings(db,true);
      if (!selected?.active || Number(selected.version) !== snapshot.optionVersion || settings.version !== snapshot.settingsVersion) throw new AuthError(409,'QUOTE_STALE');
      // Evaluate expiry after any ownership/catalogue/configuration lock waits.
      const expired = (await rows(db,'SELECT expires_at<=UTC_TIMESTAMP(6) AS expired FROM checkout_quotes WHERE id=? LOCK IN SHARE MODE',[id]))[0];
      if (Number(expired?.expired) === 1) throw new AuthError(409,'QUOTE_EXPIRED');
      return snapshot;
    });
  }
}
