import {readFileSync,writeFileSync} from 'node:fs';
const cp='postman/Legit_Hair_Backend.postman_collection.json',ep='postman/Local.postman_environment.json',sp='docs/api/openapi.json';
const read=p=>JSON.parse(readFileSync(p,'utf8')),save=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const customer='b07CustomerToken',other='b07OtherToken',admin='b07AdminToken',guest='b07GuestToken',tracking='b07OrderToken';
function item(name,method,path,status,credential,body,key,extra=[],code){
  const header=credential===guest?'X-Guest-Token':credential===tracking?'X-Order-Token':'Authorization';
  return {name,request:{method,url:`{{baseUrl}}/api/v1${path}`,auth:{type:'noauth'},description:'B07 fake-provider flow; no real payment. Reuse valid logins and existing B05/B06 setup when manually testing retained MariaDB. Use current basket versions and stocked product/price variables. Tests and endpoints new to B07 are labelled. See docs/api/B07.md.',
    header:[...(body?[{key:'Content-Type',value:'application/json'}]:[]),...(credential?[{key:header,value:header==='Authorization'?`Bearer {{${credential}}}`:`{{${credential}}}`}]:[]),...(key?[{key:'Idempotency-Key',value:key}]:[])],
    ...(body?{body:{mode:'raw',raw:JSON.stringify(body,null,2).replace(/"{{(b07PriceMinor|b07BasketVersion)}}"/g,'{{$1}}'),options:{raw:{language:'json'}}}}:{})},
    event:[{listen:'test',script:{type:'text/javascript',exec:[
      Array.isArray(status)?`pm.test('HTTP success',()=>pm.expect([${status.join(',')}]).to.include(pm.response.code));`:`pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,
      "pm.test('Request ID',()=>pm.expect(pm.response.json().meta.requestId).to.eql(pm.response.headers.get('x-request-id')));",
      ...(code?[`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`]:[]),...extra]}}]};
}
const capture=(key,field='id')=>`pm.environment.set('${key}',pm.response.json().data.${field});`;
const login=(name,token)=>item(`Setup: login ${name}`,'POST','/auth/login',200,null,{email:`b04.${name}@example.test`,password:'{{fixturePassword}}'},null,[capture(token,'accessToken')]);
const address={recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'};
const basketItem=(b,version)=>({basketId:`{{${b}}}`,productId:'{{b07ProductId}}',quantity:1,expectedVersion:version,expectedPriceMinor:'{{b07PriceMinor}}'});
const quote=(b,version)=>({basketId:`{{${b}}}`,expectedVersion:version,optionId:'{{b07DeliveryOptionId}}',address});
const order=(b,q)=>({basketId:`{{${b}}}`,quoteId:`{{${q}}}`,paymentMethod:'online'});
const verify={orderId:'{{b07OrderId}}',reference:'{{b07Reference}}'};
const signed=item('New: signed webhook schedules verification','POST','/payments/webhooks/paystack',200,null,{event:'charge.success',data:{reference:'{{b07Reference}}',amount:1}});
signed.event.unshift({listen:'prerequest',script:{type:'text/javascript',exec:[
  "const b07Crypto=require('crypto-js');",
  "const raw=pm.variables.replaceIn(pm.request.body.raw);",
  "pm.request.headers.upsert({key:'x-paystack-signature',value:b07Crypto.HmacSHA512(raw,'b07-public-synthetic-webhook-secret').toString()});"
]}});
const folder={name:'B07',item:[
  login('seller',customer),login('other',other),login('admin',admin),
  item('Setup: customer basket','POST','/baskets',[200,201],customer,{},null,[capture('b07BasketId'),capture('b07BasketVersion','version')]),
  item('Setup: seller item','POST','/baskets/items',200,customer,basketItem('b07BasketId','{{b07BasketVersion}}'),'b07-setup-item',[capture('b07BasketVersion','version')]),
  item('Setup: fresh quote','POST','/checkout/quotes',201,customer,quote('b07BasketId','{{b07BasketVersion}}'),'b07-setup-quote',[capture('b07QuoteId')]),
  item('Setup: reserved order','POST','/orders',201,customer,order('b07BasketId','b07QuoteId'),'b07-setup-order',[capture('b07OrderId')]),
  item('New: unpaid receipt denied','GET','/orders/{{b07OrderId}}/receipt',409,customer,null,null,[],'RECEIPT_NOT_READY'),
  item('New: initialize payment','POST','/payments/initialize',200,customer,{orderId:'{{b07OrderId}}'},'b07-payment-init',[capture('b07Reference','reference'),
    "pm.test('Fake mode only',()=>pm.expect(pm.response.json().data.provider).to.eql('fake'));"
  ]),
  item('New: replay initialization','POST','/payments/initialize',200,customer,{orderId:'{{b07OrderId}}'},'b07-payment-init',[
    "pm.test('Same reference',()=>pm.expect(pm.response.json().data.reference).to.eql(pm.environment.get('b07Reference')));"
  ]),
  item('New: changed initialization key denied','POST','/payments/initialize',409,customer,{orderId:'{{b07OrderId}}'},'b07-different-key',[],'IDEMPOTENCY_CONFLICT'),
  item('New: other customer cannot verify','POST','/payments/verify',404,other,verify,null,[],'NOT_FOUND'),
  item('New: callback tampering denied','POST','/payments/verify',400,customer,{...verify,status:'success',amountMinor:1},null,[],'INVALID_INPUT'),
  item('New: forged webhook denied','POST','/payments/webhooks/paystack',401,null,{event:'charge.success',data:{reference:'{{b07Reference}}'}},null,[],'INVALID_WEBHOOK_SIGNATURE'),
  signed,
  {...signed,name:'New: duplicate webhook acknowledged'},
  item('New: verify payment server-side','POST','/payments/verify',200,customer,verify,null,["pm.test('Paid',()=>pm.expect(pm.response.json().data.status).to.eql('paid'));"]),
  item('New: replay paid verification','POST','/payments/verify',200,customer,verify,null,["pm.test('Still paid',()=>pm.expect(pm.response.json().data.status).to.eql('paid'));"]),
  item('New: download paid receipt','GET','/orders/{{b07OrderId}}/receipt',200,customer,null,null,[
    "pm.test('Receipt attachment',()=>pm.expect(pm.response.headers.get('Content-Disposition')).to.include('attachment'));",
    "pm.test('NGN receipt',()=>pm.expect(pm.response.json().data.currency).to.eql('NGN'));"
  ]),
  item('New: other customer receipt denied','GET','/orders/{{b07OrderId}}/receipt',404,other,null,null,[],'NOT_FOUND'),
  item('New: staff receipt override denied','GET','/orders/{{b07OrderId}}/receipt',403,admin,null,null,[],'FORBIDDEN'),
  item('New: paid cancellation denied','PATCH','/orders/{{b07OrderId}}/status',409,customer,{status:'cancelled',expectedVersion:2,reasonCode:'customer_request'},null,[],'INVALID_ORDER_TRANSITION'),
  item('Setup: guest basket','POST','/baskets',201,null,{},null,[capture('b07GuestBasketId'),capture(guest,'guestToken')]),
  item('Setup: guest item','POST','/baskets/items',200,guest,basketItem('b07GuestBasketId',1),'b07-guest-item'),
  item('Setup: guest quote','POST','/checkout/quotes',201,guest,quote('b07GuestBasketId',2),'b07-guest-quote',[capture('b07GuestQuoteId')]),
  item('Setup: guest order','POST','/orders',201,guest,order('b07GuestBasketId','b07GuestQuoteId'),'b07-guest-order',[capture('b07GuestOrderId'),capture(tracking,'orderToken')]),
  item('New: initialize guest payment','POST','/payments/initialize',200,tracking,{orderId:'{{b07GuestOrderId}}',email:'guest@example.test'},'b07-guest-init',[capture('b07GuestReference','reference')]),
  item('New: verify guest payment','POST','/payments/verify',200,tracking,{orderId:'{{b07GuestOrderId}}',reference:'{{b07GuestReference}}'},null,["pm.test('Paid',()=>pm.expect(pm.response.json().data.status).to.eql('paid'));"]),
  item('New: guest receipt','GET','/orders/{{b07GuestOrderId}}/receipt',200,tracking),
  item('New: customer cannot download guest receipt','GET','/orders/{{b07GuestOrderId}}/receipt',404,customer,null,null,[],'NOT_FOUND'),
  item('New: basket secret cannot download guest receipt','GET','/orders/{{b07GuestOrderId}}/receipt',401,guest,null,null,[],'UNAUTHENTICATED'),
  item('New: unauthenticated receipt denied','GET','/orders/{{b07GuestOrderId}}/receipt',401,null,null,null,[],'UNAUTHENTICATED'),
  item('New: administrator review list','GET','/admin/payments/review',200,admin),
  item('New: customer review list denied','GET','/admin/payments/review',403,customer,null,null,[],'FORBIDDEN')
]};
const collection=read(cp);collection.item=collection.item.filter(f=>f.name!=='B07');collection.item.push(folder);save(cp,collection);
const env=read(ep);for(const k of [customer,other,admin,guest,tracking,'b07BasketId','b07BasketVersion','b07QuoteId','b07OrderId','b07Reference','b07GuestBasketId','b07GuestQuoteId','b07GuestOrderId','b07GuestReference']){
  env.values=env.values.filter(v=>v.key!==k);env.values.push({key:k,value:'',enabled:true});
}
for(const [k,value]of Object.entries({b07ProductId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',b07PriceMinor:'2500000',b07DeliveryOptionId:'12121212-1212-4212-8212-121212121212'})){
  env.values=env.values.filter(v=>v.key!==k);env.values.push({key:k,value,enabled:true});
}save(ep,env);
const spec=read(sp),uuid={type:'string',format:'uuid'},obj=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
function define(method,path,summary,body,kind='owner'){
  spec.paths[`/api/v1${path}`]??={};spec.paths[`/api/v1${path}`][method]={tags:['B07'],summary,
    description:'NGN only. Fake mode is synthetic, never payment evidence. Real verification occurs on the server outside transactions. See B07.md for exact status, idempotency, review and receipt behavior.',
    security:kind==='webhook'?[]:kind==='admin'?[{bearer:[]}]:[{bearer:[]},{OrderToken:[]}],
    parameters:[...(path.includes('{id}')?[{name:'id',in:'path',required:true,schema:uuid}]:[]),...(path==='/payments/initialize'?[{name:'Idempotency-Key',in:'header',required:true,schema:{type:'string',pattern:'^[A-Za-z0-9_-]{8,80}$'}}]:[]),...(kind==='webhook'?[{name:'x-paystack-signature',in:'header',required:true,schema:{type:'string',pattern:'^[a-fA-F0-9]{128}$'}}]:[]),...(kind==='admin'?[{name:'after',in:'query',schema:uuid}]:[])],
    ...(body?{requestBody:{required:true,content:{'application/json':{schema:body}}}}:{}),
    responses:Object.fromEntries([200,400,401,403,404,409,413,429,500,503].map(status=>[status,{description:status===200?'Safe success envelope; exact fields in B07.md':'Safe error envelope; codes in B07.md'}]))};
}
const init=obj({orderId:uuid,email:{type:'string',format:'email',maxLength:254}});init.required=['orderId'];
define('post','/payments/initialize','Persist one order payment reference and initialize hosted NGN checkout',init);
define('post','/payments/verify','Verify owned reference on the server; callback status is never proof',obj({orderId:uuid,reference:{type:'string',pattern:'^[A-Za-z0-9.=-]{8,80}$'}}));
define('post','/payments/webhooks/paystack','Authenticate exact raw SHA512 payload; persist and acknowledge reconciliation work',{type:'object',required:['event','data'],properties:{event:{type:'string'},data:{type:'object'}}},'webhook');
define('get','/orders/{id}/receipt','Download an owned immutable paid JSON receipt');
define('get','/admin/payments/review','Bounded administrator manual-review list with sanitized provider observations',null,'admin');
spec.info.version='0.7.0';save(sp,spec);
