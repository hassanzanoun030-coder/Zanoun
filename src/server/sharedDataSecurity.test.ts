import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  canUpdateOwnProfile,
  canReadSharedCollection,
  canWriteAnySharedCollection,
  canWriteSharedCollection,
  filterSharedDatabaseForSession,
  normalizeCredentialCollectionForStorage,
  sanitizeSharedDatabaseForClient,
} from './sharedDataSecurity';

test('shared collection writes require a valid session and the collection permission', () => {
  assert.equal(canWriteSharedCollection(null, 'users'), false);
  assert.equal(canWriteSharedCollection({ scope: 'server-admin', permissions: { settings: 'full' } }, 'users'), false);
  assert.equal(canWriteSharedCollection({ scope: 'client', permissions: { settings: 'view' } }, 'users'), false);
  assert.equal(canWriteSharedCollection({ scope: 'client', permissions: { settings: 'full' } }, 'users'), true);
  assert.equal(canWriteSharedCollection({ scope: 'client', permissions: { inventory: 'view' } }, 'products'), false);
  assert.equal(canWriteSharedCollection({ scope: 'client', permissions: { inventory: 'full' } }, 'products'), true);
  assert.equal(canWriteSharedCollection({ scope: 'client', permissions: { settings: 'full' } }, 'unknown'), false);
});

test('record-lock eligibility requires a client session with at least one full-write permission', () => {
  assert.equal(canWriteAnySharedCollection(null), false);
  assert.equal(canWriteAnySharedCollection({ scope: 'server-admin', permissions: { inventory: 'full' } }), false);
  assert.equal(canWriteAnySharedCollection({ scope: 'client', permissions: { inventory: 'view' } }), false);
  assert.equal(canWriteAnySharedCollection({ scope: 'client', permissions: { orders: 'full' } }), true);
});

test('shared change notifications require view access to the changed collection', () => {
  assert.equal(canReadSharedCollection(null, 'products'), false);
  assert.equal(canReadSharedCollection({ scope: 'server-admin', permissions: { inventory: 'full' } }, 'products'), false);
  assert.equal(canReadSharedCollection({ scope: 'client', permissions: { inventory: 'none' } }, 'products'), false);
  assert.equal(canReadSharedCollection({ scope: 'client', permissions: { inventory: 'view' } }, 'products'), true);
  assert.equal(canReadSharedCollection({ scope: 'client', permissions: { orders: 'view' } }, 'all'), true);
});

test('profile authorization permits only the record identified by the server session', () => {
  const session = { scope: 'client', userId: 'user-1', username: 'operator' };
  assert.equal(canUpdateOwnProfile(session, 'users', 'user-1', 'operator'), true);
  assert.equal(canUpdateOwnProfile(session, 'users', 'another-user', 'operator'), false);
  assert.equal(canUpdateOwnProfile(session, 'users', 'user-1', 'different-name'), false);
  assert.equal(canUpdateOwnProfile(session, 'sections', 'section-1', 'operator'), false);
  assert.equal(canUpdateOwnProfile(
    { scope: 'client', userId: 'dept-section-1', username: 'production' },
    'sections',
    'section-1',
    'production'
  ), true);
});

test('shared database responses omit user and department password credentials without mutating source data', () => {
  const source = {
    users: [{ id: 'user-1', password: 'legacy-secret', passwordHash: 'stored-hash', username: 'operator' }],
    sections: [{ id: 'section-1', password: 'legacy-secret', username: 'production' }],
  };
  const safe = sanitizeSharedDatabaseForClient(source);

  assert.deepEqual(safe.users, [{ id: 'user-1', username: 'operator' }]);
  assert.deepEqual(safe.sections, [{ id: 'section-1', username: 'production' }]);
  assert.equal(source.users[0].password, 'legacy-secret');
  assert.equal(source.users[0].passwordHash, 'stored-hash');
});

test('shared database reads exclude collections without view permission', () => {
  const data = { products: [{ id: 'product-1' }], users: [{ id: 'user-1' }], operationOrders: [{ id: 'order-1' }] };
  const filtered = filterSharedDatabaseForSession(data, {
    scope: 'client',
    permissions: { inventory: 'view', orders: 'none', settings: 'none' },
  });

  assert.deepEqual(filtered, { products: [{ id: 'product-1' }] });
  assert.deepEqual(filterSharedDatabaseForSession(data, null), {});
});

test('shared credential saves hash new passwords and preserve existing credentials for sanitized records', () => {
  const originalPassword = 'test-only-password';
  const added = normalizeCredentialCollectionForStorage('users', [
    { id: 'user-1', username: 'operator', password: originalPassword },
  ], []);
  const [, iterations, salt, expectedHash] = added[0].passwordHash.split('$');
  const actualHash = crypto.pbkdf2Sync(originalPassword, salt, Number(iterations), 64, 'sha256').toString('hex');

  assert.equal(actualHash, expectedHash);
  assert.equal('password' in added[0], false);

  const preserved = normalizeCredentialCollectionForStorage('users', [
    { id: 'user-1', username: 'renamed' },
  ], added);
  assert.equal(preserved[0].passwordHash, added[0].passwordHash);
  assert.equal(preserved[0].username, 'renamed');
});

test('legacy plaintext credentials are hashed when their sanitized records are synced', () => {
  const incoming = [{ id: 'section-1', username: 'production' }];
  const stored = normalizeCredentialCollectionForStorage('sections', incoming, [
    { id: 'section-1', username: 'production', password: 'legacy-test-password' },
  ]);

  assert.match(stored[0].passwordHash, /^pbkdf2-sha256\$120000\$/);
  assert.equal('password' in stored[0], false);
});
