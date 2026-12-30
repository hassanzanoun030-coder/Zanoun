const { app, BrowserWindow, ipcMain, screen, Tray, Menu, shell, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');
const os = require('os');
const { registerRememberedCredentialHandlers } = require('./rememberedCredentials.cjs');
const { registerEmergencyControls } = require('./emergency-controls.cjs');

// إعداد معرّف التطبيق على Windows
if (process.platform === 'win32') {
  app.setAppUserModelId('com.zanoun.client');
}

// Ensure packaged client runs in production mode by default.
if (app.isPackaged && !process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

let win = null;
let tray = null;
let serverIP = null;
let serverPort = 3001;
let discoveryInterval = null;
let retryTimeout = null;
let isDiscovering = false;

const preloadPath = app.isPackaged
  ? path.join(process.resourcesPath, 'app.asar.unpacked', 'preload.cjs')
  : path.join(__dirname, 'preload.cjs');

registerRememberedCredentialHandlers({ app, ipcMain, safeStorage, getWindow: () => win });
const emergencyControls = registerEmergencyControls({
  app,
  BrowserWindow,
  ipcMain,
  getMainWindow: () => win,
  preloadPath,
  appendMainLog,
});

ipcMain.handle('local-data-server-login', async (event, credentials) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents || !event.senderFrame?.isMainFrame) {
    return { reachable: false, error: 'Local data server login is available only from the application window' };
  }

  const username = typeof credentials?.username === 'string' ? credentials.username.trim() : '';
  const password = typeof credentials?.password === 'string' ? credentials.password : '';
  if (!username || !password || username.length > 256 || password.length > 1024) {
    return { reachable: true, status: 400 };
  }

  try {
    const response = await fetch('http://127.0.0.1:3000/api/client/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
      signal: AbortSignal.timeout(10000),
    });
    let data;
    try {
      data = await response.json();
    } catch (error) {
      return { reachable: true, status: response.status, error: 'The local data server returned an invalid response' };
    }
    return { reachable: true, status: response.status, data };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { reachable: false, error: message };
  }
});

const getTrustedNetworkTime = async () => {
  const sources = [
    { hostname: 'www.google.com', path: '/generate_204' },
    { hostname: 'www.cloudflare.com', path: '/' },
  ];

  const requestTime = (source) => new Promise((resolve, reject) => {
    const request = https.request({
      ...source,
      port: 443,
      method: 'HEAD',
      timeout: 5000,
    }, (response) => {
      response.resume();
      const status = response.statusCode || 0;
      const trustedTime = Date.parse(String(response.headers.date || ''));
      if (status >= 200 && status < 400 && Number.isFinite(trustedTime)) {
        resolve(trustedTime);
      } else {
        reject(new Error(`${source.hostname} returned no trusted Date header (HTTP ${status})`));
      }
    });

    request.on('error', reject);
    request.on('timeout', () => request.destroy(new Error(`${source.hostname} time request timed out`)));
    request.end();
  });

  try {
    return await Promise.any(sources.map(requestTime));
  } catch (error) {
    const failures = error instanceof AggregateError ? error.errors : [error];
    const message = failures
      .map((failure) => failure instanceof Error ? failure.message : String(failure))
      .join('; ');
    throw new Error(`Could not obtain trusted time from HTTPS sources: ${message}`);
  }
};

ipcMain.handle('trusted-time:get', async (event) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents || event.senderFrame !== event.sender.mainFrame) {
    throw new Error('Trusted time is available only to the main application window');
  }
  return { trustedTime: await getTrustedNetworkTime() };
});

ipcMain.handle('print-preview', async (event) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents || !event.senderFrame?.isMainFrame) {
    return { success: false, error: 'Print preview is available only from the application window' };
  }

  try {
    const pdf = await event.sender.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
    });
    const filePath = path.join(
      app.getPath('temp'),
      `Zanoun-Print-Preview-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`
    );
    fs.writeFileSync(filePath, pdf);
    const openError = await shell.openPath(filePath);
    if (openError) throw new Error(openError);
    return { success: true, filePath };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    appendMainLog('print-preview-failed', message);
    return { success: false, error: message };
  }
});

const getAuthorizedPrintWindow = (event) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents) return false;
  const mainFrame = event.sender.mainFrame;
  const senderFrame = event.senderFrame;
  return !senderFrame || senderFrame === mainFrame || senderFrame.top === mainFrame;
};

ipcMain.handle('print:get-printers', async (event) => {
  if (!getAuthorizedPrintWindow(event)) return { success: false, error: 'Printer access is available only from the application window' };
  try {
    const printers = await event.sender.getPrintersAsync();
    return { success: true, printers: printers.map(({ name, displayName, description, isDefault, status }) => ({ name, displayName, description, isDefault, status })) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    appendMainLog('print-printer-list-failed', message);
    return { success: false, error: message };
  }
});

ipcMain.handle('print:document', async (event, request) => {
  if (!getAuthorizedPrintWindow(event)) return { success: false, error: 'Printing is available only from the application window' };
  const paperSizes = new Set(['A3', 'A4', 'A5', 'Letter', 'Legal', 'Tabloid']);
  if (
    !request || typeof request !== 'object' ||
    typeof request.deviceName !== 'string' || request.deviceName.length === 0 ||
    !paperSizes.has(request.paperSize) ||
    !['portrait', 'landscape'].includes(request.orientation) ||
    !Number.isInteger(request.copies) || request.copies < 1 || request.copies > 99 ||
    typeof request.color !== 'boolean' ||
    !['simplex', 'shortEdge', 'longEdge'].includes(request.duplexMode)
  ) return { success: false, error: 'Invalid print settings' };

  try {
    const printers = await event.sender.getPrintersAsync();
    if (!printers.some(printer => printer.name === request.deviceName)) {
      return { success: false, error: 'The selected printer is no longer available' };
    }
    return await new Promise(resolve => {
      event.sender.print({
        silent: true,
        printBackground: true,
        deviceName: request.deviceName,
        landscape: request.orientation === 'landscape',
        pageSize: request.paperSize,
        copies: request.copies,
        color: request.color,
        duplexMode: request.duplexMode,
      }, (success, failureReason) => {
        resolve(success ? { success: true } : { success: false, error: failureReason || 'The printer rejected the job' });
      });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    appendMainLog('print-document-failed', message);
    return { success: false, error: message };
  }
});

ipcMain.handle('request-restart', async (event) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents || !event.senderFrame?.isMainFrame) {
    return { success: false, error: 'Restart is available only from the application window' };
  }
  try {
    appendMainLog('request-restart', { requestedAt: new Date().toISOString() });
    app.relaunch();
    app.exit(0);
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    appendMainLog('request-restart-failed', message);
    return { success: false, error: message };
  }
});

ipcMain.handle('system:open-date-time-settings', async (event) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents || !event.senderFrame?.isMainFrame) {
    return { success: false, error: 'Date and time settings are available only from the application window' };
  }
  if (process.platform !== 'win32') {
    return { success: false, error: 'Windows date and time settings are only available on Windows' };
  }

  try {
    await shell.openExternal('ms-settings:dateandtime');
    return { success: true };
  } catch (error) {
    console.error('Could not open Windows date and time settings:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Could not open Windows settings' };
  }
});

const getLogFilePath = (fileName) => {
  try {
    return path.join(app.getPath('userData'), fileName);
  } catch (error) {
    return path.join(os.tmpdir(), fileName);
  }
};

const rendererLogFile = getLogFilePath('renderer-errors.log');
const mainLogFile = getLogFilePath('main-errors.log');

// دوال السجلات
function appendRendererLog(label, data) {
  try {
    const ts = new Date().toISOString();
    const entry = `--- [${ts}] ${label} ---\n${typeof data === 'string' ? data : JSON.stringify(data, null, 2)}\n`;
    fs.appendFileSync(rendererLogFile, entry, { encoding: 'utf8' });
  } catch (e) {
    // ignore logging failures
  }
}

function appendMainLog(label, data) {
  try {
    const ts = new Date().toISOString();
    const entry = `--- [${ts}] ${label} ---\n${typeof data === 'string' ? data : JSON.stringify(data, null, 2)}\n`;
    fs.appendFileSync(mainLogFile, entry, { encoding: 'utf8' });
  } catch (e) {
    // ignore logging failures
  }
}

// الحصول على مسار الأيقونة الصحيح
function getIconPath() {
  const possiblePaths = [
    path.join(process.resourcesPath, 'icon.ico'),
    path.join(__dirname, 'assets', 'ZANOUN_Premium_Desktop_Icon.ico'),
    path.join(app.getAppPath(), 'assets', 'ZANOUN_Premium_Desktop_Icon.ico'),
  ];

  for (const iconPath of possiblePaths) {
    try {
      if (fs.existsSync(iconPath)) {
        console.log('Icon found at:', iconPath);
        return iconPath;
      }
    } catch (e) {
      console.log('Icon path not accessible:', iconPath);
    }
  }

  console.warn('Icon file not found in any expected location');
  return undefined;
}

// معالجات الأخطاء
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  appendMainLog('uncaughtException', err?.stack || err?.message || String(err));
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
  appendMainLog('unhandledRejection', reason);
});

// احصل على عناوين IP المحلية
function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }

  if (addresses.length === 0) {
    addresses.push('127.0.0.1');
  }

  return Array.from(new Set(addresses));
}

// احصل على بادئات الشبكة من عناوين IP
function getNetworkPrefixes() {
  const localIPs = getLocalIPs();
  const prefixes = new Set();

  for (const ip of localIPs) {
    const parts = ip.split('.');
    if (parts.length === 4) {
      prefixes.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
    }
  }

  return Array.from(prefixes);
}

function getNetworkRange(prefix) {
  const ips = [];

  for (let i = 1; i <= 254; i++) {
    ips.push(`${prefix}.${i}`);
  }

  return ips;
}

// ابحث عن السيرفر
async function findServer() {
  return new Promise((resolve) => {
    const prefixes = getNetworkPrefixes();
    const networkRange = prefixes.flatMap(getNetworkRange);
    let found = false;

    const candidatePorts = Array.from(new Set([serverPort, 3000]));

    const checkIP = (ip) => {
      return Promise.all(
        candidatePorts.map((port) => {
          return new Promise((resolvePort) => {
            const req = http.get(
              {
                hostname: ip,
                port,
                path: '/api/health',
                timeout: 500,
              },
              (res) => {
                if (res.statusCode === 200) {
                  found = true;
                  resolvePort({ ip, port });
                } else {
                  resolvePort(null);
                }
                req.destroy();
              }
            );

            req.on('error', () => resolvePort(null));
            req.on('timeout', () => {
              req.destroy();
              resolvePort(null);
            });
          });
        })
      ).then((results) => results.find((result) => result !== null) || null);
    };

    const promises = networkRange.map(checkIP);

    Promise.race([
      Promise.all(promises),
      new Promise((resolveTimeout) => setTimeout(() => resolveTimeout(null), 5000)),
    ]).then((results) => {
      if (found) {
        const serverResults = (results || []).flat().filter((item) => item !== null);
        resolve(serverResults[0] || null);
      } else {
        resolve(null);
      }
    });
  });
}

// انشئ نافذة العميل
function createWindow() {
  console.log('Creating client window...');
  
  const iconPath = getIconPath();
  
  win = new BrowserWindow({
    width: 1920,
    height: 1080,
    title: "Zanoun Client",
    frame: false,
    titleBarStyle: 'hidden',
    show: true,
    autoHideMenuBar: true,
    menuBarVisible: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: true,
      preload: preloadPath
    },
    icon: iconPath,
  });
  emergencyControls.attachToMainWindow(win);
  emergencyControls.createControlsWindow();

  ipcMain.handle('window-control', async (_event, action) => {
    if (!win || win.isDestroyed()) return { success: false };
    if (action === 'minimize') win.minimize();
    if (action === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize();
    if (action === 'close') win.close();
    return { success: true, maximized: win.isMaximized() };
  });

  if (iconPath && !win.isDestroyed()) {
    win.setIcon(iconPath);
  }

  // اعرض نافذة التحميل
  const isDev = process.env.NODE_ENV === 'development';

  const scheduleRetry = (message = 'جاري إعادة محاولة الاتصال بالخادم...') => {
    if (retryTimeout) {
      clearTimeout(retryTimeout);
      retryTimeout = null;
    }

    retryTimeout = setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      showLoadingScreen(message);
      startDiscovery();
    }, 4000);
  };

  const retryApplicationLoad = (source, error) => {
    appendMainLog('application-load-failed', {
      source,
      code: error?.code || error?.errno || null,
      message: error?.message || String(error || 'Unknown load error'),
      stack: error?.stack || null,
      appPath: app.getAppPath(),
      packaged: app.isPackaged,
    });
    if (!win || win.isDestroyed()) return;
    const message = 'تعذر تحميل التطبيق. تتم إعادة المحاولة تلقائيًا...';
    showLoadingScreen(message);
    scheduleRetry(message);
  };

  const startDiscovery = () => {
    if (isDiscovering) return;
    isDiscovering = true;

    findServer()
        .then((foundServer) => {
          isDiscovering = false;

          const localIndexPath = path.join(__dirname, 'dist', 'index.html');
          const loadLocalApp = (query = {}) => {
            if (isDev) {
              const params = new URLSearchParams(query).toString();
              return win.loadURL(`http://localhost:3000${params ? `?${params}` : ''}`);
            }
            if (!fs.existsSync(localIndexPath)) {
              throw new Error(`Packaged frontend entry not found: ${localIndexPath}`);
            }
            appendMainLog('load-local-app', { localIndexPath, query, appPath: app.getAppPath() });
            return win.loadFile(localIndexPath, { query });
          };
          let loadPromise;

          if (!foundServer) {
            appendMainLog('server-not-found', { port: serverPort });
            console.warn('Server not found, loading client in local mode.');
            showLoadingScreen('تشغيل التطبيق بدون خادم...');
            try {
              loadPromise = loadLocalApp({ localFallback: '1' });
            } catch (error) {
              retryApplicationLoad('local-app-entry', error);
              return;
            }
          } else {
            if (retryTimeout) {
              clearTimeout(retryTimeout);
              retryTimeout = null;
            }

            serverIP = foundServer.ip;
            serverPort = foundServer.port;
            try {
              loadPromise = loadLocalApp({ server: `${serverIP}:${serverPort}` });
            } catch (error) {
              retryApplicationLoad('local-app-entry', error);
              return;
            }

            if (isDev) {
              win.webContents.openDevTools();
            }
          }

          loadPromise.catch(err => {
            console.error('Failed to load URL:', err);
            retryApplicationLoad('load-promise', err);
          });
      })
      .catch((err) => {
        isDiscovering = false;
        console.error('Error finding server:', err);
        retryApplicationLoad('server-discovery', err);
      });
  };

  // ابدأ اكتشاف السيرفر
  showLoadingScreen('جاري البحث عن السيرفر...');
  startDiscovery();

  // معالجة رسائل IPC
  ipcMain.handle('client:get-server-info', () => {
    return {
      ip: serverIP,
      port: serverPort,
      status: serverIP ? 'connected' : 'disconnected'
    };
  });

  win.on('closed', () => {
    win = null;
    app.quit();
  });

  return win;
}

// اعرض شاشة التحميل
function showLoadingScreen(message) {
  if (!win) return;

  const html = `
    <!doctype html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Zanoun Client</title>
      <style>
        body {
          margin: 0;
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          font-family: Arial, sans-serif;
          color: #fff;
          text-align: center;
        }
        .spinner {
          display: inline-block;
          width: 40px;
          height: 40px;
          border: 4px solid rgba(255,255,255,0.3);
          border-top-color: #fff;
          border-radius: 50%;
          animation: spin 1s linear infinite;
          margin-top: 18px;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
      </style>
    </head>
    <body>
      <div>
        <h1 style="margin:0 0 14px 0;">Zanoun</h1>
        <div>${message}</div>
        <div class="spinner"></div>
      </div>
    </body>
    </html>
  `;

  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).catch(error => {
    appendMainLog('loading-screen-error', error?.stack || error?.message || String(error));
  });
}

// استعد التطبيق
app.on('ready', () => {
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (win === null) {
    createWindow();
  }
});

// معالجة إيقاف التطبيق
app.on('before-quit', () => {
  if (discoveryInterval) {
    clearInterval(discoveryInterval);
  }
  if (retryTimeout) {
    clearTimeout(retryTimeout);
  }
});
