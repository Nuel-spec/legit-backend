import {readFileSync,writeFileSync} from 'node:fs';
const cp='postman/Legit_Hair_Backend.postman_collection.json',ep='postman/Local.postman_environment.json',sp='docs/api/openapi.json';
const read=p=>JSON.parse(readFileSync(p,'utf8')),save=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const capture=(key,field='id')=>`pm.environment.set('${key}',pm.response.json().data.${field});`;
const test=(name,expr)=>`pm.test('${name}',()=>pm.expect(${expr}).to.eql(true));`;
function item(name,method,path,status,credential,body,key,extra=[],code){
  const header=credential?.includes('OrderToken')?'X-Order-Token':credential?.includes('BasketToken')?'X-Guest-Token':'Authorization';
  return {name,request:{method,url:`{{baseUrl}}/api/v1${path}`,auth:{type:'noauth'},
    description:'B08 approved seven-day returns; fake-only walkthrough. See docs/api/B08.md for retained MariaDB setup. IDs and credentials must come from the same order. Every request has its full route. No real refund/provider acceptance.',
    header:[...(body?[{key:'Content-Type',value:'application/json'}]:[]),...(credential?[{key:header,value:header==='Authorization'?`Bearer {{${credential}}}`:`{{${credential}}}`}]:[]),...(key?[{key:'Idempotency-Key',value:key}]:[])],
    ...(body?{body:{mode:'raw',raw:JSON.stringify(body,null,2).replace(/"{{(b08PriceMinor|b08BasketVersion|b08CancelBasketVersion)}}"/g,'{{$1}}'),options:{raw:{language:'json'}}}}:{})},
    event:[{listen:'test',script:{type:'text/javascript',exec:[
      Array.isArray(status)?`pm.test('HTTP success',()=>pm.expect(${JSON.stringify(status)}).to.include(pm.response.code));`:`pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,
      "pm.test('Request ID',()=>pm.expect(pm.response.json().meta.requestId).to.eql(pm.response.headers.get('x-request-id')));",
      ...(code?[`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`]:[]),...extra]}}]};
}
const customer='b08SellerToken',other='b08OtherToken',admin='b08AdminToken',guest='b08BasketToken',tracking='b08OrderToken';
const address={recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'};
const items=['seller','other','admin'].map((n,i)=>item(`Setup: login ${n}`,'POST','/auth/login',200,null,{email:`b04.${n}@example.test`,password:'{{fixturePassword}}'},null,[capture([customer,other,admin][i],'accessToken')]));
function setup(prefix,qty){
  const basket=`${prefix}BasketId`,bt=`${prefix}BasketToken`,ot=`${prefix}OrderToken`,order=`${prefix}OrderId`,quote=`${prefix}QuoteId`,reference=`${prefix}Reference`,version=`${prefix}BasketVersion`;
  items.push(
    item('Setup: '+prefix+' guest basket','POST','/baskets',201,null,{},null,[capture(basket),capture(bt,'guestToken'),capture(version,'version')]),
    item('Setup: '+prefix+' item','POST','/baskets/items',200,bt,{basketId:`{{${basket}}}`,productId:'{{b08ProductId}}',quantity:qty,expectedVersion:`{{${version}}}`,expectedPriceMinor:'{{b08PriceMinor}}'},`${prefix}-item`,[capture(version,'version')]),
    item('Setup: '+prefix+' quote','POST','/checkout/quotes',201,bt,{basketId:`{{${basket}}}`,expectedVersion:`{{${version}}}`,optionId:'{{b08DeliveryOptionId}}',address},`${prefix}-quote`,[capture(quote)]),
    item('Setup: '+prefix+' order','POST','/orders',201,bt,{basketId:`{{${basket}}}`,quoteId:`{{${quote}}}`,paymentMethod:'online'},`${prefix}-order`,[capture(order),capture(ot,'orderToken'),`pm.environment.set('${prefix}SuborderId',pm.response.json().data.suborders[0].id);`]),
    item('Setup: '+prefix+' payment initialize','POST','/payments/initialize',200,ot,{orderId:`{{${order}}}`,email:'guest@example.test'},`${prefix}-init`,[capture(reference,'reference')]),
    item('Setup: '+prefix+' payment verify','POST','/payments/verify',200,ot,{orderId:`{{${order}}}`,reference:`{{${reference}}}`},null,[test('Paid',"pm.response.json().data.status==='paid'")])
  );
}
setup('b08',2);
const status=(s,v)=>({status:s,expectedVersion:v,reasonCode:'company_update'});
const ret=(qty=1,kind='return',reason='defective',prefix='b08')=>({suborderId:`{{${prefix}SuborderId}}`,kind,reason,lines:[{productId:'{{b08ProductId}}',quantity:qty}]});
const review={decision:'approved',expectedVersion:1,reasonCode:'eligible'};
const inspection={expectedVersion:2,disposition:'not_resellable',reasonCode:'damaged'};
items.push(
  item('New: guest progress','GET','/orders/{{b08OrderId}}/fulfilment',200,tracking,null,null,[test('Paid progress',"pm.response.json().data.status==='paid'")]),
  item('New: other owner denied','GET','/orders/{{b08OrderId}}/fulfilment',404,other,null,null,[],'NOT_FOUND'),
  item('New: seller list own portions','GET','/seller/orders',200,customer),
  item('New: cross seller status denied','PATCH','/seller/orders/{{b08SuborderId}}/status',404,other,status('processing',1),null,[],'NOT_FOUND'),
  item('New: delivery jump denied','PATCH','/admin/fulfilment/{{b08SuborderId}}/status',409,admin,status('delivered',1),null,[],'INVALID_FULFILMENT_TRANSITION'),
  item('New: premature return denied','POST','/orders/{{b08OrderId}}/returns',409,tracking,ret(),'b08-early-return',[],'RETURN_NOT_DELIVERED'),
  item('New: seller processing','PATCH','/seller/orders/{{b08SuborderId}}/status',200,customer,{...status('processing',1),reasonCode:'seller_ready'}),
  item('New: seller shipment denied','PATCH','/seller/orders/{{b08SuborderId}}/status',403,customer,status('shipped',2),null,[],'FORBIDDEN'),
  item('New: admin shipment','PATCH','/admin/fulfilment/{{b08SuborderId}}/status',200,admin,status('shipped',2)),
  item('New: shipped cancellation denied','POST','/orders/{{b08OrderId}}/returns',409,tracking,ret(1,'cancellation','customer_request'),'b08-late-cancel',[],'CANCELLATION_CLOSED'),
  item('New: admin delivery','PATCH','/admin/fulfilment/{{b08SuborderId}}/status',200,admin,status('delivered',3)),
  item('New: partial return request','POST','/orders/{{b08OrderId}}/returns',201,tracking,ret(),'b08-return-one',[capture('b08ReturnId')]),
  item('New: identical return replay','POST','/orders/{{b08OrderId}}/returns',201,tracking,ret(),'b08-return-one',[test('Same request',"pm.response.json().data.id===pm.environment.get('b08ReturnId')")]),
  item('New: excessive return denied','POST','/orders/{{b08OrderId}}/returns',409,tracking,ret(2),'b08-return-over',[],'RETURN_QUANTITY_EXCEEDED'),
  item('New: other customer return denied','POST','/orders/{{b08OrderId}}/returns',404,other,ret(),'b08-other-return',[],'NOT_FOUND'),
  item('New: customer approval denied','PATCH','/admin/returns/{{b08ReturnId}}/review',403,customer,review,null,[],'FORBIDDEN'),
  item('New: admin approves partial return','PATCH','/admin/returns/{{b08ReturnId}}/review',200,admin,review,null,[test('Approved',"pm.response.json().data.status==='approved'")]),
  item('New: no refund before inspection','POST','/admin/returns/{{b08ReturnId}}/reconcile',200,admin,{},null,[test('Awaiting inspection',"pm.response.json().data.status==='approved' && pm.response.json().data.refund===null")]),
  item('New: damaged inspection no restock','POST','/admin/returns/{{b08ReturnId}}/inspection',200,admin,inspection),
  item('New: repeated inspection denied','POST','/admin/returns/{{b08ReturnId}}/inspection',409,admin,inspection,null,[],'STALE_RETURN_VERSION'),
  item('New: reconcile partial refund','POST','/admin/returns/{{b08ReturnId}}/reconcile',200,admin,{},null,[test('Refund succeeded',"pm.response.json().data.status==='succeeded'"),"pm.environment.set('b08RefundId',pm.response.json().data.refund.id);"]),
  item('New: repeat refund reconciliation','POST','/admin/returns/{{b08ReturnId}}/reconcile',200,admin,{},null,[test('Same refund',"pm.response.json().data.refund.id===pm.environment.get('b08RefundId')")]),
  item('New: remaining quantity return','POST','/orders/{{b08OrderId}}/returns',201,tracking,ret(),'b08-return-two',[capture('b08ReturnTwoId')]),
  item('New: approve remaining return','PATCH','/admin/returns/{{b08ReturnTwoId}}/review',200,admin,review),
  item('New: resellable inspection','POST','/admin/returns/{{b08ReturnTwoId}}/inspection',200,admin,{expectedVersion:2,disposition:'resellable',reasonCode:'inspection_passed'}),
  item('New: remaining refund','POST','/admin/returns/{{b08ReturnTwoId}}/reconcile',200,admin,{},null,[test('Succeeded',"pm.response.json().data.status==='succeeded'")]),
  item('New: owner outcomes and audit','GET','/orders/{{b08OrderId}}/fulfilment',200,tracking,null,null,[test('Both refunds complete',"pm.response.json().data.requests.length===2 && pm.response.json().data.requests.every(r=>r.status==='succeeded')")]),
  item('New: admin return list','GET','/admin/returns',200,admin),
  item('New: unauthenticated progress denied','GET','/orders/{{b08OrderId}}/fulfilment',401,null,null,null,[],'UNAUTHENTICATED'),
  item('New: basket token progress denied','GET','/orders/{{b08OrderId}}/fulfilment',401,guest,null,null,[],'UNAUTHENTICATED'),
  item('New: finance recovery exceeds seller net denied','POST','/admin/refunds/{{b08RefundId}}/recovery',409,admin,{amountMinor:9007199254740991,reason:'Synthetic prior payout finance review'},null,[],'RECOVERY_LIMIT_EXCEEDED'),
  item('New: finance recovery recorded','POST','/admin/refunds/{{b08RefundId}}/recovery',201,admin,{amountMinor:1,reason:'Synthetic prior payout finance review'}),
  item('New: finance recovery replay','POST','/admin/refunds/{{b08RefundId}}/recovery',201,admin,{amountMinor:1,reason:'Synthetic prior payout finance review'}),
  item('New: finance recovery list','GET','/admin/refunds/recoveries',200,admin,null,null,[test('Exact open recovery',"pm.response.json().data.totalOpenMinor==='1'")]),
  item('New: customer recovery list denied','GET','/admin/refunds/recoveries',403,customer,null,null,[],'FORBIDDEN')
);
setup('b08Cancel',1);
items.push(
  item('New: paid cancellation requested','POST','/orders/{{b08CancelOrderId}}/returns',201,'b08CancelOrderToken',ret(1,'cancellation','customer_request','b08Cancel'),'b08-cancel-request',[capture('b08CancelReturnId')]),
  item('New: approve cancellation','PATCH','/admin/returns/{{b08CancelReturnId}}/review',200,admin,review),
  item('New: cancellation refund','POST','/admin/returns/{{b08CancelReturnId}}/reconcile',200,admin,{},null,[test('Cancellation refunded',"pm.response.json().data.status==='succeeded'")]),
  item('New: cancelled portion cannot ship','PATCH','/admin/fulfilment/{{b08CancelSuborderId}}/status',409,admin,status('processing',2),null,[],'INVALID_FULFILMENT_TRANSITION'),
  item('New: cancelled owner progress','GET','/orders/{{b08CancelOrderId}}/fulfilment',200,'b08CancelOrderToken',null,null,[test('Cancelled',"pm.response.json().data.status==='cancelled'")])
);
const collection=read(cp);collection.item=collection.item.filter(f=>f.name!=='B08');collection.item.push({name:'B08',item:items});save(cp,collection);
const env=read(ep),keys=new Set();for(const i of items){for(const m of JSON.stringify(i).matchAll(/{{(b08\w+)}}/g))keys.add(m[1]);}
for(const key of keys){env.values=env.values.filter(v=>v.key!==key);env.values.push({key,value:'',enabled:true});}
for(const [key,value] of Object.entries({b08ProductId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',b08PriceMinor:'2500000',b08DeliveryOptionId:'12121212-1212-4212-8212-121212121212'})){
  env.values=env.values.filter(v=>v.key!==key);env.values.push({key,value,enabled:true});
}save(ep,env);
const spec=read(sp),uuid={type:'string',format:'uuid'},integer={type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER};
const obj=(properties,required=Object.keys(properties))=>({type:'object',additionalProperties:false,properties,required});
function define(method,path,summary,body,kind='admin',created=false){
  spec.paths[`/api/v1${path}`]??={};spec.paths[`/api/v1${path}`][method]={tags:['B08'],summary,
    description:'Approved B08 policy; seller status route id is a SUBORDER id. Order financial state stays paid; fulfilment is separate. See B08.md. Refund completion requires provider confirmation; no automatic resubmit after uncertainty.',
    security:kind==='owner'?[{bearer:[]},{OrderToken:[]}]:[{bearer:[]}],parameters:[...(path.includes('{id}')?[{name:'id',in:'path',required:true,schema:uuid}]:[]),
      ...((method==='post'&&path.endsWith('/returns'))||path.endsWith('/late')||path==='/admin/returns/orders/{id}'?[{name:'Idempotency-Key',in:'header',required:true,schema:{type:'string',pattern:'^[A-Za-z0-9_-]{8,80}$'}}]:[]),
      ...(['/seller/orders','/admin/returns','/admin/refunds/recoveries'].includes(path)?[{name:'after',in:'query',schema:uuid}]:[])],
    ...(body?{requestBody:{required:true,content:{'application/json':{schema:body}}}}:{}),responses:Object.fromEntries([created?201:200,400,401,403,404,409,413,429,500,503].map(s=>[s,{description:s<300?'Success envelope; exact response in B08.md':'Safe error envelope; error codes in B08.md'}]))};
}
const transition=obj({status:{type:'string',enum:['processing','ready_for_handoff','shipped','delivered','ready_for_pickup','collected']},expectedVersion:integer,reasonCode:{type:'string',enum:['company_update','seller_ready','delivery_confirmed','pickup_confirmed']},estimate:{type:'string',minLength:1,maxLength:200}},['status','expectedVersion','reasonCode']);
const requestBody=obj({suborderId:uuid,kind:{type:'string',enum:['return','cancellation']},reason:{type:'string',enum:['change_of_mind','wrong_item','damaged','defective','misdescribed','customer_request','failed_delivery']},lines:{type:'array',minItems:1,maxItems:50,items:obj({productId:uuid,quantity:{type:'integer',minimum:1,maximum:99}})},exceptionReason:{type:'string',minLength:5,maxLength:200}},['suborderId','kind','reason','lines']);
define('get','/orders/{id}/fulfilment','Owner progress, return outcomes and audit',null,'owner');
define('get','/seller/orders','Seller portions only',null,'seller');
define('patch','/seller/orders/{id}/status','Seller processing/handoff only, id is suborderId',transition,'seller');
define('patch','/admin/fulfilment/{id}/status','Administrator fulfilment transition, id is suborderId',transition);
define('get','/admin/fulfilment/{id}','Administrator order progress',null);
define('post','/orders/{id}/returns','Owner return or paid cancellation request',requestBody,'owner',true);
define('post','/admin/returns/orders/{id}','Administrator exception request',requestBody,'admin',true);
define('get','/admin/returns','Administrator requests',null);
define('patch','/admin/returns/{id}/review','Approve or reject request',obj({decision:{type:'string',enum:['approved','rejected']},expectedVersion:integer,reasonCode:{type:'string',enum:['eligible','ineligible','exception','cancel_approved']}}));
define('post','/admin/returns/{id}/inspection','Record receipt inspection and inventory disposition',obj({expectedVersion:integer,disposition:{type:'string',enum:['resellable','not_resellable']},reasonCode:{type:'string',enum:['inspection_passed','damaged','hygiene','missing']}}));
define('post','/admin/returns/{id}/reconcile','Attempt one due refund reconciliation; does not override lease/backoff',obj({}));
define('post','/admin/refunds/orders/{id}/late','Approve verified late-payment refund without fulfilment',obj({reasonCode:{type:'string',enum:['late_verified_payment']}}),'admin',true);
define('post','/admin/refunds/{id}/recovery','Record already-paid seller net amount for finance review',obj({amountMinor:integer,reason:{type:'string',minLength:5,maxLength:200}}),'admin',true);
define('get','/admin/refunds/recoveries','Bounded administrator finance recovery review and exact total',null);
spec.info.version='0.8.0';save(sp,spec);
writeFileSync('docs/api/B08-request-index.md','# B08 Postman request index\n\nEvery route is copy-ready. Setup is repeated B02/B05/B06/B07 functionality; New is B08. Full bodies, headers and assertions are in the maintained collection.\n\n'+items.map((i,n)=>`${n+1}. **${i.name}**\n\n   \`${i.request.method} ${i.request.url}\`\n`).join('\n'));
