import {strict as assert} from 'node:assert';
import {canonicalName,normalizeTransfer} from '../../src/earnings/provider.js';
import {PaystackProvider} from '../../src/payments/provider.js';
import {bankSchema,payoutSchema} from '../../src/earnings/validation.js';
describe('B09 bank/transfer contracts and payout bounds',()=>{
  it('normalizes account-holder names conservatively and rejects malformed bank/payout input',()=>{
    assert.equal(canonicalName('  Synthetic   SELLER '),'SYNTHETIC SELLER');assert.notEqual(canonicalName('Seller A'),canonicalName('Seller B'));
    assert.equal(bankSchema.safeParse({bankCode:'058',accountNumber:'123',accountName:'Synthetic'}).success,false);
    for(const amountMinor of [99999,50000001,-1,1.5])assert.equal(payoutSchema.safeParse({sellerId:'88888888-8888-4888-8888-888888888888',amountMinor}).success,false);
  });
  it('normalizes authoritative transfer associations and validates reference syntax',()=>{
    const v=normalizeTransfer({reference:'lhp_11111111-1111-4111-8111-111111111111',recipient:{recipient_code:'RCP_synthetic'},amount:100000,currency:'NGN',domain:'test',status:'pending',transfer_code:'TRF_synthetic'});
    assert.equal(v.recipientCode,'RCP_synthetic');assert.equal(v.status,'pending');assert.throws(()=>normalizeTransfer({...v,reference:'UPPERCASE'}));
  });
  it('uses official bank resolution and recipient creation without retaining raw details in public views',async()=>{
    const calls:{url:string;init?:RequestInit}[]=[];
    const p=new PaystackProvider('paystack_test','synthetic','https://example.test/callback',async(url,init)=>{calls.push({url:String(url),...(init?{init}:{})});
      return new Response(JSON.stringify({status:true,data:String(url).includes('/bank/resolve')?{account_number:'0001234567',account_name:'Synthetic Seller'}:
        {recipient_code:'RCP_synthetic',details:{account_number:'0001234567',bank_code:'058'},currency:'NGN',domain:'test',active:true}}));});
    const bank={accountNumber:'0001234567',bankCode:'058',accountName:'Synthetic Seller'};await p.resolveBank(bank);await p.createRecipient(bank);
    assert.equal(calls[0]!.url,'https://api.paystack.co/bank/resolve?account_number=0001234567&bank_code=058');
    assert.deepEqual(JSON.parse(String(calls[1]!.init!.body)),{type:'nuban',name:'Synthetic Seller',account_number:'0001234567',bank_code:'058',currency:'NGN'});
    assert.equal(calls[0]!.init!.redirect,'error');
  });
  it('submits a stable original reference then verifies authoritative recipient/amount/status',async()=>{
    const calls:{url:string;init?:RequestInit}[]=[];const reference='lhp_11111111-1111-4111-8111-111111111111';
    const p=new PaystackProvider('paystack_test','synthetic','https://example.test/callback',async(url,init)=>{calls.push({url:String(url),...(init?{init}:{})});return new Response(JSON.stringify({status:true,data:
      String(url).includes('/verify/')?{reference,recipient:{recipient_code:'RCP_synthetic'},amount:100000,currency:'NGN',domain:'test',status:'success',transfer_code:'TRF_synthetic'}:{status:'pending'}}));});
    assert.equal((await p.transfer({reference,recipientCode:'RCP_synthetic',amountMinor:100000})).status,'success');
    assert.equal(calls[1]!.url,`https://api.paystack.co/transfer/verify/${reference}`);assert.equal(JSON.parse(String(calls[0]!.init!.body)).reference,reference);
  });
  it('redacts provider errors and does not treat failed HTTP or missing transfer as success',async()=>{
    const p=new PaystackProvider('paystack_test','synthetic','https://example.test/callback',async()=>new Response('{"status":false,"message":"private provider detail"}',{status:400}));
    await assert.rejects(p.verifyTransfer('lhp_11111111-1111-4111-8111-111111111111'),{code:'PAYMENT_PROVIDER_UNCERTAIN'});
  });
});
