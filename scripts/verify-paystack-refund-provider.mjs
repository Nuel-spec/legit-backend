import 'dotenv/config';
import {mkdirSync,writeFileSync} from 'node:fs';
import {loadConfig} from '../dist/config.js';
import {loadEmailKey} from '../dist/email/config.js';
import {createPool,checkReady} from '../dist/db/database.js';
import {createPaymentProvider} from '../dist/payments/config.js';
import {rows} from '../dist/auth/repository.js';
import {FulfilmentService} from '../dist/fulfilment/service.js';
import {OrderRepository} from '../dist/orders/repository.js';
const path='docs/milestones/evidence/B08/provider-test.json';mkdirSync('docs/milestones/evidence/B08',{recursive:true});
const save=report=>{writeFileSync(path,JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');};
let pool;
try{
  if(!process.env.PAYSTACK_SECRET_KEY?.startsWith('sk_test_')){save({mode:'Paystack refund test',status:'SKIPPED',networkCalls:0,reason:'No Paystack test secret configured',liveAttempted:false});process.exitCode=2;}
  else{
    const config=loadConfig(process.env),id=process.env.PAYSTACK_REFUND_ACCEPTANCE_REQUEST_ID;
    if(config.environment==='production'||process.env.PAYMENT_PROVIDER!=='paystack_test'||!['127.0.0.1','localhost','::1'].includes(config.db.host)||!['legit_hair_dev','legit_hair_b01_test'].includes(config.db.database)||!/^[a-f0-9-]{36}$/.test(id??''))throw new Error('Local test mode and pre-approved refund request required');
    pool=createPool(config.db);await checkReady(pool);const key=loadEmailKey(process.env),provider=createPaymentProvider(process.env,pool,key);
    if(!provider||provider.mode!=='paystack_test')throw new Error('Test provider required');
    const row=(await rows(pool,`SELECT f.id FROM refund_intents f JOIN payments p ON p.id=f.payment_id
      WHERE f.request_id=? AND p.provider='paystack_test'`,[id]))[0];if(!row)throw new Error('Pre-approved test refund required');
    await new FulfilmentService(new OrderRepository(pool),provider,key).reconcileOne(id);
    const status=(await rows(pool,'SELECT status FROM refund_intents WHERE id=?',[row.id]))[0].status;
    save({mode:'Paystack refund test',status:status==='succeeded'?'PASSED':'NOT_ACCEPTED',refundStatus:status,liveAttempted:false,publicWebhookDelivery:'NOT_VERIFIED',gmailDelivery:'NOT_VERIFIED'});
    if(status!=='succeeded')process.exitCode=1;
  }
}catch{save({mode:'Paystack refund test',status:'BLOCKED',reason:'Check local test configuration and approved request; no private values logged',liveAttempted:false});process.exitCode=2;}
finally{if(pool)await pool.end();}
