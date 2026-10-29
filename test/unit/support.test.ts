import {strict as assert} from 'node:assert';
import {createThread,sendMessage,historyQuery,threadDecision} from '../../src/support/validation.js';
import {consentSchema,campaignSchema,CONSENT_VERSION} from '../../src/marketing/service.js';
import {GmailEmailTransport} from '../../src/email/gmail.js';
describe('B11 support and marketing boundaries',()=>{
  const id='b1111111-1111-4111-8111-111111111111';
  it('bounds plain-text messages and rejects attachments, author injection and malformed client IDs',()=>{
    const valid={clientId:id,body:'A synthetic support message'};assert.ok(sendMessage.safeParse(valid).success);
    for(const change of [{body:''},{body:'x'.repeat(2001)},{body:'<script>bad</script>'},{authorId:id},{clientId:'bad'},{attachment:'file'}])assert.equal(sendMessage.safeParse({...valid,...change}).success,false);
    assert.ok(createThread.safeParse({clientId:id,subject:'Synthetic support'}).success);
  });
  it('requires bounded decimal history cursors and explicit thread versions',()=>{
    assert.ok(historyQuery.safeParse({after:'9007199254740993'}).success);
    for(const after of ['-1','1.2','18446744073709551616','01'])assert.equal(historyQuery.safeParse({after}).success,false);
    assert.equal(threadDecision.safeParse({status:'closed',expectedVersion:0}).success,false);
  });
  it('requires explicit versioned opt-in rather than implicit consent',()=>{
    assert.ok(consentSchema.safeParse({optedIn:true,consentVersion:CONSENT_VERSION,expectedVersion:0}).success);
    assert.equal(consentSchema.safeParse({optedIn:true}).success,false);
    assert.equal(consentSchema.safeParse({optedIn:true,consentVersion:'unknown',expectedVersion:0}).success,false);
  });
  it('restricts marketing to bounded plain text and blocks direct Gmail marketing sends',async()=>{
    assert.ok(campaignSchema.safeParse({clientId:id,subject:'Synthetic offer',body:'A synthetic marketing campaign'}).success);
    assert.equal(campaignSchema.safeParse({clientId:id,subject:'Offer',body:'<img src=x>'}).success,false);
    await assert.rejects(new GmailEmailTransport('synthetic@example.test','not-a-real-password').send(id,{to:'synthetic@example.test',purpose:'marketing',subject:'Synthetic',body:'Synthetic',unsubscribeToken:'x'.repeat(43)}),/not approved/);
  });
});
