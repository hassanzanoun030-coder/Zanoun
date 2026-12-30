import crypto from 'crypto';
const COLLECTION_PERMISSIONS = {
    products: 'inventory',
    materialPrices: 'inventory',
    clients: 'clients',
    orders: 'orders',
    operationOrders: 'orders',
    purchaseRequests: 'purchasing',
    purchaseOrders: 'purchases',
    maintenanceRequests: 'maintenance',
    users: 'settings',
    sections: 'settings',
    costSheets: 'costs',
    employees: 'employees',
    attendance: 'employees',
    finishedProducts: 'finishedProducts',
    overtimeHistory: 'employees',
    salesReps: 'salesReps',
    holidays: 'employees',
    emailLogs: 'messages',
    quotations: 'quotations',
    inboxMessages: 'messages',
    documentTemplates: 'settings',
    templateVersions: 'settings',
    templateImportJobs: 'settings',
    templateAuditLogs: 'settings',
    settings: 'settings',
};
const FULL_SYNC_PERMISSIONS = Array.from(new Set(Object.values(COLLECTION_PERMISSIONS)));
const PASSWORD_HASH_ITERATIONS = 120000;
const hashPassword = (password) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, PASSWORD_HASH_ITERATIONS, 64, 'sha256').toString('hex');
    return `pbkdf2-sha256$${PASSWORD_HASH_ITERATIONS}$${salt}$${hash}`;
};
export const canWriteSharedCollection = (session, collection) => {
    if (!session || session.scope !== 'client' || !session.permissions)
        return false;
    if (collection === 'full' || collection === 'all') {
        return FULL_SYNC_PERMISSIONS.every(permission => session.permissions?.[permission] === 'full');
    }
    const permission = COLLECTION_PERMISSIONS[collection];
    return !!permission && session.permissions[permission] === 'full';
};
export const canWriteAnySharedCollection = (session) => !!session && Object.keys(COLLECTION_PERMISSIONS)
    .some(collection => canWriteSharedCollection(session, collection));
export const canReadSharedCollection = (session, collection) => {
    if (!session || session.scope !== 'client' || !session.permissions)
        return false;
    if (collection === 'full' || collection === 'all') {
        return Object.values(COLLECTION_PERMISSIONS)
            .some(permission => ['view', 'full'].includes(session.permissions?.[permission] || ''));
    }
    const permission = COLLECTION_PERMISSIONS[collection];
    return !!permission && ['view', 'full'].includes(session.permissions[permission] || '');
};
export const canUpdateOwnProfile = (session, collection, recordId, recordUsername) => {
    if (!session || session.scope !== 'client' || !session.userId || !session.username)
        return false;
    if (collection === 'users') {
        return recordId === session.userId && recordUsername === session.username;
    }
    if (collection === 'sections') {
        return session.userId === `dept-${recordId}` && recordUsername === session.username;
    }
    return false;
};
export const sanitizeSharedDatabaseForClient = (database) => {
    const safe = { ...database };
    for (const collection of ['users', 'sections']) {
        if (!Array.isArray(safe[collection]))
            continue;
        safe[collection] = safe[collection].map((record) => {
            if (!record || typeof record !== 'object' || Array.isArray(record))
                return record;
            const safeRecord = { ...record };
            delete safeRecord.password;
            delete safeRecord.passwordHash;
            return safeRecord;
        });
    }
    return safe;
};
export const filterSharedDatabaseForSession = (database, session) => {
    if (!session || session.scope !== 'client' || !session.permissions)
        return {};
    const visible = {};
    for (const [collection, records] of Object.entries(database)) {
        if (canReadSharedCollection(session, collection)) {
            visible[collection] = records;
        }
    }
    return visible;
};
export const normalizeCredentialCollectionForStorage = (collection, incoming, existing) => {
    if (collection !== 'users' && collection !== 'sections')
        return incoming;
    const existingById = new Map((Array.isArray(existing) ? existing : [])
        .filter((record) => !!record && typeof record === 'object' && !Array.isArray(record))
        .map(record => [String(record.id || ''), record]));
    return incoming.map(record => {
        const next = { ...record };
        const previous = existingById.get(String(next.id || ''));
        if (typeof next.password === 'string' && next.password.length > 0) {
            next.passwordHash = hashPassword(next.password);
        }
        else if (typeof next.passwordHash !== 'string' && previous) {
            if (typeof previous.passwordHash === 'string') {
                next.passwordHash = previous.passwordHash;
            }
            else if (typeof previous.password === 'string' && previous.password.length > 0) {
                next.passwordHash = hashPassword(previous.password);
            }
        }
        delete next.password;
        return next;
    });
};
