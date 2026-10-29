import {readFileSync,writeFileSync} from 'node:fs';
const cp='postman/Legit_Hair_Backend.postman_collection.json',ep='postman/Local.postman_environment.json',sp='docs/api/openapi.json';
const read=p=>JSON.parse(readFileSync(p,'utf8')),save=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const buyer='b10BuyerToken',admin='b10AdminToken',finance='b10FinanceToken',support='b10SupportToken',other='b10OtherToken';
const cap=(key,field='id')=>`pm.environment.set('${key}',pm.response.json().data.${field});`;
const test=(name,expr)=>`pm.test('${name}',()=>pm.expect(${expr}).to.eql(true));`;
function item(name,method,path,status,token,body,extra=[],code,key){return {name,request:{method,url:'{{baseUrl}}/api/v1'+path,auth:{type:'noauth'},
  header:[...(body?[{key:'Content-Type',value:'application/json'}]:[]),...(token?[{key:'Authorization',value:`Bearer {{${token}}}`}]:[]),...(key?[{key:'Idempotency-Key',value:key}]:[])],
  ...(body?{body:{mode:'raw',raw:JSON.stringify(body,null,2),options:{raw:{language:'json'}}}}:{})},event:[{listen:'test',script:{type:'text/javascript',exec:[
    `pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,...(code?[`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`]:[]),...extra]}}]};}
const review={orderId:'{{b10OrderId}}',productId:'{{b10ProductId}}',rating:1,body:'Synthetic honest critical product review'};
const banner={title:'Synthetic B10 banner',body:'Synthetic catalogue content',imageId:'{{b10ImageId}}',targetType:'product',targetId:'{{b10ProductId}}',status:'draft',startsAt:null,endsAt:null};
const range='?from={{b10From}}&to={{b10To}}&provider=fake';
const items=[['buyer','b10.buyer@example.test',buyer],['admin','b09.admin@example.test',admin],['finance','b09.finance@example.test',finance],['support','b10.support@example.test',support],['other','b09.other@example.test',other]].map(([name,email,token])=>item('Setup: login '+name,'POST','/auth/login',200,null,{email,password:'{{fixturePassword}}'},[cap(token,'accessToken')]));
items[0].event.unshift({listen:'prerequest',script:{type:'text/javascript',exec:["const now=new Date();const from=new Date(now);from.setUTCDate(from.getUTCDate()-1);const to=new Date(now);to.setUTCDate(to.getUTCDate()+1);pm.environment.set('b10From',from.toISOString().replace(/\\.\\d{3}Z$/,'Z'));pm.environment.set('b10To',to.toISOString().replace(/\\.\\d{3}Z$/,'Z'));"]}});
items.push(
  item('New: public reviews initially empty','GET','/products/{{b10ProductId}}/reviews',200,null,null,[test('Fixture has no reviews','pm.response.json().data.items.length===0')]),
  item('New: guest review denied','POST','/reviews',401,null,review,[],'UNAUTHENTICATED'),
  item('New: nonpurchaser denied','POST','/reviews',403,other,review,[],'REVIEW_NOT_ELIGIBLE'),
  item('New: eligible buyer submits review','POST','/reviews',201,buyer,review,[cap('b10ReviewId'),test('Pending moderation',"pm.response.json().data.status==='pending'")]),
  item('New: duplicate review denied','POST','/reviews',409,buyer,review,[],'REVIEW_EXISTS'),
  item('New: pending review hidden','GET','/products/{{b10ProductId}}/reviews',200,null,null,[test('Hidden','pm.response.json().data.items.length===0')]),
  item('New: finance cannot moderate','PATCH','/admin/reviews/{{b10ReviewId}}',403,finance,{decision:'approved',expectedVersion:1,reasonCode:'appropriate'},[],'FORBIDDEN'),
  item('New: support cannot moderate','PATCH','/admin/reviews/{{b10ReviewId}}',403,support,{decision:'approved',expectedVersion:1,reasonCode:'appropriate'},[],'FORBIDDEN'),
  item('New: administrator queue','GET','/admin/reviews',200,admin),
  item('New: approve negative rating','PATCH','/admin/reviews/{{b10ReviewId}}',200,admin,{decision:'approved',expectedVersion:1,reasonCode:'appropriate'}),
  item('New: approved review public','GET','/products/{{b10ProductId}}/reviews',200,null,null,[test('Published one-star review','pm.response.json().data.items.some(r=>r.id===pm.environment.get("b10ReviewId")&&r.rating===1)')]),
  item('New: other customer edit denied','PATCH','/reviews/{{b10ReviewId}}',404,other,{rating:3,body:'Other customer cannot edit this',expectedVersion:2},[],'NOT_FOUND'),
  item('New: buyer edits review','PATCH','/reviews/{{b10ReviewId}}',200,buyer,{rating:4,body:'Updated synthetic product review',expectedVersion:2}),
  item('New: edited review hidden again','GET','/products/{{b10ProductId}}/reviews',200,null,null,[test('Pending edit hidden','pm.response.json().data.items.length===0')]),
  item('New: stale moderation denied','PATCH','/admin/reviews/{{b10ReviewId}}',409,admin,{decision:'approved',expectedVersion:2,reasonCode:'appropriate'},[],'STALE_REVIEW_VERSION'),
  item('New: reject inappropriate content','PATCH','/admin/reviews/{{b10ReviewId}}',200,admin,{decision:'rejected',expectedVersion:3,reasonCode:'personal_data'}),
  item('New: rejected review hidden','GET','/products/{{b10ProductId}}/reviews',200,null,null,[test('Rejected hidden','pm.response.json().data.items.length===0')]),
  item('New: invalid rating denied','POST','/reviews',400,buyer,{...review,rating:6},[],'INVALID_INPUT'),
  item('New: finance cannot publish banner','POST','/admin/banners',403,finance,banner,[],'FORBIDDEN'),
  item('New: administrator creates draft banner','POST','/admin/banners',201,admin,banner,[cap('b10BannerId')]),
  item('New: draft banner hidden','GET','/banners',200,null,null,[test('Draft hidden','!pm.response.json().data.items.some(b=>b.id===pm.environment.get("b10BannerId"))')]),
  item('New: publish banner','PUT','/admin/banners/{{b10BannerId}}',200,admin,{...banner,status:'published',expectedVersion:1}),
  item('New: published banner public','GET','/banners',200,null,null,[test('Banner visible','pm.response.json().data.items.some(b=>b.id===pm.environment.get("b10BannerId"))')]),
  item('New: stale banner change denied','PUT','/admin/banners/{{b10BannerId}}',409,admin,{...banner,expectedVersion:1},[],'STALE_BANNER_VERSION'),
  item('New: archive banner','PUT','/admin/banners/{{b10BannerId}}',200,admin,{...banner,status:'archived',expectedVersion:2}),
  item('New: support reports denied','GET','/admin/reports/sales'+range,403,support,null,[],'FORBIDDEN'),
  item('New: buyer reports denied','GET','/admin/reports/sales'+range,403,buyer,null,[],'FORBIDDEN'),
  ...['sales','refunds','commissions','earnings','payouts','recoveries','balances'].map(kind=>item('New: finance '+kind+' report','GET','/admin/reports/'+kind+range,200,finance,null,[test('Fake source isolated',"pm.response.json().data.provider==='fake'")])),
  item('New: safe sales CSV export','GET','/admin/reports/sales'+range+'&format=csv',200,finance,null,["pm.test('CSV',()=>pm.expect(pm.response.headers.get('Content-Type')).to.include('text/csv'));","pm.test('Download',()=>pm.expect(pm.response.headers.get('Content-Disposition')).to.include('attachment')); "]),
  item('New: live source remains separate','GET','/admin/reports/sales?from={{b10From}}&to={{b10To}}&provider=paystack_live',200,admin,null,[test('Live source labelled',"pm.response.json().data.provider==='paystack_live'")]),
  item('New: invalid range denied','GET','/admin/reports/sales?from={{b10From}}&to={{b10From}}&provider=fake',400,admin,null,[],'INVALID_INPUT'),
  item('New: existing paid popularity','GET','/products?sort=popularity',200,null),
  item('New: existing related products','GET','/products/{{b10ProductId}}/related',200,null)
);
const collection=read(cp);collection.item=collection.item.filter(i=>i.name!=='B10');collection.item.push({name:'B10',item:items});save(cp,collection);
const environment=read(ep);for(const key of ['b10ProductId','b10OrderId','b10ImageId','b10BuyerToken','b10AdminToken','b10FinanceToken','b10SupportToken','b10OtherToken','b10ReviewId','b10BannerId','b10From','b10To'])if(!environment.values.some(v=>v.key===key))environment.values.push({key,value:'',enabled:true});save(ep,environment);
writeFileSync('docs/api/B10-request-index.md','# B10 manual request index\n\nRun guarded seed:b10:local (retained development) or seed:b10 (disposable MySQL) first. Populate its three fixture IDs; run B10 in order. Bodies, capture scripts and assertions are in the maintained collection.\n\n'+items.map((i,n)=>`${n+1}. **${i.name}**\n\n   \`${i.request.method} ${i.request.url}\`\n`).join('\n'));
const spec=read(sp),uuid={type:'string',format:'uuid'},version={type:'integer',minimum:1,maximum:4294967294};
const obj=properties=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
const reviewBody={rating:{type:'integer',minimum:1,maximum:5},body:{type:'string',minLength:10,maxLength:2000}};
const bannerBody={title:{type:'string',minLength:1,maxLength:150},body:{type:'string',minLength:1,maxLength:500},imageId:uuid,targetType:{type:'string',enum:['product','category']},targetId:uuid,status:{type:'string',enum:['draft','published','archived']},startsAt:{type:'string',format:'date-time',nullable:true},endsAt:{type:'string',format:'date-time',nullable:true}};
function define(method,path,summary,body,publicRoute=false,status=200){const full='/api/v1'+path;spec.paths[full]??={};const parameters=[...path.matchAll(/\{(\w+)\}/g)].map(m=>({in:'path',name:m[1],required:true,schema:uuid}));
 spec.paths[full][method]={summary,tags:['B10'],security:publicRoute?[]:[{bearerAuth:[]}],parameters,...(body?{requestBody:{required:true,content:{'application/json':{schema:body}}}}:{}),responses:{[status]:{description:'Success'},400:{description:'INVALID_INPUT'},401:{description:'UNAUTHENTICATED'},403:{description:'FORBIDDEN / REVIEW_NOT_ELIGIBLE'},404:{description:'NOT_FOUND'},409:{description:'REVIEW_EXISTS / STALE_REVIEW_VERSION / STALE_BANNER_VERSION'},422:{description:'EXPORT_TOO_LARGE / REPORT_TOO_LARGE'}}};}
define('get','/products/{id}/reviews','Public approved reviews for a visible product',null,true);define('post','/reviews','Create completed-purchase review',obj({...reviewBody,orderId:uuid,productId:uuid}),false,201);
define('patch','/reviews/{id}','Owner edit returns review to pending',obj({...reviewBody,expectedVersion:version}));define('get','/admin/reviews','Administrator review queue');
define('patch','/admin/reviews/{id}','Administrator moderation',obj({decision:{type:'string',enum:['approved','rejected']},expectedVersion:version,reasonCode:{type:'string',enum:['appropriate','spam','abuse','personal_data','irrelevant']}}));
define('get','/banners','Visible published banners in current UTC schedule',null,true);define('get','/admin/banners','Administrator banner management');define('post','/admin/banners','Create audited banner',obj(bannerBody),false,201);define('put','/admin/banners/{id}','Versioned banner replacement',obj({...bannerBody,expectedVersion:version}));
for(const path of ['/products/{id}/reviews','/banners','/admin/reviews','/admin/banners'])spec.paths['/api/v1'+path].get.parameters.push({in:'query',name:'after',schema:uuid},{in:'query',name:'limit',schema:{type:'integer',minimum:1,maximum:50,default:20}});
define('get','/admin/reports/{kind}','Admin/finance reports: UTC period events or explicitly current source balances');
const operation=spec.paths['/api/v1/admin/reports/{kind}'].get;operation.parameters[0].schema={type:'string',enum:['sales','refunds','commissions','earnings','payouts','recoveries','balances']};
operation.parameters.push(...['from','to'].map(name=>({in:'query',name,required:true,schema:{type:'string',format:'date-time'},description:'UTC Z, seconds precision; inclusive from, exclusive to; at most 31 days. Balances are current rather than historical.'})),{in:'query',name:'provider',required:true,schema:{type:'string',enum:['fake','paystack_test','paystack_live']}},{in:'query',name:'after',schema:uuid},{in:'query',name:'format',schema:{type:'string',enum:['json','csv'],default:'json'}});
operation.responses[200]={description:'Source-separated NGN report. JSON totals cover whole range, not current page; CSV complete up to 5000 rows.',content:{'application/json':{schema:{type:'object'}},'text/csv':{schema:{type:'string'}}}};save(sp,spec);
