import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { REQUIRED_SHARED_DATABASE_COLLECTIONS } from './sharedDatabaseStore.js';
import {
  createSharedDatabaseBackupReader,
  readSharedDatabaseForBackup,
} from './sharedDatabaseBackup.js';

const createCompleteDatabase = () =>
  Object.fromEntries(REQUIRED_SHARED_DATABASE_COLLECTIONS.map(collection => [collection, []]));

test('production backups refuse file storage before reading a local database file', async () => {
  const previousBackend = process.env.SHARED_DATABASE_BACKEND;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousUrl = process.env.DATABASE_URL;
  process.env.SHARED_DATABASE_BACKEND = 'file';
  process.env.NODE_ENV = 'production';
  delete process.env.DATABASE_URL;

  try {
    await assert.rejects(
      readSharedDatabaseForBackup('/unused/complete-shared.json'),
      error => {
        if (!error || typeof error !== 'object') return false;
        const notReady = error as { code?: string; statusCode?: number };
        return notReady.code === 'SHARED_DATABASE_NOT_READY' &&
          notReady.statusCode === 503;
      },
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

test('production backup source includes the separately loaded operation orders', async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const database = createCompleteDatabase();
  database.operationOrders = Array.from({ length: 223 }, (_, index) => ({
    id: `operation-order-${index + 1}`,
  }));
  let loadedPath = '';

  try {
    const readBackupDatabase = createSharedDatabaseBackupReader(async databasePath => {
      loadedPath = databasePath;
      return { database, version: '"r-1"' };
    });
    const backupDatabase = await readBackupDatabase('/verified/shared.json');

    assert.equal(loadedPath, '/verified/shared.json');
    assert.equal(backupDatabase.operationOrders.length, 223);
    assert.deepEqual(backupDatabase, database);
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});

test('production backups reject incomplete or unverified shared database reads', async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const incompleteDatabase = createCompleteDatabase();
  delete incompleteDatabase.clients;

  try {
    const incompleteReader = createSharedDatabaseBackupReader(async () => ({
      database: incompleteDatabase,
      version: '"r-1"',
    }));
    await assert.rejects(
      incompleteReader('/verified/shared.json'),
      /Production backup requires verified, complete PostgreSQL data/,
    );

    const unverifiedReader = createSharedDatabaseBackupReader(async () => {
      throw Object.assign(new Error('data is unverified'), {
        code: 'SHARED_DATABASE_NOT_READY',
        statusCode: 503,
      });
    });
    await assert.rejects(
      unverifiedReader('/verified/shared.json'),
      /data is unverified/,
    );
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});

test('local backups continue reading the JSON database file', async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-backup-test-'));
  const databasePath = path.join(directory, 'shared_database.json');
  const database = { products: [{ id: 'local-product' }] };

  try {
    fs.writeFileSync(databasePath, JSON.stringify(database), 'utf8');
    assert.deepEqual(
      await readSharedDatabaseForBackup(databasePath),
      database,
    );
    assert.deepEqual(
      await readSharedDatabaseForBackup(path.join(directory, 'missing.json')),
      {},
    );
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});
