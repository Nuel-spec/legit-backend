import console from 'node:console';
import 'dotenv/config';
import {loadConfig,loadTestDatabase} from '../dist/config.js';
import {createPool,checkReady} from '../dist/db/database.js';
import {seedTest} from '../dist/db/migrations.js';
import {seedSupportFixtures} from '../dist/support/fixtures.js';
const retained=process.argv.includes('--local-development');let pool;
try{
  if(retained){const c=loadConfig(process.env);if(c.environment!=='development'||c.db.database!=='legit_hair_dev'||!['127.0.0.1','localhost','::1'].includes(c.db.host))throw new Error('Loopback development required');
    pool=createPool(c.db);await checkReady(pool);
  }else{pool=createPool(loadTestDatabase(process.env));await seedTest(pool);}
  console.log(JSON.stringify({retainedDataReset:false,...await seedSupportFixtures(pool,retained)},null,2));
}catch{console.error('B11 fixture setup failed; verify guarded local target and fixture IDs. No private values logged.');process.exitCode=1;}
finally{if(pool)await pool.end();}
