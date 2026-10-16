import { strict as assert } from 'node:assert';
import { hashPassword, verifyPassword, seal, unseal, newToken, digest } from '../../src/auth/crypto.js';
import { loadEmailKey } from '../../src/email/config.js';
import { addressSchema, emailSchema, passwordSchema } from '../../src/auth/router.js';

describe('authentication cryptography and input boundaries', function () {
  this.timeout(15000);
  it('salts scrypt passwords, verifies correctly and rejects incorrect passwords', async () => {
    const first = await hashPassword('Synthetic password 123!');
    const second = await hashPassword('Synthetic password 123!');
    assert.notEqual(first, second); assert.match(first, /^scrypt\$131072\$8\$1\$/);
    assert.equal(await verifyPassword('Synthetic password 123!', first), true);
    assert.equal(await verifyPassword('Incorrect password 123!', first), false);
    assert.equal(await verifyPassword('Synthetic password 123!', 'invalid'), false);
  });
  it('authenticates encrypted job payloads and rejects wrong keys/tampering', () => {
    const key = Buffer.alloc(32, 5), payload = { token: newToken(), to: 'test@example.test' };
    const encrypted = seal(payload, key); assert.ok(!encrypted.includes(payload.token));
    assert.deepEqual(unseal(encrypted, key), payload);
    assert.throws(() => unseal(encrypted, Buffer.alloc(32, 6)));
    const corrupted = Buffer.from(encrypted, 'base64'); corrupted[30] = corrupted[30]! ^ 1;
    assert.throws(() => unseal(corrupted.toString('base64'), key));
    assert.equal(digest(payload.token).length, 64);
  });
  it('requires a durable key and prevents a fake production sender', () => {
    assert.throws(() => loadEmailKey({}));
    assert.throws(() => loadEmailKey({ EMAIL_JOB_KEY: 'aa'.repeat(32), NODE_ENV: 'production' }));
    assert.throws(() => loadEmailKey({ EMAIL_JOB_KEY: 'aa'.repeat(32), EMAIL_TRANSPORT: 'live' }));
    assert.equal(loadEmailKey({ EMAIL_JOB_KEY: 'aa'.repeat(32) }).length, 32);
  });
  it('normalizes email, bounds passwords and rejects address ownership injection', () => {
    assert.equal(emailSchema.parse(' CUSTOMER@Example.Test '), 'customer@example.test');
    for (const password of ['short', 'a'.repeat(129)]) assert.equal(passwordSchema.safeParse(password).success, false);
    assert.equal(addressSchema.safeParse({ userId: 'somebody-else' }).success, false);
  });
});
