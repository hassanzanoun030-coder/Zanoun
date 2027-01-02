import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { createServer } from 'node:http';
import { createServerSession, revokeServerSessions } from './clientSessions.js';
import { createSharedDatabaseSyncRouter } from './sharedDatabaseSync.js';
import {
  REQUIRED_SHARED_DATABASE_COLLECTIONS,
  usesPostgresSharedDatabase,
} from './sharedDatabaseStore.js';

process.env.SHARED_DATABASE_BACKEND = 'file';

type FixtureOptions = {
  maxContentLength?: number;
  writeDatabase?: (databasePath: string, serialized: string) => void;
};

const initialDatabase = {
  products: [{ id: 'product-1', name: 'Existing' }],
  operationOrders: [{ id: 'order-1', items: [{ id: 'item-1', isSelected: false }] }],
  users: [
    { id: 'user-1', username: 'owner', passwordHash: 'test-hash-owner' },
    { id: 'user-2', username: 'other', passwordHash: 'test-hash-other' },
  ],
};

const createCompleteDatabase = (): Record<string, unknown[]> => {
  const database = Object.fromEntries(
    REQUIRED_SHARED_DATABASE_COLLECTIONS.map(collection => [collection, []]),
  ) as Record<string, unknown[]>;
  database.products = [{ id: 'product-1', name: 'Existing' }];
  database.operationOrders = initialDatabase.operationOrders;
  database.users = initialDatabase.users;
  return database;
};

const fullSyncPermissions = Object.fromEntries([
  'inventory', 'clients', 'orders', 'purchasing', 'purchases', 'maintenance',
  'settings', 'costs', 'employees', 'finishedProducts', 'salesReps', 'messages', 'quotations',
].map(permission => [permission, 'full']));

test('shared database backend can explicitly select PostgreSQL or file storage', () => {
  const previousBackend = process.env.SHARED_DATABASE_BACKEND;
  const previousUrl = process.env.DATABASE_URL;

  try {
    assert.equal(usesPostgresSharedDatabase(), false);
    process.env.DATABASE_URL = 'postgres://localhost/zanoun';
    delete process.env.SHARED_DATABASE_BACKEND;
    assert.equal(usesPostgresSharedDatabase(), true);

    process.env.SHARED_DATABASE_BACKEND = 'file';
    assert.equal(usesPostgresSharedDatabase(), false);

    process.env.SHARED_DATABASE_BACKEND = 'postgres';
    assert.equal(usesPostgresSharedDatabase(), true);

    delete process.env.DATABASE_URL;
    delete process.env.SHARED_DATABASE_BACKEND;
    assert.equal(usesPostgresSharedDatabase(), false);
    process.env.SHARED_DATABASE_BACKEND = 'postgres';
    assert.throws(() => usesPostgresSharedDatabase(), /DATABASE_URL is required/);
  } finally {
    if (previousBackend === undefined) delete process.env.SHARED_DATABASE_BACKEND;
    else process.env.SHARED_DATABASE_BACKEND = previousBackend;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});

test('server build emits synchronized safeguards before the npm start entrypoint runs', () => {
  const builtSync = fs.readFileSync(new URL('./sharedDatabaseSync.js', import.meta.url), 'utf8');
  const builtStore = fs.readFileSync(new URL('./sharedDatabaseStore.js', import.meta.url), 'utf8');
  const packageConfig = JSON.parse(
    fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  );
  const builtServer = fs.readFileSync(new URL('../../server.js', import.meta.url), 'utf8');
  const builtServerMjs = fs.readFileSync(new URL('../../server.mjs', import.meta.url), 'utf8');

  assert.match(builtSync, /isSharedDatabaseComplete\(data\.db\)/);
  assert.match(builtSync, /type === 'operationOrders' && data\.items\.length === 0/);
  assert.match(builtSync, /type === 'operationOrders' && records\.length === 1/);
  assert.match(builtSync, /Production shared database must use verified PostgreSQL storage/);
  assert.match(builtStore, /Production shared database must use verified PostgreSQL storage/);
  assert.match(builtStore, /assertOperationOrdersNonEmpty\(nextOrders\)/);
  assert.match(builtStore, /assertOperationOrdersNonEmpty\(database\.operationOrders\)/);
  assert.match(builtStore, /assertRequiredCollections\(nextDatabase\)/);
  assert.match(builtStore, /assertRequiredCollections\(database\)/);
  assert.match(builtStore, /pool = null/);
  assert.equal(packageConfig.scripts.prestart, 'npm run build:server');
  assert.equal(builtServerMjs, builtServer);
  assert.match(builtServer, /from '\.\/src\/server\/sharedDatabaseSync\.js'/);
  assert.match(builtServer, /readSharedDatabaseForBackup\(SHARED_DB_PATH\)/);
});

const withFixture = async (
  callback: (fixture: {
    url: string;
    databasePath: string;
    authorization: (username?: string, userId?: string, permissions?: Record<string, string>) => string;
    adminAuthorization: () => string;
    getNotifications: () => number;
  }) => Promise<void>,
  options: FixtureOptions = {},
) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-shared-sync-'));
  const databasePath = path.join(directory, 'shared_database.json');
  fs.writeFileSync(databasePath, JSON.stringify(initialDatabase, null, 2), 'utf8');

  let notifications = 0;
  const app = express();
  app.use(express.json({ limit: '2kb' }));
  app.use(createSharedDatabaseSyncRouter({
    databasePath,
    maxContentLength: options.maxContentLength,
    writeDatabase: options.writeDatabase,
    onChanged: () => { notifications += 1; },
  }));
  const server = createServer(app);

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    await callback({
      url: `http://127.0.0.1:${address.port}`,
      databasePath,
      authorization: (username = 'owner', userId = 'user-1', permissions = { inventory: 'full', settings: 'full' }) => {
        const session = createServerSession({
          username,
          userId,
          role: 'admin',
          scope: 'client',
          permissions,
        });
        return `Bearer ${session.token}`;
      },
      adminAuthorization: () => {
        const session = createServerSession({
          username: 'server-owner',
          userId: 'server-owner',
          role: 'server-admin',
          scope: 'server-admin',
          permissions: {},
        });
        return `Bearer ${session.token}`;
      },
      getNotifications: () => notifications,
    });
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    revokeServerSessions('client');
    revokeServerSessions('server-admin');
    fs.rmSync(directory, { recursive: true, force: true });
  }
};

const readVersion = async (url: string, authorization: string) => {
  const response = await fetch(`${url}/database/shared`, { headers: { Authorization: authorization } });
  assert.equal(response.status, 200);
  const version = response.headers.get('ETag');
  assert.ok(version);
  return version;
};

test('explicit PostgreSQL selection fails without falling back to the JSON file', async () => {
  const previousBackend = process.env.SHARED_DATABASE_BACKEND;
  const previousUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  process.env.SHARED_DATABASE_BACKEND = 'postgres';

  try {
    await withFixture(async ({ url, databasePath, authorization, getNotifications }) => {
      const session = authorization();
      const read = await fetch(`${url}/database/shared`, {
        headers: { Authorization: session },
      });
      const write = await fetch(`${url}/sync`, {
        method: 'POST',
        headers: {
          Authorization: session,
          'Content-Type': 'application/json',
          'If-Match': '"expected-version"',
        },
        body: JSON.stringify({
          type: 'products',
          data: { operation: 'add', item: { id: 'product-2', name: 'New' } },
        }),
      });

      assert.equal(read.status, 500);
      assert.equal(write.status, 500);
      assert.deepEqual(JSON.parse(fs.readFileSync(databasePath, 'utf8')), initialDatabase);
      assert.equal(getNotifications(), 0);
    });
  } finally {
    if (previousBackend === undefined) delete process.env.SHARED_DATABASE_BACKEND;
    else process.env.SHARED_DATABASE_BACKEND = previousBackend;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});

test('production sync refuses a complete file-backed database without verified PostgreSQL storage', async () => {
  const previousBackend = process.env.SHARED_DATABASE_BACKEND;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousUrl = process.env.DATABASE_URL;
  process.env.SHARED_DATABASE_BACKEND = 'file';
  process.env.NODE_ENV = 'production';
  delete process.env.DATABASE_URL;
  let writeAttempts = 0;

  try {
    await withFixture(async ({ url, databasePath, authorization, getNotifications }) => {
      fs.writeFileSync(databasePath, JSON.stringify(createCompleteDatabase(), null, 2), 'utf8');
      const before = fs.readFileSync(databasePath, 'utf8');
      const session = authorization();
      const read = await fetch(`${url}/database/shared`, {
        headers: { Authorization: session },
      });
      const write = await fetch(`${url}/sync`, {
        method: 'POST',
        headers: {
          Authorization: session,
          'Content-Type': 'application/json',
          'If-Match': '"unverified-file-etag"',
        },
        body: JSON.stringify({
          type: 'products',
          data: { operation: 'add', item: { id: 'product-unverified', name: 'Unverified' } },
        }),
      });

      assert.equal(read.status, 503);
      assert.equal(write.status, 503);
      assert.equal(writeAttempts, 0);
      assert.equal(fs.readFileSync(databasePath, 'utf8'), before);
      assert.equal(getNotifications(), 0);
    }, {
      writeDatabase: (databasePath, serialized) => {
        writeAttempts += 1;
        fs.writeFileSync(databasePath, serialized, 'utf8');
      },
    });
  } finally {
    if (previousBackend === undefined) delete process.env.SHARED_DATABASE_BACKEND;
    else process.env.SHARED_DATABASE_BACKEND = previousBackend;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});

const addProduct = (url: string, authorization: string, version: string, id: string) =>
  fetch(`${url}/sync`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
      'If-Match': version,
    },
    body: JSON.stringify({
      type: 'products',
      data: { operation: 'add', item: { id, name: id } },
    }),
  });

test('developer credentials can only be provisioned by a server admin and are stored as a password hash', async () => {
  await withFixture(async ({ url, databasePath, authorization, adminAuthorization, getNotifications }) => {
    const credentials = {
      username: 'hassan zanoun',
      password: 'developer-password-for-test',
    };
    const clientRequest = await fetch(`${url}/server-admin/developer-account`, {
      method: 'POST',
      headers: { Authorization: authorization(), 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    assert.equal(clientRequest.status, 401);

    const adminSession = adminAuthorization();
    const createResponse = await fetch(`${url}/server-admin/developer-account`, {
      method: 'POST',
      headers: { Authorization: adminSession, 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    const createResult = await createResponse.json();
    const createdDatabase = JSON.parse(fs.readFileSync(databasePath, 'utf8'));
    const createdUser = createdDatabase.users.find((user: { username: string }) =>
      user.username === credentials.username
    );

    assert.equal(createResponse.status, 200);
    assert.equal(createResult.created, true);
    assert.equal(createdUser.role, 'hassan');
    assert.equal(createdUser.password, undefined);
    assert.match(createdUser.passwordHash, /^pbkdf2-sha256\$120000\$/);
    assert.equal(JSON.stringify(createResult).includes(credentials.password), false);

    const updateResponse = await fetch(`${url}/server-admin/developer-account`, {
      method: 'POST',
      headers: { Authorization: adminSession, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...credentials, password: 'replacement-developer-password' }),
    });
    const updatedUser = JSON.parse(fs.readFileSync(databasePath, 'utf8')).users.find(
      (user: { username: string }) => user.username === credentials.username
    );

    assert.equal(updateResponse.status, 200);
    assert.equal((await updateResponse.json()).created, false);
    assert.equal(updatedUser.id, createdUser.id);
    assert.notEqual(updatedUser.passwordHash, createdUser.passwordHash);
    assert.equal(getNotifications(), 2);
  });
});

test('developer provisioning does not promote an unrelated account using the reserved username', async () => {
  await withFixture(async ({ url, databasePath, adminAuthorization, getNotifications }) => {
    const database = JSON.parse(fs.readFileSync(databasePath, 'utf8'));
    database.users.push({
      id: 'existing-user',
      username: 'hassan zanoun',
      role: 'user',
      passwordHash: 'existing-user-hash',
    });
    fs.writeFileSync(databasePath, JSON.stringify(database, null, 2), 'utf8');

    const response = await fetch(`${url}/server-admin/developer-account`, {
      method: 'POST',
      headers: { Authorization: adminAuthorization(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hassan zanoun', password: 'developer-password-for-test' }),
    });
    const savedDatabase = JSON.parse(fs.readFileSync(databasePath, 'utf8'));
    const existingUser = savedDatabase.users.find((user: { id: string }) => user.id === 'existing-user');

    assert.equal(response.status, 409);
    assert.equal(existingUser.role, 'user');
    assert.equal(existingUser.passwordHash, 'existing-user-hash');
    assert.equal(getNotifications(), 0);
  });
});

test('HTTP shared-data routes require a valid client session and collection permission', async () => {
  await withFixture(async ({ url, authorization }) => {
    const unauthenticatedRead = await fetch(`${url}/database/shared`);
    const unauthenticatedWrite = await fetch(`${url}/sync`, { method: 'POST' });
    const noPermission = authorization('viewer', 'viewer-1', { inventory: 'view' });
    const deniedWrite = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: noPermission, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'products', data: { operation: 'sync', items: [] } }),
    });

    assert.equal(unauthenticatedRead.status, 401);
    assert.equal(unauthenticatedWrite.status, 401);
    assert.equal(deniedWrite.status, 403);
  });
});

test('HTTP reads omit credentials and a client cannot update another profile', async () => {
  await withFixture(async ({ url, authorization }) => {
    const session = authorization();
    const read = await fetch(`${url}/database/shared`, { headers: { Authorization: session } });
    const responseText = await read.text();
    assert.equal(read.status, 200);
    assert.equal(responseText.includes('test-hash'), false);
    assert.equal(responseText.includes('"password"'), false);
    assert.equal(responseText.includes(session.slice('Bearer '.length)), false);

    const version = read.headers.get('ETag');
    assert.ok(version);
    const updateOtherAccount = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify({
        type: 'users',
        data: { operation: 'profile-update', item: { id: 'user-2', username: 'attacker-name' } },
      }),
    });
    assert.equal(updateOtherAccount.status, 403);
  });
});

test('scoped HTTP reads return only the requested visible collection with the shared version', async () => {
  await withFixture(async ({ url, authorization }) => {
    const session = authorization();
    const fullRead = await fetch(`${url}/database/shared`, { headers: { Authorization: session } });
    const scopedRead = await fetch(`${url}/database/shared?collection=products`, {
      headers: { Authorization: session },
    });
    const scopedData = await scopedRead.json();

    assert.equal(scopedRead.status, 200);
    assert.deepEqual(Object.keys(scopedData), ['products']);
    assert.equal(scopedRead.headers.get('ETag'), fullRead.headers.get('ETag'));
  });
});

test('full and scoped HTTP reads load all operation orders', async () => {
  await withFixture(async ({ url, authorization, databasePath }) => {
    const operationOrders = Array.from({ length: 223 }, (_, index) => ({
      id: `operation-order-${index + 1}`,
      items: [],
    }));
    const database = { ...initialDatabase, operationOrders };
    fs.writeFileSync(databasePath, JSON.stringify(database), 'utf8');

    const session = authorization('orders-manager', 'orders-manager', { orders: 'full' });
    const fullRead = await fetch(`${url}/database/shared`, {
      headers: { Authorization: session },
    });
    const fullData = await fullRead.json();
    const scopedRead = await fetch(`${url}/database/shared?collection=operationOrders`, {
      headers: { Authorization: session },
    });
    const scopedData = await scopedRead.json();

    assert.equal(fullRead.status, 200);
    assert.equal(fullData.operationOrders.length, 223);
    assert.equal(scopedRead.status, 200);
    assert.equal(scopedData.operationOrders.length, 223);
    assert.equal(scopedRead.headers.get('ETag'), fullRead.headers.get('ETag'));
  });
});

test('HTTP sync updates one operation order without replacing its collection', async () => {
  await withFixture(async ({ url, authorization, databasePath, getNotifications }) => {
    const session = authorization('manager', 'manager-1', { orders: 'full' });
    const version = await readVersion(url, session);
    const updatedOrder = {
      id: 'order-1',
      items: [{ id: 'item-1', isSelected: true }],
      updatedBy: 'manager',
    };
    const response = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify({
        type: 'operationOrders',
        data: { operation: 'update', item: updatedOrder },
      }),
    });
    const saved = JSON.parse(fs.readFileSync(databasePath, 'utf8'));

    assert.equal(response.status, 200);
    assert.deepEqual(saved.operationOrders, [updatedOrder]);
    assert.equal(getNotifications(), 1);
  });
});

test('HTTP sync adds and deletes operation orders while rejecting a retried add', async () => {
  await withFixture(async ({ url, authorization, databasePath, getNotifications }) => {
    const session = authorization('orders-manager', 'orders-manager', { orders: 'full' });
    const initialVersion = await readVersion(url, session);
    const newOrder = { id: 'order-2', items: [{ id: 'item-2' }] };
    const addResponse = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': initialVersion },
      body: JSON.stringify({
        type: 'operationOrders',
        data: { operation: 'add', item: newOrder },
      }),
    });

    assert.equal(addResponse.status, 200);
    const addVersion = addResponse.headers.get('ETag');
    assert.ok(addVersion);

    const retriedAdd = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': addVersion },
      body: JSON.stringify({
        type: 'operationOrders',
        data: { operation: 'add', item: newOrder },
      }),
    });
    assert.equal(retriedAdd.status, 409);

    const currentVersion = await readVersion(url, session);
    const deleteResponse = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': currentVersion },
      body: JSON.stringify({
        type: 'operationOrders',
        data: { operation: 'delete', item: { id: 'order-1' } },
      }),
    });
    const saved = JSON.parse(fs.readFileSync(databasePath, 'utf8'));

    assert.equal(deleteResponse.status, 200);
    assert.ok(deleteResponse.headers.get('ETag'));
    assert.deepEqual(saved.operationOrders, [newOrder]);
    assert.equal(getNotifications(), 2);
  });
});

test('HTTP sync rejects deleting the last operation order without writing or changing its ETag', async () => {
  let writeAttempts = 0;
  await withFixture(async ({ url, authorization, databasePath, getNotifications }) => {
    const before = fs.readFileSync(databasePath, 'utf8');
    const session = authorization('orders-manager', 'orders-manager', { orders: 'full' });
    const version = await readVersion(url, session);
    const response = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify({
        type: 'operationOrders',
        data: { operation: 'delete', item: { id: 'order-1' } },
      }),
    });

    assert.equal(response.status, 400);
    assert.equal(writeAttempts, 0);
    assert.equal(fs.readFileSync(databasePath, 'utf8'), before);
    assert.equal(getNotifications(), 0);
    assert.equal(await readVersion(url, session), version);
  }, {
    writeDatabase: (databasePath, serialized) => {
      writeAttempts += 1;
      fs.writeFileSync(databasePath, serialized, 'utf8');
    },
  });
});

test('HTTP collection and full sync reject removing every operation order without saving', async () => {
  let writeAttempts = 0;
  await withFixture(async ({ url, authorization, databasePath, getNotifications }) => {
    const before = fs.readFileSync(databasePath, 'utf8');
    const collectionSession = authorization('orders-manager', 'orders-manager', { orders: 'full' });
    const fullSession = authorization('admin', 'user-1', fullSyncPermissions);
    const version = await readVersion(url, collectionSession);
    const collectionSync = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: {
        Authorization: collectionSession,
        'Content-Type': 'application/json',
        'If-Match': version,
      },
      body: JSON.stringify({
        type: 'operationOrders',
        data: { operation: 'sync', items: [] },
      }),
    });
    const emptyFullDatabase = createCompleteDatabase();
    emptyFullDatabase.operationOrders = [];
    const fullSync = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: {
        Authorization: fullSession,
        'Content-Type': 'application/json',
        'If-Match': version,
      },
      body: JSON.stringify({
        type: 'full',
        data: { operation: 'sync', db: emptyFullDatabase },
      }),
    });

    assert.equal(collectionSync.status, 400);
    assert.equal(fullSync.status, 400);
    assert.equal(writeAttempts, 0);
    assert.equal(fs.readFileSync(databasePath, 'utf8'), before);
    assert.equal(getNotifications(), 0);
    assert.equal(await readVersion(url, collectionSession), version);
  }, {
    writeDatabase: (databasePath, serialized) => {
      writeAttempts += 1;
      fs.writeFileSync(databasePath, serialized, 'utf8');
    },
  });
});

test('concurrent operation-order deletes cannot remove the final record', async () => {
  await withFixture(async ({ url, authorization, databasePath, getNotifications }) => {
    const initial = {
      ...initialDatabase,
      operationOrders: [
        { id: 'order-1', items: [] },
        { id: 'order-2', items: [] },
      ],
    };
    fs.writeFileSync(databasePath, JSON.stringify(initial), 'utf8');
    const session = authorization('orders-manager', 'orders-manager', { orders: 'full' });
    const version = await readVersion(url, session);
    const removeOrder = (id: string) => fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify({
        type: 'operationOrders',
        data: { operation: 'delete', item: { id } },
      }),
    });

    const responses = await Promise.all([removeOrder('order-1'), removeOrder('order-2')]);
    const statuses = responses.map(response => response.status);
    const saved = JSON.parse(fs.readFileSync(databasePath, 'utf8'));

    assert.equal(statuses.filter(status => status === 200).length, 1);
    assert.ok(statuses.every(status => status === 200 || status === 409 || status === 503));
    assert.equal(saved.operationOrders.length, 1);
    assert.equal(getNotifications(), 1);
  });
});

test('HTTP profile update accepts only the authenticated account and hashes a new password', async () => {
  await withFixture(async ({ url, authorization, databasePath, getNotifications }) => {
    const session = authorization();
    const version = await readVersion(url, session);
    const response = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify({
        type: 'users',
        data: {
          operation: 'profile-update',
          item: { id: 'user-1', username: 'renamed-owner' },
          password: 'new-test-password-12',
        },
      }),
    });
    const responseBody = await response.text();
    const saved = JSON.parse(fs.readFileSync(databasePath, 'utf8'));

    assert.equal(response.status, 200);
    assert.equal(responseBody.includes('new-test-password-12'), false);
    assert.equal(responseBody.includes('pbkdf2-sha256'), false);
    assert.equal(responseBody.includes(session.slice('Bearer '.length)), false);
    assert.match(saved.users[0].passwordHash, /^pbkdf2-sha256\$120000\$/);
    assert.equal(saved.users[0].password, undefined);
    assert.equal(saved.users[0].username, 'renamed-owner');
    assert.equal(getNotifications(), 1);
  });
});

test('HTTP full-database sync is accepted only with all required permissions', async () => {
  await withFixture(async ({ url, authorization, databasePath, getNotifications }) => {
    const session = authorization('admin', 'user-1', fullSyncPermissions);
    const version = await readVersion(url, session);
    const response = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify({
        type: 'full',
        data: { operation: 'sync', db: createCompleteDatabase() },
      }),
    });
    const savedDatabase = JSON.parse(fs.readFileSync(databasePath, 'utf8'));

    assert.equal(response.status, 200);
    assert.ok(response.headers.get('ETag'));
    assert.deepEqual(
      Object.keys(savedDatabase).sort(),
      [...REQUIRED_SHARED_DATABASE_COLLECTIONS].sort(),
    );
    assert.ok(REQUIRED_SHARED_DATABASE_COLLECTIONS.every(collection =>
      Array.isArray(savedDatabase[collection])
    ));
    assert.equal(getNotifications(), 1);

    const denied = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: {
        Authorization: authorization('limited', 'limited-user', { inventory: 'full' }),
        'Content-Type': 'application/json',
        'If-Match': response.headers.get('ETag') || '',
      },
      body: JSON.stringify({
        type: 'full',
        data: { operation: 'sync', db: { products: [], users: [] } },
      }),
    });
    assert.equal(denied.status, 403);
  });
});

test('HTTP full-database sync rejects a missing collection before writing', async () => {
  let writeAttempts = 0;
  await withFixture(async ({ url, authorization, databasePath, getNotifications }) => {
    const before = fs.readFileSync(databasePath, 'utf8');
    const session = authorization('admin', 'user-1', fullSyncPermissions);
    const version = await readVersion(url, session);
    const incompleteDatabase = createCompleteDatabase();
    delete incompleteDatabase.clients;
    const response = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify({
        type: 'full',
        data: { operation: 'sync', db: incompleteDatabase },
      }),
    });

    assert.equal(response.status, 400);
    assert.equal(writeAttempts, 0);
    assert.equal(fs.readFileSync(databasePath, 'utf8'), before);
    assert.equal(getNotifications(), 0);
    assert.equal(await readVersion(url, session), version);
  }, {
    writeDatabase: (databasePath, serialized) => {
      writeAttempts += 1;
      fs.writeFileSync(databasePath, serialized, 'utf8');
    },
  });
});

test('HTTP sync accepts a valid conditional write and emits only after persistence', async () => {
  await withFixture(async ({ url, authorization, getNotifications, databasePath }) => {
    const session = authorization();
    const version = await readVersion(url, session);
    const response = await addProduct(url, session, version, 'product-2');

    assert.equal(response.status, 200);
    assert.ok(response.headers.get('ETag'));
    assert.equal(getNotifications(), 1);
    assert.deepEqual(JSON.parse(fs.readFileSync(databasePath, 'utf8')).products.map((item: { id: string }) => item.id), [
      'product-1',
      'product-2',
    ]);
  });
});

test('stale HTTP writes are rejected without losing the first client update', async () => {
  await withFixture(async ({ url, authorization, databasePath }) => {
    const firstClient = authorization('owner', 'user-1');
    const secondClient = authorization('owner', 'user-1');
    const staleVersion = await readVersion(url, firstClient);

    assert.equal((await addProduct(url, firstClient, staleVersion, 'product-2')).status, 200);
    const conflict = await addProduct(url, secondClient, staleVersion, 'product-3');
    assert.equal(conflict.status, 409);
    assert.ok(conflict.headers.get('ETag'));

    const storedIds = JSON.parse(fs.readFileSync(databasePath, 'utf8')).products.map((item: { id: string }) => item.id);
    assert.deepEqual(storedIds, ['product-1', 'product-2']);
  });
});

test('concurrent writes on the same version cannot silently replace each other', async () => {
  await withFixture(async ({ url, authorization, databasePath }) => {
    const firstClient = authorization();
    const secondClient = authorization();
    const version = await readVersion(url, firstClient);
    const [first, second] = await Promise.all([
      addProduct(url, firstClient, version, 'product-a'),
      addProduct(url, secondClient, version, 'product-b'),
    ]);
    const statuses = [first.status, second.status];

    assert.equal(statuses.filter(status => status === 200).length, 1);
    assert.ok(statuses.every(status => status === 200 || status === 409 || status === 503));

    const afterFirstWrite = await readVersion(url, firstClient);
    const retry = await addProduct(
      url,
      firstClient,
      afterFirstWrite,
      first.status === 200 ? 'product-b' : 'product-a',
    );
    assert.equal(retry.status, 200);
    const storedIds = JSON.parse(fs.readFileSync(databasePath, 'utf8')).products.map((item: { id: string }) => item.id);
    assert.deepEqual(storedIds.sort(), ['product-1', 'product-a', 'product-b']);
  });
});

test('failed persistence returns an error and does not emit a success notification', async () => {
  await withFixture(async ({ url, authorization, databasePath, getNotifications }) => {
    const session = authorization();
    const version = await readVersion(url, session);
    const response = await addProduct(url, session, version, 'product-failed');
    const text = await response.text();

    assert.equal(response.status, 500);
    assert.equal(getNotifications(), 0);
    assert.equal(text.includes('test-hash'), false);
    assert.deepEqual(JSON.parse(fs.readFileSync(databasePath, 'utf8')), initialDatabase);
  }, {
    writeDatabase: () => { throw new Error('test storage failure'); },
  });
});

test('HTTP sync validates payloads, requires a version, and enforces request size', async () => {
  await withFixture(async ({ url, authorization }) => {
    const session = authorization();
    const version = await readVersion(url, session);
    const missingVersion = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'products', data: { operation: 'sync', items: [] } }),
    });
    const malformed = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': version },
      body: JSON.stringify({ type: 'products', data: { operation: 'sync', items: ['not-a-record'] } }),
    });
    const oversized = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: { Authorization: session, 'Content-Type': 'application/json', 'If-Match': '"version"' },
      body: JSON.stringify({ type: 'products', data: { operation: 'sync', items: [], padding: 'x'.repeat(300) } }),
    });

    assert.equal(missingVersion.status, 428);
    assert.equal(malformed.status, 400);
    assert.equal(oversized.status, 413);
  }, { maxContentLength: 256 });
});

test('expired sessions are rejected by the HTTP sync endpoint', async () => {
  await withFixture(async ({ url }) => {
    const session = createServerSession({
      username: 'expired',
      userId: 'expired-user',
      role: 'admin',
      scope: 'client',
      permissions: { inventory: 'full' },
    }, -1);
    const response = await fetch(`${url}/sync`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.token}`,
        'Content-Type': 'application/json',
        'If-Match': '"version"',
      },
      body: JSON.stringify({ type: 'products', data: { operation: 'sync', items: [] } }),
    });
    assert.equal(response.status, 401);
  });
});
