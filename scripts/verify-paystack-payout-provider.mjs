import 'dotenv/config';
import {mkdirSync,writeFileSync} from 'node:fs';
import {loadConfig} from '../dist/config.js';
import {loadEmailKey} from '../dist/email/config.js';
import {createPool,checkReady} from '../dist/db/database.js';
import {rows} from '../dist/auth/repository.js';
import {OrderRepository} from '../dist/orders/repository.js';
import {createPaymentProvider} from '../dist/payments/config.js';
import {EarningsService} from '../dist/earnings/service.js';
const path='docs/milestones/evidence/B09/provider-test.json';mkdirSync('docs/milestones/evidence/B09',{recursive:true});
const save=r=>{writeFileSync(path,JSON.stringify(r,null,2)+'\n');process.stdout.write(JSON.stringify(r)+'\n');};let pool;
try{
  if(!process.env.PAYSTACK_SECRET_KEY?.startsWith('sk_test_')){save({mode:'Paystack NGN transfer test',status:'SKIPPED',networkCalls:0,reason:'No test secret configured',liveAttempted:false});process.exitCode=2;}
  else{
    const c=loadConfig(process.env),id=process.env.PAYSTACK_PAYOUT_ACCEPTANCE_ID;
    if(c.environment==='production'||process.env.PAYMENT_PROVIDER!=='paystack_test'||!['127.0.0.1','localhost','::1'].includes(c.db.host)||!['legit_hair_dev','legit_hair_b01_test'].includes(c.db.database)||!/^[a-f0-9-]{36}$/.test(id??''))throw new Error('Local test mode and approved payout required');
    pool=createPool(c.db);await checkReady(pool);const key=loadEmailKey(process.env),provider=createPaymentProvider(process.env,pool,key);
    const payout=(await rows(pool,"SELECT id FROM payouts WHERE id=? AND provider='paystack_test' AND approved_by IS NOT NULL",[id]))[0];if(!payout||!provider||provider.mode!=='paystack_test')throw new Error('Approved test payout required');
    await new EarningsService(new OrderRepository(pool),provider,key).reconcileOne(id);const status=(await rows(pool,'SELECT status FROM payouts WHERE id=?',[id]))[0].status;
    save({mode:'Paystack NGN transfer test',status:status==='succeeded'?'PASSED':'NOT_ACCEPTED',payoutStatus:status,liveAttempted:false,publicWebhookDelivery:'NOT_VERIFIED',gmailDelivery:'NOT_VERIFIED'});if(status!=='succeeded')process.exitCode=1;
  }
}catch{save({mode:'Paystack NGN transfer test',status:'BLOCKED',reason:'Check local test configuration and previously finance-approved test payout',liveAttempted:false});process.exitCode=2;}
finally{if(pool)await pool.end();}
