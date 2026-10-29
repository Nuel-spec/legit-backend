import {readFileSync,writeFileSync} from 'node:fs';
const cp='postman/Legit_Hair_Backend.postman_collection.json',ep='postman/Local.postman_environment.json',sp='docs/api/openapi.json';
const read=p=>JSON.parse(readFileSync(p,'utf8')),save=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const cap=(k,f='id')=>`pm.environment.set('${k}',pm.response.json().data.${f});`;
const test=(name,expr)=>`pm.test('${name}',()=>pm.expect(${expr}).to.eql(true));`;
function item(name,method,path,status,token,body,extra=[],code){return {name,request:{method,url:'{{baseUrl}}/api/v1'+path,auth:{type:'noauth'},
 header:[...(body?[{key:'Content-Type',value:'application/json'}]:[]),...(token?[{key:'Authorization',value:`Bearer {{${token}}}`}]:[])],
 ...(body?{body:{mode:'raw',raw:JSON.stringify(body,null,2).replace(/"{{(b11\w*Version)}}"/g,'{{$1}}'),options:{raw:{language:'json'}}}}:{})},
 event:[{listen:'test',script:{type:'text/javascript',exec:[`pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,...(code?[`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`]:[]),...extra]}}]};}
const customer='b11CustomerToken',other='b11OtherToken',support='b11SupportToken',admin='b11AdminToken',finance='b11FinanceToken',seller='b11SellerToken';
const thread={clientId:'{{b11ThreadClientId}}',subject:'Synthetic support request'},message={clientId:'{{b11MessageClientId}}',body:'Synthetic private support message'};
const campaign={clientId:'{{b11CampaignClientId}}',subject:'Synthetic B11 offer',body:'Synthetic campaign; no real provider delivery.'};
const items=[['customer',customer],['other',other],['support',support],['admin',admin],['finance',finance],['seller',seller]].map(([name,token])=>item('Setup: login '+name,'POST','/auth/login',200,null,{email:`b11.${name}@example.test`,password:'{{fixturePassword}}'},[cap(token,'accessToken')]));
items[0].event.unshift({listen:'prerequest',script:{type:'text/javascript',exec:["for(const key of ['b11ThreadClientId','b11MessageClientId','b11ReplyClientId','b11ClosedClientId','b11CampaignClientId'])if(!pm.environment.get(key))pm.environment.set(key,pm.variables.replaceIn('{{$guid}}'));"]}});
items.push(
 item('New: guest support denied','POST','/support/threads',401,null,thread,[],'UNAUTHENTICATED'),
 item('New: finance support queue denied','GET','/support/threads',403,finance,null,[],'FORBIDDEN'),
 item('New: customer creates thread','POST','/support/threads',201,customer,thread,[cap('b11ThreadId')]),
 item('New: thread exact replay','POST','/support/threads',201,customer,thread,[test('Same thread','pm.response.json().data.id===pm.environment.get("b11ThreadId")')]),
 item('New: changed thread key conflict','POST','/support/threads',409,customer,{...thread,subject:'Changed subject'},[],'IDEMPOTENCY_CONFLICT'),
 item('New: other customer thread denied','GET','/support/threads/{{b11ThreadId}}',404,other,null,[],'NOT_FOUND'),
 item('New: customer own list','GET','/support/threads',200,customer),
 item('New: support shared queue','GET','/support/threads',200,support),
 item('New: customer sends message','POST','/support/threads/{{b11ThreadId}}/messages',201,customer,message,[cap('b11MessageId')]),
 item('New: message exact retry','POST','/support/threads/{{b11ThreadId}}/messages',201,customer,message,[test('Same message','pm.response.json().data.id===pm.environment.get("b11MessageId")')]),
 item('New: changed message retry conflict','POST','/support/threads/{{b11ThreadId}}/messages',409,customer,{...message,body:'Changed message retry'},[],'IDEMPOTENCY_CONFLICT'),
 item('New: support replies','POST','/support/threads/{{b11ThreadId}}/messages',201,support,{clientId:'{{b11ReplyClientId}}',body:'Synthetic company support reply'}),
 item('New: owner HTTP history','GET','/support/threads/{{b11ThreadId}}/messages?after=0',200,customer,null,[test('Two committed messages','pm.response.json().data.items.length===2')]),
 item('New: reconnect offset history','GET','/support/threads/{{b11ThreadId}}/messages?after={{b11MessageId}}',200,customer,null,[test('Only later reply','pm.response.json().data.items.length===1')]),
 item('New: other history denied','GET','/support/threads/{{b11ThreadId}}/messages?after=0',404,other,null,[],'NOT_FOUND'),
 item('New: owner cannot close','PATCH','/support/threads/{{b11ThreadId}}',403,customer,{status:'closed',expectedVersion:1},[],'FORBIDDEN'),
 item('New: staff assigns and closes','PATCH','/support/threads/{{b11ThreadId}}',200,support,{status:'closed',assignedTo:'{{b11SupportId}}',expectedVersion:1}),
 item('New: closed thread rejects new message','POST','/support/threads/{{b11ThreadId}}/messages',409,customer,{clientId:'{{b11ClosedClientId}}',body:'New message while closed'},[],'THREAD_CLOSED'),
 item('New: committed message replay survives close','POST','/support/threads/{{b11ThreadId}}/messages',201,customer,message),
 item('New: owner reopens','PATCH','/support/threads/{{b11ThreadId}}',200,customer,{status:'open',expectedVersion:2}),
 item('New: stale thread decision denied','PATCH','/support/threads/{{b11ThreadId}}',409,support,{status:'closed',expectedVersion:1},[],'STALE_THREAD_VERSION'),
 item('New: seller can list own support','GET','/support/threads',200,seller),
 item('New: private notifications HTTP fallback','GET','/notifications?after=0',200,customer),
 item('New: customer marketing preference','GET','/me/marketing',200,customer,null,[cap('b11ConsentVersion','version')]),
 item('New: unknown consent terms rejected','PUT','/me/marketing',400,customer,{optedIn:true,consentVersion:'unknown',expectedVersion:'{{b11ConsentVersion}}'},[],'INVALID_INPUT'),
 item('New: explicit marketing opt in','PUT','/me/marketing',200,customer,{optedIn:true,consentVersion:'B11-marketing-v1',expectedVersion:'{{b11ConsentVersion}}'},[cap('b11ConsentVersion','version'),test('Opted in','pm.response.json().data.optedIn===true')]),
 item('New: finance cannot create campaigns','POST','/admin/marketing/campaigns',403,finance,campaign,[],'FORBIDDEN'),
 item('New: administrator creates campaign','POST','/admin/marketing/campaigns',201,admin,campaign,[cap('b11CampaignId')]),
 item('New: campaign exact replay','POST','/admin/marketing/campaigns',201,admin,campaign,[test('Same campaign','pm.response.json().data.id===pm.environment.get("b11CampaignId")')]),
 item('New: campaign changed retry denied','POST','/admin/marketing/campaigns',409,admin,{...campaign,body:'Changed campaign body'},[],'IDEMPOTENCY_CONFLICT'),
 item('New: support cannot dispatch marketing','POST','/admin/marketing/campaigns/{{b11CampaignId}}/dispatch',403,support,{expectedVersion:1},[],'FORBIDDEN'),
 item('New: freeze and dispatch audience once','POST','/admin/marketing/campaigns/{{b11CampaignId}}/dispatch',200,admin,{expectedVersion:1}),
 item('New: dispatch exact retry','POST','/admin/marketing/campaigns/{{b11CampaignId}}/dispatch',200,admin,{expectedVersion:1}),
 item('New: campaign queue metadata','GET','/admin/marketing/campaigns/{{b11CampaignId}}',200,admin),
 item('New: own unsubscribe capability','POST','/me/marketing/unsubscribe-token',200,customer,{},[cap('b11UnsubscribeToken','token')]),
 item('New: public unsubscribe','POST','/marketing/unsubscribe',200,null,{token:'{{b11UnsubscribeToken}}'}),
 item('New: repeated unsubscribe safe','POST','/marketing/unsubscribe',200,null,{token:'{{b11UnsubscribeToken}}'}),
 item('New: opted out state','GET','/me/marketing',200,customer,null,[cap('b11ConsentVersion','version'),test('Opted out','pm.response.json().data.optedIn===false')]),
 item('New: administrator suppresses recipient','POST','/admin/marketing/suppressions',200,admin,{userId:'{{b11CustomerId}}'}),
 item('New: suppressed preference version','GET','/me/marketing',200,customer,null,[cap('b11ConsentVersion','version'),test('Suppressed','pm.response.json().data.suppressed===true')]),
 item('New: opt in cannot clear admin suppression','PUT','/me/marketing',200,customer,{optedIn:true,consentVersion:'B11-marketing-v1',expectedVersion:'{{b11ConsentVersion}}'},[test('Still suppressed','pm.response.json().data.suppressed===true')]),
 item('New: support cannot see email job metadata','GET','/admin/notifications/email-jobs/{{b11EmailJobId}}',403,support,null,[],'FORBIDDEN'),
 item('New: administrator sees safe email metadata','GET','/admin/notifications/email-jobs/{{b11EmailJobId}}',200,admin,null,[test('No email payload','!("payload" in pm.response.json().data)')]),
 item('New: support still cannot read financial reports','GET','/admin/reports/sales?from=2026-10-01T00:00:00Z&to=2026-11-01T00:00:00Z&provider=fake',403,support,null,[],'FORBIDDEN')
);
const c=read(cp);c.item=c.item.filter(v=>v.name!=='B11');c.item.push({name:'B11',item:items});save(cp,c);
const env=read(ep);const keys=new Set(['b11CustomerId','b11SupportId','b11EmailJobId','b11ThreadClientId','b11MessageClientId','b11ReplyClientId','b11ClosedClientId','b11CampaignClientId','b11ThreadId','b11MessageId','b11CampaignId','b11ConsentVersion','b11UnsubscribeToken',customer,other,support,admin,finance,seller]);
for(const key of keys)if(!env.values.some(v=>v.key===key))env.values.push({key,value:'',enabled:true});save(ep,env);
writeFileSync('docs/api/B11-request-index.md','# B11 Postman request index\n\nGuarded seed:b11:local (retained development) or seed:b11 (disposable MySQL) supplies account IDs and a terminal synthetic emailJobId. Set b11CustomerId, b11SupportId, b11EmailJobId; run B11 in order. Actual Socket.IO cases run through npm run test:socket, not HTTP Postman.\n\n'+items.map((i,n)=>`${n+1}. **${i.name}**\n\n   \`${i.request.method} ${i.request.url}\`\n`).join('\n'));
const spec=read(sp),uuid={type:'string',format:'uuid'},version={type:'integer',minimum:1,maximum:4294967294};
const obj=properties=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
function define(method,path,summary,body,publicRoute=false,status=200){const full='/api/v1'+path;spec.paths[full]??={};spec.paths[full][method]={summary,tags:['B11'],security:publicRoute?[]:[{bearerAuth:[]}],parameters:[...path.matchAll(/\{(\w+)\}/g)].map(m=>({in:'path',name:m[1],required:true,schema:uuid})),...(body?{requestBody:{required:true,content:{'application/json':{schema:body}}}}:{}),responses:{[status]:{description:'Success'},400:{description:'INVALID_INPUT / AMBIGUOUS_CREDENTIALS'},401:{description:'UNAUTHENTICATED'},403:{description:'FORBIDDEN / SELLER_NOT_APPROVED'},404:{description:'NOT_FOUND'},409:{description:'IDEMPOTENCY_CONFLICT / THREAD_CLOSED / STALE_THREAD_VERSION / STALE_CONSENT_VERSION / STALE_CAMPAIGN_VERSION'},422:{description:'AUDIENCE_TOO_LARGE'},429:{description:'RATE_LIMITED'}}};}
define('post','/support/threads','Customer/seller creates idempotent thread',obj({clientId:uuid,subject:{type:'string',minLength:1,maxLength:150}}),false,201);define('get','/support/threads','Owner list or support/admin queue');define('get','/support/threads/{id}','Authorized thread detail');
define('patch','/support/threads/{id}','Versioned staff assignment/status or owner reopen',obj({status:{type:'string',enum:['open','closed']},expectedVersion:version,assignedTo:{...uuid,nullable:true}}));spec.paths['/api/v1/support/threads/{id}'].patch.requestBody.content['application/json'].schema.required=['status','expectedVersion'];
define('get','/support/threads/{id}/messages','Chronological authenticated HTTP history');define('post','/support/threads/{id}/messages','Persist message plus outbox before response',obj({clientId:uuid,body:{type:'string',minLength:1,maxLength:2000}}),false,201);define('get','/notifications','Own persisted order notifications');
for(const path of ['/support/threads/{id}/messages','/notifications'])spec.paths['/api/v1'+path].get.parameters.push({in:'query',name:'after',schema:{type:'string',pattern:'^(0|[1-9][0-9]{0,19})$',default:'0'}},{in:'query',name:'limit',schema:{type:'integer',minimum:1,maximum:50,default:50}});
spec.paths['/api/v1/support/threads'].get.parameters.push({in:'query',name:'after',schema:uuid});
define('get','/me/marketing','Own versioned consent state and text');define('put','/me/marketing','Explicit opt in/out; cannot clear admin suppression',obj({optedIn:{type:'boolean'},consentVersion:{type:'string',enum:['B11-marketing-v1']},expectedVersion:{type:'integer',minimum:0,maximum:4294967294}}));define('post','/me/marketing/unsubscribe-token','Own unsubscribe-only capability',obj({}));define('post','/marketing/unsubscribe','Generic public idempotent unsubscribe',obj({token:{type:'string',pattern:'^[A-Za-z0-9_-]{43}$'}}),true);
define('post','/admin/marketing/campaigns','Administrator creates encrypted immutable campaign',obj({clientId:uuid,subject:{type:'string',minLength:1,maxLength:150},body:{type:'string',minLength:1,maxLength:2000}}),false,201);define('post','/admin/marketing/campaigns/{id}/dispatch','Freeze max 500 opted-in recipients once; live sending disabled',obj({expectedVersion:version}));define('get','/admin/marketing/campaigns/{id}','Administrator campaign delivery-state counts');define('post','/admin/marketing/suppressions','Administrator hard suppression',obj({userId:uuid}));define('get','/admin/notifications/email-jobs/{id}','Administrator metadata only; no payload or recipient contact');save(sp,spec);
