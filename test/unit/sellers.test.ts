import { strict as assert } from 'node:assert';
import { sellerInputSchema, decisionSchema } from '../../src/sellers/router.js';

describe('B03 seller validation', () => {
  const individual = { sellerType: 'individual', displayName: 'Synthetic Shop', phone: '+2348000000000' };
  it('accepts both seller types and requires a business name for businesses', () => {
    assert.equal(sellerInputSchema.parse(individual).sellerType, 'individual');
    assert.equal(sellerInputSchema.parse({ ...individual, sellerType: 'business', businessName: 'Synthetic Ltd' }).sellerType, 'business');
    assert.equal(sellerInputSchema.safeParse({ ...individual, sellerType: 'business' }).success, false);
  });
  it('rejects identity data, role/status injection and invalid contacts', () => {
    for (const extra of [{ nin: 'synthetic' }, { bvn: 'synthetic' }, { consent: true }, { role: 'administrator' },
      { status: 'approved' }, { identityStatus: 'verified' }, { userId: 'other' }, { phone: 'bad' }]) {
      assert.equal(sellerInputSchema.safeParse({ ...individual, ...extra }).success, false);
    }
  });
  it('requires a bounded integer version and structured decision without free text', () => {
    const input = { status: 'approved', expectedVersion: 1, reasonCode: 'manual_review' };
    assert.equal(decisionSchema.parse(input).status, 'approved');
    for (const extra of [{ expectedVersion: 0 }, { expectedVersion: 1.5 }, { reason: 'raw identity' },
      { identityStatus: 'verified' }, { reasonCode: 'arbitrary personal information' }, { status: 'pending' }]) {
      assert.equal(decisionSchema.safeParse({ ...input, ...extra }).success, false);
    }
  });
});
