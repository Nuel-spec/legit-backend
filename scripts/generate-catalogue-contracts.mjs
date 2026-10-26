import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import sharp from 'sharp';
const save=(path,data)=>writeFileSync(path,JSON.stringify(data,null,2)+'\n');
mkdirSync('postman/fixtures',{recursive:true});
await sharp({create:{width:4,height:4,channels:3,background:'red'}}).png().toFile('postman/fixtures/synthetic.png');
const collectionPath='postman/Legit_Hair_Backend.postman_collection.json',collection=JSON.parse(readFileSync(collectionPath,'utf8'));
const input={categoryId:'{{catalogueCategoryId}}',name:'Synthetic Wig',description:'Synthetic catalogue fixture',priceMinor:2500000,brand:'Test',colour:'Black',sizeMetadata:'Long',lowStockThreshold:2};
const item=(name,method,path,body,status,token=null,code=null,extra=[],key=null,file=false)=>({name,
  request:{method,url:`{{baseUrl}}/api/v1${path}`,auth:{type:'noauth'},
    description:'B04. Build, seed:test, then node scripts/serve-b04-test.mjs. Run B04 in order. For binary upload choose postman/fixtures/synthetic.png. See docs/api/B04.md.',
    header:[...(body||file?[{key:'Content-Type',value:file?'image/png':'application/json'}]:[]),...(token?[{key:'Authorization',value:`Bearer {{${token}}}`}]:[]),...(key?[{key:'Idempotency-Key',value:key}]:[])],
    ...(file?{body:{mode:'file',file:{src:'postman/fixtures/synthetic.png'}}}:body?{body:{mode:'raw',raw:JSON.stringify(body,null,2),options:{raw:{language:'json'}}}}:{})},
  event:[{listen:'test',script:{type:'text/javascript',exec:[
    `pm.test('HTTP ${status}',()=>pm.response.to.have.status(${status}));`,
    ...(file==='response'?[]:status===204?[]:["pm.test('Request envelope',()=>pm.expect(pm.response.json().meta.requestId).to.eql(pm.response.headers.get('x-request-id')));"]),
    ...(code?[`pm.test('Error code',()=>pm.expect(pm.response.json().error.code).to.eql('${code}'));`]:[]),...extra
  ]}}]});
const login=(name,token)=>item(`Login catalogue ${name}`,'POST','/auth/login',{email:`b04.${name}@example.test`,password:'{{fixturePassword}}'},200,null,null,
  [`pm.environment.set('${token}',pm.response.json().data.accessToken);`,...(name==='admin'?["pm.environment.set('catalogueSlug','b04-'+Date.now());"]:[])]);
const state=(published,version)=>({published,expectedVersion:version});
const stock={delta:5,expectedVersion:1,reasonCode:'restock'};
const folder={name:'B04',item:[
  item('Missing catalogue authentication','POST','/seller/products',input,401,null,'UNAUTHENTICATED',[],'b04-create-001'),
  login('seller','catalogueToken'),login('other','catalogueOtherToken'),login('admin','catalogueAdminToken'),
  item('List categories','GET','/categories',null,200),
  item('Create category','POST','/admin/categories',{name:'Synthetic New Category',slug:'{{catalogueSlug}}'},201,'catalogueAdminToken',null,["pm.environment.set('newCategoryId',pm.response.json().data.id);"]),
  item('Duplicate category','POST','/admin/categories',{name:'Duplicate',slug:'{{catalogueSlug}}'},409,'catalogueAdminToken','CATEGORY_EXISTS'),
  item('Category admin denial','POST','/admin/categories',{name:'Denied',slug:'denied'},403,'catalogueToken','FORBIDDEN'),
  item('Deactivate category','PATCH','/admin/categories/{{newCategoryId}}',{name:'Synthetic New Category',slug:'{{catalogueSlug}}',active:false,expectedVersion:1},200,'catalogueAdminToken'),
  item('Reject variants','POST','/seller/products',{...input,variants:[]},400,'catalogueToken','INVALID_INPUT',[],'b04-invalid-001'),
  item('Create seller draft','POST','/seller/products',input,201,'catalogueToken',null,["pm.environment.set('productId',pm.response.json().data.id);","pm.test('Draft NGN product',()=>{const d=pm.response.json().data;pm.expect(d.published).to.eql(false);pm.expect(d.stock).to.eql(0);pm.expect(d.currency).to.eql('NGN');pm.expect(d.priceMinor).to.eql(2500000);});"],'b04-create-001'),
  item('Safe create retry','POST','/seller/products',input,201,'catalogueToken',null,["pm.test('Same product',()=>pm.expect(pm.response.json().data.id).to.eql(pm.environment.get('productId')));"],'b04-create-001'),
  item('Reject changed create retry','POST','/seller/products',{...input,name:'Changed'},409,'catalogueToken','IDEMPOTENCY_CONFLICT',[],'b04-create-001'),
  item('Public draft hidden','GET','/products/{{productId}}',null,404,null,'NOT_FOUND'),
  item('Owned draft','GET','/seller/products/{{productId}}',null,200,'catalogueToken'),
  item('Other seller detail denied','GET','/seller/products/{{productId}}',null,404,'catalogueOtherToken','NOT_FOUND'),
  item('Other seller stock denied','PATCH','/seller/products/{{productId}}/stock',stock,404,'catalogueOtherToken','NOT_FOUND',[],'b04-other-stock'),
  item('Restock five units','PATCH','/seller/products/{{productId}}/stock',stock,200,'catalogueToken',null,["pm.test('Stock five',()=>pm.expect(pm.response.json().data.stock).to.eql(5));"],'b04-stock-001'),
  item('Safe stock retry','PATCH','/seller/products/{{productId}}/stock',stock,200,'catalogueToken',null,["pm.test('Still five',()=>pm.expect(pm.response.json().data.stock).to.eql(5));"],'b04-stock-001'),
  item('Negative stock denied','PATCH','/seller/products/{{productId}}/stock',{delta:-10,expectedVersion:2,reasonCode:'damage'},409,'catalogueToken','STOCK_OUT_OF_RANGE',[],'b04-stock-negative'),
  item('Owned low-stock list','GET','/seller/products?lowStock=true',null,200,'catalogueToken'),
  item('Upload PNG binary','POST','/seller/products/{{productId}}/images?alt=Synthetic&expectedVersion=2',null,201,'catalogueToken',null,["pm.environment.set('imageId',pm.response.json().data.id);","pm.test('Normalized image',()=>pm.expect(pm.response.json().data.mime).to.eql('image/webp'));"],null,true),
  item('Draft image hidden','GET','/products/{{productId}}/images/{{imageId}}',null,404,null,'NOT_FOUND'),
  item('Seller publication denied','PATCH','/admin/products/{{productId}}/publication',state(true,3),403,'catalogueToken','FORBIDDEN'),
  item('Admin publish','PATCH','/admin/products/{{productId}}/publication',state(true,3),200,'catalogueAdminToken'),
  item('Public product','GET','/products/{{productId}}',null,200,null,null,["pm.test('Published with image',()=>{const d=pm.response.json().data;pm.expect(d.published).to.eql(true);pm.expect(d.images.length).to.eql(1);pm.expect(d.paidUnitsSold).to.eql(0);});"]),
  item('Filtered catalogue','GET','/products?search=Synthetic&brand=Test&colour=Black&size=Long&minPrice=2500000&maxPrice=2500000&sort=price_asc&limit=1',null,200,null,null,["pm.test('One matching product',()=>pm.expect(pm.response.json().data.items.length).to.eql(1));"]),
  item('Popularity placeholder','GET','/products?sort=popularity',null,200),
  item('Invalid pagination','GET','/products?limit=51',null,400,null,'INVALID_INPUT'),
  item('Create company draft','POST','/admin/products',input,201,'catalogueAdminToken',null,["pm.environment.set('companyProductId',pm.response.json().data.id);","pm.test('Company ownership',()=>pm.expect(pm.response.json().data.ownerType).to.eql('company'));"],'b04-company-001'),
  item('Upload company image','POST','/admin/products/{{companyProductId}}/images?alt=Company&expectedVersion=1',null,201,'catalogueAdminToken',null,[],null,true),
  item('Publish company product','PATCH','/admin/products/{{companyProductId}}/publication',state(true,2),200,'catalogueAdminToken'),
  item('Related products','GET','/products/{{productId}}/related',null,200,null,null,["pm.test('Company product related',()=>pm.expect(pm.response.json().data.items.map(p=>p.id)).to.include(pm.environment.get('companyProductId')));"]),
  item('Admin unpublish','PATCH','/admin/products/{{productId}}/publication',state(false,4),200,'catalogueAdminToken'),
  item('Unpublished product hidden','GET','/products/{{productId}}',null,404,null,'NOT_FOUND'),
  item('Edit product draft','PUT','/seller/products/{{productId}}',{...input,name:'Edited Synthetic Wig',expectedVersion:5},200,'catalogueToken'),
  item('Republish reviewed edit','PATCH','/admin/products/{{productId}}/publication',state(true,6),200,'catalogueAdminToken'),
  item('Delete image','DELETE','/seller/products/{{productId}}/images/{{imageId}}',{expectedVersion:7},204,'catalogueToken'),
  item('Image removal unpublishes','GET','/products/{{productId}}',null,404,null,'NOT_FOUND'),
  item('Suspend catalogue seller','PATCH','/admin/sellers/88888888-8888-4888-8888-888888888888/status',{status:'suspended',expectedVersion:1,reasonCode:'policy_violation'},200,'catalogueAdminToken'),
  item('Suspended seller write denied','POST','/seller/products',input,403,'catalogueToken','SELLER_NOT_APPROVED',[],'b04-suspended-001')
]};
collection.item=collection.item.filter(f=>f.name!=='B04');collection.item.push(folder);save(collectionPath,collection);
const envPath='postman/Local.postman_environment.json',env=JSON.parse(readFileSync(envPath,'utf8'));
const vars={catalogueCategoryId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',catalogueToken:'',catalogueOtherToken:'',catalogueAdminToken:'',catalogueSlug:'',newCategoryId:'',productId:'',imageId:'',companyProductId:''};
env.values=env.values.filter(v=>!(v.key in vars));env.values.push(...Object.entries(vars).map(([key,value])=>({key,value,enabled:true})));save(envPath,env);

const path='docs/api/openapi.json',spec=JSON.parse(readFileSync(path,'utf8'));
spec.info.version='0.4.0';spec.info.description+=' B04 catalogue: admin publication, integer NGN, descriptive attributes and transactional stock. See B04.md.';
const obj=(properties,required=Object.keys(properties))=>({type:'object',additionalProperties:false,properties,required});
const str=(maxLength=150)=>({type:'string',minLength:1,maxLength});const uuid={type:'string',format:'uuid'};
const version={type:'integer',minimum:1,maximum:4294967294};const count={type:'integer',minimum:0,maximum:1000000000};
const productBody=obj({categoryId:uuid,name:str(),description:str(5000),priceMinor:{type:'integer',minimum:1,maximum:1000000000000},brand:str(80),colour:str(80),sizeMetadata:str(80),lowStockThreshold:{...count,default:0}},['categoryId','name','description','priceMinor','brand','colour','sizeMetadata']);
const productModel=obj({id:uuid,sellerId:{...uuid,nullable:true},categoryId:uuid,name:str(),description:str(5000),priceMinor:productBody.properties.priceMinor,brand:str(80),colour:str(80),sizeMetadata:str(80),stock:count,lowStockThreshold:count,published:{type:'boolean'},paidUnitsSold:{type:'integer',minimum:0,maximum:9007199254740991},version,currency:{type:'string',enum:['NGN']},ownerType:{type:'string',enum:['seller','company']},createdAt:{type:'string',format:'date-time'}});
const image=obj({id:uuid,alt:str(),mime:{type:'string',enum:['image/webp']},byteSize:{type:'integer',maximum:5242880},width:{type:'integer',maximum:2048},height:{type:'integer',maximum:2048},contentHash:{type:'string'}});
const detailModel={...productModel,properties:{...productModel.properties,images:{type:'array',items:{$ref:'#/components/schemas/CatalogueImage'}}},required:[...productModel.required,'images']};
spec.components.schemas.CatalogueProduct=productModel;spec.components.schemas.CatalogueImage=image;spec.components.schemas.CatalogueDetail=detailModel;
const product={$ref:'#/components/schemas/CatalogueProduct'},detail={$ref:'#/components/schemas/CatalogueDetail'};
spec.components.schemas.CatalogueError=obj({error:obj({code:{type:'string'},message:{type:'string'}}),meta:{$ref:'#/components/schemas/Meta'}});
const category=obj({id:uuid,name:str(100),slug:str(100),version});
const meta={$ref:'#/components/schemas/Meta'};
function define(method,route,summary,body,status,result,protectedRoute=false,keys=false,upload=false){
  const errors=new Set([400,500]);
  if(protectedRoute){errors.add(401);errors.add(403);}
  if(route.includes('{id}'))errors.add(404);
  if(method!=='get'){errors.add(409);errors.add(413);}
  if(keys||upload)errors.add(429);
  if(upload)errors.add(415);
  const response=schema=>({description:'See docs/api/B04.md for exact errors, versioning and retry semantics.',content:{'application/json':{schema}}});
  const op={summary,security:protectedRoute?[{bearer:[]}]:[],responses:Object.fromEntries([...errors].map(code=>[code,response({$ref:'#/components/schemas/CatalogueError'})]))};
  op.responses[status]=status===204?{description:'Deleted'}:response(obj({data:result,meta}));
  op.parameters=[];
  for(const name of ['id','imageId'])if(route.includes(`{${name}}`))op.parameters.push({name,in:'path',required:true,schema:uuid});
  if(keys)op.parameters.push({name:'Idempotency-Key',in:'header',required:true,schema:{type:'string',pattern:'^[A-Za-z0-9_-]{8,80}$'}});
  if(body)op.requestBody={required:true,content:{'application/json':{schema:body}}};
  if(upload){
    op.requestBody={required:true,content:Object.fromEntries(['image/png','image/jpeg','image/webp'].map(mime=>[mime,{schema:{type:'string',format:'binary'}}]))};
    op.parameters.push({name:'alt',in:'query',required:true,schema:str()},{name:'expectedVersion',in:'query',required:true,schema:version});
  }
  spec.paths[`/api/v1${route}`]??={};spec.paths[`/api/v1${route}`][method]=op;return op;
}
define('get','/categories','Active categories',null,200,{type:'array',items:category});
const categoryBody=obj({name:str(100),slug:{type:'string',pattern:'^[a-z0-9]+(?:-[a-z0-9]+)*$',maxLength:100}});
define('post','/admin/categories','Create category',categoryBody,201,{...category,properties:{...category.properties,active:{type:'boolean'}}},true);
define('patch','/admin/categories/{id}','Update or deactivate category',obj({...categoryBody.properties,active:{type:'boolean'},expectedVersion:version}),200,{...category,properties:{...category.properties,active:{type:'boolean'}}},true);
const list=define('get','/products','Published catalogue; deterministic tie-breaks on unchanged data',null,200,obj({items:{type:'array',items:product},page:{type:'integer'},limit:{type:'integer'},hasMore:{type:'boolean'}}));
list.parameters.push(...Object.entries({categoryId:uuid,search:str(100),brand:str(80),colour:str(80),size:str(80),minPrice:{type:'integer',minimum:0,maximum:1000000000000},maxPrice:{type:'integer',minimum:0,maximum:1000000000000},page:{type:'integer',minimum:1,maximum:10000,default:1},limit:{type:'integer',minimum:1,maximum:50,default:20},sort:{type:'string',enum:['newest','price_asc','price_desc','popularity'],default:'newest'}}).map(([name,schema])=>({name,in:'query',required:false,schema})));
define('get','/products/{id}','Published product and image metadata',null,200,detail);
const related=define('get','/products/{id}/related','Same-category visible products excluding source',null,200,obj({items:{type:'array',items:product},page:{type:'integer'},limit:{type:'integer'},hasMore:{type:'boolean'}}));
related.parameters.push({name:'limit',in:'query',required:false,schema:{type:'integer',minimum:1,maximum:20,default:8}});
function media(route,protectedRoute){const op=define('get',route,'Visibility-controlled normalized image bytes',null,200,null,protectedRoute);op.responses[200]={description:'WebP bytes; no-store, nosniff',content:{'image/webp':{schema:{type:'string',format:'binary'}}}};}
media('/products/{id}/images/{imageId}',false);
for(const base of ['/seller/products','/admin/products']){
  define('post',base,'Create idempotent draft; admin endpoint creates company product',productBody,201,product,true,true);
  const privateList=define('get',base,'Owned/admin products, including drafts and low-stock filter',null,200,obj({items:{type:'array',items:product},nextCursor:{...uuid,nullable:true}}),true);
  privateList.parameters.push({name:'after',in:'query',schema:uuid},{name:'lowStock',in:'query',schema:{type:'string',enum:['true','false'],default:'false'}});
  define('get',`${base}/{id}`,'Inspect owned/admin product',null,200,detail,true);
  define('put',`${base}/{id}`,'Replace content and return to draft',obj({...productBody.properties,expectedVersion:version},[...productBody.required,'expectedVersion']),200,product,true);
  define('patch',`${base}/{id}/stock`,'Idempotent signed stock adjustment',obj({delta:{type:'integer',minimum:-1000000000,maximum:1000000000,description:'Nonzero'},expectedVersion:version,reasonCode:{type:'string',enum:['restock','correction','damage']}}),200,obj({productId:uuid,stock:count,version}),true,true);
  define('post',`${base}/{id}/images`,'Decode bounded image and return product to draft',null,201,obj({id:uuid,productId:uuid,alt:str(),mime:{type:'string',enum:['image/webp']},byteSize:{type:'integer'},width:{type:'integer'},height:{type:'integer'},version}),true,false,true);
  media(`${base}/{id}/images/{imageId}`,true);
  define('delete',`${base}/{id}/images/{imageId}`,'Delete image and return product to draft',obj({expectedVersion:version}),204,null,true);
}
define('patch','/admin/products/{id}/publication','Administrator-only publish/unpublish; image required to publish',obj({published:{type:'boolean'},expectedVersion:version}),200,obj({id:uuid,published:{type:'boolean'},version}),true);
save(path,spec);
