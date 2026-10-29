import {rows} from '../auth/repository.js';
import {randomUUID} from 'node:crypto';
import {hashPassword} from '../auth/crypto.js';
import {assertDatabase,type DatabasePool} from '../db/database.js';
export const supportFixtureIds={customer:'b1111111-1111-4111-8111-111111111111',other:'b2222222-2222-4222-8222-222222222222',
  support:'b3333333-3333-4333-8333-333333333333',admin:'b4444444-4444-4444-8444-444444444444',finance:'b5555555-5555-4555-8555-555555555555',seller:'b6666666-6666-4666-8666-666666666666'};
export async function seedSupportFixtures(pool:DatabasePool,retained=false){
  await assertDatabase(pool);const schema=(await rows(pool,'SELECT DATABASE() AS name'))[0]!.name;
  if(schema!=='legit_hair_b01_test'&&!(retained&&schema==='legit_hair_dev'))throw new Error('Guarded fixture schema required');
  const password=await hashPassword('Synthetic password 123!');
  for(const [name,id]of Object.entries(supportFixtureIds)){
    const email=`b11.${name}@example.test`,role=name==='admin'?'administrator':name==='other'?'customer':name;
    const old=(await rows(pool,'SELECT email,name,role FROM users WHERE id=?',[id]))[0];
    if(old&&(old.email!==email||old.name!==`Synthetic B11 ${name}`||old.role!==role))throw new Error('Fixture ID collision');
    if(!old)await pool.execute('INSERT INTO users(id,email,name,password_hash,role,verified) VALUES (?,?,?,?,?,TRUE)',[id,email,`Synthetic B11 ${name}`,password,role]);
    if(name==='seller')await pool.execute("INSERT IGNORE INTO sellers(id,user_id,seller_type,display_name,phone,status) VALUES (?,?,'individual','Synthetic B11 Seller','+2348000000000','approved')",[id,id]);
  }
  const emailJobId=randomUUID();
  // Read-only metadata fixture, deliberately terminal: no email is queued or sent.
  await pool.execute("INSERT INTO email_jobs(id,payload,status,last_error) VALUES (?,NULL,'dead','SYNTHETIC_FIXTURE')",[emailJobId]);
  return {synthetic:true,...supportFixtureIds,emailJobId};
}
