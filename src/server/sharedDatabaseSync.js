import crypto from 'node:crypto';
import fs from 'node:fs';
import express from 'express';
import { isDeepStrictEqual } from 'node:util';
import { resolveServerSession } from './clientSessions.js';
import { readSharedDatabase, isSharedDatabaseComplete, usesPostgresSharedDatabase, withSharedDatabaseTransaction, } from './sharedDatabaseStore.js';
import { canUpdateOwnProfile, canWriteSharedCollection, filterSharedDatabaseForSession, normalizeCredentialCollectionForStorage, sanitizeSharedDatabaseForClient, } from './sharedDataSecurity.js';
const MAX_SYNC_CONTENT_LENGTH = 100 * 1024 * 1024;
const DEVELOPER_ACCOUNT_USERNAME = 'hassan zanoun';
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const getDatabaseVersion = (serialized) => `"${crypto.createHash('sha256').update(serialized, 'utf8').digest('hex')}"`;
const readDatabase = (databasePath) => {
    if (!fs.existsSync(databasePath)) {
        if (process.env.NODE_ENV === 'production') {
            throw Object.assign(new Error('Shared database file is missing'), {
                code: 'SHARED_DATABASE_NOT_READY',
                statusCode: 503,
            });
        }
        return { database: {}, version: getDatabaseVersion('{}') };
    }
    const serialized = fs.readFileSync(databasePath, 'utf8');
    const database = JSON.parse(serialized);
    if (!isRecord(database) || Object.values(database).some(value => !Array.isArray(value))) {
        throw new Error('Shared database file is invalid');
    }
    if (process.env.NODE_ENV === 'production' && !isSharedDatabaseComplete(database)) {
        throw Object.assign(new Error('Shared database is incomplete and is unavailable'), {
            code: 'SHARED_DATABASE_NOT_READY',
            statusCode: 503,
        });
    }
    return { database, version: getDatabaseVersion(serialized) };
};
const writeDatabaseAtomically = (databasePath, serialized) => {
    const temporaryPath = `${databasePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    let fileDescriptor = null;
    try {
        fileDescriptor = fs.openSync(temporaryPath, 'wx', 0o600);
        fs.writeFileSync(fileDescriptor, serialized, 'utf8');
        fs.fsyncSync(fileDescriptor);
        fs.closeSync(fileDescriptor);
        fileDescriptor = null;
        fs.renameSync(temporaryPath, databasePath);
    }
    catch (error) {
        if (fileDescriptor !== null) {
            try {
                fs.closeSync(fileDescriptor);
            }
            catch {
                // Preserve the original write error.
            }
        }
        if (fs.existsSync(temporaryPath)) {
            try {
                fs.unlinkSync(temporaryPath);
            }
            catch {
                // Preserve the original write error.
            }
        }
        throw error;
    }
};
const getLockHost = () => process.env.COMPUTERNAME || process.env.HOSTNAME || 'unknown';
const isProvablyStaleLock = (lockPath) => {
    let lockContents;
    let lock;
    try {
        lockContents = fs.readFileSync(lockPath, 'utf8');
        lock = JSON.parse(lockContents);
    }
    catch {
        return false;
    }
    const currentHost = getLockHost();
    if (currentHost === 'unknown' || lock.host !== currentHost ||
        !Number.isSafeInteger(lock.pid) || Number(lock.pid) <= 0) {
        return false;
    }
    try {
        process.kill(Number(lock.pid), 0);
        return false;
    }
    catch (error) {
        if (error.code !== 'ESRCH')
            return false;
    }
    try {
        if (fs.readFileSync(lockPath, 'utf8') !== lockContents)
            return false;
        fs.unlinkSync(lockPath);
        return true;
    }
    catch {
        return false;
    }
};
const acquireWriteLock = (databasePath) => {
    const lockPath = `${databasePath}.sync-lock`;
    const createLock = () => {
        let descriptor = null;
        try {
            descriptor = fs.openSync(lockPath, 'wx', 0o600);
            fs.writeFileSync(descriptor, JSON.stringify({ pid: process.pid, host: getLockHost() }));
            return descriptor;
        }
        catch (error) {
            if (descriptor !== null) {
                try {
                    fs.closeSync(descriptor);
                }
                finally {
                    try {
                        fs.unlinkSync(lockPath);
                    }
                    catch {
                        // Preserve the original lock acquisition error.
                    }
                }
            }
            throw error;
        }
    };
    try {
        return createLock();
    }
    catch (error) {
        if (error.code !== 'EEXIST' ||
            !isProvablyStaleLock(lockPath)) {
            throw Object.assign(new Error('Shared database lock is active or cannot be verified; inspect it before manual recovery'), { statusCode: 503 });
        }
        try {
            return createLock();
        }
        catch {
            throw Object.assign(new Error('Shared database lock is active or cannot be verified; inspect it before manual recovery'), { statusCode: 503 });
        }
    }
};
const releaseWriteLock = (databasePath, descriptor) => {
    const lockPath = `${databasePath}.sync-lock`;
    try {
        fs.closeSync(descriptor);
    }
    finally {
        try {
            fs.unlinkSync(lockPath);
        }
        catch (error) {
            if (error.code !== 'ENOENT') {
                console.error('Could not release shared database write lock');
            }
        }
    }
};
const sendSavedResponse = (response, version, changed) => {
    response.set('ETag', version);
    response.json({ status: 'success', message: changed ? 'Data synced successfully' : 'Data was already up to date' });
};
export const createSharedDatabaseSyncRouter = (options) => {
    const router = express.Router();
    const writeDatabase = options.writeDatabase || writeDatabaseAtomically;
    router.post('/server-admin/developer-account', async (request, response) => {
        const session = resolveServerSession(request.headers.authorization, 'server-admin');
        if (!session)
            return response.status(401).json({ error: 'Server administrator authentication required' });
        const username = typeof request.body?.username === 'string' ? request.body.username.trim() : '';
        const password = typeof request.body?.password === 'string' ? request.body.password : '';
        if (username.toLocaleLowerCase() !== DEVELOPER_ACCOUNT_USERNAME ||
            password.length === 0 || password.length > 256) {
            return response.status(400).json({ error: 'Invalid developer credentials' });
        }
        let lockDescriptor = null;
        try {
            const usePostgres = usesPostgresSharedDatabase();
            if (!usePostgres)
                lockDescriptor = acquireWriteLock(options.databasePath);
            const { database: currentDatabase, version: currentVersion } = usePostgres
                ? await readSharedDatabase(options.databasePath)
                : readDatabase(options.databasePath);
            const users = Array.isArray(currentDatabase.users) ? currentDatabase.users : [];
            const matchingUsers = users
                .map((user, index) => ({ user, index }))
                .filter(({ user }) => String(user?.username || '').trim().toLocaleLowerCase() === DEVELOPER_ACCOUNT_USERNAME);
            const matchingSections = Array.isArray(currentDatabase.sections)
                ? currentDatabase.sections.some(section => String(section?.username || '').trim().toLocaleLowerCase() === DEVELOPER_ACCOUNT_USERNAME)
                : false;
            if (matchingUsers.length > 1 || matchingSections) {
                return response.status(409).json({ error: 'Developer username is already assigned to another account' });
            }
            const existing = matchingUsers[0];
            if (existing && existing.user.role !== 'hassan') {
                return response.status(409).json({ error: 'Developer username belongs to a non-developer account' });
            }
            if (!existing && users.length >= 10) {
                return response.status(409).json({ error: 'Maximum limit of 10 users reached' });
            }
            const developerUser = {
                ...(existing?.user || {}),
                id: existing?.user.id || crypto.randomUUID(),
                username: DEVELOPER_ACCOUNT_USERNAME,
                role: 'hassan',
                permissions: existing?.user.permissions || {},
                password,
            };
            const [storedDeveloperUser] = normalizeCredentialCollectionForStorage('users', [developerUser], users);
            const nextUsers = [...users];
            if (existing)
                nextUsers[existing.index] = storedDeveloperUser;
            else
                nextUsers.push(storedDeveloperUser);
            const nextDatabase = { ...currentDatabase, users: nextUsers };
            const serialized = JSON.stringify(nextDatabase, null, 2);
            let nextVersion;
            if (usePostgres) {
                const result = await withSharedDatabaseTransaction(currentVersion, async () => ({
                    commit: true,
                    database: nextDatabase,
                }));
                if (result.conflict) {
                    response.set('ETag', result.version);
                    return response.status(409).json({ error: 'Shared database changed; retry provisioning' });
                }
                nextVersion = result.version;
            }
            else {
                writeDatabase(options.databasePath, serialized);
                nextVersion = getDatabaseVersion(serialized);
            }
            response.set('ETag', nextVersion);
            try {
                options.onChanged('users', session.username);
            }
            catch {
                console.error('Developer account was saved but change notification failed');
            }
            return response.json({ status: 'success', created: !existing });
        }
        catch (error) {
            if (error?.code === 'SHARED_DATABASE_NOT_READY') {
                return response.status(503).json({ error: 'Shared database is not verified and is unavailable' });
            }
            if (Number(error?.statusCode) === 503) {
                return response.status(503).json({ error: 'Shared database is locked; retry provisioning later' });
            }
            console.error('Could not provision the developer account on the shared database');
            return response.status(500).json({ error: 'Failed to provision the developer account' });
        }
        finally {
            if (lockDescriptor !== null)
                releaseWriteLock(options.databasePath, lockDescriptor);
        }
    });
    router.get('/database/shared', async (request, response) => {
        const session = resolveServerSession(request.headers.authorization, 'client');
        if (!session)
            return response.status(401).json({ error: 'Authentication required' });
        try {
            const { database, version } = usesPostgresSharedDatabase()
                ? await readSharedDatabase(options.databasePath)
                : readDatabase(options.databasePath);
            response.set('ETag', version);
            const visibleDatabase = filterSharedDatabaseForSession(database, session);
            const requestedCollection = request.query.collection;
            if (requestedCollection !== undefined) {
                if (typeof requestedCollection !== 'string' || !requestedCollection.trim()) {
                    return response.status(400).json({ error: 'Invalid collection request' });
                }
                return response.json(sanitizeSharedDatabaseForClient(Object.prototype.hasOwnProperty.call(visibleDatabase, requestedCollection)
                    ? { [requestedCollection]: visibleDatabase[requestedCollection] }
                    : {}));
            }
            return response.json(sanitizeSharedDatabaseForClient(visibleDatabase));
        }
        catch (error) {
            if (error?.code === 'SHARED_DATABASE_NOT_READY') {
                return response.status(503).json({ error: 'Shared database is not verified and is unavailable' });
            }
            return response.status(500).json({ error: 'Failed to read shared database' });
        }
    });
    router.post('/sync', async (request, response) => {
        const session = resolveServerSession(request.headers.authorization, 'client');
        if (!session)
            return response.status(401).json({ error: 'Authentication required' });
        const contentLength = Number(request.get('content-length') || 0);
        const actualLength = Buffer.byteLength(JSON.stringify(request.body ?? {}), 'utf8');
        const maximumLength = options.maxContentLength ?? MAX_SYNC_CONTENT_LENGTH;
        if ((Number.isFinite(contentLength) && contentLength > maximumLength) || actualLength > maximumLength) {
            return response.status(413).json({ error: 'Sync request is too large' });
        }
        const { type, data } = request.body || {};
        if (typeof type !== 'string' || !type.trim() || !isRecord(data)) {
            return response.status(400).json({ error: 'Invalid sync request' });
        }
        const isProfileUpdate = (type === 'users' || type === 'sections') && data.operation === 'profile-update';
        if (!isProfileUpdate && !canWriteSharedCollection(session, type)) {
            return response.status(403).json({ error: 'Insufficient permission to sync this collection' });
        }
        const expectedVersion = request.get('if-match');
        if (!expectedVersion) {
            return response.status(428).json({ error: 'Shared database version required; reload shared data and retry' });
        }
        let lockDescriptor = null;
        let nextSessionUsername = null;
        try {
            const usePostgres = usesPostgresSharedDatabase();
            if (!usePostgres)
                lockDescriptor = acquireWriteLock(options.databasePath);
            const { database: currentDatabase, version: currentVersion } = usePostgres
                ? await readSharedDatabase(options.databasePath)
                : readDatabase(options.databasePath);
            if (expectedVersion !== currentVersion) {
                response.set('ETag', currentVersion);
                return response.status(409).json({ error: 'Shared database changed; reload shared data before retrying' });
            }
            let nextDatabase = { ...currentDatabase };
            if (isProfileUpdate) {
                if (!data.item || !isRecord(data.item) ||
                    typeof data.item.id !== 'string' || typeof data.item.username !== 'string') {
                    return response.status(400).json({ error: 'Invalid profile update' });
                }
                const username = data.item.username.trim();
                const newPassword = data.password;
                if (username.length < 3 || username.length > 80 ||
                    (newPassword !== undefined &&
                        (typeof newPassword !== 'string' || newPassword.length < 12 || newPassword.length > 256))) {
                    return response.status(400).json({ error: 'Invalid profile credentials' });
                }
                const records = Array.isArray(currentDatabase[type]) ? currentDatabase[type] : [];
                const index = records.findIndex(record => record?.id === data.item.id);
                const existingProfile = records[index];
                if (!existingProfile || typeof existingProfile.username !== 'string' ||
                    !canUpdateOwnProfile(session, type, data.item.id, existingProfile.username)) {
                    return response.status(403).json({ error: 'Profile update is limited to the authenticated account' });
                }
                if (records.some((record, recordIndex) => recordIndex !== index && String(record?.username || '').trim().toLowerCase() === username.toLowerCase())) {
                    return response.status(409).json({ error: 'Username is already in use' });
                }
                const updatedProfile = {
                    ...existingProfile,
                    username,
                    ...(newPassword !== undefined ? { password: newPassword } : {}),
                };
                const normalized = normalizeCredentialCollectionForStorage(type, [updatedProfile], records);
                nextDatabase[type] = [...records];
                nextDatabase[type][index] = normalized[0];
                nextSessionUsername = username;
            }
            else if (data.operation === 'sync') {
                if (type === 'full') {
                    if (!isRecord(data.db) || !Array.isArray(data.db.users) ||
                        Object.values(data.db).some(collection => !Array.isArray(collection)) ||
                        Object.values(data.db).some(collection => collection.some(record => !isRecord(record)))) {
                        return response.status(400).json({ error: 'Invalid full database payload' });
                    }
                    if (!isSharedDatabaseComplete(data.db)) {
                        return response.status(400).json({ error: 'Full database payload is missing required collections' });
                    }
                    nextDatabase = { ...data.db };
                    for (const collection of ['users', 'sections']) {
                        nextDatabase[collection] = normalizeCredentialCollectionForStorage(collection, nextDatabase[collection] || [], currentDatabase[collection]);
                    }
                }
                else if (Array.isArray(data.items) && data.items.every(isRecord)) {
                    if (type === 'operationOrders' && data.items.length === 0) {
                        return response.status(400).json({ error: 'At least one operation order must remain' });
                    }
                    nextDatabase[type] = normalizeCredentialCollectionForStorage(type, data.items, currentDatabase[type]);
                }
                else {
                    return response.status(400).json({ error: 'Invalid collection sync payload' });
                }
            }
            else if (['add', 'update', 'delete'].includes(data.operation)) {
                if (type === 'full' || !isRecord(data.item) ||
                    typeof data.item.id !== 'string' || !data.item.id) {
                    return response.status(400).json({ error: 'Invalid collection mutation payload' });
                }
                const records = Array.isArray(currentDatabase[type]) ? [...currentDatabase[type]] : [];
                const index = records.findIndex(record => record?.id === data.item.id);
                if (data.operation === 'add') {
                    if (index !== -1) {
                        return response.status(409).json({ error: 'Record already exists' });
                    }
                    const [normalizedItem] = normalizeCredentialCollectionForStorage(type, [data.item], records);
                    records.push(normalizedItem);
                }
                else if (data.operation === 'update') {
                    if (index === -1)
                        return response.status(404).json({ error: 'Record not found' });
                    const [normalizedItem] = normalizeCredentialCollectionForStorage(type, [data.item], records);
                    records[index] = normalizedItem;
                }
                else {
                    if (index === -1)
                        return sendSavedResponse(response, currentVersion, false);
                    if (type === 'operationOrders' && records.length === 1) {
                        return response.status(400).json({ error: 'At least one operation order must remain' });
                    }
                    records.splice(index, 1);
                }
                nextDatabase[type] = records;
            }
            else {
                return response.status(400).json({ error: 'Unsupported sync operation' });
            }
            const serialized = JSON.stringify(nextDatabase, null, 2);
            if (isDeepStrictEqual(nextDatabase, currentDatabase)) {
                return sendSavedResponse(response, currentVersion, false);
            }
            let nextVersion;
            if (usePostgres) {
                const result = await withSharedDatabaseTransaction(currentVersion, async () => ({
                    commit: true,
                    database: nextDatabase,
                }));
                if (result.conflict) {
                    response.set('ETag', result.version);
                    return response.status(409).json({ error: 'Shared database changed; reload shared data before retrying' });
                }
                nextVersion = result.version;
            }
            else {
                writeDatabase(options.databasePath, serialized);
                nextVersion = getDatabaseVersion(serialized);
            }
            if (nextSessionUsername)
                session.username = nextSessionUsername;
            try {
                options.onChanged(type, session.username);
            }
            catch {
                console.error('Shared database was saved but change notification failed');
            }
            return sendSavedResponse(response, nextVersion, true);
        }
        catch (error) {
            if (error?.code === 'SHARED_DATABASE_NOT_READY') {
                return response.status(503).json({ error: 'Shared database is not verified and is unavailable' });
            }
            const statusCode = Number(error?.statusCode);
            if (statusCode === 503) {
                console.warn('Shared database write is blocked by an active or unverifiable lock');
                return response.status(503).json({
                    error: 'Shared database is locked; verify no writer is active before manual recovery',
                });
            }
            return response.status(500).json({ error: 'Failed to sync shared database' });
        }
        finally {
            if (lockDescriptor !== null)
                releaseWriteLock(options.databasePath, lockDescriptor);
        }
    });
    return router;
};
