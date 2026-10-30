import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import console from 'node:console';

// Reuse the maintained fixture/HTTP workflows without overwriting accepted milestone evidence.
const reports=[];
mkdirSync('.local',{recursive:true});mkdirSync('docs/milestones/evidence/B12',{recursive:true});
for(const milestone of ['B06','B07','B08','B09','B10','B11','B12']){
  const directory=`docs/milestones/evidence/B12/smoke-${milestone}`;
  const original=readFileSync(`scripts/verify-${milestone.toLowerCase()}-postman.mjs`,'utf8');
  const script=original.replaceAll(`docs/milestones/evidence/${milestone}`,directory);
  const temporary=resolve(`.local/b12-smoke-${milestone}.mjs`);writeFileSync(temporary,script);
  const run=spawnSync(process.execPath,[temporary],{env:{...process.env,NEWMAN_MODULE_PATH:process.env.NEWMAN_MODULE_PATH??resolve('.local/postman-tools/node_modules/newman/index.js'),PAYMENT_PROVIDER:'fake',MARKETING_TRANSPORT:'disabled'},windowsHide:true,encoding:'utf8',timeout:180000,maxBuffer:16*1024*1024});
  writeFileSync(`docs/milestones/evidence/B12/smoke-${milestone}.txt`,(run.stdout??'')+(run.stderr??''));
  assert.equal(run.status,0,`${milestone} smoke failed; inspect its evidence`);
  const report=JSON.parse(readFileSync(directory+'/postman.json','utf8'));assert.equal(report.failures.length,0);
  reports.push({milestone,requests:report.stats.requests.total,assertions:report.stats.assertions.total,failures:report.failures.length});console.log(JSON.stringify(reports.at(-1)));
}
writeFileSync('docs/milestones/evidence/B12/smoke.json',JSON.stringify({fakeOnly:true,providerCalls:0,reports,requests:reports.reduce((n,r)=>n+r.requests,0),assertions:reports.reduce((n,r)=>n+r.assertions,0)},null,2)+'\n');
