import 'dotenv/config';
import {loadConfig,loadTestDatabase} from '../config.js';
import {createPool,checkReady} from '../db/database.js';
import {rows} from '../auth/repository.js';

// Operator-only aggregate output, never a public HTTP endpoint or payload/contact export.
async function main(){
  const pool=createPool(process.argv.includes('--test')?loadTestDatabase(process.env):loadConfig(process.env).db);
  try{
    await checkReady(pool);
    const queues:Record<string,unknown>={};
    for(const table of ['email_jobs','payments','refund_intents','payouts','support_outbox','notification_events','marketing_deliveries']){
      const clock=table==='email_jobs'?'NOW(6)':'UTC_TIMESTAMP(6)'; // Match each existing worker's clock contract.
      queues[table]=await rows(pool,`SELECT status,COUNT(*) AS count,
        SUM(CASE WHEN lease_until<${clock} THEN 1 ELSE 0 END) AS expiredLeases
        FROM ${table} GROUP BY status ORDER BY status`);
    }
    const [email]=await rows(pool,"SELECT COALESCE(MAX(TIMESTAMPDIFF(SECOND,available_at,NOW(6))),0) AS oldestDueSeconds FROM email_jobs WHERE status='pending' AND available_at<=NOW(6)");
    console.log(JSON.stringify({ready:true,queues,emailBacklog:email,meaning:'Status is not delivery/read confirmation; review expired leases and terminal/unknown outcomes.'}));
  }finally{await pool.end();}
}
main().catch(()=>{console.error('Operational check failed; verify configuration, database and migrations. No private values logged.');process.exitCode=1;});
