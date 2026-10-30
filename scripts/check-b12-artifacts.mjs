import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import dotenv from 'dotenv';
const collection=JSON.parse(readFileSync('postman/Legit_Hair_Backend.postman_collection.json','utf8'));
const environment=JSON.parse(readFileSync('postman/Local.postman_environment.json','utf8'));
const folder=collection.item.find(f=>f.name==='B12');assert.equal(folder.item.length,12);
for(const item of folder.item){assert.ok(item.request.url.startsWith('{{baseUrl}}/'));assert.equal(item.request.auth.type,'noauth');assert.ok(item.event.some(e=>e.listen==='test'));}
const publicFixtureTokens=['verificationToken','expiredVerificationToken','resetToken','expiredResetToken'];
for(const [name,char]of Object.entries({verificationToken:'v',expiredVerificationToken:'e',resetToken:'r',expiredResetToken:'x'}))assert.equal(environment.values.find(v=>v.key===name)?.value,char.repeat(43),'Public fixture token changed');
for(const v of environment.values)if(!publicFixtureTokens.includes(v.key)&&/Token$|ClientId$|ConsentVersion$|ThreadId$|MessageId$|CampaignId$/i.test(v.key))assert.equal(v.value,'',`Runtime variable populated: ${v.key}`);
const spec=JSON.parse(readFileSync('docs/api/openapi.json','utf8'));
function refs(value){if(!value||typeof value!=='object')return;if(value.$ref?.startsWith('#/')){let target=spec;for(const key of value.$ref.slice(2).split('/'))target=target?.[key.replaceAll('~1','/').replaceAll('~0','~')];assert.ok(target,'Broken OpenAPI reference');}for(const v of Object.values(value))refs(v);}
refs(spec);
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true});
const schemas=['src/auth/schema.ts','src/sellers/schema.ts','src/catalogue/schema.ts','src/baskets/schema.ts','src/baskets/checkout-schema.ts','src/orders/schema.ts','src/payments/schema.ts','src/fulfilment/schema.ts','src/earnings/schema.ts','src/merchandising/schema.ts','src/support/schema.ts'];
for(const path of schemas)assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),git('show',`9691814:${path}`).replaceAll('\r\n','\n'),'Applied schema changed: '+path);
const values=[];
for(const path of ['.env','.env.migration'])if(existsSync(path))for(const [key,value]of Object.entries(dotenv.parse(readFileSync(path))))if(/PASSWORD|SECRET_KEY|JOB_KEY|TOKEN/.test(key)&&value.length>=8)values.push(value);
const paths=git('diff','--cached','--name-only').trim().split(/\r?\n/).filter(Boolean);
for(const path of paths){assert.ok(!path.startsWith('.local/')&&!path.endsWith('.sql'));assert.ok(!path.startsWith('.env')||path==='.env.example');if(existsSync(path)){const bytes=readFileSync(path),text=bytes[0]===255&&bytes[1]===254?bytes.subarray(2).toString('utf16le'):bytes.toString('utf8');for(const secret of values)assert.ok(!text.includes(secret),'Private value in '+path);}}
const report={requests:12,brokenOpenApiReferences:0,populatedRuntimeCapabilities:0,appliedSchemaFilesUnchanged:schemas.length,stagedFilesScanned:paths.length,knownPrivateValueLeaks:0};
writeFileSync('docs/milestones/evidence/B12/artifact-check.json',JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');
