const { app, BrowserWindow, ipcMain, screen, Menu, shell, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const os = require('os');
const { registerRememberedCredentialHandlers } = require('./rememberedCredentials.cjs');
const { registerEmergencyControls } = require('./emergency-controls.cjs');

// إعداد معرّف التطبيق على Windows
if (process.platform === 'win32') {
  app.setAppUserModelId('com.zanoun.server');
}

// Ensure packaged app runs backend in production mode.
if (app.isPackaged && !process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

let serverProcess = null;
let win = null;
let isQuitting = false;
const preloadPath = app.isPackaged
  ? path.join(process.resourcesPath, 'app.asar.unpacked', 'preload.cjs')
  : path.join(__dirname, 'preload.cjs');
const rendererLogFile = path.join(__dirname, 'renderer-errors.log');
const mainLogFile = path.join(__dirname, 'main-errors.log');

registerRememberedCredentialHandlers({ app, ipcMain, safeStorage, getWindow: () => win });
const emergencyControls = registerEmergencyControls({
  app,
  BrowserWindow,
  ipcMain,
  getMainWindow: () => win,
  preloadPath,
  appendMainLog,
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

// ابدأ خادم الواجهة الخلفية
async function startBackendServer() {
  if (serverProcess) return;
  
  console.log('[Server] Starting backend server...');

  const serverPathCandidates = [
    path.join(__dirname, 'server.js'),
    path.join(__dirname, '..', 'server.js'),
    path.join(process.resourcesPath || __dirname, 'server.js'),
    path.join(process.resourcesPath || __dirname, 'app.asar', 'server.js'),
    path.join(process.resourcesPath || __dirname, 'app.asar.unpacked', 'server.js'),
  ];

  const serverPath = serverPathCandidates.find((candidate) => fs.existsSync(candidate));
  
  const isDev = process.env.NODE_ENV === 'development';

  let started = false;

  if (isDev) {
    console.log('[Server] Spawning backend server (dev) via tsx server.ts');
    serverProcess = spawn('npx', ['tsx', 'server.ts'], {
      cwd: __dirname,
      stdio: 'inherit',
      shell: true
    });

    serverProcess.on('error', (err) => {
      console.error('[Server] Failed to start (dev):', err);
    });

    serverProcess.on('exit', (code) => {
      console.log(`[Server] exited with code ${code}`);
      serverProcess = null;
    });

    started = true;

  } else if (serverPath) {
    console.log('[Server] Importing backend module directly (production)');
    try {
      await import(pathToFileURL(serverPath).href);
      console.log('[Server] Backend server started successfully');
      started = true;
    } catch (err) {
      console.error('[Server] Import failed:', err);
      console.error('[Server] Continuing without server - app may not function properly');
    }
  } else {
    console.error('[Server] Could not find server.js in production package');
    appendMainLog('server-start-missing-runtime', { serverPathCandidates });
  }

  return started;
}

// نافذة السيرفر
function createWindow(serverStarted = false) {
  console.log('Creating server window...');
  
  const iconPath = getIconPath();
  
  win = new BrowserWindow({
    width: 800,
    height: 600,
    title: "Zanoun Server",
    frame: false,
    titleBarStyle: 'hidden',
    show: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false, // بقاء الخادم نشطاً
      preload: preloadPath
    },
    icon: iconPath,
    autoHideMenuBar: true,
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

  win.webContents.on('render-process-gone', (_event, details) => {
    appendMainLog('render-process-gone', details || 'unknown');
    if (!isQuitting && win && !win.isDestroyed() && !emergencyControls.isRecoveryReloadPending()) {
      try {
        win.reload();
      } catch (e) {
        appendMainLog('render-reload-failed', e?.message || String(e));
      }
    }
  });

  win.webContents.on('did-fail-load', (_event, code, description, validatedURL) => {
    appendMainLog('did-fail-load', { code, description, validatedURL });
  });

  // Remove application menus for a clean kiosk-like server window.
  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);
  win.removeMenu();

  // لا تعرض نافذة السيرفر إذا كان التطبيق يعمل كخدمة
  if (process.env.RUN_AS_SERVICE === '1') {
    win.hide();
  }

  try {
    const scale = (screen && typeof screen.getPrimaryDisplay === 'function') ? (screen.getPrimaryDisplay().scaleFactor || 1) : 1;
    if (win && win.webContents && typeof win.webContents.setZoomFactor === 'function') {
      try {
        const applyScale = scale >= 1.5 ? scale : 1;
        if (applyScale !== 1) {
          win.webContents.setZoomFactor(applyScale);
          appendMainLog('set-zoom-factor', { scale, applied: applyScale });
        }
      } catch (e) {
        console.warn('[ZOOM] Failed to set zoom:', e?.message || String(e));
      }
    }
  } catch (e) {
    console.warn('[ZOOM] Failed to get scale:', e?.message || String(e));
  }

  // حمّل الواجهة الأمامية بعد التأكد من جاهزية خادم الويب المحلي
  const isDev = process.env.NODE_ENV === 'development';
  const healthUrl = 'http://localhost:3000/__health';
  const serverUiUrl = 'http://localhost:3000/?mode=server';
  let attempts = 0;
  const maxAttempts = isDev ? 60 : 20;

  const showLoadingHtml = () => {
    const loadingHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Starting Server UI</title></head><body style="font-family: Arial; text-align:center; padding:48px;"><h1>جاري تشغيل واجهة السيرفر...</h1><p>يتم الآن تجهيز الخدمة المحلية.</p></body></html>`;
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(loadingHtml));
  };

  const showServerUiError = (reason) => {
    const errorHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Server UI Error</title></head><body style="font-family: Arial; text-align:center; padding:48px;"><h1>تعذر تشغيل واجهة السيرفر</h1><p>${reason}</p><p>تحقق أن المنفذ 3000 غير مستخدم من تطبيق آخر ثم أعد تشغيل التطبيق.</p></body></html>`;
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(errorHtml));
  };

  const tryLoadServerUi = () => {
    attempts += 1;
    const req = http.get(healthUrl, { timeout: 1500 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        const isHealthy = res.statusCode === 200 && body.trim().toLowerCase() === 'ok';
        if (isHealthy) {
          win.loadURL(serverUiUrl).catch((err) => {
            appendRendererLog('loadURL-server-error', err);
          });
          if (isDev) {
            win.webContents.openDevTools();
          }
          return;
        }

        appendMainLog('health-check-unexpected-response', {
          attempt: attempts,
          statusCode: res.statusCode,
          body: body.slice(0, 200)
        });

        if (attempts >= maxAttempts) {
          showServerUiError('لم يستجب مسار الصحة المحلي `/__health` بالشكل المتوقع.');
          return;
        }

        setTimeout(tryLoadServerUi, 700);
      });
    });

    req.on('error', (err) => {
      appendMainLog('health-check-request-error', {
        attempt: attempts,
        message: err?.message || String(err)
      });
      if (attempts >= maxAttempts) {
        showServerUiError('فشل الاتصال بالخادم المحلي على المنفذ 3000.');
        return;
      }
      setTimeout(tryLoadServerUi, 700);
    });

    req.setTimeout(1500, () => req.destroy());
  };

  showLoadingHtml();
  tryLoadServerUi();

  // معالجة رسائل IPC
  ipcMain.handle('server:get-info', () => {
    const localIP = getLocalIP();
    return {
      ip: localIP,
      port: process.env.SERVER_PORT || 3001,
      version: require('./package.json').version,
      status: 'running'
    };
  });

  win.on('closed', () => {
    win = null;

    // Keep the server shell resilient: recreate the window if it closed unexpectedly.
    if (!isQuitting) {
      setTimeout(() => {
        if (!win && !isQuitting) {
          createWindow(true);
        }
      }, 700);
    }
  });

  return win;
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

// استعد التطبيق
app.on('ready', async () => {
  const serverStarted = await startBackendServer();
  createWindow(serverStarted);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // لا تغلق التطبيق على Windows - سيظل السيرفر يعمل
    // app.quit();
  }
});

app.on('activate', () => {
  if (win === null) {
    createWindow();
  }
});

// التعامل مع إيقاف التطبيق
app.on('before-quit', () => {
  isQuitting = true;
  if (serverProcess) {
    serverProcess.kill();
  }
});

// معالجة التحديثات التلقائية (اختياري)
if (process.env.CHECK_UPDATES === '1') {
  // سيتم تنفيذ منطق التحديثات هنا
}
