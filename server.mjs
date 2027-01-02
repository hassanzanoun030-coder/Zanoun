import express from "express";
import { createRequire } from "module";
console.log("Starting server.ts...");
// Load environment variables
try {
    const require = createRequire(import.meta.url);
    const dotenv = require("dotenv");
    if (dotenv && typeof dotenv.config === "function") {
        dotenv.config();
    }
}
catch {
    // Optional dependency in packaged runtime.
}
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer } from "http";
import https from "https";
import { Server } from "socket.io";
import { setupServerAPI } from './src/server/serverAPI.js';
import { checkSharedDatabaseReadiness } from './src/server/sharedDatabaseStore.js';
import { readSharedDatabaseForBackup } from './src/server/sharedDatabaseBackup.js';
import crypto from "crypto";
import { createAccountingRouter } from "./accounting/routes.js";
import { capTrialExpiry, getTrialStartDate, isSystemClockSynchronized, TRIAL_DURATION_MS, } from "./src/shared/licenseTrial.js";
import { verifyLicenseKey } from "./src/shared/licenseKey.js";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_DATA_ROOT = (() => {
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
    return path.join(__dirname, '..', 'zanoun_data');
})();
if (!fs.existsSync(APP_DATA_ROOT)) {
    fs.mkdirSync(APP_DATA_ROOT, { recursive: true });
}
configureSessionPersistence(path.join(APP_DATA_ROOT, 'server-sessions.json'));
const resolvePersistentFile = (fileName) => {
    const newPath = path.join(APP_DATA_ROOT, fileName);
    const oldPath = path.join(__dirname, fileName);
    if (!fs.existsSync(newPath) && fs.existsSync(oldPath)) {
        try {
            fs.copyFileSync(oldPath, newPath);
        }
        catch (error) {
            console.warn(`Could not migrate ${fileName} from app folder to data folder:`, error);
        }
    }
    return newPath;
};
import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import * as databaseService from './src/server/databaseService.js';
import os from "os";
import { exec, execFile, spawn } from "child_process";
import { configureSessionPersistence, createServerSession, resolveServerSession, revokeServerSessions, } from './src/server/clientSessions.js';
import { createSharedDatabaseSyncRouter } from './src/server/sharedDatabaseSync.js';
import { configureClientSocketSecurity, emitAuthorizedSharedUpdate, } from './src/server/clientSocketSecurity.js';
import { registerClientRecordLockHandlers } from './src/server/clientRecordLocks.js';
import { createCorsOptions, createHttpCorsMiddleware, getAllowedOrigins, isSocketOriginAllowed, } from './src/server/httpCors.js';
// Helper to create/remove Windows Scheduled Task for autostart at a given time
const createWindowsScheduledTask = (taskName, timeHHMM, commandPath) => {
    const args = ['/Create', '/SC', 'DAILY', '/TN', taskName, '/TR', `"${commandPath}"`, '/ST', timeHHMM, '/F'];
    return new Promise((resolve, reject) => {
        execFile('schtasks.exe', args, { windowsHide: true }, (err, stdout, stderr) => {
            if (err)
                return reject({ err, stdout, stderr });
            resolve({ stdout, stderr });
        });
    });
};
const deleteWindowsScheduledTask = (taskName) => {
    return new Promise((resolve, reject) => {
        execFile('schtasks.exe', ['/Delete', '/TN', taskName, '/F'], { windowsHide: true }, (err, stdout, stderr) => {
            if (err)
                return reject({ err, stdout, stderr });
            resolve({ stdout, stderr });
        });
    });
};
const app = express();
const httpServer = createServer(app);
const isLoopbackAddress = (address) => {
    const normalized = String(address || '').toLowerCase();
    return normalized === 'localhost' || normalized === '::1' || normalized === '[::1]' ||
        normalized === '::ffff:127.0.0.1' || normalized.startsWith('127.');
};
const isLocalServerAddress = (address) => {
    const normalized = String(address || '').toLowerCase().replace(/^::ffff:/, '');
    if (isLoopbackAddress(normalized))
        return true;
    return Object.values(os.networkInterfaces()).some((interfaces) => interfaces?.some((networkInterface) => networkInterface.address.toLowerCase().replace(/^::ffff:/, '') === normalized));
};
const allowedOrigins = getAllowedOrigins();
const io = new Server(httpServer, {
    cors: createCorsOptions(allowedOrigins),
    allowRequest: (request, callback) => {
        const origin = request.headers.origin;
        const host = request.headers.host;
        const forwardedProtocol = request.headers['x-forwarded-proto'];
        const protocol = Array.isArray(forwardedProtocol)
            ? forwardedProtocol[0]
            : forwardedProtocol || ('encrypted' in request.socket && request.socket.encrypted ? 'https' : 'http');
        const allowed = isSocketOriginAllowed(origin, host, protocol, allowedOrigins);
        callback(allowed ? null : 'Origin not allowed', allowed);
    },
});
configureClientSocketSecurity(io, allowedOrigins);
// Helper to get local IP address
const getSocketClientSession = (socket) => {
    const token = String(socket.handshake.auth?.token || '');
    return resolveServerSession(token.startsWith('Bearer ') ? token : `Bearer ${token}`, 'client');
};
const getLocalIp = () => {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return '127.0.0.1';
};
app.use(...createHttpCorsMiddleware(allowedOrigins));
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));
// Lightweight health endpoint for development checks
app.get('/__health', async (_req, res) => {
    try {
        const readiness = await checkSharedDatabaseReadiness(SHARED_DB_PATH);
        if (!readiness.ready)
            return res.status(503).send('not_ready');
        return res.status(200).send('ok');
    }
    catch {
        return res.status(503).send('not_ready');
    }
});
// Temporary fallback dev UI to verify the server responds with HTML
app.get('/dev-ui', (_req, res) => {
    res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dev UI</title></head><body style="font-family: Arial, sans-serif; padding:40px;"><h1>Zanoun — Dev Fallback UI</h1><p>The server is responding. This is a temporary development-only page.</p></body></html>`);
});
const apiRouter = express.Router();
const developerPasswordFailures = new Map();
const requireClientSession = (req, res, next) => {
    if (!resolveServerSession(req.headers.authorization)) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    next();
};
const requireServerAdminSession = (req, res, next) => {
    if (!resolveServerSession(req.headers.authorization, 'server-admin')) {
        return res.status(401).json({ error: 'Server administrator authentication required' });
    }
    next();
};
// Mount additional server API endpoints (discovery, client ping/login, updates)
try {
    // setupServerAPI registers routes under `/api/*` so give it the main app
    setupServerAPI(app);
}
catch (err) {
    console.warn('Could not initialize setupServerAPI:', err);
}
// Request logger for API routes
apiRouter.use((req, res, next) => {
    console.log(`[API Request] ${req.method} ${req.path}`);
    next();
});
const unauthenticatedApiRoutes = new Set([
    'GET /health',
    'GET /discovery',
    'GET /license/time-check',
    'GET /server-auth/status',
    'POST /server-auth/setup',
    'POST /server-auth/login',
    'POST /license/check',
    'POST /license/activate',
    'GET /config/status',
]);
const serverAdminRoutePatterns = [
    /^POST \/developer\//,
    /^POST \/config\/(save|local|test|initialize)\/?$/,
    /^POST \/settings\/save-defaults\/?$/,
    /^POST \/system\/(enable-firewall|start-server|schedule-autostart|remove-autostart)\/?$/,
    /^GET \/system\/firewall-status\/?$/,
    /^POST \/database\/(backup\/manual|configure|test|query)\/?$/,
    /^GET \/database\/(backups|info)\/?$/,
    /^POST \/server-auth\/update\/?$/,
];
apiRouter.use((req, res, next) => {
    const routePath = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
    const routeKey = `${req.method} ${routePath}`;
    if (unauthenticatedApiRoutes.has(routeKey))
        return next();
    if (serverAdminRoutePatterns.some((pattern) => pattern.test(routeKey))) {
        return requireServerAdminSession(req, res, next);
    }
    return requireClientSession(req, res, next);
});
apiRouter.use("/accounting", requireClientSession, createAccountingRouter(APP_DATA_ROOT));
// Email sending endpoint
let transporterCache = null;
let transporterConfig = "";
const imapListeners = new Map();
apiRouter.post("/email/start-listening", async (req, res) => {
    const { imapHost, imapPort, email: reqEmail, password: reqPassword } = req.body;
    const email = (reqEmail || '').trim();
    const password = (reqPassword || '').replace(/\s+/g, '').trim();
    if (!imapHost || !imapPort || !email || !password) {
        return res.status(400).json({ error: "Missing IMAP configuration" });
    }
    const listenerId = email;
    const currentConfig = `${imapHost}:${imapPort}:${email}:${password}`;
    // Check if we already failed auth for this email recently
    if (devEmailAuthFailed && email === "zanounsystems@gmail.com") {
        return res.status(401).json({
            error: "Authentication previously failed",
            details: "Gmail is rejecting these credentials. Please update your App Password."
        });
    }
    if (imapListeners.has(listenerId)) {
        const existing = imapListeners.get(listenerId);
        if (existing.config === currentConfig) {
            return res.json({ status: "already_listening" });
        }
        // Config changed, stop existing listener
        console.log(`Config changed for ${email}, restarting IMAP listener...`);
        clearInterval(existing.idleInterval);
        try {
            await existing.client.logout();
        }
        catch (e) { }
        imapListeners.delete(listenerId);
    }
    console.log(`Starting IMAP listener for ${email} on ${imapHost}:${imapPort}`);
    const isGmail = (imapHost || '').toLowerCase().includes('gmail.com') || (email || '').toLowerCase().includes('gmail.com');
    const client = new ImapFlow({
        host: isGmail ? 'imap.gmail.com' : imapHost,
        port: isGmail ? 993 : parseInt(imapPort),
        secure: isGmail ? true : parseInt(imapPort) === 993,
        auth: {
            user: email,
            pass: password
        },
        logger: false,
        verifyOnly: false
    });
    try {
        await client.connect();
        // Select INBOX
        await client.mailboxOpen('INBOX');
        // Initial fetch of recent messages might be too much, let's just listen for new ones
        client.on('exists', async (data) => {
            try {
                // Fetch the latest message
                const messages = await client.fetch(data.count.toString(), { source: true });
                for await (const message of messages) {
                    const parsed = await simpleParser(message.source);
                    const inboxMessage = {
                        id: crypto.randomUUID(),
                        to: email,
                        from: parsed.from?.text || '',
                        subject: parsed.subject || '(No Subject)',
                        body: parsed.text || '',
                        html: parsed.html || '',
                        timestamp: parsed.date ? parsed.date.getTime() : Date.now(),
                        isRead: false,
                        attachments: parsed.attachments.map(att => ({
                            name: att.filename,
                            contentType: att.contentType,
                            data: att.content.toString('base64')
                        }))
                    };
                    io.emit("new-inbox-message", inboxMessage);
                }
            }
            catch (err) {
                console.error(`Error fetching new IMAP message for ${email}:`, err);
            }
        });
        // Keep connection alive
        const idleInterval = setInterval(async () => {
            try {
                await client.noop();
            }
            catch (err) {
                console.error(`IMAP NOOP failed for ${email}:`, err);
                clearInterval(idleInterval);
                imapListeners.delete(listenerId);
            }
        }, 60000);
        imapListeners.set(listenerId, { client, idleInterval, config: currentConfig });
        res.json({ status: "success", message: "IMAP listener started" });
    }
    catch (error) {
        console.error(`IMAP connection error for ${email}:`, error);
        let errorMessage = "Failed to connect to IMAP server";
        let details = error.message;
        if (error.message.includes('AUTHENTICATIONFAILED') || error.message.includes('535') || error.message.includes('534')) {
            errorMessage = "Authentication failed";
            details = "Invalid login: Username and Password not accepted. \n\n" +
                "STEPS TO FIX:\n" +
                "1. Ensure your email and password are correct.\n" +
                "2. If using Gmail, you MUST use an 'App Password' (16 characters) if 2-Step Verification is enabled.\n" +
                "3. If 2-Step Verification is disabled, you must enable 'Less secure app access'.\n" +
                "4. CRITICAL FIX: Visit https://accounts.google.com/DisplayUnlockCaptcha while logged into your account and click 'Continue' to allow access from this server's IP.";
        }
        res.status(500).json({ error: errorMessage, details });
    }
});
// System endpoints for scheduling autostart (Windows only)
apiRouter.post('/system/schedule-autostart', requireServerAdminSession, async (req, res) => {
    const { time, commandPath, taskName } = req.body;
    if (process.platform !== 'win32') {
        return res.status(400).json({ error: 'Platform not supported for this endpoint' });
    }
    if (typeof time !== 'string' || typeof commandPath !== 'string') {
        return res.status(400).json({ error: 'Missing time or commandPath' });
    }
    const timeMatch = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time);
    if (!timeMatch || !path.isAbsolute(commandPath) || !fs.existsSync(commandPath)) {
        return res.status(400).json({ error: 'Invalid time or command path' });
    }
    const tn = taskName ?? 'Zanoun_Autostart';
    if (typeof tn !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(tn)) {
        return res.status(400).json({ error: 'Invalid task name' });
    }
    const hhmm = `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
    try {
        const result = await createWindowsScheduledTask(tn, hhmm, commandPath);
        res.json({ status: 'ok', result });
    }
    catch (err) {
        console.error('Failed to create scheduled task', err);
        res.status(500).json({ error: err });
    }
});
apiRouter.post('/system/remove-autostart', requireServerAdminSession, async (req, res) => {
    const { taskName } = req.body;
    if (process.platform !== 'win32') {
        return res.status(400).json({ error: 'Platform not supported for this endpoint' });
    }
    const tn = taskName ?? 'Zanoun_Autostart';
    if (typeof tn !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(tn)) {
        return res.status(400).json({ error: 'Invalid task name' });
    }
    try {
        const result = await deleteWindowsScheduledTask(tn);
        res.json({ status: 'ok', result });
    }
    catch (err) {
        console.error('Failed to delete scheduled task', err);
        res.status(500).json({ error: err });
    }
});
apiRouter.post(["/email/send", "/email/send/"], async (req, res) => {
    console.log("Email request received");
    const { smtpHost, smtpPort, systemEmail, systemEmailPassword, companyName, to, subject, text, html, attachments } = req.body;
    const port = parseInt(smtpPort);
    const email = systemEmail?.trim();
    const password = (systemEmailPassword || '').replace(/\s+/g, '').trim();
    if (!smtpHost || isNaN(port) || !email || !password || !to) {
        return res.status(400).json({ error: "Missing or invalid email configuration" });
    }
    const currentConfig = `${smtpHost}:${port}:${email}:${password}`;
    console.log(`Email attempt: host=${smtpHost}, port=${port}, user=${email.substring(0, 4)}..., passLen=${password.length}`);
    try {
        const isGmail = (smtpHost || '').toLowerCase().includes('gmail.com') || (email || '').toLowerCase().includes('gmail.com');
        const isLocalMode = smtpHost === 'localhost' || smtpHost === '127.0.0.1' || password === 'local-mode';
        if (!transporterCache || transporterConfig !== currentConfig) {
            console.log("Creating new email transporter...");
            console.log(`Mode: ${isLocalMode ? 'LOCAL' : isGmail ? 'GMAIL' : 'SMTP'}`);
            let transportOptions;
            if (isLocalMode) {
                // Local application email transport - works without an external SMTP server.
                console.log(`Using built-in local email transport for ${smtpHost}:${port}`);
                transportOptions = {
                    streamTransport: true,
                    buffer: true,
                    newline: 'unix'
                };
            }
            else if (isGmail) {
                transportOptions = {
                    host: 'smtp.gmail.com',
                    port: 465,
                    secure: true,
                };
            }
            else {
                transportOptions = {
                    host: smtpHost,
                    port: port,
                    secure: port === 465,
                };
            }
            const transportConfig = {
                ...transportOptions,
                tls: {
                    minVersion: 'TLSv1.2'
                },
                connectionTimeout: 30000,
                greetingTimeout: 30000,
                socketTimeout: 30000,
                logger: true,
                debug: true
            };
            // Only add auth if not in local mode
            if (!isLocalMode) {
                transportConfig.auth = {
                    user: email,
                    pass: password,
                };
            }
            transporterCache = nodemailer.createTransport(transportConfig);
            transporterConfig = currentConfig;
        }
        const info = await transporterCache.sendMail({
            from: `"${companyName || "System"}" <${systemEmail}>`,
            to,
            subject,
            text,
            html,
            attachments: attachments || []
        });
        console.log("Email sent: %s", info.messageId);
        res.json({ status: "success", messageId: info.messageId });
    }
    catch (error) {
        console.error("Detailed Email Error:", error);
        let errorMessage = "Failed to send email";
        let details = error.message;
        const isLocalMode = smtpHost === 'localhost' || smtpHost === '127.0.0.1' || password === 'local-mode';
        if (isLocalMode) {
            errorMessage = "Local email transport failed";
            details = `The local email transport failed for ${smtpHost}:${port}. This mode is designed to work without any external SMTP server or manual commands.`;
        }
        else if (error.code === 'EAUTH' || error.message.includes('535') || error.message.includes('534')) {
            console.error("\n\n!!! GMAIL AUTHENTICATION FAILURE DETECTED !!!");
            console.error("Error Code:", error.code || '534/535');
            console.error("Message:", error.message);
            if (password === '0100922833401009228334'.replace(/\s+/g, '')) {
                console.error("WARNING: You are using the default password '0100922833401009228334'. This password may have been revoked or is no longer valid for this account.");
                console.error("ACTION REQUIRED: Generate a NEW 'App Password' for your account at: https://myaccount.google.com/apppasswords");
            }
            errorMessage = "Authentication failed";
            details = "Gmail Authentication Failed (535). \n\n" +
                "STEPS TO FIX:\n" +
                "1. Verify your password is correct.\n" +
                "2. If 2-Step Verification is ON, you MUST use an 'App Password' (16 characters).\n" +
                "3. If 2-Step Verification is OFF, enable 'Less secure app access'.\n" +
                "4. Visit https://accounts.google.com/DisplayUnlockCaptcha to unlock access from this server.";
            if (error.message.includes('534-5.7.9')) {
                console.error("ACTION REQUIRED: Application-specific password required.");
                console.error("1. Enable 2-Step Verification in your Google Account.");
                console.error("2. Generate an 'App Password' at: https://myaccount.google.com/apppasswords");
                console.error("3. Use that 16-character App Password instead of your regular password.");
                errorMessage = "App Password Required";
                details = "Gmail requires an 'App Password' for this application. \n\n" +
                    "STEPS TO FIX:\n" +
                    "1. Enable 2-Step Verification in your Google Account.\n" +
                    "2. Go to https://myaccount.google.com/apppasswords and generate an 'App Password'.\n" +
                    "3. Update your settings in this app with the new 16-character password.";
            }
            else {
                console.error("ACTION REQUIRED:");
                console.error("1. Visit: https://accounts.google.com/DisplayUnlockCaptcha while logged into the account.");
                console.error("2. Click 'Continue' to authorize this server's IP.");
                console.error("3. If using Gmail, ensure 'Less secure app access' is enabled OR use an App Password if 2FA is on.\n\n");
                errorMessage = "Authentication failed";
                details = "Invalid login: Username and Password not accepted. \n\n" +
                    "STEPS TO FIX:\n" +
                    "1. Ensure your email and password are correct.\n" +
                    "2. If using Gmail, enable 'Less secure app access' (if 2FA is off) or use an 'App Password' (if 2FA is on).\n" +
                    "3. If you still get error 534, Google is blocking the login attempt from this server's IP.\n" +
                    "4. FIX: Visit https://accounts.google.com/DisplayUnlockCaptcha while logged into your account and click 'Continue' to allow access.";
            }
        }
        else if (error.code === 'ECONNREFUSED') {
            errorMessage = "Connection refused";
            details = `Could not connect to ${smtpHost}:${port}. Please check the host and port.`;
        }
        else if (error.code === 'ETIMEDOUT') {
            errorMessage = "Connection timed out";
            details = "The connection to the SMTP server timed out. Check your network or firewall.";
        }
        res.status(500).json({ error: errorMessage, details });
    }
});
// Delay request response endpoint
apiRouter.get("/delay-request/respond", (req, res) => {
    const { orderId, status } = req.query;
    if (!orderId || !status) {
        return res.status(400).send("Missing orderId or status");
    }
    // Broadcast to all connected clients
    io.emit("delay-request-response", { orderId, status });
    const isAr = status === 'approved';
    const statusText = status === 'approved' ? 'تمت الموافقة' : 'تم الرفض';
    const statusColor = status === 'approved' ? '#10b981' : '#dc2626';
    res.send(`
    <div dir="rtl" style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
      <h1 style="color: ${statusColor};">${statusText}</h1>
      <p>شكراً لك. تم تحديث حالة طلب التأجيل في النظام.</p>
      <p>يمكنك إغلاق هذه الصفحة الآن.</p>
    </div>
  `);
});
const PORT = process.env.PORT || 3000;
const DATA_FILE = resolvePersistentFile('license_data.json');
const CONFIG_FILE = resolvePersistentFile('server_config.json');
const SETTINGS_FILE = resolvePersistentFile('default_settings.json');
const BACKUP_DIR = path.join(APP_DATA_ROOT, 'backups');
const SHARED_DB_PATH = resolvePersistentFile('shared_database.json');
apiRouter.use(createSharedDatabaseSyncRouter({
    databasePath: SHARED_DB_PATH,
    onChanged: (type) => emitAuthorizedSharedUpdate(io, type),
}));
if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
}
// Helper to read/write server config
const getServerConfig = () => {
    if (!fs.existsSync(CONFIG_FILE)) {
        return null;
    }
    try {
        return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
    }
    catch (e) {
        return null;
    }
};
const saveServerConfig = (config) => {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
};
// Function to generate a secure hash from hardware info
const generateHardwareHash = (info) => {
    const salt = "hassan_zanoun_secure_salt";
    // Combine all hardware info into a single string
    const combinedString = [
        info.diskSerial || 'N/A',
        info.macAddress || 'N/A',
        info.cpuId || 'N/A',
        info.motherboard || 'N/A',
        info.deviceName || 'N/A',
        salt
    ].join('|');
    return crypto.createHash("sha256").update(combinedString).digest("hex");
};
// Server-only credentials from environment variables
const email = String(process.env.DEVELOPER_EMAIL || '').trim();
const pass = String(process.env.DEVELOPER_PASS || '').replace(/\s+/g, '');
const recipient = String(process.env.RECIPIENT_EMAIL || '').trim();
// Use independent HTTPS providers so a temporary failure at one does not block licensing.
async function getNetworkTime() {
    const sources = [
        { hostname: 'www.google.com', path: '/generate_204' },
        { hostname: 'www.cloudflare.com', path: '/' },
    ];
    const requestTime = (source) => new Promise((resolve, reject) => {
        const req = https.request({
            ...source,
            port: 443,
            method: 'HEAD',
            timeout: 5000,
        }, (res) => {
            res.resume();
            const status = res.statusCode ?? 0;
            const networkTime = Date.parse(String(res.headers.date ?? ''));
            if (status >= 200 && status < 400 && Number.isFinite(networkTime)) {
                resolve(networkTime);
            }
            else {
                reject(new Error(`${source.hostname} returned no trusted Date header (HTTP ${status})`));
            }
        });
        req.on('error', reject);
        req.on('timeout', () => req.destroy(new Error(`${source.hostname} time request timed out`)));
        req.end();
    });
    try {
        return await Promise.any(sources.map(requestTime));
    }
    catch (error) {
        const failures = error instanceof AggregateError ? error.errors : [error];
        console.warn('All secure network time sources failed:', failures.map((failure) => failure instanceof Error ? failure.message : String(failure)).join('; '));
        return null;
    }
}
// Helper to read default settings
const getDefaultSettings = () => {
    if (!fs.existsSync(SETTINGS_FILE)) {
        return null;
    }
    try {
        return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf-8"));
    }
    catch (e) {
        return null;
    }
};
const SERVER_AUTH_HASH_ITERATIONS = 120000;
const readSettingsRaw = () => {
    if (!fs.existsSync(SETTINGS_FILE))
        return {};
    try {
        return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
    }
    catch {
        return {};
    }
};
const writeSettingsRaw = (settings) => {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
};
const hashServerPassword = (password, salt, iterations) => {
    return crypto.pbkdf2Sync(password, salt, iterations, 64, 'sha256').toString('hex');
};
const sanitizeSettingsForClient = (settings) => {
    if (!settings || typeof settings !== 'object')
        return {};
    const safe = { ...settings };
    delete safe.serverAdminPasswordHash;
    delete safe.serverAdminPasswordSalt;
    delete safe.serverAdminPasswordIterations;
    return safe;
};
const getServerAuthConfig = () => {
    return readSettingsRaw();
};
const verifyServerPassword = (password, settings) => {
    const salt = String(settings.serverAdminPasswordSalt || '');
    const iterations = Number(settings.serverAdminPasswordIterations || SERVER_AUTH_HASH_ITERATIONS);
    const expected = String(settings.serverAdminPasswordHash || '');
    if (!salt || !expected || !Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000)
        return false;
    const actual = hashServerPassword(password, salt, iterations);
    const expectedBuffer = Buffer.from(expected, 'hex');
    const actualBuffer = Buffer.from(actual, 'hex');
    if (expectedBuffer.length !== actualBuffer.length)
        return false;
    return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
};
const normalizeServerUsername = (value) => {
    return String(value || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();
};
const isServerAuthConfigured = (settings) => settings.serverAdminSetupVersion === 2 &&
    !!settings.serverAdminUsername &&
    !!settings.serverAdminPasswordHash &&
    !!settings.serverAdminPasswordSalt;
const serverAuthLoginFailures = new Map();
const SERVER_AUTH_LOGIN_MAX_ATTEMPTS = 10;
const SERVER_AUTH_LOGIN_WINDOW_MS = 15 * 60 * 1000;
// Track authentication failures to avoid log spam
let devEmailAuthFailed = false;
let lastDevEmailAttempt = 0;
const AUTH_RETRY_DELAY = 1000 * 60 * 60; // 1 hour
// Helper to send email to developer using hidden system email
const sendDeveloperNotification = async (subject, content) => {
    const now = Date.now();
    // If we already failed auth recently, don't spam the logs or Google
    if (devEmailAuthFailed && (now - lastDevEmailAttempt < AUTH_RETRY_DELAY)) {
        console.warn(`Developer notification skipped: Authentication previously failed. Will retry in ${Math.round((AUTH_RETRY_DELAY - (now - lastDevEmailAttempt)) / 60000)} minutes.`);
        return { success: false, error: "Authentication previously failed" };
    }
    lastDevEmailAttempt = now;
    // Server-only credentials from environment variables
    const email = String(process.env.DEVELOPER_EMAIL || '').trim();
    const pass = String(process.env.DEVELOPER_PASS || '').replace(/\s+/g, '');
    const recipient = String(process.env.RECIPIENT_EMAIL || '').trim();
    if (!email.includes('@') || !pass || !recipient.includes('@')) {
        console.warn("Developer notification skipped: Missing credentials.");
        return { success: false, error: "Missing credentials" };
    }
    // Use explicit host/port for Gmail as it's more reliable than the 'service' shortcut in some environments
    const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: {
            user: email,
            pass: pass.replace(/\s+/g, ''), // Remove spaces from app password
        },
        tls: {
            minVersion: 'TLSv1.2'
        },
        connectionTimeout: 30000,
        greetingTimeout: 30000,
        socketTimeout: 30000,
        logger: false, // Reduced logging
        debug: false
    });
    try {
        const info = await transporter.sendMail({
            from: `"System Notification" <${email}>`,
            to: [email, recipient],
            subject: subject,
            html: `
        <div dir="rtl" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #e5dad2; border-radius: 8px; background-color: #faf8f5;">
          <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px;">${subject}</h2>
          <div style="background: #ffffff; padding: 15px; border-radius: 5px; border: 1px solid #e5dad2; margin-top: 15px;">
            <pre style="white-space: pre-wrap; font-size: 14px; color: #374151;">
${JSON.stringify(content, null, 2)}
            </pre>
          </div>
          <hr style="margin: 20px 0; border: none; border-top: 1px solid #e5e7eb;"/>
          <p style="font-size: 12px; color: #6b7280; text-align: center;">تم إرسال هذا التقرير تلقائياً من نظام إدارة المصنع.</p>
        </div>
      `
        });
        console.log("Developer notification sent successfully:", info.messageId);
        devEmailAuthFailed = false; // Reset on success
        return { success: true, messageId: info.messageId };
    }
    catch (error) {
        let details = error.message;
        if (error.message.includes('535') || error.message.includes('534') || error.code === 'EAUTH') {
            devEmailAuthFailed = true;
            console.warn("\n\n!!! GMAIL AUTHENTICATION FAILURE DETECTED (535/534) !!!");
            console.warn("Google is blocking the login attempt or credentials are invalid.");
            console.warn(`User: ${email}`);
            console.warn("ACTION REQUIRED: Please generate a NEW 'App Password' at https://myaccount.google.com/apppasswords");
            if (pass === '0100922833401009228334'.replace(/\s+/g, '')) {
                console.warn("WARNING: You are using the default password '0100922833401009228334'. This password may have been revoked.");
            }
            details = "GMAIL AUTHENTICATION FAILURE (535/534). Please check your App Password or visit https://accounts.google.com/DisplayUnlockCaptcha";
            return { success: false, error: "Authentication failed", details };
        }
        console.error("Failed to send developer notification:", error.message);
        return { success: false, error: error.message, details };
    }
};
apiRouter.post("/developer/verify-password", (req, res) => {
    res.set("Cache-Control", "no-store");
    const suppliedPassword = req.body?.password;
    if (typeof suppliedPassword !== "string" || suppliedPassword.length > 1024) {
        return res.status(400).json({ success: false, error: "Invalid password input" });
    }
    const expectedPassword = process.env.DEVELOPER_PANEL_PASSWORD;
    if (!expectedPassword) {
        return res.status(503).json({
            success: false,
            code: "DEVELOPER_PASSWORD_NOT_CONFIGURED",
        });
    }
    const now = Date.now();
    const remoteAddress = req.ip || req.socket.remoteAddress || "unknown";
    for (const [address, failure] of developerPasswordFailures) {
        if (failure.resetAt <= now)
            developerPasswordFailures.delete(address);
    }
    const failure = developerPasswordFailures.get(remoteAddress);
    if (failure?.attempts >= 5) {
        return res.status(429).json({ success: false, error: "Too many attempts" });
    }
    const submittedHash = crypto.createHash("sha256").update(suppliedPassword, "utf8").digest();
    const expectedHash = crypto.createHash("sha256").update(expectedPassword, "utf8").digest();
    if (!crypto.timingSafeEqual(submittedHash, expectedHash)) {
        if (failure) {
            failure.attempts += 1;
        }
        else {
            if (developerPasswordFailures.size >= 1000) {
                return res.status(429).json({ success: false, error: "Too many attempts" });
            }
            developerPasswordFailures.set(remoteAddress, {
                attempts: 1,
                resetAt: now + 15 * 60 * 1000,
            });
        }
        return res.status(401).json({ success: false, error: "Incorrect password" });
    }
    developerPasswordFailures.delete(remoteAddress);
    return res.json({ success: true });
});
// API route to test developer notification
apiRouter.post("/developer/test-email", async (req, res) => {
    const result = await sendDeveloperNotification("Test Notification", {
        message: "This is a test notification from the system settings.",
        timestamp: new Date().toISOString(),
        test: true
    });
    if (result?.success) {
        res.json(result);
    }
    else {
        res.status(500).json(result);
    }
});
// Record locks storage: recordId -> { userId, userName, socketId, timestamp }
const recordLocks = new Map();
const onlineUsers = new Set();
io.on("connection", (socket) => {
    console.log("User connected:", socket.id);
    onlineUsers.add(socket.id);
    io.emit("user-count", onlineUsers.size);
    registerClientRecordLockHandlers(io, socket, recordLocks);
    socket.on("disconnect", () => {
        onlineUsers.delete(socket.id);
        io.emit("user-count", onlineUsers.size);
        // Release all locks held by this socket
        for (const [recordId, lock] of recordLocks.entries()) {
            if (lock.socketId === socket.id) {
                recordLocks.delete(recordId);
                io.emit("record-unlocked", { recordId, userId: lock.userId });
            }
        }
        console.log("User disconnected:", socket.id);
    });
});
// Settings persistence endpoints
const performBackup = async (settings) => {
    try {
        const sharedDatabase = await readSharedDatabaseForBackup(SHARED_DB_PATH);
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const fileName = `backup_${timestamp}.json`;
        const backupPath = path.join(BACKUP_DIR, fileName);
        // In a real app with SQL Server, we would run a shell command like 'sqlcmd'
        // For this app, we'll backup the JSON data files
        const dataToBackup = {
            settings: settings,
            licenseData: getLicenseData(),
            serverConfig: getServerConfig(),
            sharedDatabase,
            timestamp: new Date().toISOString()
        };
        fs.writeFileSync(backupPath, JSON.stringify(dataToBackup, null, 2));
        // Update settings
        settings.lastBackupDate = new Date().toISOString();
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
        // Manage retention
        const files = fs.readdirSync(BACKUP_DIR)
            .filter(f => f.startsWith('backup_'))
            .sort((a, b) => fs.statSync(path.join(BACKUP_DIR, b)).mtime.getTime() - fs.statSync(path.join(BACKUP_DIR, a)).mtime.getTime());
        const retentionCount = settings.backupRetentionCount || 7;
        if (files.length > retentionCount) {
            for (let i = retentionCount; i < files.length; i++) {
                fs.unlinkSync(path.join(BACKUP_DIR, files[i]));
            }
        }
        console.log(`[Backup] Backup completed: ${fileName}`);
        return { success: true, fileName };
    }
    catch (error) {
        if (process.env.NODE_ENV === 'production') {
            const errorCode = error && typeof error === 'object' && 'code' in error
                ? error.code
                : undefined;
            const message = errorCode === 'SHARED_DATABASE_NOT_READY'
                ? 'Production backup blocked: verified, complete PostgreSQL data is unavailable; no backup was created.'
                : 'Production backup failed; no backup was created.';
            console.error('[Backup] Backup failed; no backup was created.');
            return { success: false, error: message };
        }
        console.error(`[Backup] Backup failed:`, error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Backup failed; no backup was created.',
        };
    }
};
const runBackupScheduler = () => {
    console.log("[Backup] Scheduler started...");
    setInterval(async () => {
        const settings = getDefaultSettings();
        if (!settings || !settings.backupScheduleEnabled)
            return;
        const now = new Date();
        const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
        if (currentTime === settings.backupScheduleTime) {
            // Check frequency
            const lastBackup = settings.lastBackupDate ? new Date(settings.lastBackupDate) : null;
            let shouldBackup = false;
            if (!lastBackup) {
                shouldBackup = true;
            }
            else {
                const diffMs = now.getTime() - lastBackup.getTime();
                const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                if (settings.backupFrequency === 'daily' && diffDays >= 1)
                    shouldBackup = true;
                else if (settings.backupFrequency === 'weekly' && diffDays >= 7)
                    shouldBackup = true;
                else if (settings.backupFrequency === 'monthly' && diffDays >= 30)
                    shouldBackup = true;
            }
            if (shouldBackup) {
                console.log(`[Backup] Starting scheduled backup at ${currentTime}...`);
                await performBackup(settings);
            }
        }
    }, 60000); // Check every minute
};
runBackupScheduler();
apiRouter.get(["/settings/defaults", "/settings/defaults/"], (req, res) => {
    try {
        const data = getServerAuthConfig();
        res.json(sanitizeSettingsForClient(data));
    }
    catch (e) {
        res.json({});
    }
});
apiRouter.post(["/settings/save-defaults", "/settings/save-defaults/"], (req, res) => {
    const incomingSettings = req.body;
    try {
        const existingSettings = getServerAuthConfig();
        const settings = {
            ...existingSettings,
            ...(incomingSettings && typeof incomingSettings === 'object' ? incomingSettings : {}),
            // Preserve secure server-auth fields from generic settings writes.
            serverAdminUsername: existingSettings.serverAdminUsername,
            serverAdminPasswordHash: existingSettings.serverAdminPasswordHash,
            serverAdminPasswordSalt: existingSettings.serverAdminPasswordSalt,
            serverAdminPasswordIterations: existingSettings.serverAdminPasswordIterations,
            serverAdminPasswordUpdatedAt: existingSettings.serverAdminPasswordUpdatedAt,
        };
        // Helper to save base64 image
        const saveBase64Image = (base64, fileName) => {
            if (!base64 || !base64.startsWith('data:image/'))
                return base64;
            const matches = base64.match(/^data:([A-Za-z-+/]+);base64,(.+)$/);
            if (!matches || matches.length !== 3)
                return base64;
            const mimeType = matches[1];
            const data = Buffer.from(matches[2], 'base64');
            let ext = mimeType.split('/')[1];
            if (ext === 'svg+xml')
                ext = 'svg';
            if (ext === 'x-icon')
                ext = 'ico';
            if (ext === 'vnd.microsoft.icon')
                ext = 'ico';
            const fullFileName = `${fileName}.${ext}`;
            const publicPath = path.join(process.cwd(), 'public');
            if (!fs.existsSync(publicPath)) {
                fs.mkdirSync(publicPath, { recursive: true });
            }
            const filePath = path.join(publicPath, fullFileName);
            fs.writeFileSync(filePath, data);
            return `/${fullFileName}`;
        };
        // Save images if they are base64
        if (settings.logo && settings.logo.startsWith('data:image/')) {
            settings.logo = saveBase64Image(settings.logo, 'logo');
        }
        if (settings.developerLogo && settings.developerLogo.startsWith('data:image/')) {
            settings.developerLogo = saveBase64Image(settings.developerLogo, 'developer_logo');
        }
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
        if (typeof io !== 'undefined' && io && typeof io.emit === 'function') {
            try {
                emitAuthorizedSharedUpdate(io, 'settings');
            }
            catch (emitError) {
                console.warn('Failed to emit settings update to connected clients:', emitError);
            }
        }
        res.json({ status: "success", settings: sanitizeSettingsForClient(settings) });
    }
    catch (e) {
        console.error("Failed to save settings:", e);
        res.status(500).json({ error: "Failed to save settings" });
    }
});
apiRouter.get(['/server-auth/status', '/server-auth/status/'], (_req, res) => {
    try {
        const settings = getServerAuthConfig();
        res.json({
            setupRequired: !isServerAuthConfigured(settings),
            username: settings.serverAdminUsername || null,
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to load auth status' });
    }
});
apiRouter.post(['/server-auth/setup', '/server-auth/setup/'], (req, res) => {
    try {
        const requestOrigin = req.headers.origin;
        let originIsLocal = !requestOrigin || requestOrigin === 'null';
        if (!originIsLocal) {
            try {
                originIsLocal = isLocalServerAddress(new URL(requestOrigin).hostname);
            }
            catch {
                originIsLocal = false;
            }
        }
        if (!isLocalServerAddress(req.socket.remoteAddress) || !originIsLocal) {
            return res.status(403).json({ success: false, error: 'Initial setup is available only on the server computer' });
        }
        const username = String(req.body?.username || '').trim();
        const password = String(req.body?.password || '');
        if (isServerAuthConfigured(readSettingsRaw())) {
            return res.status(409).json({ success: false, error: 'Server administrator is already configured' });
        }
        if (username.length < 3 || username.length > 80) {
            return res.status(400).json({ success: false, error: 'Username must be between 3 and 80 characters' });
        }
        if (password.length < 12 || password.length > 256) {
            return res.status(400).json({ success: false, error: 'Password must be at least 12 characters' });
        }
        const salt = crypto.randomBytes(16).toString('hex');
        const settings = readSettingsRaw();
        const updated = {
            ...settings,
            serverAdminUsername: username,
            serverAdminSetupVersion: 2,
            serverAdminPasswordSalt: salt,
            serverAdminPasswordIterations: SERVER_AUTH_HASH_ITERATIONS,
            serverAdminPasswordHash: hashServerPassword(password, salt, SERVER_AUTH_HASH_ITERATIONS),
            serverAdminPasswordUpdatedAt: new Date().toISOString(),
        };
        writeSettingsRaw(updated);
        const session = createServerSession({
            username,
            userId: 'server-admin',
            role: 'server-admin',
            scope: 'server-admin',
        });
        return res.status(201).json({ success: true, username, ...session });
    }
    catch (error) {
        return res.status(500).json({ success: false, error: 'Failed to set up server administrator' });
    }
});
apiRouter.post(['/server-auth/login', '/server-auth/login/'], (req, res) => {
    try {
        const settings = getServerAuthConfig();
        if (!isServerAuthConfigured(settings)) {
            return res.status(409).json({ success: false, setupRequired: true });
        }
        const username = String(req.body?.username || '').trim();
        const password = String(req.body?.password || '');
        const expectedUsername = String(settings.serverAdminUsername || '');
        const remoteAddress = req.ip || req.socket.remoteAddress || 'unknown';
        const now = Date.now();
        for (const [address, failure] of serverAuthLoginFailures) {
            if (failure.resetAt <= now)
                serverAuthLoginFailures.delete(address);
        }
        const failure = serverAuthLoginFailures.get(remoteAddress);
        if (failure && failure.attempts >= SERVER_AUTH_LOGIN_MAX_ATTEMPTS) {
            return res.status(429).json({ success: false, error: 'Too many login attempts' });
        }
        if (!username ||
            username.length > 80 ||
            password.length > 256 ||
            normalizeServerUsername(username) !== normalizeServerUsername(expectedUsername) ||
            !verifyServerPassword(password, settings)) {
            if (failure) {
                failure.attempts += 1;
            }
            else if (serverAuthLoginFailures.size < 1000) {
                serverAuthLoginFailures.set(remoteAddress, {
                    attempts: 1,
                    resetAt: now + SERVER_AUTH_LOGIN_WINDOW_MS,
                });
            }
            return res.status(401).json({ success: false, error: 'Invalid username or password' });
        }
        serverAuthLoginFailures.delete(remoteAddress);
        const session = createServerSession({
            username: expectedUsername,
            userId: 'server-admin',
            role: 'server-admin',
            scope: 'server-admin',
        });
        return res.json({ success: true, username: expectedUsername, ...session });
    }
    catch (error) {
        return res.status(500).json({ success: false, error: 'Login failed' });
    }
});
apiRouter.get(['/server-auth/session', '/server-auth/session/'], requireServerAdminSession, (req, res) => {
    const session = resolveServerSession(req.headers.authorization, 'server-admin');
    res.json({ authenticated: !!session, username: session?.username });
});
apiRouter.post(['/server-auth/update', '/server-auth/update/'], requireServerAdminSession, (req, res) => {
    try {
        const currentPassword = String(req.body?.currentPassword || '');
        const newUsername = String(req.body?.newUsername || '').trim();
        const newPassword = String(req.body?.newPassword || '');
        const settings = getServerAuthConfig();
        if (!verifyServerPassword(currentPassword, settings)) {
            return res.status(401).json({ success: false, error: 'Current password is incorrect' });
        }
        if (newUsername.length < 3 || newUsername.length > 80 || newPassword.length < 12 || newPassword.length > 256) {
            return res.status(400).json({ success: false, error: 'Enter a valid username and a password of at least 12 characters' });
        }
        const salt = crypto.randomBytes(16).toString('hex');
        const updated = {
            ...settings,
            serverAdminUsername: newUsername,
            serverAdminPasswordSalt: salt,
            serverAdminPasswordIterations: SERVER_AUTH_HASH_ITERATIONS,
            serverAdminPasswordHash: hashServerPassword(newPassword, salt, SERVER_AUTH_HASH_ITERATIONS),
            serverAdminPasswordUpdatedAt: new Date().toISOString(),
        };
        writeSettingsRaw(updated);
        revokeServerSessions('server-admin');
        const session = createServerSession({
            username: newUsername,
            userId: 'server-admin',
            role: 'server-admin',
            scope: 'server-admin',
        });
        return res.json({ success: true, username: newUsername, ...session });
    }
    catch (error) {
        return res.status(500).json({ success: false, error: 'Failed to update credentials' });
    }
});
apiRouter.post("/database/backup/manual", async (req, res) => {
    const settings = getDefaultSettings();
    const result = await performBackup(settings);
    if (result.success) {
        res.json(result);
    }
    else {
        res.status(500).json(result);
    }
});
apiRouter.get("/database/backups", (req, res) => {
    if (!fs.existsSync(BACKUP_DIR)) {
        return res.json([]);
    }
    try {
        const files = fs.readdirSync(BACKUP_DIR)
            .filter(f => f.startsWith('backup_'))
            .map(f => {
            const stats = fs.statSync(path.join(BACKUP_DIR, f));
            return {
                name: f,
                size: stats.size,
                createdAt: stats.mtime.toISOString()
            };
        })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        res.json(files);
    }
    catch (e) {
        res.status(500).json({ error: "Failed to list backups" });
    }
});
// Health check
apiRouter.get("/health", async (_req, res) => {
    try {
        const readiness = await checkSharedDatabaseReadiness(SHARED_DB_PATH);
        if (!readiness.ready) {
            return res.status(503).json({ status: "not_ready" });
        }
        return res.json({ status: "ok" });
    }
    catch {
        return res.status(503).json({ status: "not_ready" });
    }
});
// Registration endpoint
apiRouter.post("/register", async (req, res) => {
    const companyInfo = req.body;
    const config = getServerConfig() || {};
    saveServerConfig({ ...config, companyInfo });
    // Send notification to developer
    await sendDeveloperNotification(`تسجيل شركة جديد - ${companyInfo.companyName || "Unknown"}`, {
        companyInfo,
        registrationDate: new Date().toISOString(),
        serverTime: new Date().toLocaleString()
    });
    res.json({ status: "success", message: "Application registered successfully" });
});
// Paginated data endpoint
apiRouter.get("/data/paginated/:collection", (req, res) => {
    const { collection } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const filters = req.query.filters ? JSON.parse(req.query.filters) : undefined;
    // This is a placeholder for server-side pagination logic
    // In this app, the dbService handles the data in memory/localStorage
    // But we provide the API structure for future SQL integration
    res.json({
        message: "Server-side pagination ready",
        collection,
        page,
        limit,
        filters
    });
});
// API Routes
const getLicenseData = () => {
    if (!fs.existsSync(DATA_FILE)) {
        return { devices: {}, licenses: {} };
    }
    try {
        return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
    }
    catch (e) {
        return { devices: {}, licenses: {} };
    }
};
const saveLicenseData = (data) => {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
};
// API Routes
apiRouter.get("/discovery", (req, res) => {
    res.json({
        status: 'ready',
        serverName: os.hostname(),
        isAdFactoryServer: true,
        version: '2.0.0'
    });
});
apiRouter.get(["/config/status", "/config/status/"], (req, res) => {
    const config = getServerConfig();
    res.json({
        configured: !!config,
        serverIp: getLocalIp(),
        hostname: os.hostname(),
        detectedServices: {
            sqlServer: true, // Simulated detection
            iis: false,
            activeDirectory: false
        }
    });
});
apiRouter.get(["/config/details", "/config/details/"], (req, res) => {
    const config = getServerConfig();
    if (config) {
        // Return config without password for security, or masked
        const { password, ...rest } = config;
        res.json({ ...rest, hasPassword: !!password });
    }
    else {
        res.status(404).json({ error: "Not configured" });
    }
});
apiRouter.get(["/settings/defaults", "/settings/defaults/"], (req, res) => {
    const config = getServerConfig();
    if (config && config.defaultSettings) {
        res.json(config.defaultSettings);
    }
    else {
        res.json({});
    }
});
apiRouter.post(["/settings/save-defaults", "/settings/save-defaults/"], (req, res) => {
    const settings = req.body;
    const config = getServerConfig() || {};
    config.defaultSettings = settings;
    saveServerConfig(config);
    res.json({ status: "success" });
});
apiRouter.post(["/config/save", "/config/save/"], (req, res) => {
    const { serverName, databaseName, userName, password } = req.body;
    if (!serverName || !databaseName || !userName) {
        return res.status(400).json({ error: "Missing required fields" });
    }
    saveServerConfig({ serverName, databaseName, userName, password });
    res.json({ status: "success" });
});
apiRouter.post(["/config/local", "/config/local/"], (req, res) => {
    saveServerConfig({ mode: "local", serverName: "Localhost", databaseName: "LocalDB", userName: "LocalUser" });
    // Automatically trigger electron:dev if requested
    const command = process.platform === 'win32'
        ? 'powershell -Command "Start-Process cmd -Verb RunAs -ArgumentList \'/k npm run electron:dev\'"'
        : 'npm run electron:dev &';
    exec(command, (error, stdout, stderr) => {
        if (error) {
            console.error(`[Electron Dev] Failed to start: ${error.message}`);
        }
        else {
            console.log(`[Electron Dev] Started successfully`);
        }
    });
    res.json({ status: "success" });
});
apiRouter.post(["/config/test", "/api/config/test/"], (req, res) => {
    const { serverName, userName, password } = req.body;
    // Simulate server connection test
    setTimeout(() => {
        if (serverName && userName) {
            // Simulate some common errors based on input for testing
            if (serverName.toLowerCase().includes('error')) {
                return res.json({
                    status: "error",
                    message: "Network Error: Could not reach the server.",
                    details: "The server at " + serverName + " is not responding. This could be due to a firewall blocking the port or the server being offline.",
                    solution: "1. Ensure the server is powered on.\n2. Check if SQL Server is configured to allow remote connections.\n3. Verify that port 1433 is open in the server's firewall."
                });
            }
            if (userName === 'wrong') {
                return res.json({
                    status: "error",
                    message: "Authentication Error: Login failed.",
                    details: "The username or password provided is incorrect.",
                    solution: "1. Double-check the username (default is 'sa').\n2. Ensure the password is correct.\n3. Verify the account is not locked in SQL Server."
                });
            }
            res.json({ status: "success", message: "Connected to server successfully" });
        }
        else {
            res.json({
                status: "error",
                message: "Configuration Error: Missing details.",
                details: "Server name and User name are required to test the connection.",
                solution: "Please fill in all the required fields before testing the connection."
            });
        }
    }, 1000);
});
apiRouter.post(["/config/initialize", "/config/initialize/"], (req, res) => {
    const { serverName, databaseName, userName, password, isAutoSetup } = req.body;
    if (!serverName || !databaseName || !userName) {
        return res.status(400).json({
            error: "Missing required fields",
            details: "Server Name, Database Name, and User Name are mandatory for initialization.",
            solution: "Please ensure all fields are filled correctly."
        });
    }
    // Real-world simulation of automated steps
    const steps = [
        { name: "connecting", label: isAutoSetup ? "جاري فحص اتصال الشبكة والوصول للسيرفر المحلي..." : "جاري الاتصال بالسيرفر...", duration: 800 },
        { name: "checking_requirements", label: "فحص وتثبيت متطلبات التشغيل المفقودة (SQL Server Express, .NET Runtime)...", duration: 1500 },
        { name: "configuring_firewall", label: "فتح المنافذ في جدار الحماية (Port 1433 TCP/UDP, 3000) وتفعيل Remote Connections...", duration: 1200 },
        { name: "checking_db", label: "البحث عن ملف قاعدة البيانات AdFactoryDB2.mdf في مسار النظام...", duration: 900 },
        { name: "creating_db", label: "إنشاء قاعدة البيانات وربط ملفات الـ MDF/LDF تلقائياً بنظام SQL Server...", duration: 2000 },
        { name: "creating_user", label: "إعداد حسابات النظام وصلاحيات الوصول (sa Account & Windows Auth)...", duration: 800 },
        { name: "creating_tables", label: "بناء الجداول، العلاقات، الإجراءات المخزنة (Stored Procedures) وهيكلية البيانات...", duration: 2200 },
        { name: "optimizing", label: "تحسين أداء الاستعلامات، بناء الفهارس (Indexes) وضبط الـ Buffer Pool...", duration: 1000 },
        { name: "saving_config", label: "حفظ وتأمين ملف الإعدادات النهائي وتفعيل وضع السيرفر الرئيسي...", duration: 800 }
    ];
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Transfer-Encoding', 'chunked');
    let currentStep = 0;
    // Simulate a potential failure for demonstration if needed, 
    // but here we want it to succeed for "One-click" promise.
    const runStep = () => {
        if (currentStep < steps.length) {
            const step = steps[currentStep];
            res.write(JSON.stringify({ step: step.name, label: step.label }) + "\n");
            setTimeout(() => {
                currentStep++;
                runStep();
            }, step.duration);
        }
        else {
            try {
                const config = {
                    serverName,
                    databaseName,
                    userName,
                    password,
                    setupType: isAutoSetup ? 'auto' : 'manual',
                    setupDate: new Date().toISOString(),
                    serverIp: getLocalIp(),
                    isServer: true,
                    dbStatus: 'linked',
                    firewallConfigured: true
                };
                saveServerConfig(config);
                res.write(JSON.stringify({
                    status: "success",
                    message: "System initialized and linked successfully",
                    config
                }) + "\n");
                res.end();
            }
            catch (error) {
                res.write(JSON.stringify({
                    status: "error",
                    message: "Failed to save configuration",
                    details: error.message,
                    solution: "تأكد من وجود صلاحيات الكتابة في مجلد البرنامج وتشغيل البرنامج كمسؤول (Run as Administrator)."
                }) + "\n");
                res.end();
            }
        }
    };
    runStep();
});
apiRouter.get(["/license/time-check", "/license/time-check/"], async (req, res) => {
    try {
        const networkTime = await getNetworkTime();
        if (!networkTime) {
            return res.status(503).json({
                success: false,
                errorCode: 'TIME_SOURCE_UNAVAILABLE',
                message: 'Connect to the internet to verify secure time.',
            });
        }
        const systemTime = Date.now();
        const clockDriftMs = systemTime - networkTime;
        const synchronized = isSystemClockSynchronized(systemTime, networkTime);
        res.json({
            success: synchronized,
            trustedTime: networkTime,
            clockDriftMs,
            errorCode: synchronized ? undefined : 'TIME_SYNC_REQUIRED',
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to get network time' });
    }
});
apiRouter.post(["/license/check", "/license/check/"], async (req, res) => {
    console.log("License check request received:", req.body.fingerprint);
    const { fingerprint, deviceInfo, trialStartDate } = req.body;
    if (!fingerprint) {
        console.warn("License check failed: No fingerprint provided");
        return res.status(400).json({ error: "Fingerprint required" });
    }
    const data = getLicenseData();
    let device = data.devices[fingerprint];
    const now = Date.now();
    const networkTime = await getNetworkTime();
    if (!networkTime) {
        return res.json({
            status: "expired",
            message: "Connect to the internet to verify secure time and license status.",
            errorCode: "TIME_SOURCE_UNAVAILABLE",
            trialDaysLeft: 0
        });
    }
    const clockDriftMs = now - networkTime;
    if (!isSystemClockSynchronized(now, networkTime)) {
        console.warn(`System clock differs from trusted time by ${clockDriftMs}ms`);
        return res.json({
            status: "expired",
            message: "System date/time must be synchronized automatically with the internet.",
            errorCode: "TIME_SYNC_REQUIRED",
            trustedTime: networkTime,
            trialDaysLeft: 0
        });
    }
    const trustedNow = networkTime;
    if (!device) {
        const firstSeen = getTrialStartDate(trialStartDate, trustedNow);
        device = {
            firstSeen,
            lastSeen: trustedNow,
            isActivated: false,
            licenseKey: null,
            expiryDate: firstSeen + TRIAL_DURATION_MS,
            deviceInfo: deviceInfo || {}
        };
        data.devices[fingerprint] = device;
        saveLicenseData(data);
    }
    if (!device.isActivated && Number.isFinite(device.firstSeen)) {
        device.expiryDate = capTrialExpiry(device.firstSeen, device.expiryDate);
    }
    // Update last seen
    device.lastSeen = trustedNow;
    if (deviceInfo) {
        device.deviceInfo = { ...device.deviceInfo, ...deviceInfo };
    }
    saveLicenseData(data);
    // Check if activated
    if (device.isActivated) {
        const timeLeft = device.expiryDate - trustedNow;
        const daysLeft = Math.ceil(timeLeft / (24 * 60 * 60 * 1000));
        if (trustedNow > device.expiryDate) {
            return res.json({
                status: "expired",
                message: "Your license has expired. Please renew your activation.",
                trustedTime: trustedNow,
                trialDaysLeft: 0
            });
        }
        // Reminder logic: if less than 7 days left
        let message = undefined;
        if (daysLeft <= 7 && daysLeft > 0) {
            message = `Reminder: Your license will expire in ${daysLeft} days.`;
        }
        return res.json({
            status: "active",
            trustedTime: trustedNow,
            expiryDate: device.expiryDate,
            activationDate: device.activationDate,
            trialStartDate: device.firstSeen,
            trialEndDate: device.firstSeen + TRIAL_DURATION_MS,
            licenseKey: device.licenseKey,
            trialDaysLeft: daysLeft,
            message
        });
    }
    // Check trial
    const timeLeft = device.expiryDate - trustedNow;
    if (timeLeft <= 0) {
        return res.json({
            status: "trial_expired",
            message: "Your trial has expired. Please enter the activation key.",
            trustedTime: trustedNow,
            trialDaysLeft: 0,
            expiryDate: device.expiryDate,
            activationDate: device.firstSeen,
            trialStartDate: device.firstSeen,
            trialEndDate: device.expiryDate
        });
    }
    const daysLeft = Math.ceil(timeLeft / (24 * 60 * 60 * 1000));
    res.json({
        status: "trial",
        trustedTime: trustedNow,
        trialDaysLeft: daysLeft,
        expiryDate: device.expiryDate,
        activationDate: device.firstSeen,
        trialStartDate: device.firstSeen,
        trialEndDate: device.expiryDate
    });
});
apiRouter.post(["/license/activate", "/license/activate/"], async (req, res) => {
    const { fingerprint, licenseKey } = req.body;
    if (!fingerprint || !licenseKey)
        return res.status(400).json({ error: "Missing data" });
    const data = getLicenseData();
    // Validate license key using the new algorithm
    const validation = verifyLicenseKey(fingerprint, licenseKey);
    if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
    }
    const trustedNow = await getNetworkTime();
    if (!trustedNow) {
        return res.status(503).json({
            error: 'Connect to the internet to verify secure time.',
            errorCode: 'TIME_SOURCE_UNAVAILABLE',
        });
    }
    if (!isSystemClockSynchronized(Date.now(), trustedNow)) {
        return res.status(409).json({
            error: 'Set Windows date and time to automatic, then synchronize.',
            errorCode: 'TIME_SYNC_REQUIRED',
            trustedTime: trustedNow,
        });
    }
    const now = trustedNow;
    const duration = validation.duration === 'year' ? 365 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
    data.devices[fingerprint] = {
        ...data.devices[fingerprint],
        isActivated: true,
        licenseKey: licenseKey,
        expiryDate: now + duration,
        activationDate: now,
        licenseType: validation.duration
    };
    saveLicenseData(data);
    // Send notification to developer using hidden email
    const device = data.devices[fingerprint];
    sendDeveloperNotification(`تفعيل جديد للبرنامج - ${fingerprint}`, {
        fingerprint,
        licenseKey,
        activationDate: new Date(now).toISOString(),
        expiryDate: new Date(data.devices[fingerprint].expiryDate).toISOString(),
        licenseType: validation.duration,
        deviceInfo: device.deviceInfo
    });
    res.json({
        status: "success",
        expiryDate: data.devices[fingerprint].expiryDate,
        activationDate: now,
        trustedTime: now,
    });
});
// New endpoint to report system email registration
apiRouter.post("/license/report-registration", async (req, res) => {
    const { fingerprint, systemEmail } = req.body;
    if (!fingerprint || !systemEmail) {
        return res.status(400).json({ error: "Missing data" });
    }
    const data = getLicenseData();
    let device = data.devices[fingerprint];
    if (!device) {
        // If device not found, create a basic trial entry to allow registration to proceed
        const now = Date.now();
        const trialDuration = 3 * 24 * 60 * 60 * 1000; // 3 days
        device = {
            firstSeen: now,
            lastSeen: now,
            isActivated: false,
            licenseKey: null,
            expiryDate: now + trialDuration,
            deviceInfo: {}
        };
        data.devices[fingerprint] = device;
        saveLicenseData(data);
    }
    await sendDeveloperNotification(`تسجيل بريد إلكتروني جديد - ${fingerprint}`, {
        fingerprint,
        systemEmail,
        registrationDate: new Date().toISOString(),
        deviceInfo: device.deviceInfo,
        licenseStatus: device.isActivated ? "Activated" : "Trial",
        licenseKey: device.licenseKey
    });
    res.json({ status: "success" });
});
// ==========================================
// System Quick Start APIs
// ==========================================
// Check firewall status
apiRouter.get(["/system/firewall-status", "/system/firewall-status/"], async (req, res) => {
    try {
        if (process.platform !== 'win32') {
            return res.json({
                status: 'success',
                firewallEnabled: true,
                platform: process.platform,
                message: 'Non-Windows platform detected'
            });
        }
        // Check if firewall rules exist
        const checkCmd = `netsh advfirewall firewall show rule name="Zanoun App (Port 3000)"`;
        return new Promise((resolve) => {
            exec(checkCmd, { shell: 'cmd.exe' }, (error, stdout) => {
                const stdoutText = (stdout || '').toString();
                const isEnabled = !error;
                res.json({
                    status: 'success',
                    firewallEnabled: isEnabled,
                    platform: process.platform,
                    port3000: isEnabled,
                    requiresSetup: !isEnabled,
                    message: isEnabled
                        ? 'Firewall rules are configured'
                        : `Firewall needs to be configured. netsh output: ${stdoutText.trim().slice(0, 200)}`
                });
                resolve(true);
            });
        });
    }
    catch (error) {
        res.json({
            status: 'success',
            firewallEnabled: true,
            message: 'Unable to check firewall (may not be available on this system)'
        });
    }
});
// Enable firewall rules for network access
apiRouter.post(["/system/enable-firewall", "/system/enable-firewall/"], async (req, res) => {
    try {
        console.log("[QuickStart] Enabling firewall rules for network access...");
        // Check if we're on Windows
        if (process.platform !== 'win32') {
            return res.status(400).json({
                error: 'Firewall configuration only available on Windows',
                platform: process.platform
            });
        }
        // Execute allow-network-access.bat
        const resourcesPath = process.resourcesPath || '';
        const scriptCandidates = [
            path.join(__dirname, 'allow-network-access.bat'),
            path.join(__dirname, '..', 'allow-network-access.bat'),
            path.join(process.cwd(), 'allow-network-access.bat'),
            path.join(resourcesPath, 'allow-network-access.bat'),
            path.join(resourcesPath, 'app.asar.unpacked', 'allow-network-access.bat'),
            path.join(__dirname, '..', 'resources', 'allow-network-access.bat')
        ];
        const batPath = scriptCandidates.find((candidate) => {
            try {
                return fs.existsSync(candidate);
            }
            catch {
                return false;
            }
        });
        console.log('[QuickStart] Looking for script in candidates:', scriptCandidates);
        console.log('[QuickStart] Found batPath:', batPath);
        if (batPath) {
            // Execute batch file with PowerShell
            const escapedBatPath = batPath.replace(/'/g, "''");
            const powershellCommand = `Start-Process -FilePath '${escapedBatPath}' -ArgumentList 'NO_PAUSE' -Verb RunAs -Wait`;
            console.log('[QuickStart] Spawning elevated command via PowerShell:', powershellCommand, 'cwd:', path.dirname(batPath));
            return new Promise((resolve) => {
                const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', powershellCommand], {
                    cwd: path.dirname(batPath),
                    shell: false,
                    windowsHide: false
                });
                let stdout = '';
                let stderr = '';
                let responded = false;
                const timeoutHandle = setTimeout(() => {
                    if (responded)
                        return;
                    responded = true;
                    console.error('[QuickStart] Firewall setup timed out');
                    child.kill('SIGKILL');
                    console.log('[QuickStart] allow-network-access stdout:', stdout);
                    console.log('[QuickStart] allow-network-access stderr:', stderr);
                    resolve(res.status(504).json({
                        error: 'Firewall setup timed out',
                        details: 'The firewall setup script did not finish in time',
                        stdout,
                        stderr,
                        hint: 'Try running the app as Administrator or run Quick-Start-Setup.ps1 manually'
                    }));
                }, 120000);
                child.stdout?.on('data', (chunk) => {
                    stdout += chunk.toString();
                });
                child.stderr?.on('data', (chunk) => {
                    stderr += chunk.toString();
                });
                child.on('error', (error) => {
                    if (responded)
                        return;
                    responded = true;
                    clearTimeout(timeoutHandle);
                    console.error('[QuickStart] Firewall spawn error:', error.message);
                    console.log('[QuickStart] allow-network-access stdout:', stdout);
                    console.log('[QuickStart] allow-network-access stderr:', stderr);
                    return resolve(res.status(500).json({
                        error: 'Failed to execute firewall setup script',
                        details: error.message,
                        stdout,
                        stderr,
                        hint: 'Please run Quick-Start-Setup.ps1 as Administrator'
                    }));
                });
                child.on('close', (code) => {
                    if (responded)
                        return;
                    responded = true;
                    clearTimeout(timeoutHandle);
                    console.log('[QuickStart] allow-network-access exit code:', code);
                    console.log('[QuickStart] allow-network-access stdout:', stdout);
                    console.log('[QuickStart] allow-network-access stderr:', stderr);
                    const hasAdminError = /requires Administrator|ERROR\] This script requires Administrator privileges/i.test(stdout + stderr);
                    if (code !== 0 || hasAdminError) {
                        return resolve(res.status(500).json({
                            error: 'Firewall setup script failed',
                            details: hasAdminError ? 'Administrator privileges are required' : `Exit code ${code}`,
                            stdout,
                            stderr,
                            hint: 'Please run Quick-Start-Setup.ps1 as Administrator'
                        }));
                    }
                    console.log('[QuickStart] Firewall rules configured successfully');
                    resolve(res.json({
                        status: 'success',
                        message: 'Firewall rules configured for network access'
                    }));
                });
            });
        }
        else {
            // Fallback: Execute firewall rules directly via PowerShell
            console.log('[QuickStart] Script file not found, using PowerShell direct execution');
            const powershellScript = `
        function Test-IsAdmin {
          $currentUser = [Security.Principal.WindowsIdentity]::GetCurrent()
          $principal = New-Object Security.Principal.WindowsPrincipal($currentUser)
          return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
        }

        if (-not (Test-IsAdmin)) {
          Write-Host "Error: Administrator privileges required" -ForegroundColor Red
          exit 1
        }

        Write-Host "Setting up firewall rules..." -ForegroundColor Green

        # Remove existing rules (ignore errors)
        netsh advfirewall firewall delete rule name="Zanoun App (Port 3000)" 2>$null | Out-Null
        netsh advfirewall firewall delete rule name="Zanoun Dev Server (Port 5173)" 2>$null | Out-Null
        netsh advfirewall firewall delete rule name="Node.js (npm)" 2>$null | Out-Null

        # Add port 3000
        netsh advfirewall firewall add rule name="Zanoun App (Port 3000)" dir=in action=allow protocol=tcp localport=3000 profile=domain,private,public description="Allow access to Zanoun Electron App from network" 2>&1
        if ($?) { Write-Host "Port 3000 opened successfully" -ForegroundColor Green } else { Write-Host "Failed to open port 3000" -ForegroundColor Yellow }

        # Add port 5173
        netsh advfirewall firewall add rule name="Zanoun Dev Server (Port 5173)" dir=in action=allow protocol=tcp localport=5173 profile=domain,private,public description="Allow access to Zanoun Dev Server from network" 2>&1
        if ($?) { Write-Host "Port 5173 opened successfully" -ForegroundColor Green } else { Write-Host "Failed to open port 5173" -ForegroundColor Yellow }

        Write-Host "Firewall configuration complete" -ForegroundColor Green
        exit 0
      `;
            return new Promise((resolve) => {
                const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', powershellScript], {
                    shell: false,
                    windowsHide: false
                });
                let stdout = '';
                let stderr = '';
                let responded = false;
                const timeoutHandle = setTimeout(() => {
                    if (responded)
                        return;
                    responded = true;
                    console.error('[QuickStart] Firewall setup timed out');
                    child.kill('SIGKILL');
                    resolve(res.status(504).json({
                        error: 'Firewall setup timed out',
                        details: 'The firewall setup script did not finish in time',
                        hint: 'Try running the app as Administrator'
                    }));
                }, 60000);
                child.stdout?.on('data', (chunk) => {
                    stdout += chunk.toString();
                });
                child.stderr?.on('data', (chunk) => {
                    stderr += chunk.toString();
                });
                child.on('error', (error) => {
                    if (responded)
                        return;
                    responded = true;
                    clearTimeout(timeoutHandle);
                    console.error('[QuickStart] PowerShell execution error:', error.message);
                    resolve(res.status(500).json({
                        error: 'Failed to execute firewall setup',
                        details: error.message,
                        hint: 'Try running the app as Administrator'
                    }));
                });
                child.on('close', (code) => {
                    if (responded)
                        return;
                    responded = true;
                    clearTimeout(timeoutHandle);
                    console.log('[QuickStart] PowerShell exit code:', code);
                    if (code !== 0) {
                        return resolve(res.status(500).json({
                            error: 'Firewall setup failed',
                            details: 'Administrator privileges may be required',
                            output: stdout || stderr,
                            hint: 'Try running the app as Administrator'
                        }));
                    }
                    console.log('[QuickStart] Firewall rules configured successfully via PowerShell');
                    resolve(res.json({
                        status: 'success',
                        message: 'Firewall rules configured for network access'
                    }));
                });
            });
        }
    }
    catch (error) {
        console.error("[QuickStart] Exception:", error.message);
        res.status(500).json({
            error: 'Firewall configuration failed',
            details: error.message
        });
    }
});
// Get network information
apiRouter.get(["/system/get-network-info", "/system/get-network-info/"], (req, res) => {
    try {
        const ip = getLocalIp();
        const hostname = os.hostname();
        res.json({
            status: 'success',
            ip: ip,
            hostname: hostname,
            port: 3000,
            devPort: 5173,
            platform: process.platform,
            uptime: os.uptime()
        });
    }
    catch (error) {
        res.status(500).json({
            error: 'Failed to get network info',
            details: error.message
        });
    }
});
// Check if development server is running
apiRouter.get(["/system/check-server", "/system/check-server/"], (req, res) => {
    try {
        const isRunning = true; // If this endpoint is responding, server is running
        res.json({
            status: 'success',
            isRunning: isRunning,
            uptime: process.uptime(),
            timestamp: new Date().toISOString()
        });
    }
    catch (error) {
        res.status(500).json({
            error: 'Server check failed',
            details: error.message
        });
    }
});
// Get data folder path
apiRouter.get(["/system/data-path", "/system/data-path/"], (req, res) => {
    try {
        res.json({
            status: 'success',
            path: APP_DATA_ROOT
        });
    }
    catch (error) {
        res.status(500).json({
            error: 'Failed to get data path',
            details: error.message
        });
    }
});
// Start development server (placeholder - server is already running if this API is accessible)
apiRouter.post(["/system/start-server", "/system/start-server/"], (req, res) => {
    try {
        // Since this API is being called, the server is already running
        // In a real implementation, you might want to start a background process,
        // but for now we just confirm the server is running
        const ip = getLocalIp();
        res.json({
            status: 'success',
            message: 'Server is running',
            ip: ip,
            ports: {
                app: 3000,
                devServer: 5173
            },
            accessUrl: `http://${ip}:3000`
        });
    }
    catch (error) {
        res.status(500).json({
            error: 'Failed to start server',
            details: error.message
        });
    }
});
// ============================================
// SQL Server Database Connection APIs
// ============================================
// Get database connection status
apiRouter.get(["/database/status", "/database/status/"], (_req, res) => {
    try {
        const status = databaseService.getConnectionStatus();
        res.json(status);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Configure and test database connection
apiRouter.post(["/database/configure", "/database/configure/"], async (req, res) => {
    try {
        const { serverName, port, databaseName, username, password, authType, encrypt, trustServerCertificate } = req.body;
        if (!serverName || !databaseName) {
            return res.status(400).json({ error: "Server name and database name are required" });
        }
        const config = {
            server: serverName,
            port: port || 1433,
            database: databaseName,
            username: username || '',
            password: password || '',
            authType: authType || 'default',
            encrypt: encrypt !== false,
            trustServerCertificate: trustServerCertificate === true
        };
        // Initialize and test connection
        databaseService.initializeDatabaseConfig(config);
        const connected = await databaseService.connectToDatabase(config);
        if (connected) {
            // Save config to settings
            const settings = readSettingsRaw();
            settings.sqlServer = {
                serverName,
                port,
                databaseName,
                username,
                authType,
                encrypt,
                trustServerCertificate
            };
            writeSettingsRaw(settings);
            res.json({
                success: true,
                message: "Database configured and connected successfully",
                config: {
                    server: serverName,
                    port,
                    database: databaseName
                }
            });
        }
        else {
            res.status(500).json({
                success: false,
                error: "Failed to connect to database",
                details: "Please check your connection settings and try again"
            });
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Test database connection
apiRouter.post(["/database/test", "/database/test/"], async (req, res) => {
    try {
        const success = await databaseService.testConnection();
        if (success) {
            const dbInfo = await databaseService.getDatabaseInfo();
            res.json({
                success: true,
                message: "Database connection test successful",
                info: dbInfo.data
            });
        }
        else {
            res.status(500).json({
                success: false,
                error: "Database connection test failed",
                details: "Unable to connect to the configured database"
            });
        }
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
// Get database information
apiRouter.get(["/database/info", "/database/info/"], async (_req, res) => {
    try {
        const info = await databaseService.getDatabaseInfo();
        if (info.success) {
            res.json(info.data);
        }
        else {
            res.status(500).json({ error: info.error });
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Execute a custom query (with proper authentication)
apiRouter.post(["/database/query", "/database/query/"], requireServerAdminSession, async (req, res) => {
    try {
        // Check if user is authenticated as admin
        const settings = getServerAuthConfig();
        const username = req.body?.username || '';
        const password = req.body?.password || '';
        if (normalizeServerUsername(String(username)) !== normalizeServerUsername(String(settings.serverAdminUsername || '')) ||
            !verifyServerPassword(String(password), settings)) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        const { query, params } = req.body;
        if (!query) {
            return res.status(400).json({ error: "Query is required" });
        }
        const result = await databaseService.executeQuery(query, params || []);
        if (result.success) {
            res.json(result);
        }
        else {
            res.status(500).json(result);
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Auto-connect to database on startup if configured
const setupDatabaseConnection = async () => {
    try {
        const settings = readSettingsRaw();
        if (settings.sqlServer && settings.sqlServer.serverName) {
            console.log("[Database] Auto-connecting to configured SQL Server...");
            databaseService.initializeDatabaseConfig(settings.sqlServer);
            const connected = await databaseService.connectToDatabase();
            if (connected) {
                console.log("[Database] ✓ Auto-connection successful");
                // Broadcast connection status to all connected clients
                if (io && typeof io.emit === 'function') {
                    io.emit('database-connected', { status: 'connected' });
                }
            }
            else {
                console.warn("[Database] Auto-connection failed - will retry periodically");
                // Retry connection every 30 seconds
                setInterval(async () => {
                    const retryConnected = await databaseService.connectToDatabase();
                    if (retryConnected && io && typeof io.emit === 'function') {
                        io.emit('database-connected', { status: 'connected' });
                    }
                }, 30000);
            }
        }
        else {
            console.log("[Database] No SQL Server configuration found - waiting for manual setup");
        }
    }
    catch (error) {
        console.error("[Database] Setup error:", error);
    }
};
// Mount the API router
app.use("/api", apiRouter);
// Vite middleware for development
console.log(`[Server] NODE_ENV: ${process.env.NODE_ENV}`);
if (process.env.NODE_ENV !== "production") {
    console.log("[Server] Starting Vite in development mode...");
    try {
        console.log("[Server] Creating Vite dev server...");
        const { createServer: createViteServer } = await import("vite");
        const vite = await createViteServer({
            root: __dirname,
            configFile: path.join(__dirname, "vite.config.ts"),
            server: {
                middlewareMode: true,
                hmr: {
                    server: httpServer // ربط تحديث الكود التلقائي بنفس منفذ الخادم الرئيسي لتجنب تعارض المنافذ
                }
            },
            appType: "spa",
        });
        console.log("[Server] Vite dev server created successfully");
        // API 404 handler - MUST be before Vite middleware to avoid falling through to index.html
        console.log("[Server] Registering API 404 handler...");
        app.use("/api/*all", (req, res) => {
            res.status(404).json({ error: "API route not found" });
        });
        console.log("[Server] API 404 handler registered");
        console.log("[Server] Registering Vite middleware...");
        app.use(vite.middlewares);
        console.log("[Server] Vite middleware initialized successfully");
    }
    catch (error) {
        console.error("[Server] Failed to initialize Vite middleware:", error);
    }
}
else {
    const distPath = path.join(__dirname, "dist");
    if (fs.existsSync(distPath)) {
        console.log(`[Server] Serving static files from: ${distPath}`);
        app.use(express.static(distPath));
        // API 404 handler for production
        app.use("/api/*all", (req, res) => {
            res.status(404).json({ error: "API route not found" });
        });
        app.get("*all", (req, res) => {
            const indexPath = path.join(distPath, "index.html");
            if (fs.existsSync(indexPath)) {
                res.sendFile(indexPath);
            }
            else {
                res.status(404).send("Production build not found. Please run 'npm run build'.");
            }
        });
    }
    else {
        console.warn(`[Server] Production build directory not found: ${distPath}`);
        app.get("*all", (req, res) => {
            if (req.path.startsWith("/api/")) {
                return res.status(503).json({ error: "Server is starting up" });
            }
            res.status(503).send("Application is building or not yet ready. Please refresh in a few moments.");
        });
    }
}
// Error handler to ensure JSON response for API routes
console.log("[Server] Registering global error handler...");
app.use((err, req, res, next) => {
    console.error("[Server] Global error handler caught error:", err);
    if (res.headersSent) {
        return next(err);
    }
    if (req.path.startsWith("/api/")) {
        return res.status(err.status || 500).json({
            error: err.message || "Internal Server Error",
            details: process.env.NODE_ENV === "development" ? err.stack : undefined
        });
    }
    next(err);
});
console.log("[Server] Global error handler registered");
// Process-level error handling to prevent silent crashes
console.log("[Server] Setting up process error handlers...");
process.on("uncaughtException", (err) => {
    console.error("[Server] UNCAUGHT EXCEPTION!", err);
});
process.on("unhandledRejection", (reason, promise) => {
    console.error("[Server] UNHANDLED REJECTION!", reason);
});
console.log("[Server] Process error handlers registered");
console.log(`[Server] About to listen on port ${PORT}...`);
httpServer.listen(Number(PORT), "0.0.0.0", () => {
    console.log(`[Server] Listening on 0.0.0.0:${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
    // Keep the local application available while the optional SQL connection is being established.
    void setupDatabaseConnection();
});
