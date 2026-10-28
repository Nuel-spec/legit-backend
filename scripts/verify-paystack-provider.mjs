import 'dotenv/config';
import {mkdirSync,writeFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {loadConfig} from '../dist/config.js';
import {loadEmailKey} from '../dist/email/config.js';
import {createPool,checkReady} from '../dist/db/database.js';
import {createPaymentProvider} from '../dist/payments/config.js';
import {PaymentService} from '../dist/payments/service.js';
import {OrderRepository} from '../dist/orders/repository.js';
const path='docs/milestones/evidence/B07/provider-test.json';
mkdirSync('docs/milestones/evidence/B07',{recursive:true});
const save=report=>{writeFileSync(path,JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');};
if(!process.env.PAYSTACK_SECRET_KEY?.startsWith('sk_test_')){
  save({mode:'Paystack test',status:'SKIPPED',networkCalls:0,reason:'No Paystack test secret configured',liveAttempted:false});process.exitCode=2;
}else if(process.env.PAYMENT_PROVIDER!=='paystack_test'||!/^LH-[A-Za-z0-9-]+$/.test(process.env.PAYSTACK_ACCEPTANCE_REFERENCE??'')){
  save({mode:'Paystack test',status:'BLOCKED',reason:'Set paystack_test and the reference of an initialized test-mode order; complete hosted checkout first',liveAttempted:false});process.exitCode=2;
}else{
  let pool;
  try{
    const config=loadConfig(process.env);
    if(config.environment==='production'||!['127.0.0.1','localhost','::1'].includes(config.db.host)||!['legit_hair_dev','legit_hair_b01_test'].includes(config.db.database))throw new Error('Local acceptance database required');
    pool=createPool(config.db);await checkReady(pool);const key=loadEmailKey(process.env);
    const provider=createPaymentProvider(process.env,pool,key);
    if(!provider||provider.mode!=='paystack_test'||!Buffer.isBuffer(key))throw new Error('Test provider required');
    const result=await new PaymentService(new OrderRepository(pool),provider,key).reconcile(process.env.PAYSTACK_ACCEPTANCE_REFERENCE);
    save({mode:'Paystack test',status:result.status==='paid'?'PASSED':'NOT_ACCEPTED',paymentStatus:result.status,liveAttempted:false,
      publicWebhookDelivery:'NOT_VERIFIED',gmailReceiptDelivery:'NOT_VERIFIED'});
    if(result.status!=='paid')process.exitCode=1;
  }catch{save({mode:'Paystack test',status:'FAILED',reason:'Configuration/provider/order verification failed; no private values logged',liveAttempted:false});process.exitCode=1;}
  finally{if(pool)await pool.end();}
}
