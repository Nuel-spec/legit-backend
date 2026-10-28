import {strict as assert} from 'node:assert';
import {proportional} from '../../src/fulfilment/policy.js';
import {normalizeRefund} from '../../src/fulfilment/provider.js';
import {PaystackProvider} from '../../src/payments/provider.js';
import {emailContent} from '../../src/email/gmail.js';
describe('B08 refund contracts and exact reversals',()=>{
  it('reconciles cumulative integer allocation without floating point or over-allocation',()=>{
    assert.equal(proportional(500000,2500000,7500000),166666);
    assert.equal(proportional(500000,7500000,7500000)-proportional(500000,2500000,7500000),333334);
    assert.equal(proportional(9007199254740991,9007199254740991,9007199254740991),9007199254740991);
    assert.throws(()=>proportional(10,11,10));
  });
  it('normalizes uint64 refund IDs and validates provider fields',()=>{
    const r=normalizeRefund({id:'18446744073709551615',transaction:{id:'18446744073709551614'},amount:100,currency:'NGN',domain:'test',status:'pending',merchant_note:'LH-refund-test'});
    assert.equal(r.id,'18446744073709551615');assert.equal(r.status,'pending');
    assert.throws(()=>normalizeRefund({...r,id:'18446744073709551616'}));
  });
  it('uses exact Paystack refund contract and reconciles merchant note rather than blindly posting twice',async()=>{
    const calls:{url:string;init?:RequestInit}[]=[];
    const row={id:'123',transaction:'456',amount:100,currency:'NGN',domain:'test',status:'pending',merchant_note:'LH-refund-intent'};
    const fake:typeof fetch=async(url,init)=>{calls.push({url:String(url),...(init?{init}:{})});return new Response(JSON.stringify({status:true,data:String(url).includes('?')?[row]:row}));};
    const p=new PaystackProvider('paystack_test','synthetic','https://example.test/callback',fake),input={intentId:'intent',reference:'LH-ref',transactionId:'456',amountMinor:100};
    assert.equal((await p.createRefund(input)).status,'pending');await p.findRefund(input,null);await p.findRefund(input,'123');
    assert.deepEqual(JSON.parse(String(calls[0]!.init!.body)),{transaction:'LH-ref',amount:100,currency:'NGN',merchant_note:'LH-refund-intent'});
    assert.equal(calls[1]!.url,'https://api.paystack.co/refund?transaction=456&perPage=100&page=1');assert.equal(calls[2]!.url,'https://api.paystack.co/refund/123');
    assert.equal(calls[0]!.init!.redirect,'error');
  });
  it('redacts provider failure and marks lifecycle email test mode without access secrets',async()=>{
    const p=new PaystackProvider('paystack_test','synthetic','https://example.test/callback',async()=>{throw new Error('secret response');});
    await assert.rejects(p.createRefund({intentId:'i',reference:'r',transactionId:'1',amountMinor:1}),{code:'PAYMENT_PROVIDER_UNCERTAIN'});
    const email=emailContent({to:'guest@example.test',purpose:'order_update',orderId:'11111111-1111-4111-8111-111111111111',event:'refund_succeeded',provider:'fake'});
    assert.match(email.subject,/TEST/);assert.ok(!email.text.includes('token'));
  });
  it('preserves bare numeric uint64 transaction and refund IDs in Paystack JSON',async()=>{
    const p=new PaystackProvider('paystack_test','synthetic','https://example.test/callback',async()=>new Response(
      '{"status":true,"data":{"id":18446744073709551615,"transaction":18446744073709551614,"amount":100,"currency":"NGN","domain":"test","status":"processed","merchant_note":"LH-refund-i"}}'));
    const r=await p.findRefund({intentId:'i',reference:'r',transactionId:'18446744073709551614',amountMinor:100},'18446744073709551615');
    assert.equal(r!.transactionId,'18446744073709551614');assert.equal(r!.id,'18446744073709551615');
  });
});
