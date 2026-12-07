import assert from 'node:assert/strict';
import test from 'node:test';
import { createPasswordCredential, verifyPassword } from './auth.js';

test('new password credentials are salted hashes and verify only the matching password', async () => {
  const credential = await createPasswordCredential('correct-horse');
  const user = { username: 'owner', ...credential };

  assert.equal('password' in credential, false);
  assert.equal(credential.passwordHash.length, 64);
  assert.equal(credential.passwordSalt.length, 32);
  assert.equal(await verifyPassword('correct-horse', user), true);
  assert.equal(await verifyPassword('wrong-password', user), false);
});

test('legacy credentials remain verifiable for login-time migration', async () => {
  assert.equal(await verifyPassword('legacy-password', { password: 'legacy-password' }), true);
  assert.equal(await verifyPassword('incorrect-password', { password: 'legacy-password' }), false);
});

test('password verification rejects malformed hash metadata', async () => {
  assert.equal(await verifyPassword('anything', {
    passwordHash: 'not-a-hash',
    passwordSalt: 'also-not-a-salt',
    passwordIterations: 310000
  }), false);
});
