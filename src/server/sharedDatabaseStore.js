import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;
export const REQUIRED_SHARED_DATABASE_COLLECTIONS = Object.freeze([
  'users',
  'sections',
  'products',
  'clients',
  'costSheets',
  'employees',
  'purchaseRequests',
  'purchaseOrders',
  'finishedProducts',
  'overtimeHistory',
  'materialPrices',
  'salesReps',
  'quotations',
  'documentTemplates',
  'templateVersions',
  'templateAuditLogs',
  'orders',
  'emailLogs',
  'holidays',
  'inboxMessages',
  'maintenanceRequests',
  'templateImportJobs',
  'attendance',
  'operationOrders',
]);

const isRecord = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const poolLeaseCounts = new WeakMap();

const acquirePoolLease = pool => {
  if (!pool) return null;
  poolLeaseCounts.set(pool, (poolLeaseCounts.get(pool) || 0) + 1);
  return pool;
};

const releasePoolLease = async pool => {
  if (!pool) return;
  const leases = poolLeaseCounts.get(pool) || 0;
  if (leases > 1) {
    poolLeaseCounts.set(pool, leases - 1);
    return;
  }
  poolLeaseCounts.delete(pool);
  await pool.end();
};

const createNotReadyError = message =>
  Object.assign(new Error(message), {
    code: 'SHARED_DATABASE_NOT_READY',
    statusCode: 503,
  });

export const usesPostgresSharedDatabase = () => {
  const backend = process.env.SHARED_DATABASE_BACKEND?.trim().toLowerCase();
  if (backend === 'file') {
    if (process.env.NODE_ENV === 'production') {
      throw createNotReadyError('Production shared database must use verified PostgreSQL storage');
    }
    return false;
  }
  if (backend === 'postgres' || backend === 'postgresql') {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is required when SHARED_DATABASE_BACKEND is postgres');
    }
    return true;
  }
  if (backend) {
    throw new Error(`Unsupported SHARED_DATABASE_BACKEND: ${backend}`);
  }
  if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL) {
    throw createNotReadyError('Production shared database requires verified PostgreSQL storage');
  }
  return Boolean(process.env.DATABASE_URL);
};

const stableStringify = value => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map(key =>
      `${JSON.stringify(key)}:${stableStringify(value[key])}`
    ).join(',')}}`;
  }
  return JSON.stringify(value);
};

export const getDatabaseVersion = serialized =>
  `"${crypto.createHash('sha256').update(serialized, 'utf8').digest('hex')}"`;

const getRevisionVersion = revision => `"r-${revision}"`;

const validateDatabase = database => {
  if (!isRecord(database) ||
      Object.values(database).some(value => !Array.isArray(value))) {
    throw new Error('Shared database is invalid');
  }
  return database;
};

const validateOperationOrders = operationOrders => {
  if (!Array.isArray(operationOrders)) {
    throw new Error('operationOrders collection is invalid');
  }
  const ids = new Set();
  for (const record of operationOrders) {
    if (!isRecord(record) || typeof record.id !== 'string' || !record.id) {
      throw new Error('operationOrders contains a record without a valid id');
    }
    if (ids.has(record.id)) {
      throw new Error('operationOrders contains duplicate ids');
    }
    ids.add(record.id);
  }
  return operationOrders;
};

const createPool = () => {
  if (!process.env.DATABASE_URL) return null;

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === 'disable'
      ? false
      : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  });

  pool.on('error', error => {
    console.error('[SharedDatabase] PostgreSQL pool error:', error.message);
  });

  return pool;
};

const assertOperationOrdersNonEmpty = operationOrders => {
  if (!Array.isArray(operationOrders) || operationOrders.length === 0) {
    throw createNotReadyError('operationOrders collection must contain at least one record');
  }
};

const assertRequiredCollections = database => {
  const missing = REQUIRED_SHARED_DATABASE_COLLECTIONS.filter(collection =>
    !Object.prototype.hasOwnProperty.call(database, collection) ||
    !Array.isArray(database[collection])
  );
  if (missing.length > 0) {
    throw createNotReadyError(
      `Shared database is incomplete; missing collections: ${missing.join(', ')}`
    );
  }
  assertOperationOrdersNonEmpty(database.operationOrders);
};

export const isSharedDatabaseComplete = database =>
  isRecord(database) &&
  REQUIRED_SHARED_DATABASE_COLLECTIONS.every(collection =>
    Array.isArray(database[collection])
  ) &&
  database.operationOrders.length > 0;

const normalizeJsonValue = value => typeof value === 'string' ? JSON.parse(value) : value;

export const createSharedDatabaseStore = (options = {}) => {
  const poolFactory = options.poolFactory || createPool;
  let pool = acquirePoolLease(options.pool || null);
  let initializationPromise = null;

  const getPool = () => {
    if (pool) return pool;
    pool = acquirePoolLease(poolFactory());
    return pool;
  };

  const initializeSharedDatabase = async () => {
    const databasePool = getPool();
    if (!databasePool) return false;

    if (!initializationPromise) {
      initializationPromise = (async () => {
        const sharedRow = await databasePool.query(
          'SELECT id FROM zanoun_shared_database WHERE id = 1'
        );
        if (sharedRow.rowCount === 0) {
          throw createNotReadyError('Shared database row is missing');
        }

        const revisionRow = await databasePool.query(
          'SELECT revision, data_verified FROM zanoun_shared_database_meta WHERE id = 1'
        );
        if (revisionRow.rowCount === 0) {
          throw createNotReadyError('Shared database revision metadata is missing');
        }

        await databasePool.query(
          'SELECT id, item, ordinal FROM zanoun_operation_orders LIMIT 0'
        );
        return true;
      })().catch(error => {
        initializationPromise = null;
        throw error;
      });
    }

    return initializationPromise;
  };

  const readPostgresSnapshot = async (client, { lockRevision = false } = {}) => {
    const revisionResult = await client.query(
      `SELECT revision, data_verified
       FROM zanoun_shared_database_meta
       WHERE id = 1${lockRevision ? ' FOR UPDATE' : ''}`
    );
    const metadata = revisionResult.rows[0];
    if (!metadata) {
      throw createNotReadyError('Shared database revision metadata is missing');
    }
    if (metadata.data_verified !== true) {
      throw createNotReadyError('Shared database has not passed the production data verification gate');
    }
    const revision = Number(metadata.revision);
    if (!Number.isSafeInteger(revision) || revision < 1) {
      throw createNotReadyError('Shared database revision metadata is invalid');
    }

    const sharedResult = await client.query(
      `SELECT data FROM zanoun_shared_database WHERE id = 1${lockRevision ? ' FOR UPDATE' : ''}`
    );
    if (!sharedResult.rows[0]) {
      throw createNotReadyError('Shared database row is missing');
    }

    const storedDatabase = validateDatabase(normalizeJsonValue(sharedResult.rows[0].data));
    const orderResult = await client.query(
      'SELECT id, item, ordinal FROM zanoun_operation_orders ORDER BY ordinal, id'
    );
    const operationOrders = orderResult.rows.map(row => {
      const item = normalizeJsonValue(row.item);
      if (!isRecord(item) || item.id !== row.id) {
        throw new Error('operationOrders table contains an invalid row');
      }
      return item;
    });
    validateOperationOrders(operationOrders);

    const database = {
      ...storedDatabase,
      operationOrders,
    };
    validateDatabase(database);
    assertRequiredCollections(database);

    return {
      database,
      storedDatabase,
      revision,
      version: getRevisionVersion(revision),
    };
  };

  const readSharedDatabase = async databasePath => {
    if (usesPostgresSharedDatabase()) {
      await initializeSharedDatabase();
      const databasePool = getPool();
      const client = await databasePool.connect();
      let transactionStarted = false;
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        transactionStarted = true;
        const snapshot = await readPostgresSnapshot(client);
        await client.query('COMMIT');
        transactionStarted = false;
        return { database: snapshot.database, version: snapshot.version };
      } catch (error) {
        if (transactionStarted) await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (!fs.existsSync(databasePath)) {
      if (process.env.NODE_ENV === 'production') {
        throw createNotReadyError('Shared database file is missing');
      }
      return { database: {}, version: getDatabaseVersion('{}') };
    }

    const serialized = fs.readFileSync(databasePath, 'utf8');
    const database = validateDatabase(JSON.parse(serialized));
    if (process.env.NODE_ENV === 'production' && !isSharedDatabaseComplete(database)) {
      throw createNotReadyError('Shared database is incomplete and is unavailable');
    }
    return { database, version: getDatabaseVersion(serialized) };
  };

  const persistOperationOrders = async (client, currentOrders, nextOrders) => {
    const currentById = new Map(currentOrders.map((item, ordinal) =>
      [item.id, { item, ordinal }]
    ));
    const nextById = new Map(nextOrders.map((item, ordinal) =>
      [item.id, { item, ordinal }]
    ));

    for (const [id] of currentById) {
      if (!nextById.has(id)) {
        const deleted = await client.query(
          'DELETE FROM zanoun_operation_orders WHERE id = $1',
          [id]
        );
        if (deleted.rowCount !== 1) {
          throw new Error('operationOrders row changed during a locked transaction');
        }
      }
    }

    for (const [id, next] of nextById) {
      const current = currentById.get(id);
      if (!current) {
        const inserted = await client.query(
          `INSERT INTO zanoun_operation_orders (id, item, ordinal)
           VALUES ($1, $2::jsonb, $3)`,
          [id, JSON.stringify(next.item), next.ordinal]
        );
        if (inserted.rowCount !== 1) {
          throw new Error('operationOrders row could not be inserted');
        }
      } else if (current.ordinal !== next.ordinal || !isRecord(current.item) ||
                 stableStringify(current.item) !== stableStringify(next.item)) {
        const updated = await client.query(
          `UPDATE zanoun_operation_orders
           SET item = $2::jsonb, ordinal = $3, updated_at = NOW()
           WHERE id = $1`,
          [id, JSON.stringify(next.item), next.ordinal]
        );
        if (updated.rowCount !== 1) {
          throw new Error('operationOrders row changed during a locked transaction');
        }
      }
    }
  };

  const withSharedDatabaseTransaction = async (expectedVersion, updater) => {
    if (!usesPostgresSharedDatabase()) {
      throw new Error('PostgreSQL is required for shared database transactions');
    }
    await initializeSharedDatabase();
    const databasePool = getPool();
    const client = await databasePool.connect();

    try {
      await client.query('BEGIN');
      const snapshot = await readPostgresSnapshot(client, { lockRevision: true });

      if (snapshot.version !== expectedVersion) {
        await client.query('ROLLBACK');
        return { conflict: true, database: snapshot.database, version: snapshot.version };
      }

      const update = await updater(snapshot.database);
      if (!update || update.commit !== true) {
        await client.query('ROLLBACK');
        return {
          conflict: false,
          database: snapshot.database,
          version: snapshot.version,
          update,
        };
      }

      const nextDatabase = validateDatabase(update.database);
      assertRequiredCollections(nextDatabase);
      const currentOrders = validateOperationOrders(snapshot.database.operationOrders);
      const nextOrders = validateOperationOrders(nextDatabase.operationOrders);
      assertOperationOrdersNonEmpty(nextOrders);
      const currentNonOrders = { ...snapshot.database };
      const nextNonOrders = { ...nextDatabase };
      delete currentNonOrders.operationOrders;
      delete nextNonOrders.operationOrders;

      if (stableStringify(currentNonOrders) === stableStringify(nextNonOrders) &&
          stableStringify(currentOrders) === stableStringify(nextOrders)) {
        await client.query('ROLLBACK');
        return {
          conflict: false,
          database: snapshot.database,
          version: snapshot.version,
          update,
        };
      }

      if (stableStringify(currentOrders) !== stableStringify(nextOrders)) {
        await persistOperationOrders(client, currentOrders, nextOrders);
      }

      if (stableStringify(currentNonOrders) !== stableStringify(nextNonOrders)) {
        const persistedDatabase = { ...nextDatabase };
        if (Object.prototype.hasOwnProperty.call(snapshot.storedDatabase, 'operationOrders')) {
          persistedDatabase.operationOrders = snapshot.storedDatabase.operationOrders;
        } else {
          delete persistedDatabase.operationOrders;
        }
        await client.query(
          `UPDATE zanoun_shared_database
           SET data = $1::jsonb, updated_at = NOW()
           WHERE id = 1`,
          [JSON.stringify(persistedDatabase)]
        );
      } else {
        await client.query(
          'UPDATE zanoun_shared_database SET updated_at = NOW() WHERE id = 1'
        );
      }

      const savedRevision = await client.query(
        `UPDATE zanoun_shared_database_meta
         SET revision = revision + 1, updated_at = NOW()
         WHERE id = 1
         RETURNING revision`
      );
      const version = getRevisionVersion(savedRevision.rows[0].revision);
      await client.query('COMMIT');
      return {
        conflict: false,
        database: nextDatabase,
        version,
        update,
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  };

  const saveSharedDatabase = async (databasePath, database) => {
    validateDatabase(database);
    assertRequiredCollections(database);
    validateOperationOrders(database.operationOrders);
    if (!usesPostgresSharedDatabase()) {
      const serialized = JSON.stringify(database, null, 2);
      const temporaryPath = `${databasePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
      fs.mkdirSync(path.dirname(databasePath), { recursive: true });
      fs.writeFileSync(temporaryPath, serialized, { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(temporaryPath, databasePath);
      return getDatabaseVersion(serialized);
    }

    if (!Array.isArray(database.operationOrders)) {
      throw new Error('operationOrders must be provided when saving the PostgreSQL shared database');
    }
    const { version } = await readSharedDatabase(databasePath);
    const result = await withSharedDatabaseTransaction(version, async () => ({
      commit: true,
      database,
    }));
    if (result.conflict) {
      throw Object.assign(new Error('Shared database changed before it could be saved'), {
        code: 'SHARED_DATABASE_CONFLICT',
        statusCode: 409,
      });
    }
    return result.version;
  };

  const checkSharedDatabaseReadiness = async databasePath => {
    if (!usesPostgresSharedDatabase()) {
      const { database } = await readSharedDatabase(databasePath);
      const ready = isSharedDatabaseComplete(database);
      return {
        ready,
        reason: ready ? null : 'data_incomplete',
      };
    }

    await initializeSharedDatabase();
    const databasePool = getPool();
    const metadata = await databasePool.query(
      'SELECT data_verified FROM zanoun_shared_database_meta WHERE id = 1'
    );
    if (metadata.rows[0]?.data_verified !== true) {
      return { ready: false, reason: 'data_unverified' };
    }

    const operationOrders = await databasePool.query(
      'SELECT COUNT(*)::integer AS count FROM zanoun_operation_orders'
    );
    if (Number(operationOrders.rows[0]?.count || 0) === 0) {
      return { ready: false, reason: 'operation_orders_empty' };
    }

    return { ready: true, reason: null };
  };

  const closeSharedDatabase = async () => {
    if (pool) {
      const closedPool = pool;
      pool = null;
      initializationPromise = null;
      await releasePoolLease(closedPool);
    }
  };

  return {
    initializeSharedDatabase,
    readSharedDatabase,
    saveSharedDatabase,
    closeSharedDatabase,
    checkSharedDatabaseReadiness,
    withSharedDatabaseTransaction,
  };
};

const defaultStore = createSharedDatabaseStore();

export const initializeSharedDatabase = (...args) =>
  defaultStore.initializeSharedDatabase(...args);
export const readSharedDatabase = (...args) =>
  defaultStore.readSharedDatabase(...args);
export const saveSharedDatabase = (...args) =>
  defaultStore.saveSharedDatabase(...args);
export const closeSharedDatabase = (...args) =>
  defaultStore.closeSharedDatabase(...args);
export const checkSharedDatabaseReadiness = (...args) =>
  defaultStore.checkSharedDatabaseReadiness(...args);
export const withSharedDatabaseTransaction = (...args) =>
  defaultStore.withSharedDatabaseTransaction(...args);
