import {strict as assert} from 'node:assert';
import {csvCell,csv} from '../../src/reporting/csv.js';
import {reviewCreate,bannerCreate,moderation} from '../../src/merchandising/validation.js';
import {reportQuery} from '../../src/reporting/validation.js';
describe('B10 content validation and spreadsheet-safe exports',()=>{
  it('neutralizes formulas after whitespace, controls, Unicode format and compatibility characters',()=>{
    for(const v of ['=1+1',' +SUM(A1)','\t-1','\r@SUM(A1)','\u200b=1','\u00a0=1','＝1+1','\u0001=1'])assert.ok(csvCell(v).startsWith('"\''),v);
  });
  it('quotes commas, quotes and newlines without changing safe text',()=>{
    assert.equal(csvCell('A,"B"\nC'),'"A,""B""\nC"');assert.equal(csv(['a'],[{a:'hello'}]),'"a"\r\n"hello"\r\n');
  });
  it('requires bounded ratings, plain text and UUID purchase links',()=>{
    const value={orderId:'10101010-1010-4010-8010-101010101010',productId:'10101010-1010-4010-8010-101010101010',rating:5,body:'A useful product review'};
    assert.ok(reviewCreate.safeParse(value).success);
    for(const change of [{rating:6},{rating:1.5},{body:'short'},{body:'<script>bad</script>'},{orderId:'bad'},{body:'x'.repeat(2001)}])assert.equal(reviewCreate.safeParse({...value,...change}).success,false);
  });
  it('bounds UTC ranges and rejects reversed, overly long and unknown report inputs',()=>{
    const q={provider:'fake',from:'2026-10-01T00:00:00Z',to:'2026-11-01T00:00:00Z'};assert.ok(reportQuery.safeParse(q).success);
    for(const change of [{to:q.from},{to:'2026-11-02T00:00:00Z'},{provider:'all'},{from:'2026-10-01'},{extra:'x'}])assert.equal(reportQuery.safeParse({...q,...change}).success,false);
  });
  it('restricts banner targets/schedules and moderation reasons',()=>{
    const b={title:'Hello',body:'Synthetic banner',imageId:'10101010-1010-4010-8010-101010101010',targetType:'product',targetId:'10101010-1010-4010-8010-101010101010',status:'published',startsAt:null,endsAt:null};
    assert.ok(bannerCreate.safeParse(b).success);assert.equal(bannerCreate.safeParse({...b,targetType:'https://example.test'}).success,false);
    assert.equal(bannerCreate.safeParse({...b,startsAt:'2026-10-02T00:00:00Z',endsAt:'2026-10-01T00:00:00Z'}).success,false);
    assert.equal(moderation.safeParse({decision:'rejected',reasonCode:'appropriate',expectedVersion:1}).success,false);
  });
});
