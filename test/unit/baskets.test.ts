import { strict as assert } from 'node:assert';
import { allocateDelivery, indicativeUsdMinor, subtotalMinor, totalMinor } from '../../src/baskets/money.js';
import { itemSchema, mergeSchema, optionSchema, quoteSchema, rateSchema } from '../../src/baskets/validation.js';
import { createLogger } from '../../src/logger.js';

describe('B05 integer minor-unit arithmetic', () => {
  it('calculates exact line extensions and totals without floating point rounding', () => {
    assert.equal(subtotalMinor([{ priceMinor: 101, quantity: 3 }, { priceMinor: 203, quantity: 2 }]), 709);
    assert.equal(totalMinor([709, 250001]), 250710);
    assert.equal(subtotalMinor([]), 0);
  });
  it('rejects unsafe totals including unsafe intermediate multiplication', () => {
    assert.throws(() => subtotalMinor([{ priceMinor: 1000000000000, quantity: 1000000000 }]));
    assert.throws(() => totalMinor([Number.MAX_SAFE_INTEGER, 1]));
  });
  it('rejects negative, fractional and non-finite money and quantities', () => {
    for (const value of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(() => totalMinor([value]));
      assert.throws(() => subtotalMinor([{ priceMinor: 1, quantity: value }]));
    }
  });
  it('allocates one delivery charge proportionally with deterministic remainder ties', () => {
    const portions = [{key:'c',subtotalMinor:1},{key:'a',subtotalMinor:1},{key:'b',subtotalMinor:1}];
    assert.deepEqual(allocateDelivery(5,portions),[{key:'a',deliveryFeeMinor:2},{key:'b',deliveryFeeMinor:2},{key:'c',deliveryFeeMinor:1}]);
    assert.deepEqual(allocateDelivery(5,[...portions].reverse()),allocateDelivery(5,portions));
    assert.equal(allocateDelivery(500000,[{key:'a',subtotalMinor:2500000},{key:'company',subtotalMinor:750000}]).reduce((s,p)=>s+p.deliveryFeeMinor,0),500000);
    assert.throws(()=>allocateDelivery(5,[{key:'a',subtotalMinor:0}]));
    assert.throws(()=>allocateDelivery(5,[{key:'a',subtotalMinor:1},{key:'a',subtotalMinor:2}]));
  });
  it('rounds indicative USD exactly half up and rejects a zero rate or overflow', () => {
    assert.equal(indicativeUsdMinor(1,200),1); assert.equal(indicativeUsdMinor(1,201),0);
    assert.equal(indicativeUsdMinor(3000000,160000),1875);
    assert.throws(()=>indicativeUsdMinor(1,0));assert.throws(()=>indicativeUsdMinor(Number.MAX_SAFE_INTEGER,1));
  });
  it('strictly validates item quantities, expected prices, versions and injection', () => {
    const body={basketId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',productId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',quantity:99,expectedVersion:1,expectedPriceMinor:1};
    assert.ok(itemSchema.safeParse(body).success);
    for (const extra of [{quantity:100},{quantity:0},{quantity:1.1},{expectedPriceMinor:0},{expectedVersion:0},{priceMinor:5}]) assert.ok(!itemSchema.safeParse({...body,...extra}).success);
    assert.ok(!mergeSchema.safeParse({}).success);assert.ok(!quoteSchema.safeParse({}).success);
  });
  it('requires an explicit configured pickup address/fee and permits an unset USD rate', () => {
    const pickup={code:'sample',kind:'pickup',name:'Sample',city:'Ikeja',address:null,feeMinor:null,estimate:'Pending',active:false};
    assert.ok(optionSchema.safeParse(pickup).success);
    assert.ok(!optionSchema.safeParse({...pickup,active:true}).success);
    assert.ok(optionSchema.safeParse({...pickup,active:true,address:'Synthetic pickup',feeMinor:25000}).success);
    assert.ok(!optionSchema.safeParse({...pickup,kind:'delivery',feeMinor:0}).success);
    assert.ok(rateSchema.safeParse({ngnMinorPerUsd:null,expectedVersion:1}).success);
    assert.ok(!rateSchema.safeParse({ngnMinorPerUsd:0,expectedVersion:1}).success);
  });
  it('redacts guest credentials in structured logger fields, headers and merge bodies', () => {
    let output='';const logger=createLogger('info',{write:chunk=>{output+=chunk;}});
    logger.info({guestToken:'synthetic-guest-secret',req:{headers:{'x-guest-token':'synthetic-guest-secret'},body:{guestToken:'synthetic-guest-secret'}}},'Synthetic check');
    assert.ok(output.includes('[REDACTED]'));assert.ok(!output.includes('synthetic-guest-secret'));
  });
});
