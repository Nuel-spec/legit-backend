import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import dotenv from 'dotenv';
const collection=JSON.parse(readFileSync('postman/Legit_Hair_Backend.postman_collection.json','utf8'));
const env=JSON.parse(readFileSync('postman/Local.postman_environment.json','utf8'));
const spec=JSON.parse(readFileSync('docs/api/openapi.json','utf8'));
const folder=collection.item.find(f=>f.name==='B11');assert.equal(folder.item.length,50);
for(const i of folder.item){assert.ok(i.request.url.startsWith('{{baseUrl}}/api/v1/'));assert.equal(i.request.auth.type,'noauth');}
for(const v of env.values.filter(v=>v.key.startsWith('b11'))){if(!['b11ProductId','b11PriceMinor','b11DeliveryOptionId'].includes(v.key))assert.equal(v.value,'');}
const refs=[];function walk(x){if(!x||typeof x!=='object')return;if(x.$ref)refs.push(x.$ref);for(const v of Object.values(x))walk(v);}walk(spec);
for(const ref of refs.filter(r=>r.startsWith('#/'))){let current=spec;for(const part of ref.slice(2).split('/'))current=current?.[part];assert.ok(current);}
for(const [path,names] of [['src/orders/schema.ts',['orderTables']],['src/payments/schema.ts',['paymentTables','paymentObservationTables']],['src/fulfilment/schema.ts',['fulfilmentTables']],['src/earnings/schema.ts',['earningsTables']],['src/catalogue/schema.ts',['catalogueTables']],['src/merchandising/schema.ts',['merchandisingTables']],['src/sellers/schema.ts',['sellerTables']],['src/auth/schema.ts',['authTables']],['src/baskets/schema.ts',['basketTables']],['src/baskets/checkout-schema.ts',['checkoutTables']]]){
  const old=execFileSync('git',['show',`HEAD:${path}`],{encoding:'utf8',windowsHide:true});const current=readFileSync(path,'utf8');
  for(const name of names){const fragment=s=>{const start=s.indexOf(`export const ${name}`);return s.slice(start,s.indexOf('];',start)+2).replaceAll('\r\n','\n');};assert.equal(fragment(old),fragment(current));}
}
const privateValues=[];
for(const path of ['.env','.env.migration','.env.test'])if(existsSync(path)){
  for(const [k,v]of Object.entries(dotenv.parse(readFileSync(path))))if(/PASSWORD|SECRET_KEY|JOB_KEY|TOKEN/.test(k)&&v.length>=8)privateValues.push(v);
}
const paths=execFileSync('git',['diff','--cached','--name-only'],{encoding:'utf8',windowsHide:true}).trim().split(/\r?\n/).filter(Boolean);
for(const path of paths){assert.ok(!path.startsWith('.env')||path==='.env.example');if(existsSync(path)){const bytes=readFileSync(path);const content=bytes[0]===255&&bytes[1]===254?bytes.subarray(2).toString('utf16le'):bytes.toString('utf8');for(const value of privateValues)assert.ok(!content.includes(value),`Private value found in ${path}`);}}
const report={postmanRequests:folder.item.length,setupRequests:folder.item.filter(i=>i.name.startsWith('Setup')).length,newRequests:folder.item.filter(i=>i.name.startsWith('New')).length,
  populatedRuntimeVariables:0,brokenOpenApiReferences:0,priorOrderPaymentSqlUnchanged:true,stagedFilesScanned:paths.length,privateLeaks:0};
writeFileSync('docs/milestones/evidence/B11/artifact-check.json',JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');
