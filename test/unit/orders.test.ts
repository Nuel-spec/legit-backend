import { strict as assert } from 'node:assert';
import { commissionMinor,orderPolicy,trackingToken } from '../../src/orders/policy.js';
import { createOrderSchema,transitionSchema } from '../../src/orders/validation.js';
describe('B06 order policy and validation',()=>{
  it('rounds seller commission half up with exact safe integer arithmetic',()=>{
    assert.equal(commissionMinor(5,1000),1);assert.equal(commissionMinor(4,1000),0);
    assert.equal(commissionMinor(9007199254740991,1000),900719925474099);
    assert.equal(commissionMinor(2500000,1000),250000);assert.equal(commissionMinor(2500000,0),0);
  });
  it('rejects unsafe amounts and invalid commission inputs',()=>{
    for(const n of [-1,1.1,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>commissionMinor(n,1000));
    for(const n of [-1,10001,0.1])assert.throws(()=>commissionMinor(1,n));
  });
  it('scopes stable tracking credentials to one order and source secret',()=>{
    const token=trackingToken('a'.repeat(43),'one');assert.equal(token.length,43);
    assert.equal(token,trackingToken('a'.repeat(43),'one'));assert.notEqual(token,trackingToken('a'.repeat(43),'two'));
    assert.notEqual(token,trackingToken('b'.repeat(43),'one'));assert.equal(orderPolicy.codEnabled,false);
  });
  it('rejects client totals, paid transitions and malformed checkout',()=>{
    const valid={basketId:'11111111-1111-4111-8111-111111111111',quoteId:'22222222-2222-4222-8222-222222222222',paymentMethod:'online'};
    assert.ok(createOrderSchema.safeParse(valid).success);assert.ok(!createOrderSchema.safeParse({...valid,totalMinor:1}).success);
    assert.ok(!createOrderSchema.safeParse({...valid,quoteId:'bad'}).success);
    assert.ok(!transitionSchema.safeParse({status:'paid',expectedVersion:1,reasonCode:'administrative'}).success);
  });
});
