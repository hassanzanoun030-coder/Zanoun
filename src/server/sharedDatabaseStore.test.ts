import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSharedDatabaseStore,
  REQUIRED_SHARED_DATABASE_COLLECTIONS,
} from './sharedDatabaseStore.js';

type OrderRow = { id: string; item: Record<string, unknown>; ordinal: number };
type FakeState = {
  database: Record<string, unknown[]>;
  orders: OrderRow[];
  revision: number;
  verified: boolean;
  failNextOrderRead?: boolean;
  failNextInsert?: boolean;
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

class FakePostgresPool {
  state: FakeState;
  endCalls = 0;
  ended = false;
  private lockTail: Promise<void> = Promise.resolve();

  constructor(state: FakeState) {
    this.state = clone(state);
  }

  private assertOpen() {
    if (this.ended) throw new Error('pool is closed');
  }

  async end() {
    this.endCalls += 1;
    this.ended = true;
  }

  async acquireLock() {
    const previous = this.lockTail;
    let release!: () => void;
    this.lockTail = new Promise<void>(resolve => { release = resolve; });
    await previous;
    return release;
  }

  async query(sql: string) {
    this.assertOpen();
    const query = sql.replace(/\s+/g, ' ').trim();
    if (query === 'SELECT id FROM zanoun_shared_database WHERE id = 1') {
      return { rows: [{ id: 1 }], rowCount: 1 };
    }
    if (query === 'SELECT revision, data_verified FROM zanoun_shared_database_meta WHERE id = 1') {
      return {
        rows: [{ revision: this.state.revision, data_verified: this.state.verified }],
        rowCount: 1,
      };
    }
    if (query === 'SELECT id, item, ordinal FROM zanoun_operation_orders LIMIT 0') {
      return { rows: [], rowCount: 0 };
    }
    if (query === 'SELECT data_verified FROM zanoun_shared_database_meta WHERE id = 1') {
      return { rows: [{ data_verified: this.state.verified }], rowCount: 1 };
    }
    if (query === 'SELECT COUNT(*)::integer AS count FROM zanoun_operation_orders') {
      return { rows: [{ count: this.state.orders.length }], rowCount: 1 };
    }
    throw new Error(`Unsupported fake pool query: ${query}`);
  }

  async connect() {
    this.assertOpen();
    return new FakePostgresClient(this);
  }
}

class FakePostgresClient {
  private transactionState: FakeState | null = null;
  private releaseLock: (() => void) | null = null;

  constructor(private readonly pool: FakePostgresPool) {}

  async query(sql: string, values: unknown[] = []) {
    const query = sql.replace(/\s+/g, ' ').trim();
    if (query.startsWith('BEGIN')) {
      if (query === 'BEGIN') this.releaseLock = await this.pool.acquireLock();
      this.transactionState = clone(this.pool.state);
      return { rows: [], rowCount: 0 };
    }

    if (query === 'COMMIT') {
      if (this.transactionState && this.releaseLock) {
        this.pool.state = this.transactionState;
      }
      this.finishTransaction();
      return { rows: [], rowCount: 0 };
    }

    if (query === 'ROLLBACK') {
      this.finishTransaction();
      return { rows: [], rowCount: 0 };
    }

    const state = this.transactionState || this.pool.state;
    if (query.startsWith('SELECT revision, data_verified')) {
      return {
        rows: [{ revision: state.revision, data_verified: state.verified }],
        rowCount: 1,
      };
    }
    if (query.startsWith('SELECT data FROM zanoun_shared_database')) {
      return { rows: [{ data: state.database }], rowCount: 1 };
    }
    if (query.startsWith('SELECT id, item, ordinal FROM zanoun_operation_orders ORDER BY')) {
      if (this.pool.state.failNextOrderRead) {
        this.pool.state.failNextOrderRead = false;
        throw new Error('simulated isolated database interruption');
      }
      const rows = [...state.orders]
        .sort((left, right) => left.ordinal - right.ordinal || left.id.localeCompare(right.id))
        .map(row => ({ ...row }));
      return { rows, rowCount: rows.length };
    }
    if (query.startsWith('DELETE FROM zanoun_operation_orders WHERE id = $1')) {
      const before = state.orders.length;
      state.orders = state.orders.filter(row => row.id !== values[0]);
      return { rows: [], rowCount: before - state.orders.length };
    }
    if (query.startsWith('INSERT INTO zanoun_operation_orders')) {
      if (this.pool.state.failNextInsert) {
        this.pool.state.failNextInsert = false;
        throw new Error('simulated isolated database interruption');
      }
      const id = String(values[0]);
      if (state.orders.some(row => row.id === id)) throw new Error('duplicate key');
      state.orders.push({
        id,
        item: JSON.parse(String(values[1])),
        ordinal: Number(values[2]),
      });
      return { rows: [], rowCount: 1 };
    }
    if (query.startsWith('UPDATE zanoun_operation_orders SET item = $2::jsonb')) {
      const row = state.orders.find(item => item.id === values[0]);
      if (!row) return { rows: [], rowCount: 0 };
      row.item = JSON.parse(String(values[1]));
      row.ordinal = Number(values[2]);
      return { rows: [], rowCount: 1 };
    }
    if (query.startsWith('UPDATE zanoun_shared_database SET data = $1::jsonb')) {
      state.database = JSON.parse(String(values[0]));
      return { rows: [], rowCount: 1 };
    }
    if (query === 'UPDATE zanoun_shared_database SET updated_at = NOW() WHERE id = 1') {
      return { rows: [], rowCount: 1 };
    }
    if (query.startsWith('UPDATE zanoun_shared_database_meta SET revision = revision + 1')) {
      state.revision += 1;
      return { rows: [{ revision: state.revision }], rowCount: 1 };
    }
    throw new Error(`Unsupported fake client query: ${query}`);
  }

  release() {
    this.finishTransaction();
  }

  private finishTransaction() {
    this.transactionState = null;
    this.releaseLock?.();
    this.releaseLock = null;
  }
}

const createInitialState = (): FakeState => {
  const database = Object.fromEntries(
    REQUIRED_SHARED_DATABASE_COLLECTIONS.map(collection => [collection, []])
  ) as Record<string, unknown[]>;
  const orders = Array.from({ length: 223 }, (_, index) => {
    const item = { id: `operation-order-${index + 1}`, items: [] };
    return { id: item.id, item, ordinal: index };
  });
  return { database, orders, revision: 1, verified: true };
};

const withFakePostgres = async (
  callback: (store: ReturnType<typeof createSharedDatabaseStore>, pool: FakePostgresPool) => Promise<void>,
  state = createInitialState(),
) => {
  const previousBackend = process.env.SHARED_DATABASE_BACKEND;
  const previousUrl = process.env.DATABASE_URL;
  process.env.SHARED_DATABASE_BACKEND = 'postgres';
  process.env.DATABASE_URL = 'postgres://isolated.invalid/zanoun_test';
  const pool = new FakePostgresPool(state);
  const store = createSharedDatabaseStore({ pool });
  try {
    await callback(store, pool);
  } finally {
    if (previousBackend === undefined) delete process.env.SHARED_DATABASE_BACKEND;
    else process.env.SHARED_DATABASE_BACKEND = previousBackend;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
};

test('PostgreSQL store loads all 223 normalized operation orders and readiness state', async () => {
  await withFakePostgres(async (store, pool) => {
    const { database, version } = await store.readSharedDatabase('/unused/shared.json');
    const readiness = await store.checkSharedDatabaseReadiness('/unused/shared.json');

    assert.equal(database.operationOrders.length, 223);
    assert.equal(database.operationOrders[0].id, 'operation-order-1');
    assert.equal(database.operationOrders[222].id, 'operation-order-223');
    assert.equal(version, '"r-1"');
    assert.deepEqual(readiness, { ready: true, reason: null });
    assert.equal(pool.state.revision, 1);
  });
});

test('a single operation-order update changes only its normalized row, not the JSONB document', async () => {
  await withFakePostgres(async (store, pool) => {
    const { database, version } = await store.readSharedDatabase('/unused/shared.json');
    const nextDatabase = {
      ...database,
      operationOrders: database.operationOrders.map((order, index) =>
        index === 111 ? { ...order, status: 'in_progress' } : order
      ),
    };

    const result = await store.withSharedDatabaseTransaction(version, async () => ({
      commit: true,
      database: nextDatabase,
    }));

    assert.equal(result.conflict, false);
    assert.equal(result.version, '"r-2"');
    assert.equal(pool.state.orders[111].item.status, 'in_progress');
    assert.equal(pool.state.database.operationOrders.length, 0);
  });
});

test('normalized add, update, delete, and stale retry are atomic and survive store recreation', async () => {
  await withFakePostgres(async (store, pool) => {
    const initial = await store.readSharedDatabase('/unused/shared.json');
    const added = {
      ...initial.database,
      operationOrders: [...initial.database.operationOrders, { id: 'order-new', items: [] }],
    };
    const addResult = await store.withSharedDatabaseTransaction(initial.version, async () => ({
      commit: true,
      database: added,
    }));
    assert.equal(addResult.version, '"r-2"');

    const stale = await store.withSharedDatabaseTransaction(initial.version, async () => ({
      commit: true,
      database: added,
    }));
    assert.equal(stale.conflict, true);
    assert.equal(pool.state.orders.filter(row => row.id === 'order-new').length, 1);

    const updated = {
      ...addResult.database,
      operationOrders: addResult.database.operationOrders.map(order =>
        order.id === 'order-new' ? { ...order, status: 'completed' } : order
      ),
    };
    const updateResult = await store.withSharedDatabaseTransaction(addResult.version, async () => ({
      commit: true,
      database: updated,
    }));
    assert.equal(updateResult.version, '"r-3"');

    const deleted = {
      ...updateResult.database,
      operationOrders: updateResult.database.operationOrders.filter(order => order.id !== 'order-new'),
    };
    const deleteResult = await store.withSharedDatabaseTransaction(updateResult.version, async () => ({
      commit: true,
      database: deleted,
    }));
    assert.equal(deleteResult.version, '"r-4"');

    const restartedStore = createSharedDatabaseStore({ pool });
    const restored = await restartedStore.readSharedDatabase('/unused/shared.json');
    assert.equal(restored.version, '"r-4"');
    assert.equal(restored.database.operationOrders.length, 223);
    assert.equal(restored.database.operationOrders.some(order => order.id === 'order-new'), false);
  });
});

test('transaction and save APIs reject empty operationOrders without changing stored state', async () => {
  await withFakePostgres(async (store, pool) => {
    const initial = await store.readSharedDatabase('/unused/shared.json');
    const emptyDatabase = { ...initial.database, operationOrders: [] };

    await assert.rejects(
      store.withSharedDatabaseTransaction(initial.version, async () => ({
        commit: true,
        database: emptyDatabase,
      })),
      error => {
        if (!error || typeof error !== 'object') return false;
        const readinessError = error as { code?: string; statusCode?: number };
        return readinessError.code === 'SHARED_DATABASE_NOT_READY' &&
          readinessError.statusCode === 503;
      },
    );
    assert.equal(pool.state.revision, 1);
    assert.equal(pool.state.orders.length, 223);

    await assert.rejects(
      store.saveSharedDatabase('/unused/shared.json', emptyDatabase),
      /operationOrders collection must contain at least one record/,
    );
    assert.equal(pool.state.revision, 1);
    assert.equal(pool.state.orders.length, 223);
    assert.equal((await store.readSharedDatabase('/unused/shared.json')).version, initial.version);
  });
});

test('concurrent transactions with the same ETag permit one writer only', async () => {
  await withFakePostgres(async (store, pool) => {
    const initial = await store.readSharedDatabase('/unused/shared.json');
    const makeUpdate = (id: string) => store.withSharedDatabaseTransaction(initial.version, async database => ({
      commit: true,
      database: {
        ...database,
        operationOrders: [...database.operationOrders, { id, items: [] }],
      },
    }));

    const results = await Promise.all([makeUpdate('concurrent-a'), makeUpdate('concurrent-b')]);
    assert.equal(results.filter(result => result.conflict).length, 1);
    assert.equal(results.filter(result => !result.conflict).length, 1);
    assert.equal(pool.state.orders.filter(row => row.id.startsWith('concurrent-')).length, 1);
  });
});

test('a failed database write rolls back and can be retried without duplicate orders', async () => {
  await withFakePostgres(async (store, pool) => {
    const initial = await store.readSharedDatabase('/unused/shared.json');
    pool.state.failNextInsert = true;
    const nextDatabase = {
      ...initial.database,
      operationOrders: [...initial.database.operationOrders, { id: 'retry-order', items: [] }],
    };

    await assert.rejects(
      store.withSharedDatabaseTransaction(initial.version, async () => ({
        commit: true,
        database: nextDatabase,
      })),
      /simulated isolated database interruption/,
    );
    assert.equal(pool.state.orders.some(row => row.id === 'retry-order'), false);

    const retry = await store.withSharedDatabaseTransaction(initial.version, async () => ({
      commit: true,
      database: nextDatabase,
    }));
    assert.equal(retry.conflict, false);
    assert.equal(pool.state.orders.filter(row => row.id === 'retry-order').length, 1);
  });
});

test('unverified data fails closed and readiness does not create schema', async () => {
  const state = createInitialState();
  state.verified = false;
  await withFakePostgres(async (store, pool) => {
    await assert.rejects(
      store.readSharedDatabase('/unused/shared.json'),
      error => {
        if (!error || typeof error !== 'object') return false;
        const readinessError = error as { code?: string; statusCode?: number };
        return readinessError.code === 'SHARED_DATABASE_NOT_READY' &&
          readinessError.statusCode === 503;
      },
    );
    assert.deepEqual(
      await store.checkSharedDatabaseReadiness('/unused/shared.json'),
      { ready: false, reason: 'data_unverified' },
    );
    assert.equal(pool.state.revision, 1);
  }, state);
});

test('production file storage cannot pass readiness without verified PostgreSQL data', async () => {
  const previousBackend = process.env.SHARED_DATABASE_BACKEND;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousUrl = process.env.DATABASE_URL;
  process.env.SHARED_DATABASE_BACKEND = 'file';
  process.env.NODE_ENV = 'production';
  delete process.env.DATABASE_URL;

  try {
    const store = createSharedDatabaseStore();
    await assert.rejects(
      store.checkSharedDatabaseReadiness('/unused/complete-shared.json'),
      /Production shared database must use verified PostgreSQL storage/,
    );
    await assert.rejects(
      store.readSharedDatabase('/unused/complete-shared.json'),
      /Production shared database must use verified PostgreSQL storage/,
    );
  } finally {
    if (previousBackend === undefined) delete process.env.SHARED_DATABASE_BACKEND;
    else process.env.SHARED_DATABASE_BACKEND = previousBackend;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});

test('transaction and save APIs reject incomplete databases before persisting', async () => {
  await withFakePostgres(async (store, pool) => {
    const initial = await store.readSharedDatabase('/unused/shared.json');
    const missingCollection = { ...initial.database };
    delete missingCollection.clients;

    await assert.rejects(
      store.withSharedDatabaseTransaction(initial.version, async () => ({
        commit: true,
        database: missingCollection,
      })),
      error => {
        if (!error || typeof error !== 'object') return false;
        const readinessError = error as { code?: string; statusCode?: number };
        return readinessError.code === 'SHARED_DATABASE_NOT_READY' &&
          readinessError.statusCode === 503;
      },
    );
    await assert.rejects(
      store.saveSharedDatabase('/unused/shared.json', missingCollection),
      error => {
        if (!error || typeof error !== 'object') return false;
        const readinessError = error as { code?: string; statusCode?: number };
        return readinessError.code === 'SHARED_DATABASE_NOT_READY' &&
          readinessError.statusCode === 503;
      },
    );

    const invalidCollection = { ...initial.database, clients: null };
    await assert.rejects(
      store.withSharedDatabaseTransaction(initial.version, async () => ({
        commit: true,
        database: invalidCollection,
      })),
      /Shared database is invalid/,
    );
    assert.equal(pool.state.revision, 1);
    assert.equal(pool.state.orders.length, 223);
    assert.equal((await store.readSharedDatabase('/unused/shared.json')).version, initial.version);
  });
});

test('closed PostgreSQL pools are replaced before the store initializes again', async () => {
  const previousBackend = process.env.SHARED_DATABASE_BACKEND;
  const previousUrl = process.env.DATABASE_URL;
  process.env.SHARED_DATABASE_BACKEND = 'postgres';
  process.env.DATABASE_URL = 'postgres://isolated.invalid/zanoun_test';

  const pools: FakePostgresPool[] = [];
  const store = createSharedDatabaseStore({
    poolFactory: () => {
      const pool = new FakePostgresPool(createInitialState());
      pools.push(pool);
      return pool;
    },
  });

  try {
    await store.initializeSharedDatabase();
    await store.closeSharedDatabase();
    await store.initializeSharedDatabase();

    assert.equal(pools.length, 2);
    assert.equal(pools[0].endCalls, 1);
    assert.equal(pools[1].ended, false);
  } finally {
    await store.closeSharedDatabase();
    if (previousBackend === undefined) delete process.env.SHARED_DATABASE_BACKEND;
    else process.env.SHARED_DATABASE_BACKEND = previousBackend;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});

test('a shared pool remains open until every store releases its lease', async () => {
  const previousBackend = process.env.SHARED_DATABASE_BACKEND;
  const previousUrl = process.env.DATABASE_URL;
  process.env.SHARED_DATABASE_BACKEND = 'postgres';
  process.env.DATABASE_URL = 'postgres://isolated.invalid/zanoun_test';

  const pool = new FakePostgresPool(createInitialState());
  const firstStore = createSharedDatabaseStore({ pool });
  const secondStore = createSharedDatabaseStore({ pool });

  try {
    await firstStore.initializeSharedDatabase();
    await secondStore.initializeSharedDatabase();
    await firstStore.closeSharedDatabase();

    assert.equal(pool.endCalls, 0);
    assert.equal(pool.ended, false);
    assert.equal((await secondStore.readSharedDatabase('/unused/shared.json')).database.operationOrders.length, 223);

    await secondStore.closeSharedDatabase();
    assert.equal(pool.endCalls, 1);
    assert.equal(pool.ended, true);
  } finally {
    await firstStore.closeSharedDatabase();
    await secondStore.closeSharedDatabase();
    if (previousBackend === undefined) delete process.env.SHARED_DATABASE_BACKEND;
    else process.env.SHARED_DATABASE_BACKEND = previousBackend;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});
