import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import console from 'node:console';
mkdirSync('.local',{recursive:true});
const results=[];
for(const milestone of ['B06','B07','B08','B09','B11']){
  const original=readFileSync(`scripts/verify-${milestone.toLowerCase()}-worker.mjs`,'utf8');
  const directory=`docs/milestones/evidence/B12/workers-${milestone}`;
  mkdirSync(directory,{recursive:true});
  const temporary=resolve(`.local/b12-workers-${milestone}.mjs`);
  writeFileSync(temporary,original.replaceAll(`docs/milestones/evidence/${milestone}`,directory));
  const run=spawnSync(process.execPath,[temporary],{windowsHide:true,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});
  writeFileSync(`${directory}/output.txt`,(run.stdout??'')+(run.stderr??''));
  assert.equal(run.status,0,`${milestone} worker recovery failed`);
  results.push({milestone,exit:run.status});console.log(`${milestone}: passed`);
}
writeFileSync('docs/milestones/evidence/B12/workers.json',JSON.stringify({providerCalls:0,results},null,2)+'\n');
