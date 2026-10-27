import {readFileSync,writeFileSync} from 'node:fs';
const cp='postman/Legit_Hair_Backend.postman_collection.json',ep='postman/Local.postman_environment.json',sp='docs/api/openapi.json';
const read=p=>JSON.parse(readFileSync(p,'utf8')),save=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const customer='b06CustomerToken',other='b06OtherToken',admin='b06AdminToken',guest='b06GuestToken',tracking='b06OrderToken';
const product='dddddddd-dddd-4ddd-8ddd-dddddddddddd',company='ffffffff-ffff-4fff-8fff-ffffffffffff';
const address={recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'};
function item(name,method,path,status,credential,body,key,extra=[],code){
  const header=credential===guest?'X-Guest-Token':credential===tracking?'X-Order-Token':'Authorization';
  return {name,request:{method,url:`{{baseUrl}}/api/v1${path}`,auth:{type:'noauth'},description:'B06 synthetic disposable MySQL flow. For XAMPP use existing verified accounts, published stocked product IDs and current basket versions; never seed:test your development data. See docs/api/B06.md.',
    header:[...(body?[{key:'Content-Type',value:'application/json'}]:[]),...(credential?[{key:header,value:header==='Authorization'?`Bearer {{${credential}}}`:`{{${credential}}}`}]:[]),...(key?[{key:'Idempotency-Key',value:key}]:[])],
    ...(body?{body:{mode:'raw',raw:JSON.stringify(body,null,2),options:{raw:{language:'json'}}}}:{})},
    event:[{listen:'test',script:{type:'text/javascript',exec:[`pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,
      "pm.test('Request ID',()=>pm.expect(pm.response.json().meta.requestId).to.eql(pm.response.headers.get('x-request-id')));",
      ...(code?[`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`]:[]),...extra]}}]};
}
const capture=(key,field='id')=>`pm.environment.set('${key}',pm.response.json().data.${field});`;
const login=(name,token)=>item(`Login ${name}`,'POST','/auth/login',200,null,{email:`b04.${name}@example.test`,password:'{{fixturePassword}}'},null,[capture(token,'accessToken')]);
const set=(basket,id,version,price)=>({basketId:`{{${basket}}}`,productId:id,quantity:1,expectedVersion:version,expectedPriceMinor:price});
const quote=(basket,version)=>({basketId:`{{${basket}}}`,expectedVersion:version,optionId:'12121212-1212-4212-8212-121212121212',address});
const order=(basket,q,paymentMethod='online')=>({basketId:`{{${basket}}}`,quoteId:`{{${q}}}`,paymentMethod});
const cancel={status:'cancelled',expectedVersion:1,reasonCode:'customer_request'};
const failure={status:'failed',expectedVersion:1,reasonCode:'checkout_failure'};
const folder={name:'B06',item:[
  login('seller',customer),login('other',other),login('admin',admin),
  item('Public delivery configuration','GET','/checkout/options',200),
  item('Create customer basket','POST','/baskets',201,customer,{},null,[capture('b06BasketId')]),
  item('Set seller line','POST','/baskets/items',200,customer,set('b06BasketId',product,1,2500000),'b06-set-seller'),
  item('Set company line','POST','/baskets/items',200,customer,set('b06BasketId',company,2,750000),'b06-set-company'),
  item('Quote mixed basket','POST','/checkout/quotes',201,customer,quote('b06BasketId',3),'b06-quote',[capture('b06QuoteId')]),
  item('COD disabled','POST','/orders',400,customer,order('b06BasketId','b06QuoteId','cod'),'b06-cod-disabled',[],'COD_DISABLED'),
  item('Create reserved mixed order','POST','/orders',201,customer,order('b06BasketId','b06QuoteId'),'b06-create',[
    capture('b06OrderId'),"pm.test('Snapshots and commissions',()=>{const d=pm.response.json().data;pm.expect(d.totalMinor).to.eql(3750000);pm.expect(d.status).to.eql('pending_payment');pm.expect(d.suborders.length).to.eql(2);pm.expect(d.suborders.find(s=>s.sellerId!==null).commissionMinor).to.eql(250000);pm.expect(d.suborders.find(s=>s.sellerId===null).commissionMinor).to.eql(0);});"
  ]),
  item('Replay checkout','POST','/orders',201,customer,order('b06BasketId','b06QuoteId'),'b06-create',["pm.test('Same order',()=>pm.expect(pm.response.json().data.id).to.eql(pm.environment.get('b06OrderId')));"]),
  item('Changed checkout retry denied','POST','/orders',409,customer,{...order('b06BasketId','b06QuoteId'),quoteId:'11111111-1111-4111-8111-111111111111'},'b06-create',[],'IDEMPOTENCY_CONFLICT'),
  item('Read customer order','GET','/orders/{{b06OrderId}}',200,customer),
  item('Other customer denied','GET','/orders/{{b06OrderId}}',404,other,null,null,[],'NOT_FOUND'),
  item('Admin inspection','GET','/admin/orders/{{b06OrderId}}',200,admin),
  item('Paid transition denied','PATCH','/admin/orders/{{b06OrderId}}/status',400,admin,{status:'paid',expectedVersion:1,reasonCode:'administrative'},null,[],'INVALID_INPUT'),
  item('Customer failure transition denied','PATCH','/orders/{{b06OrderId}}/status',403,customer,failure,null,[],'FORBIDDEN'),
  item('Cancel customer order','PATCH','/orders/{{b06OrderId}}/status',200,customer,cancel),
  item('Repeated stale cancellation denied','PATCH','/orders/{{b06OrderId}}/status',409,customer,cancel,null,[],'STALE_ORDER_VERSION'),
  item('Cancelled order retained','GET','/orders/{{b06OrderId}}',200,customer,null,null,["pm.test('Cancelled',()=>pm.expect(pm.response.json().data.status).to.eql('cancelled'));"]),
  item('Create guest basket','POST','/baskets',201,null,{},null,[capture('b06GuestBasketId'),capture(guest,'guestToken')]),
  item('Set guest line','POST','/baskets/items',200,guest,set('b06GuestBasketId',product,1,2500000),'b06-guest-item'),
  item('Quote guest basket','POST','/checkout/quotes',201,guest,quote('b06GuestBasketId',2),'b06-guest-quote',[capture('b06GuestQuoteId')]),
  item('Create guest order','POST','/orders',201,guest,order('b06GuestBasketId','b06GuestQuoteId'),'b06-guest-order',[capture('b06GuestOrderId'),capture(tracking,'orderToken')]),
  item('Replay guest order credential','POST','/orders',201,guest,order('b06GuestBasketId','b06GuestQuoteId'),'b06-guest-order',[
    "pm.test('Same credential and order',()=>{const d=pm.response.json().data;pm.expect(d.id).to.eql(pm.environment.get('b06GuestOrderId'));pm.expect(d.orderToken).to.eql(pm.environment.get('b06OrderToken'));});"
  ]),
  item('Track guest order','GET','/orders/{{b06GuestOrderId}}',200,tracking),
  item('Guest basket secret cannot track order','GET','/orders/{{b06GuestOrderId}}',401,guest,null,null,[],'UNAUTHENTICATED'),
  item('Unauthenticated tracking denied','GET','/orders/{{b06GuestOrderId}}',401,null,null,null,[],'UNAUTHENTICATED'),
  item('Customer cannot read guest order','GET','/orders/{{b06GuestOrderId}}',404,customer,null,null,[],'NOT_FOUND'),
  item('Admin failure releases guest order','PATCH','/admin/orders/{{b06GuestOrderId}}/status',200,admin,failure),
  item('Failed order retained','GET','/orders/{{b06GuestOrderId}}',200,tracking,null,null,["pm.test('Failed',()=>pm.expect(pm.response.json().data.status).to.eql('failed'));"]),
  item('Terminal order cannot cancel','PATCH','/orders/{{b06GuestOrderId}}/status',409,tracking,{...cancel,expectedVersion:2},null,[],'INVALID_ORDER_TRANSITION')
]};
const collection=read(cp);collection.item=collection.item.filter(f=>f.name!=='B06');collection.item.push(folder);save(cp,collection);
const env=read(ep);for(const key of [customer,other,admin,guest,tracking,'b06BasketId','b06QuoteId','b06OrderId','b06GuestBasketId','b06GuestQuoteId','b06GuestOrderId']){
  env.values=env.values.filter(v=>v.key!==key);env.values.push({key,value:'',enabled:true});
}save(ep,env);
const spec=read(sp),uuid={type:'string',format:'uuid'},version={type:'integer',minimum:1,maximum:4294967294};
const obj=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
spec.components.securitySchemes.OrderToken={type:'apiKey',in:'header',name:'X-Order-Token'};
const response={description:'Order snapshot with current lifecycle status and version. See B06.md for the complete snapshot and retry semantics.',content:{'application/json':{schema:{type:'object',required:['data','meta'],properties:{data:{type:'object',required:['id','status','version','suborders','policy','totalMinor','expiresAt'],properties:{id:uuid,status:{type:'string',enum:['pending_payment','cancelled','failed','expired']},version,suborders:{type:'array',items:{type:'object'}},policy:{type:'object'},totalMinor:{type:'integer'},expiresAt:{type:'string',format:'date-time'},orderToken:{type:'string',description:'Only guest creation/replay; never reads',pattern:'^[A-Za-z0-9_-]{43}$'}}},meta:{$ref:'#/components/schemas/Meta'}}}}}};
function define(method,path,summary,body,create=false){
  const params=[...(path.includes('{id}')?[{name:'id',in:'path',required:true,schema:uuid}]:[]),...(create?[{name:'Idempotency-Key',in:'header',required:true,schema:{type:'string',pattern:'^[A-Za-z0-9_-]{8,80}$'}}]:[])];
  spec.paths[`/api/v1${path}`]??={};
  spec.paths[`/api/v1${path}`][method]={tags:['B06'],summary,description:'NGN only; COD disabled. Customers use Bearer; guest creation uses X-Guest-Token, tracking/cancellation uses X-Order-Token. Admin routes require administrator Bearer. No payment confirmation or fulfilment transitions.',
    security:create?[{bearer:[]},{guestBasket:[]}]:path.startsWith('/admin')?[{bearer:[]}]:[{bearer:[]},{OrderToken:[]}],parameters:params,
    ...(body?{requestBody:{required:true,content:{'application/json':{schema:body}}}}:{}),responses:{[create?'201':'200']:response,
      ...Object.fromEntries([400,401,403,404,409,429,500].map(code=>[code,{description:'Safe error envelope; exact codes and meaning in B06.md'}]))}};
}
define('post','/orders','Atomically reserve a validated quote and create one immutable order',obj({basketId:uuid,quoteId:uuid,paymentMethod:{type:'string',enum:['online','cod'],description:'cod always rejected with COD_DISABLED'}}),true);
define('get','/orders/{id}','Read an owned order; overdue pending reservations expire on read');
const transition=obj({status:{type:'string',enum:['cancelled','failed']},expectedVersion:version,reasonCode:{type:'string',enum:['customer_request','administrative','checkout_failure']}});
define('patch','/orders/{id}/status','Cancel an owned unpaid order; only customer_request/cancelled allowed',transition);
define('get','/admin/orders/{id}','Administrator order inspection');
define('patch','/admin/orders/{id}/status','Administrator unpaid cancellation or failure with stock release',transition);
spec.info.version='0.6.0';save(sp,spec);
