import { strict as assert } from 'node:assert';
import sharp from 'sharp';
import { productSchema,stockSchema,browseSchema } from '../../src/catalogue/validation.js';
import { normalizeImage,MAX_UPLOAD } from '../../src/catalogue/images.js';
describe('B04 catalogue input and actual image decoding',()=>{
  const product={categoryId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',name:'Synthetic Wig',description:'Synthetic',priceMinor:2500000,brand:'Test',colour:'Black',sizeMetadata:'Long'};
  it('accepts one configuration in integer NGN and rejects variants, prices, status and popularity injection',()=>{
    assert.equal(productSchema.parse(product).priceMinor,2500000);
    for(const extra of [{priceMinor:1.5},{priceMinor:0},{priceMinor:Number.MAX_SAFE_INTEGER},{variants:[]},{published:true},{paidUnitsSold:4},{sellerId:'other'}])
      assert.equal(productSchema.safeParse({...product,...extra}).success,false);
  });
  it('bounds stock deltas/versions and validates filter ranges and pagination',()=>{
    assert.equal(stockSchema.safeParse({delta:0,expectedVersion:1,reasonCode:'restock'}).success,false);
    assert.equal(stockSchema.safeParse({delta:-1,expectedVersion:1,reasonCode:'damage'}).success,true);
    for(const query of [{limit:51},{page:0},{minPrice:10,maxPrice:1},{sort:'sql injection'},{brand:['one','two']}])
      assert.equal(browseSchema.safeParse(query).success,false);
  });
  it('decodes PNG/JPEG/WebP and re-encodes a metadata-free WebP',async()=>{
    for(const format of ['png','jpeg','webp'] as const){
      const buffer=await sharp({create:{width:8,height:8,channels:3,background:'red'}}).toFormat(format).toBuffer();
      const image=await normalizeImage(buffer,`image/${format}`);
      const metadata=await sharp(image.data).metadata();
      assert.equal(metadata.format,'webp');assert.equal(image.width,8);assert.equal(metadata.exif,undefined);
    }
  });
  it('rejects spoofed, corrupt, active, oversized and excessive-pixel images',async()=>{
    await assert.rejects(normalizeImage(Buffer.from('<svg/>'),'image/svg+xml'));
    await assert.rejects(normalizeImage(Buffer.from('not an image'),'image/png'));
    const png=await sharp({create:{width:2,height:2,channels:3,background:'red'}}).png().toBuffer();
    await assert.rejects(normalizeImage(png,'image/jpeg'));
    await assert.rejects(normalizeImage(Buffer.alloc(MAX_UPLOAD+1),'image/png'));
    const large=await sharp({create:{width:4001,height:4000,channels:3,background:'red'}}).png().toBuffer();
    await assert.rejects(normalizeImage(large,'image/png'));
  });
});
