/**
 * نقاط نهاية API للسيرفر
 * تُستخدم للاكتشاف والتحديثات والمراقبة
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { createRequire } from 'module';
import crypto from 'crypto';
import { createServerSession, resolveServerSession } from './clientSessions.js';
import { checkSharedDatabaseReadiness, readSharedDatabase as readSharedDatabaseFromStore, } from './sharedDatabaseStore.js';
const requireServerAdminSession = (req, res, next) => {
    if (!resolveServerSession(req.headers.authorization, 'server-admin')) {
        return res.status(401).json({ error: 'Server administrator authentication required' });
    }
    next();
};
const require = createRequire(import.meta.url);
const DEFAULT_PERMISSIONS = {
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
};
function verifyStoredUserPassword(user, password) {
    if (user?.passwordHash) {
        try {
            const [algorithm, iterationsText, salt, expectedHash] = String(user.passwordHash).split('$');
            const iterations = Number(iterationsText);
            if (algorithm !== 'pbkdf2-sha256' || !Number.isInteger(iterations) || iterations <= 0 || iterations > 1000000)
                return false;
            const expected = Buffer.from(expectedHash, 'hex');
            const actual = crypto.pbkdf2Sync(password, salt, iterations, expected.length, 'sha256');
            return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
        }
        catch {
            return false;
        }
    }
    return user?.password === password;
}
async function readSharedDatabase() {
    const dbPath = path.join(getAppDataRoot(), 'shared_database.json');
    const result = await readSharedDatabaseFromStore(dbPath);
    return result.database;
}
function normalizeUserForClient(user) {
    if (!user || typeof user !== 'object')
        return null;
    const safe = { ...user };
    delete safe.password;
    delete safe.passwordHash;
    return {
        ...safe,
        permissions: {
            ...DEFAULT_PERMISSIONS,
            ...(safe.permissions || {}),
        },
    };
}
function buildDepartmentUser(section) {
    return {
        id: `dept-${section.id}`,
        username: section.username,
        role: 'department',
        jobTitle: section.name,
        permissions: {
            ...DEFAULT_PERMISSIONS,
            pos: 'none',
            orders: 'full',
            purchases: 'none',
            purchasing: 'none',
            inventory: 'none',
            finishedProducts: 'none',
            costs: 'none',
            employees: 'none',
            clients: 'none',
            customers: 'none',
            reports: 'none',
            maintenance: 'none',
            settings: 'none',
            invoices: 'none',
            sales: 'none',
            salesReps: 'none',
            signatures: 'none',
            messages: 'none',
            quotations: 'none',
        },
    };
}
export function setupServerAPI(app) {
    // نقطة نهاية الصحة - تُستخدم للاكتشاف التلقائي
    app.get('/api/health', async (_req, res) => {
        try {
            const databasePath = path.join(getAppDataRoot(), 'shared_database.json');
            const readiness = await checkSharedDatabaseReadiness(databasePath);
            if (!readiness.ready) {
                return res.status(503).json({
                    status: 'not_ready',
                    error: 'ERP data is incomplete or has not been verified',
                    timestamp: new Date().toISOString(),
                });
            }
            return res.status(200).json({
                status: 'healthy',
                uptime: process.uptime(),
                timestamp: new Date().toISOString(),
            });
        }
        catch {
            return res.status(503).json({
                status: 'not_ready',
                error: 'Shared database is unavailable or has not been verified',
                timestamp: new Date().toISOString(),
            });
        }
    });
    // احصل على معلومات السيرفر
    app.get('/api/server-info', requireServerAdminSession, (req, res) => {
        const packageJson = require(path.resolve(process.cwd(), 'package.json'));
        const localIP = getLocalIP();
        const appDataRoot = getAppDataRoot();
        const backupPath = path.join(appDataRoot, 'backups');
        const serverPort = Number(process.env.PORT || process.env.SERVER_PORT || 3000);
        res.status(200).json({
            name: 'Zanoun Server',
            version: packageJson.version,
            ip: localIP,
            port: Number.isFinite(serverPort) ? serverPort : 3000,
            hostname: os.hostname(),
            platform: process.platform,
            uptime: process.uptime(),
            memory: {
                total: os.totalmem(),
                free: os.freemem(),
                used: os.totalmem() - os.freemem(),
            },
            cpu: {
                cores: os.cpus().length,
                model: os.cpus()[0]?.model || 'Unknown',
            },
            database: {
                connected: true,
                status: 'operational',
                backupStatus: {
                    lastBackup: new Date(Date.now() - 3600000).toISOString(),
                    nextBackup: new Date(Date.now() + 3600000).toISOString(),
                    backupCount: 15,
                },
            },
            features: {
                backups: true,
                autoUpdate: true,
                licenseManagement: true,
                backup: true,
            },
            license: {
                licensed: true,
                licensee: 'Zanoun Systems',
                expirationDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                features: ['Database Management', 'API Access', 'Backup Services', 'Auto Updates', 'Client Licensing'],
            },
            backupPath,
            timestamp: new Date().toISOString(),
        });
    });
    // فحص التحديثات
    app.get('/api/updates/check', (req, res) => {
        const packageJson = require(path.resolve(process.cwd(), 'package.json'));
        const currentVersion = packageJson.version;
        // في الإنتاج، هذا سيتحقق من خادم التحديثات
        // للتطوير، سنعيد معلومات وهمية
        res.status(200).json({
            currentVersion,
            latestVersion: currentVersion,
            isUpdateAvailable: false,
            updateInfo: {
                version: currentVersion,
                releaseDate: new Date().toISOString(),
                changelog: 'No updates available',
                downloadUrl: null,
            },
        });
    });
    // تحميل التحديث
    app.get('/api/updates/download/:version', (req, res) => {
        const { version } = req.params;
        // في الإنتاج، هذا سيوفر ملف التحديث
        res.status(404).json({
            error: 'Update not found',
            version,
        });
    });
    // احصل على حالة قاعدة البيانات
    app.get('/api/database/status', requireServerAdminSession, (req, res) => {
        const { getConnectionStatus } = require('./databaseService');
        const status = getConnectionStatus();
        res.status(200).json({
            isConnected: status.isConnected,
            config: status.config,
            retryCount: status.retryCount,
            connected: status.isConnected,
            status: status.isConnected ? 'operational' : 'disconnected',
            backupStatus: {
                lastBackup: new Date(Date.now() - 3600000).toISOString(),
                nextBackup: new Date(Date.now() + 3600000).toISOString(),
                backupCount: 15,
            },
        });
    });
    // تكوين قاعدة البيانات
    app.post('/api/database/configure', requireServerAdminSession, async (req, res) => {
        try {
            const { serverName, port, databaseName, username, password, authType, encrypt, trustServerCertificate } = req.body;
            if (!serverName || !databaseName) {
                return res.status(400).json({ success: false, error: 'Server name and database name are required' });
            }
            const { initializeDatabaseConfig, connectToDatabase, getConnectionStatus } = require('./databaseService');
            // Initialize and connect
            const config = initializeDatabaseConfig({
                serverName,
                port,
                databaseName,
                username,
                password,
                authType,
                encrypt,
                trustServerCertificate
            });
            const connected = await connectToDatabase(config);
            if (connected) {
                const status = getConnectionStatus();
                res.status(200).json({
                    success: true,
                    message: 'Database configured successfully',
                    config: status.config
                });
            }
            else {
                res.status(400).json({ success: false, error: 'Failed to connect to database' });
            }
        }
        catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    });
    // اختبار اتصال قاعدة البيانات
    app.post('/api/database/test', requireServerAdminSession, async (req, res) => {
        try {
            const { testConnection } = require('./databaseService');
            const result = await testConnection();
            if (result) {
                res.status(200).json({
                    success: true,
                    message: 'Database connection test successful',
                    info: { database_name: 'ZanounDB' }
                });
            }
            else {
                res.status(400).json({ success: false, error: 'Database connection test failed' });
            }
        }
        catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    });
    // احصل على إحصائيات النظام
    app.get('/api/system/stats', requireServerAdminSession, (req, res) => {
        const memUsage = process.memoryUsage();
        res.status(200).json({
            cpu: {
                usage: os.loadavg()[0] / os.cpus().length,
            },
            memory: {
                heapUsed: memUsage.heapUsed,
                heapTotal: memUsage.heapTotal,
                external: memUsage.external,
                rss: memUsage.rss,
            },
            uptime: process.uptime(),
            connections: {
                activeClients: 0, // سيتم تحديثه من خادم Socket.io
            },
        });
    });
    // احصل على السجلات
    app.get('/api/logs', requireServerAdminSession, (req, res) => {
        const logTypes = ['main-errors.log', 'renderer-errors.log'];
        const logs = {};
        for (const logType of logTypes) {
            const logPath = path.join(process.cwd(), logType);
            try {
                if (fs.existsSync(logPath)) {
                    const content = fs.readFileSync(logPath, 'utf-8');
                    logs[logType] = content.split('\n').slice(-50).join('\n'); // آخر 50 سطر
                }
            }
            catch (err) {
                logs[logType] = 'Unable to read log';
            }
        }
        res.status(200).json(logs);
    });
    // إعادة تعيين السجلات
    app.post('/api/logs/reset', requireServerAdminSession, (req, res) => {
        const logTypes = ['main-errors.log', 'renderer-errors.log'];
        for (const logType of logTypes) {
            const logPath = path.join(process.cwd(), logType);
            try {
                if (fs.existsSync(logPath)) {
                    fs.truncateSync(logPath, 0);
                }
            }
            catch (err) {
                console.error(`Failed to reset ${logType}:`, err);
            }
        }
        res.status(200).json({
            success: true,
            message: 'Logs reset successfully',
        });
    });
    // احصل على معلومات الترخيص
    app.get('/api/license/info', requireServerAdminSession, (req, res) => {
        res.status(200).json({
            licensed: true,
            licensee: 'Zanoun Systems',
            expirationDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
            features: [
                'Database Management',
                'API Access',
                'Backup Services',
                'Auto Updates',
                'Client Licensing',
            ],
        });
    });
    // اختبار الاتصال من العميل
    app.post('/api/client/login', async (req, res) => {
        let loginStage = 'validate_credentials';
        try {
            const username = String(req.body?.username || '').trim();
            const password = String(req.body?.password || '');
            if (!username || !password) {
                return res.status(400).json({ success: false, error: 'Missing credentials' });
            }
            loginStage = 'read_shared_database';
            const db = await readSharedDatabase();
            const users = Array.isArray(db.users) ? db.users : [];
            const sections = Array.isArray(db.sections) ? db.sections : [];
            const user = users.find((u) => u?.username === username && verifyStoredUserPassword(u, password));
            if (user) {
                const normalized = normalizeUserForClient(user);
                loginStage = 'create_user_session';
                const session = createServerSession({
                    username: normalized.username,
                    userId: String(normalized.id || normalized.username),
                    role: String(normalized.role || 'user'),
                    scope: 'client',
                    permissions: normalized.permissions,
                });
                return res.status(200).json({ success: true, user: normalized, ...session });
            }
            const section = sections.find((s) => s?.username === username && verifyStoredUserPassword(s, password));
            if (section) {
                const normalized = buildDepartmentUser(section);
                loginStage = 'create_department_session';
                const session = createServerSession({
                    username: normalized.username,
                    userId: normalized.id,
                    role: normalized.role,
                    scope: 'client',
                    permissions: normalized.permissions,
                });
                return res.status(200).json({ success: true, user: normalized, ...session });
            }
            return res.status(401).json({ success: false, error: 'Invalid username or password' });
        }
        catch (error) {
            console.error('[ClientLogin] Diagnostic failure:', {
                stage: loginStage,
                name: String(error?.name || 'Error').slice(0, 80),
                code: String(error?.code || '').slice(0, 40),
            });
            return res.status(500).json({ success: false, error: 'Login failed' });
        }
    });
    app.get('/api/client/session', async (req, res) => {
        const session = resolveServerSession(req.headers.authorization, 'client');
        if (!session) {
            return res.status(401).json({ success: false, authenticated: false });
        }
        try {
            const db = await readSharedDatabase();
            const user = (Array.isArray(db.users) ? db.users : [])
                .find((entry) => entry?.username === session.username);
            if (user) {
                return res.status(200).json({
                    success: true,
                    authenticated: true,
                    user: normalizeUserForClient(user),
                });
            }
            const section = (Array.isArray(db.sections) ? db.sections : [])
                .find((entry) => entry?.username === session.username);
            if (section) {
                return res.status(200).json({
                    success: true,
                    authenticated: true,
                    user: buildDepartmentUser(section),
                });
            }
            return res.status(401).json({ success: false, authenticated: false });
        }
        catch {
            return res.status(500).json({ success: false, error: 'Could not restore client session' });
        }
    });
    app.post('/api/client/ping', (req, res) => {
        res.status(200).json({
            success: true,
            serverTime: new Date().toISOString(),
            clientIP: req.ip,
        });
    });
}
// احصل على عنوان IP المحلي
function getLocalIP() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name] || []) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return 'localhost';
}
function getAppDataRoot() {
    const envPath = process.env.ZANOUN_DATA_DIR;
    if (envPath) {
        return path.resolve(envPath);
    }
    if (process.platform === 'win32' && process.env.APPDATA) {
        return path.join(process.env.APPDATA, 'Zanoun');
    }
    if (process.platform === 'darwin' && process.env.HOME) {
        return path.join(process.env.HOME, 'Library', 'Application Support', 'Zanoun');
    }
    if (process.env.HOME) {
        return path.join(process.env.HOME, '.zanoun');
    }
    return path.join(process.cwd(), '..', 'zanoun_data');
}
