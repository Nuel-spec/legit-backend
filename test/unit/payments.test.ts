import {strict as assert} from 'node:assert';
import {createHmac} from 'node:crypto';
import {verifySignature,normalizeTransaction,PaystackProvider} from '../../src/payments/provider.js';
import {createPaymentProvider} from '../../src/payments/config.js';
import {initializeSchema,verifySchema} from '../../src/payments/service.js';
import {emailContent} from '../../src/email/gmail.js';
import type {DatabasePool} from '../../src/db/database.js';
describe('B07 Paystack contracts and receipt safety',()=>{
  it('authenticates exact raw bytes with SHA512 and rejects malformed or forged signatures',()=>{
    const raw=Buffer.from('{ "event": "charge.success" }'),sig=createHmac('sha512','secret').update(raw).digest('hex');
    assert.ok(verifySignature('secret',raw,sig));assert.ok(!verifySignature('secret',Buffer.from('{"event":"charge.success"}'),sig));
    for(const s of [undefined,'','0'.repeat(128),'bad'])assert.ok(!verifySignature('secret',raw,s));
  });
  it('normalizes order metadata, integer money and opaque uint64 provider IDs',()=>{
    const base={id:'18446744073709551615',reference:'LH-reference',amount:2500000,currency:'NGN',status:'success',domain:'test',customer:{email:'buyer@example.test'},metadata:JSON.stringify({orderId:'order'})};
    assert.equal(normalizeTransaction(base).id,base.id);assert.equal(normalizeTransaction(base).orderId,'order');
    assert.throws(()=>normalizeTransaction({...base,id:Number.MAX_SAFE_INTEGER+1}));assert.throws(()=>normalizeTransaction({...base,amount:1.1}));
    assert.equal(normalizeTransaction({...base,metadata:'broken'}).orderId,null);
  });
  it('pins server API origin, NGN amount, channels, reference and order association',async()=>{
    let seen='';const provider=new PaystackProvider('paystack_test','sk_test_synthetic_secret','https://example.test/return',async(url,options)=>{
      seen=String(url);assert.equal(options?.redirect,'error');const body=JSON.parse(String(options?.body));
      assert.equal(body.amount,'2500000');assert.equal(body.currency,'NGN');assert.deepEqual(body.channels,['card','bank_transfer']);
      assert.deepEqual(JSON.parse(body.metadata),{orderId:'order'});
      return new Response(JSON.stringify({status:true,data:{reference:'LH-reference',authorization_url:'https://checkout.paystack.com/example'}}),{status:200});
    });
    await provider.initialize({reference:'LH-reference',orderId:'order',amountMinor:2500000,email:'buyer@example.test'});
    assert.equal(seen,'https://api.paystack.co/transaction/initialize');
  });
  it('preserves numeric uint64 IDs in actual JSON and rejects unsafe redirects/provider errors',async()=>{
    const provider=new PaystackProvider('paystack_test','synthetic','https://example.test/return',async()=>new Response('{"status":true,"data":{"id":18446744073709551615,"reference":"LH-reference","amount":1,"currency":"NGN","status":"success","domain":"test","metadata":{"orderId":"order"},"customer":{"email":"buyer@example.test"}}}'));
    assert.equal((await provider.verify('LH-reference')).id,'18446744073709551615');
    const input={reference:'LH-reference',orderId:'order',amountMinor:1,email:'buyer@example.test'};
    const evil=new PaystackProvider('paystack_test','synthetic','https://example.test/return',async()=>new Response(JSON.stringify({status:true,data:{reference:input.reference,authorization_url:'https://evil.example/'}})));
    await assert.rejects(()=>evil.initialize(input));
    const timeout=new PaystackProvider('paystack_test','synthetic','https://example.test/return',async()=>{throw new Error('Synthetic timeout');});
    await assert.rejects(()=>timeout.verify(input.reference),/PAYMENT_PROVIDER_UNCERTAIN/);
  });
  it('forbids fake production payments and rejects invalid keys/callback configuration',()=>{
    const pool={} as DatabasePool,key=Buffer.alloc(32,7);
    assert.equal(createPaymentProvider({NODE_ENV:'production'},pool,key),undefined);
    assert.throws(()=>createPaymentProvider({NODE_ENV:'production',PAYMENT_PROVIDER:'fake'},pool,key));
    assert.throws(()=>createPaymentProvider({PAYMENT_PROVIDER:'paystack_test',PAYSTACK_SECRET_KEY:'sk_live_synthetic_secret',PAYSTACK_CALLBACK_URL:'https://example.test'},pool,key));
    assert.throws(()=>createPaymentProvider({PAYMENT_PROVIDER:'paystack_test',PAYSTACK_SECRET_KEY:'sk_test_synthetic_secret',PAYSTACK_CALLBACK_URL:'http://example.test'},pool,key));
  });
  it('rejects callback/client total injection and renders a secret-free clearly labelled receipt email',()=>{
    const orderId='11111111-1111-4111-8111-111111111111';
    assert.ok(!initializeSchema.safeParse({orderId,amountMinor:1}).success);
    assert.ok(!verifySchema.safeParse({orderId,reference:'LH-reference',status:'success'}).success);
    const message=emailContent({to:'buyer@example.test',purpose:'receipt',orderId,receiptId:orderId,reference:'LH-reference',totalMinor:2600001,provider:'fake'});
    assert.match(message.subject,/TEST/);assert.match(message.text,/NGN 26000.01/);assert.ok(!message.text.includes('X-Order-Token'));
  });
});
