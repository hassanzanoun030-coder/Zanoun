import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasswordHash, verifyPasswordHash } from './passwordHash';

test('creates password hashes that verify only the matching password', async () => {
  const password = 'test-only-password';
  const hash = await createPasswordHash(password);

  assert.match(hash, /^pbkdf2-sha256\$120000\$/);
  assert.equal(await verifyPasswordHash(password, hash), true);
  assert.equal(await verifyPasswordHash('different-test-password', hash), false);
});
