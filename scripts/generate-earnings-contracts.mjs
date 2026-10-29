import {readFileSync,writeFileSync} from 'node:fs';
const cp='postman/Legit_Hair_Backend.postman_collection.json',ep='postman/Local.postman_environment.json',sp='docs/api/openapi.json';
const read=p=>JSON.parse(readFileSync(p,'utf8')),save=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const cap=(k,f='id')=>`pm.environment.set('${k}',pm.response.json().data.${f});`;
const check=(n,expr)=>`pm.test('${n}',()=>pm.expect(${expr}).to.eql(true));`;
function item(name,method,path,status,token,body,key,extra=[],code){return {name,request:{method,url:`{{baseUrl}}/api/v1${path}`,auth:{type:'noauth'},
  description:'B09 synthetic fake provider only. First run the documented guarded B09 fixture command and populate its eligible/held order/suborder IDs. Seven-day hold remains real policy; only new synthetic fixture dates are aged. See docs/api/B09.md.',
  header:[...(body?[{key:'Content-Type',value:'application/json'}]:[]),...(token?[{key:'Authorization',value:`Bearer {{${token}}}`}]:[]),...(key?[{key:'Idempotency-Key',value:key}]:[])],
  ...(body?{body:{mode:'raw',raw:JSON.stringify(body,null,2).replace(/"{{(b09\w*Version)}}"/g,'{{$1}}'),options:{raw:{language:'json'}}}}:{})},event:[{listen:'test',script:{type:'text/javascript',exec:[
    `pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,"pm.test('Request ID',()=>pm.expect(pm.response.json().meta.requestId).to.eql(pm.response.headers.get('x-request-id')));",
    ...(code?[`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`]:[]),...extra]}}]};}
const seller='b09SellerToken',other='b09OtherToken',admin='b09AdminToken',finance='b09FinanceToken';
const bank={bankCode:'058',accountNumber:'0001234567',accountName:'Synthetic Seller'};
const payout=amountMinor=>({sellerId:'{{b09SellerId}}',amountMinor,suborderIds:['{{b09EligibleSuborderId}}']});
const decision=(value='approved',version=1)=>({decision:value,expectedVersion:version});
const items=['seller','other','admin','finance'].map((n,i)=>item(`Setup: login ${n}`,'POST','/auth/login',200,null,{email:`b09.${n}@example.test`,password:'{{fixturePassword}}'},null,[cap([seller,other,admin,finance][i],'accessToken')]));
items.push(
  item('New: held and available earnings','GET','/seller/earnings',200,seller,null,null,[check('NGN mode',"pm.response.json().data.currency==='NGN' && pm.response.json().data.provider==='fake'"),check('Held fixture remains held',"BigInt(pm.response.json().data.heldMinor)>=2250000n")]),
  item('New: other seller isolation','GET','/seller/earnings',200,other,null,null,[check('No foreign earnings',"pm.response.json().data.availableMinor==='0'")]),
  item('New: unauthenticated earnings denied','GET','/seller/earnings',401,null,null,null,[],'UNAUTHENTICATED'),
  item('New: seller cannot request payouts','POST','/admin/payouts',403,seller,payout(100000),'b09-seller-denied',[],'FORBIDDEN'),
  item('New: finance cannot create administrator request','POST','/admin/payouts',403,finance,payout(100000),'b09-finance-denied',[],'FORBIDDEN'),
  item('New: submit encrypted synthetic bank','POST','/seller/bank',201,seller,bank,'b09-bank',[cap('b09BankId'),cap('b09BankVersion','version'),check('Verified synthetic account',"pm.response.json().data.status==='verified'")]),
  item('New: bank replay','POST','/seller/bank',201,seller,bank,'b09-bank',[check('Same bank',"pm.response.json().data.id===pm.environment.get('b09BankId')")]),
  item('New: changed bank key conflict','POST','/seller/bank',409,seller,{...bank,accountNumber:'0001234568'},'b09-bank',[],'IDEMPOTENCY_CONFLICT'),
  item('New: masked seller bank view','GET','/seller/bank',200,seller,null,null,[check('Full account hidden',"!pm.response.text().includes('0001234567')")]),
  item('New: finance bank review list','GET','/finance/banks',200,finance),
  item('New: administrator cannot approve bank','PATCH','/finance/banks/{{b09BankId}}',403,admin,decision('approved','{{b09BankVersion}}'),null,[],'FORBIDDEN'),
  item('New: separate finance approves bank','PATCH','/finance/banks/{{b09BankId}}',200,finance,decision('approved','{{b09BankVersion}}'),null,[check('Bank approved',"pm.response.json().data.status==='approved'")]),
  item('New: read commission snapshot rule','GET','/admin/commission',200,admin,null,null,[cap('b09CommissionVersion','version')]),
  item('New: finance cannot change commission','PUT','/admin/commission',403,finance,{sellerBps:1000,expectedVersion:'{{b09CommissionVersion}}'},null,[],'FORBIDDEN'),
  item('New: version commission for future orders','PUT','/admin/commission',200,admin,{sellerBps:1000,expectedVersion:'{{b09CommissionVersion}}'}),
  item('New: stale commission rejected','PUT','/admin/commission',409,admin,{sellerBps:1000,expectedVersion:'{{b09CommissionVersion}}'},null,[],'STALE_COMMISSION_VERSION'),
  item('New: held funds cannot pay','POST','/admin/payouts',409,admin,{sellerId:'{{b09SellerId}}',amountMinor:100000,suborderIds:['{{b09HeldSuborderId}}']},'b09-held-denied',[],'INSUFFICIENT_AVAILABLE_EARNINGS'),
  item('New: payout below minimum denied','POST','/admin/payouts',400,admin,payout(99999),'b09-small-denied',[],'INVALID_INPUT'),
  item('New: administrator requests rejectable payout','POST','/admin/payouts',201,admin,payout(100000),'b09-rejectable',[cap('b09RejectedPayoutId')]),
  item('New: payout exact replay','POST','/admin/payouts',201,admin,payout(100000),'b09-rejectable',[check('Same payout',"pm.response.json().data.id===pm.environment.get('b09RejectedPayoutId')")]),
  item('New: changed payout conflict','POST','/admin/payouts',409,admin,payout(200000),'b09-rejectable',[],'IDEMPOTENCY_CONFLICT'),
  item('New: administrator approval denied','PATCH','/finance/payouts/{{b09RejectedPayoutId}}',403,admin,decision(),null,[],'FORBIDDEN'),
  item('New: seller approval denied','PATCH','/finance/payouts/{{b09RejectedPayoutId}}',403,seller,decision(),null,[],'FORBIDDEN'),
  item('New: finance rejects unsubmitted request','PATCH','/finance/payouts/{{b09RejectedPayoutId}}',200,finance,decision('rejected'),null,[check('Rejected',"pm.response.json().data.status==='rejected'")]),
  item('New: rejected funds eligible again','GET','/seller/earnings',200,seller,null,null,[check('No reservation remains',"pm.response.json().data.reservedMinor==='0'")]),
  item('New: repeated rejection is stale','PATCH','/finance/payouts/{{b09RejectedPayoutId}}',409,finance,decision('rejected'),null,[],'STALE_PAYOUT_VERSION'),
  item('New: request eligible full fixture payout','POST','/admin/payouts',201,admin,payout(4500000),'b09-main-payout',[cap('b09PayoutId'),cap('b09TransferReference','reference')]),
  item('New: requested money reserved','GET','/seller/earnings',200,seller,null,null,[check('Reserved',"BigInt(pm.response.json().data.reservedMinor)>=4500000n")]),
  item('New: other seller payout denied','GET','/seller/payouts/{{b09PayoutId}}',404,other,null,null,[],'NOT_FOUND'),
  item('New: finance approves main payout','PATCH','/finance/payouts/{{b09PayoutId}}',200,finance,decision()),
  item('New: reconcile original transfer','POST','/admin/payouts/{{b09PayoutId}}/reconcile',200,admin,{},null,[check('Succeeded',"pm.response.json().data.status==='succeeded'"),cap('b09PayoutVersion','version')]),
  item('New: repeat transfer reconciliation','POST','/admin/payouts/{{b09PayoutId}}/reconcile',200,admin,{},null,[check('Still succeeded',"pm.response.json().data.status==='succeeded'")]),
  item('New: seller payout details','GET','/seller/payouts/{{b09PayoutId}}',200,seller),
  item('New: administrator payout details','GET','/admin/payouts/{{b09PayoutId}}',200,admin),
  item('New: seller own payout list','GET','/seller/payouts',200,seller),
  item('New: administrator payout list','GET','/admin/payouts',200,admin),
  item('Setup: B08 audited return on paid-out fixture','POST','/admin/returns/orders/{{b09EligibleOrderId}}',201,admin,
    {suborderId:'{{b09EligibleSuborderId}}',kind:'return',reason:'defective',exceptionReason:'Synthetic B09 late defect exception',lines:[{productId:'{{b09ProductId}}',quantity:1}]},'b09-refund-return',[cap('b09ReturnId')]),
  item('Setup: B08 return approval','PATCH','/admin/returns/{{b09ReturnId}}/review',200,admin,{decision:'approved',expectedVersion:1,reasonCode:'exception'}),
  item('Setup: B08 inspection','POST','/admin/returns/{{b09ReturnId}}/inspection',200,admin,{expectedVersion:2,disposition:'not_resellable',reasonCode:'damaged'}),
  item('Setup: B08 refund reconciliation','POST','/admin/returns/{{b09ReturnId}}/reconcile',200,admin,{},null,["pm.environment.set('b09RefundId',pm.response.json().data.refund.id);"]),
  item('New: paid refund creates recovery not negative payout','GET','/seller/earnings',200,seller,null,null,[
    "const recovery=pm.response.json().data.recoveries.find(r=>r.refundId===pm.environment.get('b09RefundId'));pm.environment.set('b09RecoveryId',recovery.id);pm.environment.set('b09RecoveryVersion',recovery.version);",
    check('Nonnegative available',"BigInt(pm.response.json().data.availableMinor)>=0n")]),
  item('New: seller cannot approve recovery','PATCH','/finance/recoveries/{{b09RecoveryId}}',403,seller,{decision:'approved',expectedVersion:'{{b09RecoveryVersion}}',amountMinor:2250000},null,[],'FORBIDDEN'),
  item('New: finance approves capped recovery','PATCH','/finance/recoveries/{{b09RecoveryId}}',200,finance,{decision:'approved',expectedVersion:'{{b09RecoveryVersion}}',amountMinor:2250000}),
  item('New: recovery and held balance stay distinct','GET','/seller/earnings',200,seller,null,null,[check('Held funds not consumed',"BigInt(pm.response.json().data.heldMinor)>=2250000n")]),
  item('New: settled payout cannot be rejected manually','PATCH','/finance/payouts/{{b09PayoutId}}',409,finance,decision('rejected','{{b09PayoutVersion}}'),null,[],'INVALID_PAYOUT_TRANSITION'),
  item('New: forged transfer webhook denied','POST','/payments/webhooks/paystack',401,null,{event:'transfer.success',data:{reference:'{{b09TransferReference}}',amount:1}},null,[],'INVALID_WEBHOOK_SIGNATURE')
);
const signed=item('New: signed transfer webhook schedules verification','POST','/payments/webhooks/paystack',200,null,{event:'transfer.success',data:{reference:'{{b09TransferReference}}',amount:1}});
signed.event.unshift({listen:'prerequest',script:{type:'text/javascript',exec:["const b09Crypto=require('crypto-js');const raw=pm.variables.replaceIn(pm.request.body.raw);pm.request.headers.upsert({key:'x-paystack-signature',value:b09Crypto.HmacSHA512(raw,'b07-public-synthetic-webhook-secret').toString()});"]}});
items.push(signed,{...signed,name:'New: duplicate signed transfer webhook'},
  item('New: verify scheduled original transfer again','POST','/admin/payouts/{{b09PayoutId}}/reconcile',200,admin,{},null,[check('No second payment',"pm.response.json().data.status==='succeeded'")]),
  item('New: final source-linked statement','GET','/seller/earnings',200,seller,null,null,[check('No negative available',"BigInt(pm.response.json().data.availableMinor)>=0n")])
);
const collection=read(cp);collection.item=collection.item.filter(f=>f.name!=='B09');collection.item.push({name:'B09',item:items});save(cp,collection);
const env=read(ep),keys=new Set();for(const i of items)for(const m of JSON.stringify(i).matchAll(/{{(b09\w+)}}/g))keys.add(m[1]);
for(const key of keys){env.values=env.values.filter(v=>v.key!==key);env.values.push({key,value:'',enabled:true});}save(ep,env);
const spec=read(sp),uuid={type:'string',format:'uuid'},int={type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER};
const obj=(properties,required=Object.keys(properties))=>({type:'object',additionalProperties:false,properties,required});
function define(method,path,summary,body,created=false,key=false){spec.paths[`/api/v1${path}`]??={};spec.paths[`/api/v1${path}`][method]={tags:['B09'],summary,
  description:'Bearer only; administrator requests, separate finance approves. NGN only, seven-day hold, immutable source ledger. Bank details encrypted/masked. See B09.md for role, eligibility, recovery, mode and pending-transfer contracts.',
  security:[{bearer:[]}],parameters:[...(path.includes('{id}')?[{name:'id',in:'path',required:true,schema:uuid}]:[]),...(key?[{name:'Idempotency-Key',in:'header',required:true,schema:{type:'string',pattern:'^[A-Za-z0-9_-]{8,80}$'}}]:[]),
    ...(method==='get'&&['/seller/earnings','/admin/earnings/{id}','/seller/payouts','/admin/payouts'].includes(path)?[{name:'after',in:'query',schema:uuid}]:[])],
  ...(body?{requestBody:{required:true,content:{'application/json':{schema:body}}}}:{}),responses:Object.fromEntries([created?201:200,400,401,403,404,409,429,500,503].map(s=>[s,{description:s<300?'Success envelope; see B09.md for exact fields':'Safe error envelope; see B09.md for codes'}]))};}
define('get','/seller/earnings','Seller statement and held/available/reserved/recovery balances');define('get','/admin/earnings/{id}','Staff seller statement');
define('get','/seller/bank','Masked current bank');define('post','/seller/bank','Submit encrypted Nigerian bank account',obj({bankCode:{type:'string',pattern:'^\\d{3,12}$'},accountNumber:{type:'string',pattern:'^\\d{10}$'},accountName:{type:'string',minLength:2,maxLength:150}}),true,true);
define('get','/finance/banks','Staff masked bank review list');define('post','/finance/banks/{id}/resolve','Finance reruns safe recipient verification',obj({}));
const decisionBody=obj({decision:{type:'string',enum:['approved','rejected']},expectedVersion:int});
define('patch','/finance/banks/{id}','Finance bank decision',decisionBody);define('get','/admin/commission','Current commission version');define('put','/admin/commission','Administrator future-order commission version',obj({sellerBps:{type:'integer',minimum:0,maximum:10000},expectedVersion:int}));
define('get','/seller/payouts','Seller payout list');define('get','/seller/payouts/{id}','Owned payout details');define('get','/admin/payouts','Staff payout list');
define('post','/admin/payouts','Administrator payout request reserves eligible sources',obj({sellerId:uuid,amountMinor:{type:'integer',minimum:100000,maximum:50000000},suborderIds:{type:'array',minItems:1,maxItems:50,uniqueItems:true,items:uuid}},['sellerId','amountMinor']),true,true);
define('get','/admin/payouts/{id}','Staff payout and audit details');define('patch','/finance/payouts/{id}','Separate finance approval or unsubmitted rejection',decisionBody);
define('post','/admin/payouts/{id}/reconcile','Staff reconciles original reference, respects lease/backoff',obj({}));define('patch','/finance/recoveries/{id}','Finance recovery approval',obj({decision:{type:'string',enum:['approved','rejected']},expectedVersion:int,amountMinor:{type:'integer',minimum:0,maximum:Number.MAX_SAFE_INTEGER}}));
spec.info.version='0.9.0';save(sp,spec);
writeFileSync('docs/api/B09-request-index.md','# B09 Postman request index\n\nSetup uses B02 authentication and B08 refund APIs. Populate fixture IDs first; all routes are copy-ready. Full headers/bodies/assertions are in the maintained collection.\n\n'+items.map((i,n)=>`${n+1}. **${i.name}**\n\n   \`${i.request.method} ${i.request.url}\`\n`).join('\n'));
