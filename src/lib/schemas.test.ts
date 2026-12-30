import test from 'node:test';
import assert from 'node:assert/strict';
import { employeeSchema, formatEmployeeValidationIssues, formatOperationOrderValidationIssues, sanitizeOperationOrderItems } from './schemas';
import { mergeFinishedProductFromOrder } from './finishedProducts';
import { dbService, mergeAttendanceRecords } from '../../dbService';
import type { AttendanceRecord, User } from '../../types';
import { verifyPasswordHash } from '../utils/passwordHash';

test('exports backup data without user or department password credentials', () => {
  const service = dbService as any;
  const originalGetDB = service.getDB;
  service.getDB = () => ({
    users: [{ id: 'user-1', username: 'operator', password: 'test-only-password', passwordHash: 'test-only-hash' }],
    sections: [{ id: 'section-1', username: 'production', password: 'test-only-password' }],
  });

  try {
    const exported = JSON.parse(dbService.exportDB());
    assert.deepEqual(exported.users, [{ id: 'user-1', username: 'operator' }]);
    assert.deepEqual(exported.sections, [{ id: 'section-1', username: 'production' }]);
  } finally {
    service.getDB = originalGetDB;
  }
});

test('profile updates hash the new password and reject a different account id', async () => {
  const service = dbService as any;
  const originalGetUsers = service.getUsers;
  const originalSaveCollection = service.saveCollection;
  const originalCurrentUser = service.currentUser;
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let savedUsers: any[] = [];
  const localStorageValues = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => localStorageValues.get(key) ?? null,
      setItem: (key: string, value: string) => localStorageValues.set(key, value),
      removeItem: (key: string) => localStorageValues.delete(key),
      clear: () => localStorageValues.clear(),
      key: (index: number) => Array.from(localStorageValues.keys())[index] ?? null,
      get length() { return localStorageValues.size; },
    },
    configurable: true,
  });
  service.currentUser = 'operator';
  service.getUsers = async () => [{ id: 'user-1', username: 'operator', password: 'old-test-password' }];
  service.saveCollection = async (_key: string, users: any[]) => { savedUsers = users; };

  try {
    assert.equal(await dbService.updateCurrentProfile('another-user', 'intruder'), false);
    assert.equal(await dbService.updateCurrentProfile('user-1', 'renamed-user', 'new-test-password'), true);
    assert.equal(savedUsers[0].username, 'renamed-user');
    assert.equal('password' in savedUsers[0], false);
    assert.equal(await verifyPasswordHash('new-test-password', savedUsers[0].passwordHash), true);
  } finally {
    service.getUsers = originalGetUsers;
    service.saveCollection = originalSaveCollection;
    service.currentUser = originalCurrentUser;
    if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});

test('merges attendance batches without losing order, deduplicating keys, or audit metadata', () => {
  const existingRecords = Array.from({ length: 10000 }, (_, index) => ({
    employeeId: `employee-${index}`,
    date: '2026-10-21',
    status: 'present',
  } as AttendanceRecord));
  const updates = [
    { employeeId: 'employee-20', date: '2026-10-21', status: 'late' },
    { employeeId: 'employee-new', date: '2026-10-21', status: 'present' },
    { employeeId: 'employee-new', date: '2026-10-21', status: 'late' },
  ] as AttendanceRecord[];

  const merged = mergeAttendanceRecords(existingRecords, updates, 'test-user');

  assert.equal(merged.length, existingRecords.length + 1);
  assert.equal(merged[20].status, 'late');
  assert.equal(merged[20].updatedBy, 'test-user');
  assert.equal(merged[20].createdBy, undefined);
  assert.equal(merged.at(-1)?.status, 'late');
  assert.equal(merged.at(-1)?.createdBy, 'test-user');
  assert.equal(merged.at(-1)?.updatedBy, 'test-user');
});

test('returns isolated arrays from the cached collection sort', () => {
  const service = dbService as any;
  service.clearCache('products');
  const rows = [
    { id: 'older', createdAt: '2025-01-01', details: { description: 'older' } },
    { id: 'newer', createdAt: '2026-01-01', details: { description: 'newer' } },
  ];
  const firstRead = service.getSortedCollection('products', rows);
  firstRead.reverse();
  firstRead[1].details.description = 'changed outside cache';

  const secondRead = service.getSortedCollection('products', rows);
  assert.deepEqual(secondRead.map((row: { id: string }) => row.id), ['newer', 'older']);
  assert.equal(secondRead[1].details.description, 'older');
});

test('reloads persisted local collections after clearing stale database caches', async () => {
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map<string, string>([
    ['AdFactoryDB2_migrated', 'true'],
    ['AdFactoryDB2_restricted_manager_seeded', '2'],
    ['AdFactoryDB2_products', JSON.stringify([{ id: 'old-product', name: 'Old product' }])],
    ['AdFactoryDB2_clients', JSON.stringify([{ id: 'saved-client', name: 'Saved client' }])],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  try {
    dbService.clearCache('all');
    assert.equal((await dbService.getProducts())[0]?.id, 'old-product');
    store.set('AdFactoryDB2_products', JSON.stringify([{ id: 'saved-product', name: 'Saved product' }]));

    dbService.clearCache('all');
    await dbService.loadLocalData();

    assert.equal((await dbService.getProducts())[0]?.id, 'saved-product');
    assert.equal((await dbService.getClients())[0]?.id, 'saved-client');
  } finally {
    dbService.clearCache('all');
    if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});

test('preserves loaded IndexedDB collections when all database caches are cleared', () => {
  const service = dbService as any;
  const originalCache = service.cache;
  const originalIndexedDBCollectionsLoaded = service.indexedDBCollectionsLoaded;
  const originalFullCache = service.fullCache;
  const originalVersions = { ...service.versions };
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map<string, string>([
    ['AdFactoryDB2_migrated', 'true'],
    ['AdFactoryDB2_indexed_products', 'true'],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
  });
  service.cache = { products: [{ id: 'indexed-product', name: 'Indexed product' }] };
  service.indexedDBCollectionsLoaded = new Set(['products']);

  try {
    dbService.clearCache('all');
    assert.deepEqual(dbService.getDB().products, [
      { id: 'indexed-product', name: 'Indexed product' },
    ]);
  } finally {
    service.cache = originalCache;
    service.indexedDBCollectionsLoaded = originalIndexedDBCollectionsLoaded;
    service.fullCache = originalFullCache;
    service.versions = originalVersions;
    if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});

test('a delayed IndexedDB read cannot overwrite a newer committed collection', async () => {
  const store = new Map<string, string>([['AdFactoryDB2_indexed_finishedProducts', 'true']]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const service = dbService as any;
  const originalReadLargeCollection = service.readLargeCollection;
  const originalWriteLargeCollection = service.writeLargeCollection;
  let releaseOldRead!: (rows: unknown[]) => void;
  let persistedRows: unknown[] = [{ id: 'old-row', createdAt: '2025-01-01' }];
  let firstRead = true;
  service.readLargeCollection = async () => {
    if (firstRead) {
      firstRead = false;
      return new Promise(resolve => { releaseOldRead = resolve; });
    }
    return structuredClone(persistedRows);
  };
  service.writeLargeCollection = async (_key: string, rows: unknown[]) => {
    persistedRows = structuredClone(rows);
  };
  dbService.clearCache('finishedProducts');

  try {
    const pendingRead = service.getCollectionAsync('finishedProducts');
    await new Promise(resolve => setTimeout(resolve, 0));
    await dbService.saveCollection('finishedProducts', [
      { id: 'new-row', createdAt: '2026-01-01' },
    ] as any);
    releaseOldRead([{ id: 'old-row', createdAt: '2025-01-01' }]);

    const rows = await pendingRead;
    assert.deepEqual(rows.map((row: { id: string }) => row.id), ['new-row']);
    assert.deepEqual((await service.getCollectionAsync('finishedProducts'))
      .map((row: { id: string }) => row.id), ['new-row']);
  } finally {
    service.readLargeCollection = originalReadLargeCollection;
    service.writeLargeCollection = originalWriteLargeCollection;
    dbService.clearCache('finishedProducts');
  }
});

test('successful add, update, and delete saves refresh only the affected collection cache', async () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });
  dbService.clearCache();

  const unrelatedVersion = dbService.getCollectionVersion('clients');
  await dbService.saveCollection('users', [{ id: 'u1', username: 'one', createdAt: '2025-01-01' }] as any);
  const addedVersion = dbService.getCollectionVersion('users');
  assert.equal((dbService as any).getCollection('users').length, 1);
  assert.ok(store.has('AdFactoryDB2_change_users'));
  await dbService.saveCollection('users', [{ id: 'u1', username: 'updated', createdAt: '2025-01-01' }] as any);
  const updatedVersion = dbService.getCollectionVersion('users');
  assert.equal((dbService as any).getCollection('users')[0].username, 'updated');
  await dbService.saveCollection('users', [] as any);
  assert.equal((dbService as any).getCollection('users').length, 0);

  assert.ok(addedVersion > 0);
  assert.ok(updatedVersion > addedVersion);
  assert.ok(dbService.getCollectionVersion('users') > updatedVersion);
  assert.equal(dbService.getCollectionVersion('clients'), unrelatedVersion);
});

test('a full database save invalidates every collection read even with a narrow notification type', async () => {
  const service = dbService as any;
  const originalPersistDatabase = service.persistDatabase;
  service.persistDatabase = async () => undefined;
  dbService.clearCache();
  const clientsVersion = dbService.getCollectionVersion('clients');

  try {
    await dbService.saveDB(service.getInitialData(), 'users', true);
    assert.ok(dbService.getCollectionVersion('clients') > clientsVersion);
  } finally {
    service.persistDatabase = originalPersistDatabase;
    dbService.clearCache();
  }
});

test('external change messages invalidate once without rebroadcasting and storage fallback uses unique markers', async () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const service = dbService as any;
  service.clearCache('users');
  service.cache.users = [{ id: 'cached-user', username: 'cached-user' }];
  const initialVersion = dbService.getCollectionVersion('users');
  await new Promise(resolve => setTimeout(resolve, 0));
  let externalNotices = 0;
  const unsubscribe = dbService.onDataChange((type, data) => {
    if (type === 'users' && data?.__dbServiceExternalChange) externalNotices += 1;
  });

  try {
    const message = { sourceId: 'other-window', id: 'other-window:1', collection: 'users', version: 4 };
    service.receiveCollectionChange(message);
    service.receiveCollectionChange(message);
    await new Promise(resolve => setTimeout(resolve, 0));

    assert.equal(service.cache.users, undefined);
    assert.equal(dbService.getCollectionVersion('users'), initialVersion + 1);
    assert.equal(externalNotices, 1);
    assert.equal(store.has('AdFactoryDB2_change_users'), false);

    service.changeChannel = null;
    service.publishCollectionChange('users');
    const firstMarker = store.get('AdFactoryDB2_change_users');
    service.publishCollectionChange('users');
    const secondMarker = store.get('AdFactoryDB2_change_users');
    assert.ok(firstMarker);
    assert.ok(secondMarker);
    assert.notEqual(secondMarker, firstMarker);
    assert.equal(store.has('AdFactoryDB2_users'), false);
  } finally {
    unsubscribe();
  }
});

test('persists operation orders before notifying listeners', async () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const { dbService } = await import('../../dbService.ts');
  const service = dbService as any;
  const previousOrders = service.cache.operationOrders;
  service.cache.operationOrders = [];
  const order = {
    id: 'o1',
    orderNumber: 'QT1001001',
    quotationId: 'QT1001001',
    clientName: 'Test Client',
    registrationDate: '2026-09-19',
    deadline: '2026-09-20',
    representative: 'Rep',
    items: [{ id: 'i1', itemName: 'Prod', quantity: 2, unit: 'حبة', technicalSpecs: '', sections: [] }],
    status: 'pending' as const,
    progress: 0,
  };
  let change: { current?: unknown[]; previous?: unknown[] } = {};
  const unsubscribe = dbService.onDataChange((type, current, previous) => {
    if (type === 'operationOrders') change = { current, previous };
  });

  try {
    await dbService.saveCollection('operationOrders', [order]);
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(JSON.parse(globalThis.localStorage.getItem('AdFactoryDB2_operationOrders') ?? '[]')[0].id, 'o1');
    assert.deepEqual(change.previous, []);
    assert.deepEqual(change.current, [order]);
  } finally {
    unsubscribe();
    if (previousOrders) service.cache.operationOrders = previousOrders;
    else delete service.cache.operationOrders;
  }
});

test('loads operation orders from IndexedDB when an empty collection is cached', async () => {
  const store = new Map<string, string>([
    ['AdFactoryDB2_migrated', 'true'],
    ['AdFactoryDB2_restricted_manager_seeded', '2'],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const { dbService } = await import('../../dbService.ts');
  const service = dbService as any;
  const originalReadLargeCollection = service.readLargeCollection;
  const recoveredOrder = {
    id: 'recovered-order',
    orderNumber: 'RECOVERED-1',
    quotationId: 'RECOVERED-1',
    clientName: 'Test Client',
    registrationDate: '2026-09-19',
    deadline: '2026-09-20',
    representative: 'Rep',
    items: [],
    status: 'pending' as const,
    progress: 0,
  };

  try {
    dbService.clearCache();
    service.getCollection('operationOrders');
    service.readLargeCollection = async () => [recoveredOrder];

    const orders = await dbService.getOperationOrders();

    assert.deepEqual(orders.map((order: { id: string }) => order.id), ['recovered-order']);
  } finally {
    service.readLargeCollection = originalReadLargeCollection;
    dbService.clearCache();
  }
});

test('seeding the restricted manager only writes users and preserves IndexedDB collections', async () => {
  const store = new Map<string, string>([['AdFactoryDB2_migrated', 'true']]);
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const service = dbService as any;
  const originalSaveCollection = service.saveCollection;
  const originalSaveDB = service.saveDB;
  const originalUsers = service.cache.users;
  const savedCollections: string[] = [];
  let fullDatabaseSaveCalled = false;
  for (const key of Object.keys(service.getInitialData())) {
    store.set(`AdFactoryDB2_indexed_${key}`, 'true');
  }
  store.set('AdFactoryDB2_users', JSON.stringify([
    { id: 'local-user', username: 'local-user', role: 'manager' },
  ]));
  service.saveCollection = async (key: string) => { savedCollections.push(key); };
  service.saveDB = async () => { fullDatabaseSaveCalled = true; };
  dbService.clearCache();

  try {
    const database = dbService.getDB();
    await new Promise(resolve => setTimeout(resolve, 0));

    assert.deepEqual(database.users.map((user: { username: string }) => user.username), [
      'local-user',
      'hassan zanoun 2',
    ]);
    assert.deepEqual(savedCollections, ['users']);
    assert.equal(fullDatabaseSaveCalled, false);
  } finally {
    service.saveCollection = originalSaveCollection;
    service.saveDB = originalSaveDB;
    if (originalUsers) service.cache.users = originalUsers;
    else delete service.cache.users;
    dbService.clearCache();
    if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});

test('moves large finished-product collections to IndexedDB and removes the localStorage copy', async () => {
  const store = new Map<string, string>([
    ['AdFactoryDB2_migrated', 'true'],
    ['AdFactoryDB2_restricted_manager_seeded', '2'],
    ['AdFactoryDB2_finishedProducts', JSON.stringify([{ id: 'fp-large', name: 'Cabinet' }])],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const { dbService } = await import('../../dbService.ts');
  const service = dbService as any;
  const originalReadLargeCollection = service.readLargeCollection;
  const originalWriteLargeCollection = service.writeLargeCollection;
  let indexedCollection: unknown[] | null = null;

  try {
    dbService.clearCache('finishedProducts');
    service.readLargeCollection = async () => null;
    service.writeLargeCollection = async (_key: string, data: unknown[]) => {
      indexedCollection = data;
    };

    const products = await dbService.getFinishedProducts();

    assert.deepEqual(products.map(product => product.id), ['fp-large']);
    assert.deepEqual(indexedCollection?.map((product: any) => product.id), ['fp-large']);
    assert.equal(store.has('AdFactoryDB2_finishedProducts'), false);
    assert.equal(store.get('AdFactoryDB2_indexed_finishedProducts'), 'true');
  } finally {
    service.readLargeCollection = originalReadLargeCollection;
    service.writeLargeCollection = originalWriteLargeCollection;
    dbService.clearCache('finishedProducts');
  }
});

test('saves finished products from an operation order in one collection write', async () => {
  const store = new Map<string, string>();
  let finishedProductsWrites = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === 'AdFactoryDB2_finishedProducts') finishedProductsWrites++;
        store.set(key, value);
      },
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const { dbService } = await import('../../dbService.ts');
  store.set('AdFactoryDB2_migrated', 'true');
  store.set('AdFactoryDB2_restricted_manager_seeded', '2');
  dbService.clearCache('finishedProducts');
  await dbService.getFinishedProducts();
  finishedProductsWrites = 0;
  await dbService.saveFinishedProducts([
    { id: 'fp1', name: 'Chair' } as any,
    { id: 'fp2', name: 'Table' } as any,
  ]);

  const savedProducts = JSON.parse(store.get('AdFactoryDB2_finishedProducts') ?? '[]');
  assert.deepEqual(savedProducts.map((product: { id: string }) => product.id), ['fp1', 'fp2']);
  assert.equal(finishedProductsWrites, 1);
});

test('keeps concurrent operation-order updates from overwriting each other', async () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const { dbService } = await import('../../dbService.ts');
  store.set('AdFactoryDB2_migrated', 'true');
  store.set('AdFactoryDB2_restricted_manager_seeded', '2');
  dbService.clearCache('operationOrders');

  const makeOrder = (id: string) => ({
    id,
    orderNumber: id,
    quotationId: id,
    clientName: 'Test Client',
    registrationDate: '2026-09-19',
    deadline: '2026-09-20',
    representative: 'Rep',
    items: [],
    status: 'pending' as const,
    progress: 0,
  });
  await Promise.all([
    dbService.saveOperationOrder(makeOrder('o-concurrent-1')),
    dbService.saveOperationOrder(makeOrder('o-concurrent-2')),
  ]);

  const savedOrders = JSON.parse(store.get('AdFactoryDB2_operationOrders') ?? '[]');
  assert.deepEqual(savedOrders.map((order: { id: string }) => order.id).sort(), [
    'o-concurrent-1',
    'o-concurrent-2',
  ]);
});

test('keeps local fallback orders when the IndexedDB migration fails before an individual save', async () => {
  const legacyOrder = {
    id: 'local-order',
    orderNumber: 'LOCAL-1',
    quotationId: 'LOCAL-1',
    clientName: 'Local Client',
    registrationDate: '2026-09-19',
    deadline: '2026-09-20',
    representative: 'Rep',
    items: [],
    status: 'pending' as const,
    progress: 0,
  };
  const store = new Map<string, string>([
    ['AdFactoryDB2_migrated', 'true'],
    ['AdFactoryDB2_restricted_manager_seeded', '2'],
    ['AdFactoryDB2_operationOrders', JSON.stringify([legacyOrder])],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const service = dbService as any;
  const originalReadLargeCollection = service.readLargeCollection;
  const originalWriteLargeCollection = service.writeLargeCollection;
  const originalWriteOperationOrderRecord = service.writeOperationOrderRecord;
  let indexedOrders: any[] = [];
  let largeCollectionWrites = 0;
  let individualRecordWrites = 0;
  service.readLargeCollection = async () => null;
  service.writeLargeCollection = async (_key: string, orders: any[]) => {
    largeCollectionWrites += 1;
    if (largeCollectionWrites === 1) throw new Error('temporary IndexedDB migration failure');
    indexedOrders = structuredClone(orders);
  };
  service.writeOperationOrderRecord = async (order: any) => {
    individualRecordWrites += 1;
    indexedOrders = [order];
  };
  dbService.clearCache();

  try {
    await dbService.saveOperationOrder({
      ...legacyOrder,
      id: 'new-order',
      orderNumber: 'NEW-1',
      quotationId: 'NEW-1',
    });

    assert.deepEqual(indexedOrders.map(order => order.id), ['local-order', 'new-order']);
    assert.equal(individualRecordWrites, 0);
  } finally {
    service.readLargeCollection = originalReadLargeCollection;
    service.writeLargeCollection = originalWriteLargeCollection;
    service.writeOperationOrderRecord = originalWriteOperationOrderRecord;
    dbService.clearCache();
  }
});

test('serializes operation-order batch saves, individual saves, and deletes', async () => {
  const store = new Map<string, string>([
    ['AdFactoryDB2_migrated', 'true'],
    ['AdFactoryDB2_restricted_manager_seeded', '2'],
    ['AdFactoryDB2_operationOrders', '[]'],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const service = dbService as any;
  const originalReadLargeCollection = service.readLargeCollection;
  const originalWriteLargeCollection = service.writeLargeCollection;
  const originalWriteOperationOrderRecord = service.writeOperationOrderRecord;
  const indexedOrders = new Map<string, any>();
  service.readLargeCollection = async () => null;
  service.writeLargeCollection = async () => { throw new Error('IndexedDB unavailable in this test'); };
  service.writeOperationOrderRecord = async (order: any) => indexedOrders.set(order.id, order);
  dbService.clearCache();

  const makeOrder = (id: string) => ({
    id,
    orderNumber: id,
    quotationId: id,
    clientName: 'Test Client',
    registrationDate: '2026-09-19',
    deadline: '2026-09-20',
    representative: 'Rep',
    items: [],
    status: 'pending' as const,
    progress: 0,
  });

  try {
    await Promise.all([
      dbService.saveOperationOrders([makeOrder('batch-order')]),
      dbService.saveOperationOrder(makeOrder('individual-order')),
      dbService.deleteOperationOrder('individual-order'),
    ]);

    assert.deepEqual(JSON.parse(store.get('AdFactoryDB2_operationOrders') ?? '[]')
      .map((order: { id: string }) => order.id), ['batch-order']);
  } finally {
    service.readLargeCollection = originalReadLargeCollection;
    service.writeLargeCollection = originalWriteLargeCollection;
    service.writeOperationOrderRecord = originalWriteOperationOrderRecord;
    dbService.clearCache();
  }
});

test('ignores empty item rows when preparing an operation order', () => {
  const items = [
    { id: '1', itemName: ' ', quantity: 1, unit: '', technicalSpecs: '', sections: ['قطع'] },
    { id: '2', itemName: 'مقعد', quantity: 2, unit: 'حبة', technicalSpecs: 'جديد', sections: ['قطع'] },
    { id: '3', itemName: '', quantity: 0, unit: '', technicalSpecs: '', sections: [] },
  ] as any;

  const sanitized = sanitizeOperationOrderItems(items);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].itemName, 'مقعد');
});

test('formats missing item name issue with a field label', () => {
  const issues = [
    {
      path: ['items', 0, 'itemName'],
      message: 'Product name is required',
      code: 'too_small',
    },
  ] as any;

  const result = formatOperationOrderValidationIssues(issues, true);
  assert.match(result, /اسم المنتج/i);
});

test('formats missing sections issue', () => {
  const issues = [
    {
      path: ['sections'],
      message: 'At least one section is required',
      code: 'custom',
    },
  ] as any;

  const result = formatOperationOrderValidationIssues(issues, false);
  assert.match(result, /section/i);
});

test('formats all employee validation issues in the selected language', () => {
  const result = employeeSchema.safeParse({
    position: '',
    salary: -1,
    sectionId: '',
  });
  assert.equal(result.success, false);
  if (result.success) return;

  const arabicMessage = formatEmployeeValidationIssues(result.error.issues, true);
  assert.match(arabicMessage, /الاسم الكامل/);
  assert.match(arabicMessage, /المسمى الوظيفي/);
  assert.match(arabicMessage, /الراتب/);
  assert.match(arabicMessage, /القسم/);
  assert.doesNotMatch(arabicMessage, /Invalid input|received undefined|is required/i);

  const englishMessage = formatEmployeeValidationIssues(result.error.issues, false);
  assert.match(englishMessage, /Full name/);
  assert.match(englishMessage, /Job title/);
  assert.doesNotMatch(englishMessage, /الاسم|مطلوب/);
});

test('merges repeated product names from operation orders into one warehouse row', () => {
  const existing = [
    {
      id: 'p1',
      code: '1000',
      name: 'مقعد',
      image: '',
      technicalSpecs: '',
      rawMaterials: [],
      sections: [],
      minQuantity: 0,
      stock: 0,
      sellingPrice: 150,
      orderHistory: []
    }
  ] as any;

  const merged = mergeFinishedProductFromOrder(existing, {
    id: 'order-1',
    clientName: 'أحمد',
    representative: 'مندوب',
    quotationId: 'Q-100',
    registrationDate: '2026-09-16',
    registrationTimestamp: 1726450000000,
  } as any, {
    id: 'item-1',
    itemName: ' مقعد ',
    quantity: 3,
    unitPrice: 180,
    technicalSpecs: ''
  } as any, 'https://example.com/image.png');

  assert.equal(merged.length, 1);
  assert.equal(merged[0].name, 'مقعد');
  assert.equal(merged[0].sellingPrice, 180);
  assert.equal(merged[0].orderHistory.length, 1);
  assert.equal(merged[0].orderHistory[0].quotationNumber, 'Q-100');
});

test('waits for import persistence before returning success', async () => {
  const service = dbService as any;
  const originalPersistDatabase = service.persistDatabase;
  let finishPersistence!: () => void;
  let settled = false;
  service.persistDatabase = () => new Promise<void>(resolve => {
    finishPersistence = resolve;
  });

  try {
    const importPromise = dbService.importDB(`\uFEFF${JSON.stringify(service.getInitialData())}`);
    void importPromise.then(() => { settled = true; });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(settled, false);
    finishPersistence();
    assert.equal(await importPromise, true);
  } finally {
    service.persistDatabase = originalPersistDatabase;
    dbService.clearCache();
  }
});

test('waits for reset persistence and propagates persistence failures', async () => {
  const service = dbService as any;
  const originalPersistDatabase = service.persistDatabase;
  let finishPersistence!: () => void;
  service.persistDatabase = () => new Promise<void>(resolve => {
    finishPersistence = resolve;
  });

  try {
    let resetSettled = false;
    const resetPromise = dbService.resetDB().then(() => { resetSettled = true; });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(resetSettled, false);
    finishPersistence();
    await resetPromise;
    assert.equal(resetSettled, true);

    service.persistDatabase = async () => { throw new Error('storage write failed'); };
    await assert.rejects(dbService.resetDB(), /storage write failed/);
  } finally {
    service.persistDatabase = originalPersistDatabase;
    dbService.clearCache();
  }
});

test('rejects malformed imports before touching persisted data', async () => {
  const service = dbService as any;
  const originalPersistDatabase = service.persistDatabase;
  let persistenceCalls = 0;
  service.persistDatabase = async () => { persistenceCalls += 1; };

  try {
    await assert.rejects(dbService.importDB(JSON.stringify({ users: [] })), /Invalid backup/);
    const malformed = { ...service.getInitialData(), products: { not: 'an array' } };
    await assert.rejects(dbService.importDB(JSON.stringify(malformed)), /Invalid backup/);
    assert.equal(persistenceCalls, 0);
  } finally {
    service.persistDatabase = originalPersistDatabase;
    dbService.clearCache();
  }
});

test('reports localStorage write failures from saveCollection', async () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === 'AdFactoryDB2_users') throw new Error('disk unavailable');
        store.set(key, value);
      },
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  dbService.clearCache('users');
  const beforeVersion = dbService.getCollectionVersion('users');
  await assert.rejects(dbService.saveCollection('users', []), /Could not save collection users/);
  assert.equal(dbService.getCollectionVersion('users'), beforeVersion);
  assert.equal(store.has('AdFactoryDB2_change_users'), false);
});

test('serializes a full database save before a later collection save', async () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const service = dbService as any;
  const originalPersistDatabase = service.persistDatabase;
  let finishFullSave!: () => void;
  service.persistDatabase = async (database: { users: unknown[] }) => {
    await new Promise<void>(resolve => { finishFullSave = resolve; });
    store.set('AdFactoryDB2_users', JSON.stringify(database.users));
  };
  dbService.clearCache();

  try {
    const database = service.getInitialData();
    database.users = [{ id: 'full-save', username: 'full-save' }];
    const fullSave = dbService.saveDB(database, 'all');
    let fullSaveSettled = false;
    void fullSave.then(() => { fullSaveSettled = true; });
    const collectionSave = dbService.saveCollection('users', [{ id: 'later', username: 'later' }] as any);
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(fullSaveSettled, false);
    finishFullSave();
    await Promise.all([fullSave, collectionSave]);
    assert.equal(fullSaveSettled, true);
    assert.deepEqual(JSON.parse(store.get('AdFactoryDB2_users') ?? '[]'), [
      { id: 'later', username: 'later' },
    ]);
  } finally {
    service.persistDatabase = originalPersistDatabase;
    dbService.clearCache();
  }
});

test('saves operation-order batches without waiting on their own persistence queue', async () => {
  const store = new Map<string, string>([
    ['AdFactoryDB2_migrated', 'true'],
    ['AdFactoryDB2_restricted_manager_seeded', '2'],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });
  const service = dbService as any;
  const originalReadLargeCollection = service.readLargeCollection;
  const originalWriteLargeCollection = service.writeLargeCollection;
  service.readLargeCollection = async () => null;
  service.writeLargeCollection = async () => { throw new Error('IndexedDB unavailable in this test'); };
  dbService.clearCache('operationOrders');

  try {
    const order = {
      id: 'batch-order',
      orderNumber: 'BATCH-1',
      quotationId: 'BATCH-1',
      clientName: 'Test Client',
      registrationDate: '2026-10-21',
      deadline: '2026-10-22',
      representative: 'Rep',
      items: [],
      status: 'pending' as const,
      progress: 0,
    };
    await dbService.saveOperationOrders([order]);
    assert.deepEqual(JSON.parse(store.get('AdFactoryDB2_operationOrders') ?? '[]').map(
      (saved: { id: string }) => saved.id
    ), ['batch-order']);
  } finally {
    service.readLargeCollection = originalReadLargeCollection;
    service.writeLargeCollection = originalWriteLargeCollection;
    dbService.clearCache('operationOrders');
  }
});

test('orders the first operation-order save after legacy database migration', async () => {
  const service = dbService as any;
  const legacyDatabase = service.getInitialData();
  legacyDatabase.operationOrders = [{
    id: 'legacy-order',
    orderNumber: 'LEGACY-1',
    quotationId: 'LEGACY-1',
    clientName: 'Legacy Client',
    registrationDate: '2026-10-20',
    deadline: '2026-10-21',
    representative: 'Rep',
    items: [],
    status: 'pending',
    progress: 0,
  } as any];
  const store = new Map<string, string>([
    ['AdFactoryDB2', JSON.stringify(legacyDatabase)],
    ['AdFactoryDB2_restricted_manager_seeded', '2'],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const originalReadLargeCollection = service.readLargeCollection;
  const originalWriteLargeCollection = service.writeLargeCollection;
  const indexedData = new Map<string, unknown[]>();
  service.readLargeCollection = async (key: string) => indexedData.get(key) ?? null;
  service.writeLargeCollection = async (key: string, value: unknown[]) => {
    indexedData.set(key, value);
  };
  dbService.clearCache();

  try {
    await dbService.saveOperationOrders([{
      id: 'new-order',
      orderNumber: 'NEW-1',
      quotationId: 'NEW-1',
      clientName: 'New Client',
      registrationDate: '2026-10-21',
      deadline: '2026-10-22',
      representative: 'Rep',
      items: [],
      status: 'pending',
      progress: 0,
    } as any]);
    assert.deepEqual(indexedData.get('operationOrders')?.map(
      (saved: any) => saved.id
    ), ['legacy-order', 'new-order']);
  } finally {
    service.readLargeCollection = originalReadLargeCollection;
    service.writeLargeCollection = originalWriteLargeCollection;
    dbService.clearCache();
  }
});

test('failed imports restore previous local and IndexedDB data without a success result', async () => {
  const store = new Map<string, string>([
    ['AdFactoryDB2_users', JSON.stringify([{ id: 'old-user', username: 'old-user' }])],
    ['AdFactoryDB2', JSON.stringify({ users: [{ id: 'legacy-user', username: 'legacy-user' }] })],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === 'AdFactoryDB2_users') throw new Error('injected storage failure');
        store.set(key, value);
      },
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const service = dbService as any;
  const originalReadLargeCollection = service.readLargeCollection;
  const originalWriteLargeCollection = service.writeLargeCollection;
  const originalDeleteLargeCollection = service.deleteLargeCollection;
  const oldIndexedData = new Map<string, unknown[]>([
    ['operationOrders', [{ id: 'old-indexed-order' }]],
  ]);
  const newDatabase = service.getInitialData();
  newDatabase.products = [{ id: 'new-product' }];
  service.readLargeCollection = async (key: string) => oldIndexedData.get(key) ?? null;
  service.writeLargeCollection = async (key: string, value: unknown[]) => {
    oldIndexedData.set(key, value);
  };
  service.deleteLargeCollection = async (key: string) => {
    oldIndexedData.delete(key);
  };
  dbService.clearCache();

  try {
    await assert.rejects(dbService.importDB(JSON.stringify(newDatabase)), /Could not save or verify collection users/);
    assert.deepEqual(JSON.parse(store.get('AdFactoryDB2_users') ?? '[]'), [
      { id: 'old-user', username: 'old-user' },
    ]);
    assert.deepEqual(JSON.parse(store.get('AdFactoryDB2') ?? '{}'), {
      users: [{ id: 'legacy-user', username: 'legacy-user' }],
    });
    assert.deepEqual(oldIndexedData.get('operationOrders'), [{ id: 'old-indexed-order' }]);
  } finally {
    service.readLargeCollection = originalReadLargeCollection;
    service.writeLargeCollection = originalWriteLargeCollection;
    service.deleteLargeCollection = originalDeleteLargeCollection;
    dbService.clearCache();
  }
});

test('treats a persisted empty IndexedDB collection as data, not as a missing collection', async () => {
  const store = new Map<string, string>([['AdFactoryDB2_indexed_finishedProducts', 'true']]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    configurable: true,
    writable: true,
  });

  const service = dbService as any;
  const originalReadLargeCollection = service.readLargeCollection;
  const originalWriteLargeCollection = service.writeLargeCollection;
  service.readLargeCollection = async () => [];
  service.writeLargeCollection = async () => { throw new Error('empty collection should not be migrated'); };
  dbService.clearCache('finishedProducts');

  try {
    assert.deepEqual(await service.getCollectionAsync('finishedProducts'), []);
  } finally {
    service.readLargeCollection = originalReadLargeCollection;
    service.writeLargeCollection = originalWriteLargeCollection;
    dbService.clearCache('finishedProducts');
  }
});

test('preserves local saved records when the full shared database is unexpectedly empty', async () => {
  const values = new Map<string, string>([['zanoun_shared_mode', 'true']]);
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const originalFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'fetch', {
    value: async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ ETag: '"empty-server-database"' }),
      json: async () => ({ operationOrders: [] }),
    }),
    configurable: true,
    writable: true,
  });

  const service = dbService as any;
  const originalGetDB = service.getDB;
  const originalGetOperationOrders = service.getOperationOrders;
  const originalGetCollectionAsync = service.getCollectionAsync;
  const originalPersistDatabase = service.persistDatabase;
  const originalSharedDatabaseVersion = service.sharedDatabaseVersion;
  const originalSharedDataNeedsResolution = service.sharedDataNeedsResolution;
  const localDatabase = service.getInitialData();
  const savedOrder = { id: 'keep-local-order', items: [] };
  localDatabase.operationOrders = [savedOrder];
  let persistCalled = false;
  service.getDB = () => localDatabase;
  service.getOperationOrders = async () => localDatabase.operationOrders;
  service.getCollectionAsync = async (key: string) => localDatabase[key];
  service.persistDatabase = async () => { persistCalled = true; };

  try {
    await assert.rejects(
      dbService.loadSharedData(),
      /shared database has empty collections while local saved data exists/
    );
    assert.equal(persistCalled, false);
    assert.deepEqual(service.getDB().operationOrders, [savedOrder]);
    assert.equal(dbService.hasUnresolvedSharedConflict(), true);
  } finally {
    service.getDB = originalGetDB;
    service.getOperationOrders = originalGetOperationOrders;
    service.getCollectionAsync = originalGetCollectionAsync;
    service.persistDatabase = originalPersistDatabase;
    service.sharedDatabaseVersion = originalSharedDatabaseVersion;
    service.sharedDataNeedsResolution = originalSharedDataNeedsResolution;
    if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
    if (originalFetch) Object.defineProperty(globalThis, 'fetch', originalFetch);
    else delete (globalThis as { fetch?: typeof fetch }).fetch;
    dbService.clearCache();
  }
});

test('keeps server and local database storage isolated when switching login source', async () => {
  const values = new Map<string, string>([
    ['zanoun_shared_mode', 'true'],
    ['AdFactoryDB2_migrated', 'true'],
    ['AdFactoryDB2_restricted_manager_seeded', '2'],
    ['AdFactoryDB2_users', JSON.stringify([{ id: 'local-user', username: 'local-user' }])],
    ['AdFactoryDB2_products', JSON.stringify([{ id: 'local-product', name: 'Local product' }])],
    ['AdFactoryDB2_server_restricted_manager_seeded', '2'],
  ]);
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
    configurable: true,
    writable: true,
  });
  const service = dbService as any;
  const originalSyncSharedDatabase = service.syncSharedDatabase;
  service.syncSharedDatabase = async () => {};

  try {
    dbService.clearCache('all');
    const serverDatabase = dbService.getDB();
    assert.equal(serverDatabase.users.some(user => user.username === 'local-user'), false);
    assert.deepEqual(serverDatabase.products, []);
    const serverUser: User = {
      id: 'server-user',
      username: 'server-user',
      role: 'manager',
      permissions: {
        pos: 'full',
        orders: 'full',
        purchases: 'full',
        purchasing: 'full',
        inventory: 'full',
        finishedProducts: 'full',
        costs: 'full',
        employees: 'full',
        clients: 'full',
        customers: 'full',
        reports: 'full',
        maintenance: 'full',
        settings: 'full',
        sales: 'full',
        salesReps: 'full',
        invoices: 'full',
        signatures: 'full',
        messages: 'full',
        quotations: 'full',
      },
    };
    await dbService.saveCollection('users', [serverUser]);
    assert.deepEqual(JSON.parse(values.get('AdFactoryDB2_server_users') ?? '[]'), [
      serverUser,
    ]);
    assert.deepEqual(JSON.parse(values.get('AdFactoryDB2_users') ?? '[]'), [
      { id: 'local-user', username: 'local-user' },
    ]);

    values.set('zanoun_shared_mode', 'false');
    dbService.clearCache('all');
    const localDatabase = dbService.getDB();
    assert.deepEqual(localDatabase.users, [{ id: 'local-user', username: 'local-user' }]);
    assert.deepEqual(localDatabase.products, [{ id: 'local-product', name: 'Local product' }]);
  } finally {
    dbService.clearCache('all');
    service.syncSharedDatabase = originalSyncSharedDatabase;
    if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});
