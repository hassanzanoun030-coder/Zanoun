import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;
let pool = null;
let initializationPromise = null;

const isRecord = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export const usesPostgresSharedDatabase = () => {
  const backend = process.env.SHARED_DATABASE_BACKEND?.trim().toLowerCase();
  if (backend === 'file') return false;
  if (backend === 'postgres' || backend === 'postgresql') {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is required when SHARED_DATABASE_BACKEND is postgres');
    }
    return true;
  }
  if (backend) {
    throw new Error(`Unsupported SHARED_DATABASE_BACKEND: ${backend}`);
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

const validateDatabase = database => {
  if (!isRecord(database) ||
      Object.values(database).some(value => !Array.isArray(value))) {
    throw new Error('Shared database is invalid');
  }
  return database;
};

const createPool = () => {
  if (pool) return pool;
  if (!process.env.DATABASE_URL) return null;

  pool = new Pool({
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

export const initializeSharedDatabase = async (initialDatabase = {}) => {
  const databasePool = createPool();
  if (!databasePool) return false;

  if (!initializationPromise) {
    initializationPromise = (async () => {
      await databasePool.query(`
        CREATE TABLE IF NOT EXISTS zanoun_shared_database (
          id SMALLINT PRIMARY KEY CHECK (id = 1),
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await databasePool.query(`
        INSERT INTO zanoun_shared_database (id, data)
        VALUES (1, $1::jsonb)
        ON CONFLICT (id) DO NOTHING
      `, [JSON.stringify(validateDatabase(initialDatabase))]);

      console.log('[SharedDatabase] PostgreSQL initialized');
      return true;
    })().catch(error => {
      initializationPromise = null;
      throw error;
    });
  }

  return initializationPromise;
};

export const readSharedDatabase = async databasePath => {
  if (usesPostgresSharedDatabase()) {
    let initialDatabase = {};
    if (fs.existsSync(databasePath)) {
      const serialized = fs.readFileSync(databasePath, 'utf8');
      initialDatabase = validateDatabase(JSON.parse(serialized));
    }
    await initializeSharedDatabase(initialDatabase);
    const result = await pool.query(
      'SELECT data FROM zanoun_shared_database WHERE id = 1'
    );
    const database = validateDatabase(result.rows[0]?.data || {});
    const serialized = stableStringify(database);
    return { database, version: getDatabaseVersion(serialized) };
  }

  if (!fs.existsSync(databasePath)) {
    return { database: {}, version: getDatabaseVersion('{}') };
  }

  const serialized = fs.readFileSync(databasePath, 'utf8');
  const database = validateDatabase(JSON.parse(serialized));
  return { database, version: getDatabaseVersion(serialized) };
};

export const saveSharedDatabase = async (databasePath, database) => {
  validateDatabase(database);

  if (usesPostgresSharedDatabase()) {
    await initializeSharedDatabase();
    await pool.query(
      `UPDATE zanoun_shared_database
       SET data = $1::jsonb, updated_at = NOW()
       WHERE id = 1`,
      [JSON.stringify(database)]
    );
    const result = await pool.query(
      'SELECT data FROM zanoun_shared_database WHERE id = 1'
    );
    return getDatabaseVersion(stableStringify(result.rows[0].data));
  }

  const serialized = JSON.stringify(database, null, 2);
  const temporaryPath = `${databasePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  fs.writeFileSync(temporaryPath, serialized, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temporaryPath, databasePath);
  return getDatabaseVersion(serialized);
};

export const closeSharedDatabase = async () => {
  if (pool) {
    await pool.end();
    pool = null;
    initializationPromise = null;
  }
};

export const withSharedDatabaseTransaction = async (expectedVersion, updater) => {
  if (!usesPostgresSharedDatabase()) {
    throw new Error('PostgreSQL is required for shared database transactions');
  }
  await initializeSharedDatabase();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await client.query(
      'SELECT data FROM zanoun_shared_database WHERE id = 1 FOR UPDATE'
    );

    const database = validateDatabase(result.rows[0]?.data || {});
    const version = getDatabaseVersion(stableStringify(database));

    if (version !== expectedVersion) {
      await client.query('ROLLBACK');
      return { conflict: true, database, version };
    }

    const update = await updater(database);

    if (!update || update.commit !== true) {
      await client.query('ROLLBACK');
      return { conflict: false, database, version, update };
    }

    validateDatabase(update.database);

    await client.query(
      `UPDATE zanoun_shared_database
       SET data = $1::jsonb, updated_at = NOW()
       WHERE id = 1`,
      [JSON.stringify(update.database)]
    );

    const saved = await client.query(
      'SELECT data FROM zanoun_shared_database WHERE id = 1'
    );
    const savedVersion = getDatabaseVersion(stableStringify(saved.rows[0].data));

    await client.query('COMMIT');
    return {
      conflict: false,
      database: saved.rows[0].data,
      version: savedVersion,
      update,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};
