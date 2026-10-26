import { readFileSync, writeFileSync } from 'node:fs';
const collectionPath='postman/Legit_Hair_Backend.postman_collection.json', envPath='postman/Local.postman_environment.json', specPath='docs/api/openapi.json';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const save=(path,value)=>writeFileSync(path,JSON.stringify(value,null,2)+'\n');
const headers=token=>token?[{key:token==='b05GuestToken'||token==='b05OtherGuestToken'?'X-Guest-Token':'Authorization',value:token==='b05GuestToken'||token==='b05OtherGuestToken'?`{{${token}}}`:`Bearer {{${token}}}`}]:[];
function item(name,method,path,status,token,body,extra=[],code,key){
  return {name,request:{method,url:`{{baseUrl}}/api/v1${path}`,auth:{type:'noauth'},description:'B05 synthetic fixture flow. Run in order after seed:test. See docs/api/B05.md for exact auth, retry/version and expiry behavior.',
    header:[...(body?[{key:'Content-Type',value:'application/json'}]:[]),...headers(token),...(key?[{key:'Idempotency-Key',value:key}]:[])],
    ...(body?{body:{mode:'raw',raw:JSON.stringify(body,null,2),options:{raw:{language:'json'}}}}:{})},
    event:[{listen:'test',script:{type:'text/javascript',exec:[
      `pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,
      ...(status===204?[]:["pm.test('Request envelope',()=>pm.expect(pm.response.json().meta.requestId).to.eql(pm.response.headers.get('x-request-id')));"]),
      ...(code?[`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`]:[]),...extra
    ]}}]};
}
const capture=(variable,field='id')=>`pm.environment.set('${variable}',pm.response.json().data.${field});`;
const login=(name,token)=>item(`Login ${name}`,'POST','/auth/login',200,null,{email:`b04.${name}@example.test`,password:'{{fixturePassword}}'},[capture(token,'accessToken')]);
const customer='b05CustomerToken',guest='b05GuestToken',other='b05OtherToken',admin='b05AdminToken',otherGuest='b05OtherGuestToken';
const product='dddddddd-dddd-4ddd-8ddd-dddddddddddd',company='ffffffff-ffff-4fff-8fff-ffffffffffff',ikeja='12121212-1212-4212-8212-121212121212',pickup='16161616-1616-4616-8616-161616161616';
const address={recipient:'Synthetic Buyer',phone:'+2348000000000',line1:'1 Synthetic Street',line2:'',city:'Ikeja',state:'Lagos',country:'NG'};
const set=(basketId,productId,quantity,expectedVersion,expectedPriceMinor)=>({basketId:`{{${basketId}}}`,productId,quantity,expectedVersion,expectedPriceMinor});
const quote=(basketId,expectedVersion,extra={})=>({basketId:`{{${basketId}}}`,expectedVersion,optionId:ikeja,address,...extra});
const merge={basketId:'{{b05CustomerBasketId}}',guestBasketId:'{{b05GuestBasketId}}',guestToken:'{{b05GuestToken}}',expectedVersion:3,expectedGuestVersion:2};
const pickupBody={code:'b05-test-pickup',kind:'pickup',name:'Synthetic test pickup',city:'Ikeja',address:'2 Synthetic Street',feeMinor:25000,estimate:'Synthetic test only',active:true};
const collection=read(collectionPath);
collection.item=collection.item.filter(f=>!['B05','B05 foundation','B05 manual expiry'].includes(f.name));
const folder={name:'B05',item:[
  login('seller',customer),login('other',other),login('admin',admin),
  item('Public delivery options and unset USD','GET','/checkout/options',200,null,null,[
    "pm.test('Four sample zones; pickup inactive',()=>{const d=pm.response.json().data;pm.expect(d.options.length).to.eql(4);pm.expect(d.options.every(o=>o.kind==='delivery'&&o.feeMinor===500000)).to.eql(true);pm.expect(d.settings.ngnMinorPerUsd).to.eql(null);});"
  ]),
  item('Missing basket authentication','POST','/baskets/items',401,null,set('b05GuestBasketId',product,1,1,2500000),[],'UNAUTHENTICATED','b05-no-auth'),
  item('Create guest basket','POST','/baskets',201,null,{},[capture('b05GuestBasketId'),capture(guest,'guestToken')]),
  item('Create isolated second guest','POST','/baskets',201,null,{},[capture('b05OtherGuestBasketId'),capture(otherGuest,'guestToken')]),
  item('Owned guest basket','GET','/baskets/{{b05GuestBasketId}}',200,guest,null,["pm.test('Secret omitted',()=>pm.expect(pm.response.json().data).not.to.have.property('guestToken'));"]),
  item('Other guest denied','GET','/baskets/{{b05GuestBasketId}}',404,otherGuest,null,[],'NOT_FOUND'),
  item('Malformed quantity denied','POST','/baskets/items',400,guest,set('b05GuestBasketId',product,100,1,2500000),[],'INVALID_INPUT','b05-invalid-qty'),
  item('Set guest quantity two','POST','/baskets/items',200,guest,set('b05GuestBasketId',product,2,1,2500000),["pm.test('Quantity/version',()=>{const d=pm.response.json().data;pm.expect(d.quantity).to.eql(2);pm.expect(d.version).to.eql(2);});"],null,'b05-guest-item'),
  item('Replay guest item safely','POST','/baskets/items',200,guest,set('b05GuestBasketId',product,2,1,2500000),["pm.test('Still version two',()=>pm.expect(pm.response.json().data.version).to.eql(2));"],null,'b05-guest-item'),
  item('Changed item retry denied','POST','/baskets/items',409,guest,set('b05GuestBasketId',product,3,1,2500000),[],'IDEMPOTENCY_CONFLICT','b05-guest-item'),
  item('Create customer basket','POST','/baskets',201,customer,{},[capture('b05CustomerBasketId')]),
  item('Empty basket quote denied','POST','/checkout/quotes',409,customer,quote('b05CustomerBasketId',1),[],'EMPTY_BASKET','b05-empty-quote'),
  item('Set customer seller product','POST','/baskets/items',200,customer,set('b05CustomerBasketId',product,1,1,2500000),[],null,'b05-customer-item'),
  item('Set customer company product','POST','/baskets/items',200,customer,set('b05CustomerBasketId',company,1,2,750000),[],null,'b05-company-item'),
  item('Other customer basket denied','GET','/baskets/{{b05CustomerBasketId}}',404,other,null,[],'NOT_FOUND'),
  item('Incorrect expected price denied','POST','/baskets/items',409,customer,set('b05CustomerBasketId',product,1,3,1),[],'PRICE_CHANGED','b05-wrong-price'),
  item('Unsupported state denied','POST','/checkout/quotes',400,customer,quote('b05CustomerBasketId',3,{address:{...address,state:'Ogun'}}),[],'UNSUPPORTED_ADDRESS','b05-outside-lagos'),
  item('Unconfigured pickup denied','POST','/checkout/quotes',400,customer,{basketId:'{{b05CustomerBasketId}}',expectedVersion:3,optionId:pickup},[],'DELIVERY_OPTION_UNAVAILABLE','b05-inactive-pickup'),
  item('Quote guest delivery','POST','/checkout/quotes',201,guest,quote('b05GuestBasketId',2),[capture('b05GuestQuoteId'),"pm.test('Guest NGN total',()=>pm.expect(pm.response.json().data.totalMinor).to.eql(5500000));"],null,'b05-guest-quote'),
  item('Other guest quote denied','GET','/checkout/quotes/{{b05GuestQuoteId}}',404,otherGuest,null,[],'NOT_FOUND'),
  item('Merge guest after login','POST','/baskets/merge',200,customer,merge,["pm.test('Merged once',()=>pm.expect(pm.response.json().data.version).to.eql(4));"],null,'b05-merge'),
  item('Replay merge safely','POST','/baskets/merge',200,customer,merge,["pm.test('Same merged version',()=>pm.expect(pm.response.json().data.version).to.eql(4));"],null,'b05-merge'),
  item('Consumed guest denied','GET','/baskets/{{b05GuestBasketId}}',410,guest,null,[],'BASKET_MERGED'),
  item('Read merged quantities','GET','/baskets/{{b05CustomerBasketId}}',200,customer,null,[`pm.test('No duplicate quantity',()=>{const d=pm.response.json().data;pm.expect(d.items.length).to.eql(2);pm.expect(d.items.find(i=>i.productId==='${product}').quantity).to.eql(3);pm.expect(d.itemsSubtotalMinor).to.eql(8250000);});`]),
  item('Quote mixed seller basket once','POST','/checkout/quotes',201,customer,quote('b05CustomerBasketId',4),[capture('b05QuoteId'),
    "pm.test('One fee and exact allocation',()=>{const d=pm.response.json().data;pm.expect(d.deliveryFeeMinor).to.eql(500000);pm.expect(d.totalMinor).to.eql(8750000);pm.expect(d.allocations.reduce((s,p)=>s+p.deliveryFeeMinor,0)).to.eql(500000);pm.expect(d).not.to.have.property('indicativeUsd');});"
  ],null,'b05-mixed-quote'),
  item('Replay quote safely','POST','/checkout/quotes',201,customer,quote('b05CustomerBasketId',4),["pm.test('Same quote ID',()=>pm.expect(pm.response.json().data.id).to.eql(pm.environment.get('b05QuoteId')));"],null,'b05-mixed-quote'),
  item('Changed quote retry denied','POST','/checkout/quotes',409,customer,quote('b05CustomerBasketId',4,{address:{...address,line1:'Different synthetic street'}}),[],'IDEMPOTENCY_CONFLICT','b05-mixed-quote'),
  item('Inspect valid quote','GET','/checkout/quotes/{{b05QuoteId}}',200,customer),
  item('Other customer quote denied','GET','/checkout/quotes/{{b05QuoteId}}',404,other,null,[],'NOT_FOUND'),
  item('Customer rate administration denied','PUT','/admin/checkout-settings',403,customer,{ngnMinorPerUsd:160000,expectedVersion:1},[],'FORBIDDEN'),
  item('Inspect admin rate settings','GET','/admin/checkout-settings',200,admin),
  item('Set synthetic indicative rate','PUT','/admin/checkout-settings',200,admin,{ngnMinorPerUsd:160000,expectedVersion:1},["pm.test('Rate version',()=>pm.expect(pm.response.json().data.version).to.eql(2));"]),
  item('Rate change invalidates old quote','GET','/checkout/quotes/{{b05QuoteId}}',409,customer,null,[],'QUOTE_STALE'),
  item('Quote indicative USD only','POST','/checkout/quotes',201,customer,quote('b05CustomerBasketId',4),[capture('b05UsdQuoteId'),
    "pm.test('NGN charge with indicative USD cents',()=>{const d=pm.response.json().data;pm.expect(d.currency).to.eql('NGN');pm.expect(d.totalMinor).to.eql(8750000);pm.expect(d.indicativeUsd.totalMinor).to.eql(5469);pm.expect(d.indicativeUsd.indicative).to.eql(true);});"
  ],null,'b05-usd-quote'),
  item('Stale rate edit denied','PUT','/admin/checkout-settings',409,admin,{ngnMinorPerUsd:170000,expectedVersion:1},[],'STALE_CONFIGURATION_VERSION'),
  item('Zero quantity denied','POST','/baskets/items',400,customer,set('b05CustomerBasketId',product,0,4,2500000),[],'INVALID_INPUT','b05-zero-quantity'),
  item('Remove company item','DELETE',`/baskets/{{b05CustomerBasketId}}/items/${company}`,200,customer,{expectedVersion:4},[],null,'b05-remove-company'),
  item('Replay removal safely','DELETE',`/baskets/{{b05CustomerBasketId}}/items/${company}`,200,customer,{expectedVersion:4},["pm.test('Removal version unchanged',()=>pm.expect(pm.response.json().data.version).to.eql(5));"],null,'b05-remove-company'),
  item('Basket edit invalidates quote','GET','/checkout/quotes/{{b05UsdQuoteId}}',409,customer,null,[],'QUOTE_STALE'),
  item('Admin inspect inactive sample pickup','GET','/admin/delivery-options',200,admin,null,[`pm.test('Owner sample remains inactive',()=>pm.expect(pm.response.json().data.find(o=>o.id==='${pickup}').active).to.eql(false));`]),
  item('Create synthetic pickup for testing','POST','/admin/delivery-options',201,admin,pickupBody,[capture('b05TestPickupId')]),
  item('Quote configured synthetic pickup','POST','/checkout/quotes',201,customer,{basketId:'{{b05CustomerBasketId}}',expectedVersion:5,optionId:'{{b05TestPickupId}}'},[capture('b05PickupQuoteId'),"pm.test('Pickup fee',()=>pm.expect(pm.response.json().data.totalMinor).to.eql(7525000));"],null,'b05-test-pickup-quote'),
  item('Pickup delivery-address injection denied','POST','/checkout/quotes',400,customer,quote('b05CustomerBasketId',5,{optionId:'{{b05TestPickupId}}'}),[],'INVALID_INPUT','b05-pickup-address'),
  item('Disable synthetic test pickup','PUT','/admin/delivery-options/{{b05TestPickupId}}',200,admin,{...pickupBody,active:false,expectedVersion:1}),
  item('Disabled pickup quote stale','GET','/checkout/quotes/{{b05PickupQuoteId}}',409,customer,null,[],'QUOTE_STALE'),
  item('Pickup activation without address denied','PUT',`/admin/delivery-options/${pickup}`,400,admin,{...pickupBody,code:'sample-pickup',address:null,feeMinor:null,expectedVersion:1},[],'INVALID_INPUT'),
  item('Duplicate zone code denied','POST','/admin/delivery-options',409,admin,{...pickupBody,code:'ikeja'},[],'DELIVERY_CODE_EXISTS'),
  item('Unset indicative rate','PUT','/admin/checkout-settings',200,admin,{ngnMinorPerUsd:null,expectedVersion:2}),
  item('Quote without USD after unset','POST','/checkout/quotes',201,customer,quote('b05CustomerBasketId',5),["pm.test('USD omitted',()=>pm.expect(pm.response.json().data).not.to.have.property('indicativeUsd'));"],null,'b05-no-usd-quote'),
  item('Remove final customer item','DELETE',`/baskets/{{b05CustomerBasketId}}/items/${product}`,200,customer,{expectedVersion:5},[],null,'b05-remove-final'),
  item('Empty basket remains unquotable','POST','/checkout/quotes',409,customer,quote('b05CustomerBasketId',6),[],'EMPTY_BASKET','b05-empty-final'),
  item('Read empty customer basket','GET','/baskets/{{b05CustomerBasketId}}',200,customer,null,["pm.test('Empty items',()=>pm.expect(pm.response.json().data.items.length).to.eql(0));"]),
  item('Prepare isolated expiry basket','POST','/baskets/items',200,otherGuest,set('b05OtherGuestBasketId',product,1,1,2500000),[],null,'b05-expiry-item'),
  item('Create quote for optional manual expiry check','POST','/checkout/quotes',201,otherGuest,quote('b05OtherGuestBasketId',2),[capture('b05ExpiryQuoteId')],null,'b05-expiry-quote'),
  item('Logout customer session','POST','/auth/logout',204,customer),
  item('Revoked customer session denied','GET','/baskets/{{b05CustomerBasketId}}',401,customer,null,[],'UNAUTHENTICATED')
]};
collection.item.push(folder,{name:'B05 manual expiry',item:[item('After 15 minutes inspect untouched guest quote','GET','/checkout/quotes/{{b05ExpiryQuoteId}}',409,otherGuest,null,[],'QUOTE_EXPIRED')]});
save(collectionPath,collection);
const env=read(envPath);
for(const key of [customer,other,admin,guest,otherGuest,'b05GuestBasketId','b05OtherGuestBasketId','b05CustomerBasketId','b05GuestQuoteId','b05QuoteId','b05UsdQuoteId','b05TestPickupId','b05PickupQuoteId','b05ExpiryQuoteId']){
  env.values=env.values.filter(e=>e.key!==key);env.values.push({key,value:'',enabled:true});
}
save(envPath,env);

const spec=read(specPath),uuid={type:'string',format:'uuid'},version={type:'integer',minimum:1,maximum:4294967294},money={type:'integer',minimum:0,maximum:9007199254740991};
const str={type:'string'},price={type:'integer',minimum:1,maximum:1000000000000},quantity={type:'integer',minimum:1,maximum:99};
const obj=(properties,required=Object.keys(properties))=>({type:'object',additionalProperties:false,required,properties});
const nullable=schema=>({...schema,nullable:true});
const identity={id:uuid,ownerType:{type:'string',enum:['guest','customer']},version,currency:{type:'string',enum:['NGN']}};
const addressSchema=obj({recipient:{...str,minLength:1,maxLength:100},phone:{...str,pattern:'^\\+?[0-9 ()-]{7,24}$'},line1:{...str,minLength:1,maxLength:200},line2:{...str,maxLength:200},city:{...str,minLength:1,maxLength:80},state:{...str,minLength:1,maxLength:80},country:{type:'string',enum:['NG']}},['recipient','phone','line1','city','state','country']);
const optionInput=obj({code:{...str,pattern:'^[a-z0-9]+(?:-[a-z0-9]+)*$',maxLength:80},kind:{type:'string',enum:['delivery','pickup']},name:{...str,minLength:1,maxLength:150},city:{...str,minLength:1,maxLength:80},address:nullable({...str,minLength:1,maxLength:500}),feeMinor:nullable({...money,maximum:1000000000000}),estimate:{...str,minLength:1,maxLength:150},active:{type:'boolean'}});
const optionResult=obj({id:uuid,...optionInput.properties,version});
const settings=obj({ngnMinorPerUsd:nullable(price),version,updatedAt:{type:'string',format:'date-time'}});
const basketItem=obj({productId:uuid,quantity,acknowledgedPriceMinor:price,currentPriceMinor:nullable(price),name:nullable(str),available:{type:'boolean'},priceChanged:{type:'boolean'}});
const basketDetail=obj({...identity,items:{type:'array',maxItems:50,items:basketItem},itemsSubtotalMinor:nullable(money),canQuote:{type:'boolean'}});
const quoteLine=obj({productId:uuid,name:str,sellerId:nullable(uuid),quantity,unitPriceMinor:price,lineTotalMinor:money,productVersion:version});
const quoteResult=obj({id:uuid,basketId:uuid,basketVersion:version,currency:{type:'string',enum:['NGN']},items:{type:'array',minItems:1,maxItems:50,items:quoteLine},itemsSubtotalMinor:money,deliveryFeeMinor:money,totalMinor:money,
  allocations:{type:'array',items:obj({sellerId:nullable(uuid),itemsSubtotalMinor:money,deliveryFeeMinor:money})},allocationPolicy:{type:'string',enum:['item_subtotal_largest_remainder']},
  fulfilment:obj({optionId:uuid,kind:{type:'string',enum:['delivery','pickup']},name:str,city:str,estimate:str,address:{oneOf:[addressSchema,str],nullable:true}}),optionVersion:version,settingsVersion:version,
  createdAt:{type:'string',format:'date-time'},expiresAt:{type:'string',format:'date-time'},
  indicativeUsd:obj({currency:{type:'string',enum:['USD']},totalMinor:money,ngnMinorPerUsd:price,rateUpdatedAt:{type:'string',format:'date-time'},indicative:{type:'boolean',enum:[true]}})},
  ['id','basketId','basketVersion','currency','items','itemsSubtotalMinor','deliveryFeeMinor','totalMinor','allocations','allocationPolicy','fulfilment','optionVersion','settingsVersion','createdAt','expiresAt']);
const error=obj({error:obj({code:str,message:str}),meta:{$ref:'#/components/schemas/Meta'}});
spec.components.securitySchemes.guestBasket={type:'apiKey',in:'header',name:'X-Guest-Token',description:'Owning guest credential. Cannot combine with Bearer; merge carries its guest credential in the body instead.'};
spec.components.schemas.BasketDetail=basketDetail;spec.components.schemas.CheckoutQuote=quoteResult;
function define(method,path,summary,body,result,status=200,access='owner',key=false){
  const response=(description,schema)=>({description,content:{'application/json':{schema}}});
  const op={summary,description:'See docs/api/B05.md for exact authorization, validation, price acknowledgement, allocation, expiry and durable replay semantics.',
    security:access==='public'?[]:access==='optional'?[{},{bearer:[]}]:access==='admin'||access==='customer'?[{bearer:[]}]:[{bearer:[]},{guestBasket:[]}],parameters:[],
    responses:{[status]:response('Success',obj({data:result,meta:{$ref:'#/components/schemas/Meta'}})),
      ...Object.fromEntries([400,401,403,404,409,410,413,429,500,503].map(code=>[code,response('Safe error; see B05.md',error)]))}};
  for(const name of ['id','productId'])if(path.includes(`{${name}}`))op.parameters.push({name,in:'path',required:true,schema:uuid});
  if(key)op.parameters.push({name:'Idempotency-Key',in:'header',required:true,schema:{type:'string',pattern:'^[A-Za-z0-9_-]{8,80}$'}});
  if(body)op.requestBody={required:true,content:{'application/json':{schema:body}}};
  spec.paths[`/api/v1${path}`]??={};spec.paths[`/api/v1${path}`][method]=op;return op;
}
const create=define('post','/baskets','Create guest basket or get/create the current customer basket',obj({}),obj({...identity,guestToken:{type:'string',pattern:'^[A-Za-z0-9_-]{43}$',description:'Only on guest creation; secret returned once'}},Object.keys(identity)),201,'optional');
create.responses[200]={...create.responses[201],description:'Existing customer basket; guestToken omitted'};
define('get','/baskets/{id}','Read owned basket with current availability and price-change flags',null,basketDetail);
define('post','/baskets/items','Set absolute quantity and acknowledge current server price',obj({basketId:uuid,productId:uuid,quantity,expectedVersion:version,expectedPriceMinor:price}),obj({...identity,productId:uuid,quantity,unitPriceMinor:price}),200,'owner',true);
define('delete','/baskets/{id}/items/{productId}','Remove owned item even if unavailable',obj({expectedVersion:version}),obj({...identity,removedProductId:uuid}),200,'owner',true);
define('post','/baskets/merge','Explicit post-login atomic merge; consume guest credential',obj({basketId:uuid,guestBasketId:uuid,guestToken:{type:'string',pattern:'^[A-Za-z0-9_-]{43}$'},expectedVersion:version,expectedGuestVersion:version}),obj({...identity,mergedGuestBasketId:uuid,itemCount:{type:'integer',minimum:0,maximum:50}}),200,'customer',true);
define('get','/checkout/options','Active Lagos options and indicative rate; sample pickup initially inactive',null,obj({options:{type:'array',items:optionResult},settings,currency:{type:'string',enum:['NGN']},quoteLifetimeSeconds:{type:'integer',enum:[900]},deliveryFeeBasis:{type:'string',enum:['once_per_basket']},allocationPolicy:{type:'string',enum:['item_subtotal_largest_remainder']}}),200,'public');
define('post','/checkout/quotes','Snapshot authoritative NGN prices and one delivery fee, valid for 15 minutes',obj({basketId:uuid,expectedVersion:version,optionId:uuid,address:addressSchema},['basketId','expectedVersion','optionId']),quoteResult,201,'owner',true);
define('get','/checkout/quotes/{id}','Check owned quote against expiry, basket, catalogue and configuration',null,quoteResult);
define('get','/admin/delivery-options','Administrator options including inactive pickup',null,{type:'array',items:optionResult},200,'admin');
define('post','/admin/delivery-options','Create administrator-managed Lagos zone or pickup',optionInput,optionResult,201,'admin');
define('put','/admin/delivery-options/{id}','Replace option with version check and audit',obj({...optionInput.properties,expectedVersion:version}),optionResult,200,'admin');
define('get','/admin/checkout-settings','Inspect indicative rate and timestamp',null,settings,200,'admin');
define('put','/admin/checkout-settings','Set/unset NGN minor units per USD; never changes settlement currency',obj({ngnMinorPerUsd:nullable(price),expectedVersion:version}),settings,200,'admin');
spec.info.version='0.5.0';
spec.info.description+=' B05 baskets, explicit login merge and 15-minute Lagos delivery quotes; USD is indicative only. See B05.md.';
save(specPath,spec);
