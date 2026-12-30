import * as sql from 'mssql';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Database connection state
let connectionPool = null;
let connectionConfig = null;
let isConnected = false;
let retryCount = 0;
const MAX_RETRIES = 5;
const RETRY_INTERVAL = 5000; // 5 seconds
// Initialize connection config from environment or settings file
export const initializeDatabaseConfig = (settings) => {
    try {
        // Get config from settings file or environment
        const appDataRoot = path.join(__dirname, '../../..');
        const settingsPath = path.join(appDataRoot, 'default_settings.json');
        let dbSettings = settings || {};
        if (fs.existsSync(settingsPath)) {
            try {
                const settingsData = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
                dbSettings = { ...dbSettings, ...settingsData.sqlServer };
            }
            catch (e) {
                console.warn('Could not parse settings file:', e);
            }
        }
        connectionConfig = {
            server: dbSettings.serverName || process.env.SQL_SERVER || 'localhost',
            port: parseInt(dbSettings.port || process.env.SQL_PORT || '1433'),
            database: dbSettings.databaseName || process.env.SQL_DATABASE || 'master',
            authentication: {
                type: (dbSettings.authType || 'default'),
                options: {
                    userName: dbSettings.username || process.env.SQL_USERNAME,
                    password: dbSettings.password || process.env.SQL_PASSWORD,
                }
            },
            options: {
                encrypt: dbSettings.encrypt !== false,
                trustServerCertificate: dbSettings.trustServerCertificate === true,
                connectionTimeout: 15000,
                requestTimeout: 30000,
                enableKeepAlive: true,
                keepAliveInitialDelayMs: 30000,
            },
            pool: {
                min: 2,
                max: 10,
                idleTimeoutMillis: 30000,
            }
        };
        console.log('[Database] Configuration initialized:', {
            server: connectionConfig.server,
            port: connectionConfig.port,
            database: connectionConfig.database,
            username: connectionConfig.authentication.options.userName ? '***' : 'not set'
        });
        return connectionConfig;
    }
    catch (error) {
        console.error('[Database] Failed to initialize config:', error);
        return null;
    }
};
// Connect to SQL Server with retry logic
export const connectToDatabase = async (config) => {
    try {
        if (!connectionConfig && !config) {
            console.error('[Database] No configuration provided');
            return false;
        }
        if (connectionPool && isConnected) {
            console.log('[Database] Already connected');
            return true;
        }
        const cfg = config || connectionConfig;
        if (!cfg.server || !cfg.database) {
            console.error('[Database] Missing required configuration (server or database)');
            return false;
        }
        console.log(`[Database] Attempting to connect to ${cfg.server}:${cfg.port}/${cfg.database}...`);
        connectionPool = new sql.ConnectionPool(cfg);
        return new Promise((resolve) => {
            connectionPool.connect((err) => {
                if (err) {
                    console.error('[Database] Connection failed:', err.message);
                    isConnected = false;
                    connectionPool = null;
                    retryCount++;
                    if (retryCount < MAX_RETRIES) {
                        console.log(`[Database] Retrying connection (${retryCount}/${MAX_RETRIES}) in ${RETRY_INTERVAL}ms...`);
                        setTimeout(() => {
                            connectToDatabase(cfg).then(resolve);
                        }, RETRY_INTERVAL);
                    }
                    else {
                        console.error(`[Database] Max retries (${MAX_RETRIES}) exceeded. Connection failed.`);
                        resolve(false);
                    }
                }
                else {
                    isConnected = true;
                    retryCount = 0;
                    console.log('[Database] ✓ Successfully connected to SQL Server');
                    // Test connection with a simple query
                    testConnection().then((result) => {
                        if (!result) {
                            isConnected = false;
                        }
                        resolve(result);
                    });
                }
            });
        });
    }
    catch (error) {
        console.error('[Database] Connection error:', error);
        isConnected = false;
        return false;
    }
};
// Test the connection
export const testConnection = async () => {
    try {
        if (!connectionPool || !isConnected) {
            console.warn('[Database] Connection pool not available for testing');
            return false;
        }
        const request = new sql.Request(connectionPool);
        const result = await request.query('SELECT 1 as connection_test');
        console.log('[Database] ✓ Connection test successful');
        return true;
    }
    catch (error) {
        console.error('[Database] Connection test failed:', error.message);
        isConnected = false;
        return false;
    }
};
// Disconnect from database
export const disconnectDatabase = async () => {
    try {
        if (connectionPool) {
            await connectionPool.close();
            connectionPool = null;
            isConnected = false;
            console.log('[Database] Disconnected from SQL Server');
        }
    }
    catch (error) {
        console.error('[Database] Error disconnecting:', error.message);
    }
};
// Get connection status
export const getConnectionStatus = () => {
    return {
        isConnected,
        config: connectionConfig ? {
            server: connectionConfig.server,
            port: connectionConfig.port,
            database: connectionConfig.database,
            username: connectionConfig.authentication.options.userName ? '***' : 'not set'
        } : null,
        retryCount
    };
};
// Execute a query
export const executeQuery = async (query, inputs = []) => {
    try {
        if (!connectionPool || !isConnected) {
            throw new Error('Database connection not available');
        }
        const request = new sql.Request(connectionPool);
        // Add input parameters
        inputs.forEach((input, index) => {
            request.input(`param${index}`, input);
        });
        const result = await request.query(query);
        return { success: true, data: result.recordset };
    }
    catch (error) {
        console.error('[Database] Query error:', error.message);
        return { success: false, error: error.message };
    }
};
// Execute a stored procedure
export const executeStoredProcedure = async (procedureName, inputs = {}) => {
    try {
        if (!connectionPool || !isConnected) {
            throw new Error('Database connection not available');
        }
        const request = new sql.Request(connectionPool);
        // Add input parameters
        Object.entries(inputs).forEach(([key, value]) => {
            request.input(key, value);
        });
        const result = await request.execute(procedureName);
        return { success: true, data: result };
    }
    catch (error) {
        console.error('[Database] Stored procedure error:', error.message);
        return { success: false, error: error.message };
    }
};
// Get database info
export const getDatabaseInfo = async () => {
    try {
        if (!connectionPool || !isConnected) {
            return { success: false, error: 'Database not connected' };
        }
        const request = new sql.Request(connectionPool);
        const result = await request.query(`
      SELECT 
        DB_NAME() as database_name,
        @@VERSION as sql_version,
        (SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES) as table_count
    `);
        return { success: true, data: result.recordset[0] };
    }
    catch (error) {
        console.error('[Database] Failed to get database info:', error.message);
        return { success: false, error: error.message };
    }
};
export default {
    initializeDatabaseConfig,
    connectToDatabase,
    testConnection,
    disconnectDatabase,
    getConnectionStatus,
    executeQuery,
    executeStoredProcedure,
    getDatabaseInfo
};
