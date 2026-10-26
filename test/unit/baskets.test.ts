import { strict as assert } from 'node:assert';
import { subtotalMinor, totalMinor } from '../../src/baskets/money.js';

describe('B05 integer minor-unit arithmetic', () => {
  it('calculates exact line extensions and totals without floating point rounding', () => {
    assert.equal(subtotalMinor([{ priceMinor: 101, quantity: 3 }, { priceMinor: 203, quantity: 2 }]), 709);
    assert.equal(totalMinor([709, 250001]), 250710);
    assert.equal(subtotalMinor([]), 0);
  });
  it('rejects unsafe totals including unsafe intermediate multiplication', () => {
    assert.throws(() => subtotalMinor([{ priceMinor: 1000000000000, quantity: 1000000000 }]));
    assert.throws(() => totalMinor([Number.MAX_SAFE_INTEGER, 1]));
  });
  it('rejects negative, fractional and non-finite money and quantities', () => {
    for (const value of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(() => totalMinor([value]));
      assert.throws(() => subtotalMinor([{ priceMinor: 1, quantity: value }]));
    }
  });
});
