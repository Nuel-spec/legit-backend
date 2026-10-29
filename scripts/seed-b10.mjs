import 'dotenv/config';
import {loadConfig,loadTestDatabase} from '../dist/config.js';
import {loadEmailKey} from '../dist/email/config.js';
import {createPool,checkReady} from '../dist/db/database.js';
import {seedTest} from '../dist/db/migrations.js';
import {seedMerchandisingFixtures} from '../dist/merchandising/fixtures.js';
import {Buffer} from 'node:buffer';
const retained=process.argv.includes('--local-development');
let pool;
try{
  if(retained){const c=loadConfig(process.env);
    if(c.environment!=='development'||c.db.database!=='legit_hair_dev'||!['127.0.0.1','localhost','::1'].includes(c.db.host)||(process.env.PAYMENT_PROVIDER??'fake')!=='fake')throw new Error('Loopback development fake mode required');
    pool=createPool(c.db);await checkReady(pool);
  }else{pool=createPool(loadTestDatabase(process.env));await seedTest(pool);}
  const key=retained?loadEmailKey(process.env):Buffer.alloc(32,9),fixture=await seedMerchandisingFixtures(pool,key,retained);
  process.stdout.write(JSON.stringify({synthetic:true,retainedDataReset:false,...fixture},null,2)+'\n');
}catch{process.stderr.write('B10 fixture setup failed; verify guarded target/configuration and fixture account availability. No private values logged.\n');process.exitCode=1;}
finally{if(pool)await pool.end();}
