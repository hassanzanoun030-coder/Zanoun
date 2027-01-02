import fs from 'node:fs';
import { isSharedDatabaseComplete, readSharedDatabase } from './sharedDatabaseStore.js';

const createBackupNotReadyError = () =>
  Object.assign(new Error('Production backup requires verified, complete PostgreSQL data'), {
    code: 'SHARED_DATABASE_NOT_READY',
    statusCode: 503,
  });

export const createSharedDatabaseBackupReader = readDatabase => async databasePath => {
  if (process.env.NODE_ENV === 'production') {
    const result = await readDatabase(databasePath);
    if (!isSharedDatabaseComplete(result?.database)) {
      throw createBackupNotReadyError();
    }
    return result.database;
  }

  if (!fs.existsSync(databasePath)) return {};
  return JSON.parse(fs.readFileSync(databasePath, 'utf8'));
};

export const readSharedDatabaseForBackup =
  createSharedDatabaseBackupReader(readSharedDatabase);
