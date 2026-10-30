import {readFileSync,writeFileSync} from 'node:fs';
const path='postman/Legit_Hair_Backend.postman_collection.json',collection=JSON.parse(readFileSync(path,'utf8'));
const samples=[
  ['Process health','GET','/health',200,null,null,"pm.expect(pm.response.json().data.status).to.eql('ok');"],
  ['Migrated database ready','GET','/ready',200,null,null,"pm.expect(pm.response.json().data.status).to.eql('ready');"],
  ['Request ID round trip','GET','/health',200,null,null,"pm.expect(pm.response.headers.get('X-Request-ID')).to.eql(pm.environment.get('b12RequestId'));",{'X-Request-ID':'{{b12RequestId}}'}],
  ['Public categories','GET','/api/v1/categories',200],
  ['Public product browse','GET','/api/v1/products?limit=20',200],
  ['Bounded page size','GET','/api/v1/products?limit=51',400,null,'INVALID_INPUT'],
  ['Invalid product ID','GET','/api/v1/products/not-a-uuid',400,null,'INVALID_INPUT'],
  ['Unknown query rejected','GET','/api/v1/products?unexpected=true',400,null,'INVALID_INPUT'],
  ['Unknown route safe response','GET','/api/v1/b12-missing?token=synthetic-secret',404,null,'NOT_FOUND',"pm.expect(pm.response.text()).not.to.include('synthetic-secret');"],
  ['Guest support denied','GET','/api/v1/support/threads',401,null,'UNAUTHENTICATED'],
  ['Guest campaign creation denied','POST','/api/v1/admin/marketing/campaigns',401,{},'UNAUTHENTICATED'],
  ['Malformed JSON safely rejected','POST','/api/v1/b12-missing',400,'{"password":"synthetic-secret"','INVALID_JSON',"pm.expect(pm.response.text()).not.to.include('synthetic-secret');"]
];
const folder={name:'B12',description:'Release HTTP smoke. Run B06-B11 workflows for financial/support scenarios; readiness failure/recovery and overload are exercised by Mocha. No live deployment/provider calls.',item:samples.map(([name,method,url,status,body,code,extra,headers={}],i)=>({name:`${i+1}. ${name}`,request:{method,url:'{{baseUrl}}'+url,auth:{type:'noauth'},header:Object.entries({...headers,...(body!==undefined&&body!==null?{'Content-Type':'application/json'}:{})}).map(([key,value])=>({key,value})),...(body!==undefined&&body!==null?{body:{mode:'raw',raw:typeof body==='string'?body:JSON.stringify(body,null,2),options:{raw:{language:'json'}}}}:{})},event:[{listen:'test',script:{type:'text/javascript',exec:[`pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,`pm.test('Request ID present',()=>pm.expect(pm.response.headers.get('X-Request-ID')).to.be.a('string'));`,...(code?[`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`]:[]),...(extra?[`pm.test('Response contract',()=>{${extra}});`]:[])]}}]}))};
collection.item=collection.item.filter(f=>f.name!=='B12');collection.item.push(folder);writeFileSync(path,JSON.stringify(collection,null,2)+'\n');
const envPath='postman/Local.postman_environment.json',environment=JSON.parse(readFileSync(envPath,'utf8'));
environment.values=environment.values.filter(v=>v.key!=='b12RequestId');environment.values.push({key:'b12RequestId',value:'b12-manual-health',type:'default',enabled:true});writeFileSync(envPath,JSON.stringify(environment,null,2)+'\n');
const specPath='docs/api/openapi.json',spec=JSON.parse(readFileSync(specPath,'utf8'));
for(const [route,methods]of Object.entries(spec.paths))for(const operation of Object.values(methods))if(operation&&typeof operation==='object'&&operation.responses&&route!=='/health')operation.responses['503']??={description:'Temporary database queue saturation: DATABASE_BUSY with Retry-After: 1. /ready reports NOT_READY when its checks fail.'};
writeFileSync(specPath,JSON.stringify(spec,null,2)+'\n');
