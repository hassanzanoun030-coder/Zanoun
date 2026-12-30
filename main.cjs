const { app, BrowserWindow, ipcMain, screen, shell, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const os = require('os');
const { registerRememberedCredentialHandlers } = require('./rememberedCredentials.cjs');
const { registerEmergencyControls } = require('./emergency-controls.cjs');
const { createLocalFrontendFallbackServer } = require('./localFrontendFallback.cjs');

if (process.platform === 'win32') {
  app.setAppUserModelId('com.zanoun.app');
}

if (app.isPackaged && !process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

let serverProcess = null;
let win = null;
const LOCAL_APP_URL = 'http://localhost:3000';
let productionLoadFailures = 0;
let productionLoadPromise = null;
let localFallbackServer = null;
let localFallbackActive = false;

registerRememberedCredentialHandlers({ app, ipcMain, safeStorage, getWindow: () => win });

function startLocalFrontendFallback() {
  return new Promise((resolve) => {
    const indexPath = path.join(app.getAppPath(), 'dist', 'index.html');
    if (!fs.existsSync(indexPath)) {
      appendMainLog('local-fallback-entry-missing', indexPath);
      resolve(false);
      return;
    }

    const fallbackServer = createLocalFrontendFallbackServer(
      path.join(app.getAppPath(), 'dist'),
      (error, filePath) => appendMainLog('local-fallback-file-read-failed', {
        filePath,
        message: error?.message || String(error),
      })
    );
    let startupSettled = false;
    fallbackServer.on('error', (error) => {
      appendMainLog('local-fallback-server-failed', error?.message || String(error));
      if (!startupSettled) {
        startupSettled = true;
        resolve(false);
      }
    });
    fallbackServer.listen(3000, 'localhost', () => {
      startupSettled = true;
      localFallbackServer = fallbackServer;
      localFallbackActive = true;
      appendMainLog('local-fallback-server-started', { host: 'localhost', port: 3000 });
      resolve(true);
    });
  });
}

function isLocalBackendReady() {
  return new Promise((resolve) => {
    const request = http.get(`${LOCAL_APP_URL}/api/health`, { timeout: 1000 }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        if (body.length < 2048) body += chunk;
      });
      response.on('end', () => {
        try {
          const status = JSON.parse(body).status;
          resolve(response.statusCode === 200 && (status === 'healthy' || status === 'ok'));
        } catch {
          resolve(false);
        }
      });
    });
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve(false));
  });
}

function showBackendUnavailable(targetWindow) {
  if (!targetWindow || targetWindow.isDestroyed()) return;
  const errorHtml = `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>تعذر الاتصال</title><style>body{font-family:Arial,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f1f5f9;color:#1e293b;text-align:center}.card{max-width:560px;margin:24px;padding:32px;background:white;border-radius:20px;box-shadow:0 10px 35px #0f172a18}button{margin-top:16px;padding:12px 24px;border:0;border-radius:10px;background:#2563eb;color:white;font-weight:bold;cursor:pointer}</style></head><body><main class="card"><h2>تعذر تشغيل التطبيق محليًا</h2><p>تعذر تشغيل واجهة التطبيق المحلية. تحقق من ملفات التطبيق أو أن المنفذ المحلي غير مستخدم من برنامج آخر. بياناتك محفوظة ولم تُحذف.</p><button onclick="location.href='${LOCAL_APP_URL}'">إعادة المحاولة</button></main></body></html>`;
  targetWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errorHtml)}`);
}

function loadProductionApplication(targetWindow, serverStarted) {
  if (productionLoadPromise) return productionLoadPromise;

  productionLoadPromise = (async () => {
    const maxAttempts = 30;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      if (!targetWindow || targetWindow.isDestroyed()) return;
      if (await isLocalBackendReady()) {
        try {
          const applicationUrl = localFallbackActive
            ? `${LOCAL_APP_URL}/?localFallback=1`
            : LOCAL_APP_URL;
          await targetWindow.loadURL(applicationUrl);
          return;
        } catch (error) {
          appendMainLog('local-app-load-failed', error?.message || String(error));
          return;
        }
      }
      if (attempt < maxAttempts - 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    if (!localFallbackActive && await startLocalFrontendFallback()) {
      try {
        await targetWindow.loadURL(`${LOCAL_APP_URL}/?localFallback=1`);
        return;
      } catch (error) {
        appendMainLog('local-fallback-load-failed', error?.message || String(error));
      }
    }

    appendMainLog('local-backend-unavailable', { serverStarted });
    showBackendUnavailable(targetWindow);
  })().finally(() => {
    productionLoadPromise = null;
  });

  return productionLoadPromise;
}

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
// Log file for renderer errors / console messages
const rendererLogFile = path.join(__dirname, 'renderer-errors.log');
// Main process error log
const mainLogFile = path.join(__dirname, 'main-errors.log');
const preloadPath = app.isPackaged
  ? path.join(process.resourcesPath, 'app.asar.unpacked', 'preload.cjs')
  : path.join(__dirname, 'preload.cjs');
const emergencyControls = registerEmergencyControls({
  app,
  BrowserWindow,
  ipcMain,
  getMainWindow: () => win,
  preloadPath,
  appendMainLog,
});

// Diagnostic logs (stdout/stderr) when DIAGNOSTIC=1
const mainStdoutFile = path.join(__dirname, 'main-stdout.log');
const mainStderrFile = path.join(__dirname, 'main-stderr.log');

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

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  appendMainLog('uncaughtException', err?.stack || err?.message || String(err));
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
  appendMainLog('unhandledRejection', reason);
});

// If diagnostic mode enabled, redirect stdout/stderr and capture console calls
const diagEnabled = String(process.env.DIAGNOSTIC || process.env.DIAGNOSTIC_MODE || '').toLowerCase() === '1' || String(process.env.DIAGNOSTIC || '').toLowerCase() === 'true';
if (diagEnabled) {
  try {
    const origStdoutWrite = process.stdout.write.bind(process.stdout);
    const origStderrWrite = process.stderr.write.bind(process.stderr);
    const stdoutStream = fs.createWriteStream(mainStdoutFile, { flags: 'a' });
    const stderrStream = fs.createWriteStream(mainStderrFile, { flags: 'a' });

    process.stdout.write = (chunk, encoding, cb) => {
      try { stdoutStream.write(typeof chunk === 'string' ? chunk : chunk.toString()); } catch (e) {}
      return origStdoutWrite(chunk, encoding, cb);
    };

    process.stderr.write = (chunk, encoding, cb) => {
      try { stderrStream.write(typeof chunk === 'string' ? chunk : chunk.toString()); } catch (e) {}
      return origStderrWrite(chunk, encoding, cb);
    };

    const origConsoleLog = console.log.bind(console);
    const origConsoleError = console.error.bind(console);
    console.log = (...args) => {
      try { stdoutStream.write(new Date().toISOString() + ' [LOG] ' + args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ') + '\n'); } catch (e) {}
      origConsoleLog(...args);
    };
    console.error = (...args) => {
      try { stderrStream.write(new Date().toISOString() + ' [ERROR] ' + args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ') + '\n'); } catch (e) {}
      origConsoleError(...args);
    };

    appendMainLog('diagnostic-mode', { enabled: true });
  } catch (e) {
    appendMainLog('diagnostic-init-failed', e?.message || String(e));
  }
}

// تحسين استهلاك الذاكرة عبر تمرير مفاتيح V8 لتقليل حجز الـ RAM غير الضروري
// Auto-detect recommended GPU quality based on system resources, but allow
// explicit overrides via environment variables. Criteria for auto-enable are
// conservative: >= 8GB RAM and >= 4 logical CPU cores. This helps the app
// choose high-quality GPU rendering on capable machines automatically.
const envHighQuality = String(process.env.HIGH_QUALITY_GPU || '').toLowerCase() === '1' || String(process.env.HIGH_QUALITY_GPU || '').toLowerCase() === 'true';
const autoHighQualityAllowed = String(process.env.AUTO_HIGH_QUALITY || '').toLowerCase() !== 'false';
let autoHighQuality = false;
try {
  const totalMemGB = Math.round(os.totalmem() / 1024 / 1024 / 1024);
  const cpuCount = os.cpus() ? os.cpus().length : 1;
  if (autoHighQualityAllowed && totalMemGB >= 8 && cpuCount >= 4) autoHighQuality = true;
  console.log(`[MAIN] System resources: ${totalMemGB}GB RAM, ${cpuCount} CPUs — autoHighQuality=${autoHighQuality}`);
} catch (e) {
  console.warn('[MAIN] Auto-detect resources failed', e?.message || String(e));
}

const highQualityGPU = envHighQuality || autoHighQuality;
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512');
app.commandLine.appendSwitch('disable-site-isolation-trials');
app.commandLine.appendSwitch('disable-gpu-process-crash-limit');
if (!highQualityGPU) {
  // Default conservative flags for lower-end systems
  app.commandLine.appendSwitch('enable-low-end-device-mode');
} else {
  // Opt-in higher-quality GPU rendering flags
  try {
    app.commandLine.appendSwitch('enable-gpu-rasterization');
    app.commandLine.appendSwitch('enable-native-gpu-memory-buffers');
    app.commandLine.appendSwitch('enable-zero-copy');
    // Keep a log so we can diagnose in production
    console.log('[MAIN] HIGH_QUALITY_GPU: enabling gpu-rasterization and native gpu buffers');
  } catch (e) {
    console.warn('[MAIN] Failed to apply HIGH_QUALITY_GPU switches', e?.message || String(e));
  }
}

// إصلاح مشاكل العرض والخطوط
app.commandLine.appendSwitch('disable-pinch-zoom');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.commandLine.appendSwitch('high-dpi-support', '1');
// Allow forcing device scale factor via env var for diagnostic builds (e.g. FORCE_DPI=1)
if (process.env.FORCE_DPI) {
  try {
    const val = String(process.env.FORCE_DPI);
    console.log('[MAIN] FORCE_DPI detected - forcing device scale factor to', val);
    app.commandLine.appendSwitch('force-device-scale-factor', val);
  } catch (e) {
    console.warn('[MAIN] Failed to apply FORCE_DPI', e?.message || e);
  }
}

// If HIGH_QUALITY_GPU requested, allow overriding or logging of DPI choice
if (highQualityGPU) {
  // If user provided FORCE_DPI, we've already applied it above; otherwise
  // nothing extra to do here. Log for diagnostics.
  console.log('[MAIN] Running with HIGH_QUALITY_GPU enabled');
}

// إصلاح zoom والعرض
// NOTE: Do not access `win.webContents` before the BrowserWindow is created.
// The window-specific webContents handling is initialized inside `createWindow()`.

// Start the backend server in production or development mode
async function startBackendServer() {
  if (serverProcess) return; // Already running
  
  console.log('[Server] Starting backend server...');

  let serverCommand;
  let serverArgs = [];

  // Prefer server.mjs (ESM) if present, otherwise fallback to server.js (CJS)
  const builtServerMjs = path.join(__dirname, 'server.mjs');
  const builtServerJs = path.join(__dirname, 'server.js');
  const resourceServerMjs = path.join(process.resourcesPath || __dirname, 'server.mjs');
  const resourceServerJs = path.join(process.resourcesPath || __dirname, 'server.js');
  let serverPath = null;
  let loadServerInProcess = false;

  // Load packaged backend code from app.asar so its dependencies resolve correctly.
  const packagedServerMjs = path.join(app.getAppPath(), 'server.mjs');
  if (app.isPackaged && fs.existsSync(packagedServerMjs)) {
    serverPath = packagedServerMjs;
    loadServerInProcess = true;
  } else if (process.resourcesPath && fs.existsSync(resourceServerMjs)) {
    serverPath = resourceServerMjs;
  } else if (process.resourcesPath && fs.existsSync(resourceServerJs)) {
    serverPath = resourceServerJs;
  } else if (__dirname.includes('app.asar')) {
    if (fs.existsSync(path.join(__dirname, '..', 'server.mjs'))) serverPath = path.join(__dirname, '..', 'server.mjs');
    else serverPath = path.join(__dirname, '..', 'server.js');
  } else if (fs.existsSync(builtServerMjs)) {
    serverPath = builtServerMjs;
  } else if (fs.existsSync(builtServerJs)) {
    serverPath = builtServerJs;
  }
  
  const isDev = process.env.NODE_ENV === 'development';

  // Return true when the server was started (or import succeeded), false otherwise
  let started = false;

  if (isDev) {
    // In development prefer spawning the TypeScript dev server so Vite middleware runs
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

  } else if (loadServerInProcess) {
    console.log('[Server] Importing packaged backend from app.asar');
    try {
      await import(pathToFileURL(serverPath).href);
      console.log('[Server] Backend server started via packaged import');
      started = true;
    } catch (error) {
      console.error('[Server] Packaged backend import failed:', error);
      appendMainLog('packaged-server-start-failed', error?.stack || error?.message || String(error));
    }
  } else if (serverPath && fs.existsSync(serverPath)) {
    // Prefer to spawn a separate Node process for the backend in production so
    // the server runs independently of Electron and doesn't require tsx/TS
    console.log('[Server] Spawning backend via embedded Node (production)');
    try {
      const nodeCandidate = path.join(process.resourcesPath || __dirname, 'embedded_node', process.platform === 'win32' ? 'node.exe' : 'node');
      const nodeExists = fs.existsSync(nodeCandidate);
      const nodeToUse = nodeExists ? nodeCandidate : 'node';

      serverProcess = spawn(nodeToUse, [serverPath], {
        cwd: path.dirname(serverPath),
        detached: true,
        stdio: ['ignore', 'ignore', 'ignore'],
        shell: false
      });

      serverProcess.on('error', (err) => {
        console.error('[Server] Failed to spawn backend process:', err);
        appendMainLog('server-spawn-error', err?.message || String(err));
      });

      serverProcess.on('exit', (code, signal) => {
        console.log(`[Server] backend process exited with code=${code} signal=${signal}`);
        serverProcess = null;
      });

      if (serverProcess && serverProcess.unref) serverProcess.unref();
      console.log('[Server] Backend spawn requested; process detached');
      started = true;
    } catch (err) {
      console.error('[Server] Spawn failed, attempting dynamic import fallback:', err);
      try {
        await import(pathToFileURL(serverPath).href);
        console.log('[Server] Backend server started via import fallback');
        started = true;
      } catch (impErr) {
        console.error('[Server] Import fallback failed:', impErr);
        appendMainLog('server-start-failed', { spawn: String(err), import: String(impErr) });
      }
    }
  } else {
    // Fallback: if no server.js found, try to spawn tsx as a last resort
    serverProcess = spawn('npx', ['tsx', 'server.ts'], {
      cwd: __dirname,
      stdio: 'inherit',
      shell: true
    });

    serverProcess.on('error', (err) => {
      console.error('[Server] Failed to start (fallback):', err);
    });

    serverProcess.on('exit', (code) => {
      console.log(`[Server] exited with code ${code}`);
      serverProcess = null;
    });

    started = true;
  }

  return started;
}

function createWindow(serverStarted = false) {
  console.log('Creating window...');
  const iconPath = [
    path.join(process.resourcesPath, 'icon.ico'),
    path.join(__dirname, 'assets', 'ZANOUN_Premium_Desktop_Icon.ico'),
    path.join(app.getAppPath(), 'assets', 'ZANOUN_Premium_Desktop_Icon.ico'),
    path.join(__dirname, 'build', 'icon.ico'),
  ].find((p) => fs.existsSync(p));

  win = new BrowserWindow({
    width: 1920,
    height: 1080,
    title: "Zanoun",
    frame: false,
    titleBarStyle: 'hidden',
    // Show immediately so users see the window even if content fails to load
    show: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: true, // تقليل استهلاك الموارد عند تصغير النافذة
      preload: preloadPath
    },
    icon: iconPath,
  });
  emergencyControls.attachToMainWindow(win);
  emergencyControls.createControlsWindow();

  if (iconPath && !win.isDestroyed()) {
    win.setIcon(iconPath);
  }

  // Adjust zoom factor according to the display scale to improve UI sharpness on high-DPI displays
  try {
    const scale = (screen && typeof screen.getPrimaryDisplay === 'function') ? (screen.getPrimaryDisplay().scaleFactor || 1) : 1;
    if (win && win.webContents && typeof win.webContents.setZoomFactor === 'function') {
      try {
        // When HIGH_QUALITY_GPU is enabled, apply the display scale to improve
        // sharpness on high-DPI displays. Otherwise preserve previous behavior
        // of avoiding fractional zooms that sometimes blur UI.
        const applyScale = highQualityGPU ? scale : ((scale >= 1.5) ? scale : 1);
        if (applyScale !== 1) {
          win.webContents.setZoomFactor(applyScale);
          appendMainLog('set-zoom-factor', { scale, applied: applyScale, highQualityGPU });
        } else {
          appendMainLog('set-zoom-factor-skipped', { scale, applied: applyScale, highQualityGPU });
        }
      } catch (e) { appendMainLog('set-zoom-factor-failed', e?.message || String(e)); }
    }
  } catch (e) {
    appendMainLog('determine-scale-failed', e?.message || String(e));
  }
  if (win && win.webContents) {
    try {
      win.webContents.setVisualZoomLevelLimits(1, 1);
      win.webContents.setLayoutZoomLevelLimits(0, 0);
    } catch (e) {
      appendMainLog('webContents-zoom-fail', e?.message || String(e));
    }

    win.webContents.on('did-finish-load', () => {
      if (win.webContents.getURL().startsWith(LOCAL_APP_URL)) {
        productionLoadFailures = 0;
      }
      try {
        win.webContents.executeJavaScript(`
          document.documentElement.style.webkitTextSizeAdjust = 'none';
          document.documentElement.style.textSizeAdjust = 'none';
        `);
      } catch (e) {
        appendMainLog('did-finish-load-js', e?.message || String(e));
      }
    });
  }

  // Load the app content
  if (process.env.NODE_ENV === 'development') {
    // Load the local dev server
    console.log('[DEV] Loading development server on http://localhost:3000');
    win.loadURL(LOCAL_APP_URL);
    win.webContents.openDevTools();
  } else {
    void loadProductionApplication(win, serverStarted);
  }
  
  // Hide the menu bar for a clean, professional appearance
  win.setMenuBarVisibility(false);
  
  // Handle loading errors
  win.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    console.error(`✗ Load failed: [${errorCode}] ${errorDescription} at ${validatedURL}`);
    if (process.env.NODE_ENV === 'development') {
      console.log('Retrying in 2 seconds...');
      setTimeout(() => {
        console.log('Retrying to load...');
        win.loadURL(LOCAL_APP_URL);
      }, 2000);
    } else if (isMainFrame && validatedURL?.startsWith(LOCAL_APP_URL)) {
      productionLoadFailures += 1;
      appendMainLog('production-app-load-failed', { errorCode, errorDescription, validatedURL, productionLoadFailures });
      if (productionLoadFailures < 3) {
        setTimeout(() => {
          if (win && !win.isDestroyed()) void loadProductionApplication(win, serverStarted);
        }, 500);
      } else {
        showBackendUnavailable(win);
      }
    }
  });

  // Show window when ready
  win.once('ready-to-show', () => {
    console.log('✓ Window ready to show');
    try {
      // Ensure the window is visible and focused for users
      if (win.isMinimized && win.isMinimized()) win.restore();
      win.show();
      win.center();
      win.focus();
      // Use always-on-top briefly to bring window above others, then disable
      win.setAlwaysOnTop(true);
      setTimeout(() => { try { win.setAlwaysOnTop(false); } catch (e) {} }, 800);
    } catch (e) {
      appendMainLog('ready-to-show-show-failed', e?.message || String(e));
    }
  });

  // Log when page is loaded
  win.webContents.on('did-finish-load', () => {
    console.log('✓ Page loaded successfully');
  });

  // Log crashes
  win.webContents.on('crashed', () => {
    console.error('✗ Renderer crashed!');
  });

  win.on('unresponsive', () => {
    console.error('✗ Window became unresponsive');
  });

  win.on('closed', () => {
    console.log('Window closed');
    win = null;
  });

  // After a short delay, verify the window is visible; if not, force it and log diagnostic info
  setTimeout(() => {
    try {
      if (!win || win.isDestroyed()) return;
      const visible = typeof win.isVisible === 'function' ? win.isVisible() : true;
      const focused = typeof win.isFocused === 'function' ? win.isFocused() : false;
      const bounds = typeof win.getBounds === 'function' ? win.getBounds() : null;
      if (!visible || !focused) {
        appendMainLog('window-not-visible', { visible, focused, bounds });
        try {
          if (win.isMinimized && win.isMinimized()) win.restore();
          win.show();
          if (typeof win.center === 'function') win.center();
          win.focus();
          win.setAlwaysOnTop(true);
          setTimeout(() => { try { win.setAlwaysOnTop(false); } catch (e) {} }, 800);
        } catch (e) {
          appendMainLog('force-show-failed', e?.message || String(e));
        }
      }
    } catch (e) {
      appendMainLog('visibility-check-failed', e?.message || String(e));
    }
  }, 3000);

  win.webContents.on('console-message', (event, level, message, line, sourceId) => {
    const levelStr = ['log', 'warn', 'error'][level] || `${level}`;
    console.log(`[Renderer:${levelStr}] ${message}`);
    try {
      appendRendererLog(`console:${levelStr}`, { message, line, sourceId });
    } catch (e) {}
  });

  // Receive forwarded renderer errors from preload for debugging
  const { ipcMain } = require('electron');
  ipcMain.on('renderer-error', (event, data) => {
    try {
      console.error('[RendererError] ', JSON.stringify(data, null, 2));
      appendRendererLog('renderer-error', data);
    } catch (e) {
      console.error('[RendererError] (could not stringify)', data);
    }
  });

  // Allow renderer to request toggling reduced-graphics mode
  ipcMain.handle('toggle-reduced-graphics', async (event, enable) => {
    try {
      if (!win || !win.webContents) return { success: false, error: 'no-window' };
      const code = `
        (function(){
          try {
            if (${!!true}) {
              document.documentElement.classList.${'toggle'}('reduced-graphics', ${Boolean(enable)});
            }
            return true;
          } catch(e) { return false; }
        })();`;
      await win.webContents.executeJavaScript(code, true);
      return { success: true };
    } catch (e) {
      return { success: false, error: e?.message || String(e) };
    }
  });

  ipcMain.handle('window-control', async (_event, action) => {
    if (!win || win.isDestroyed()) return { success: false };
    if (action === 'minimize') win.minimize();
    if (action === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize();
    if (action === 'close') win.close();
    return { success: true, maximized: win.isMaximized() };
  });

  ipcMain.on('renderer-dpi', (event, data) => {
    try {
      appendMainLog('renderer-dpi', data);
      console.log('[Renderer DPI]', JSON.stringify(data));
    } catch (e) {}
  });

  // Catch renderer crashes
  win.webContents.on('crashed', () => {
    console.error('✗ Renderer crashed!');
  });

  return win;
}

ipcMain.handle('quickstart-run-script', async (event, fileName) => {
  try {
    const fs = require('fs');
    const execDir = path.dirname(process.execPath);
    const candidateRoots = [
      process.resourcesPath,
      path.join(process.resourcesPath || '', 'app.asar.unpacked'),
      path.join(__dirname, '..'),
      __dirname,
      path.join(__dirname, '..', 'resources'),
      execDir,
      path.join(execDir || '', '..')
    ].filter(Boolean);

    const checkedPaths = candidateRoots.map(root => path.join(root, fileName));
    const scriptPath = checkedPaths.find(p => {
      try {
        return fs.existsSync(p);
      } catch {
        return false;
      }
    });

    if (!scriptPath) {
      return { success: false, error: 'Script file not found', checkedPaths };
    }

    // Use Start-Process with -Verb RunAs to prompt for elevation (UAC) on Windows
    try {
      const escapedPath = scriptPath.replace(/'/g, "''");
      const psCmd = `Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','"${escapedPath}"' -Verb RunAs`;

      const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], {
        detached: true,
        stdio: 'ignore',
        shell: false
      });

      if (child?.unref) child.unref();

      return { success: true, scriptPath, checkedPaths };
    } catch (err) {
      return { success: false, error: err?.message || String(err), scriptPath, checkedPaths };
    }
  } catch (err) {
    return { success: false, error: err?.message || String(err) };
  }
});

ipcMain.handle('quickstart-open-item', async (event, filePath) => {
  try {
    const { shell } = require('electron');
    shell.showItemInFolder(filePath);
    return { success: true };
  } catch (err) {
    return { success: false, error: err?.message || String(err) };
  }
});

app.whenReady().then(async () => {
  // Start backend server in both development and production modes
  const serverStarted = await startBackendServer();

  // Before creating the window, if we are running in high-quality GPU mode
  // and no explicit FORCE_DPI was provided, probe the primary display scale
  // factor and apply it so the renderer can be sharper on HiDPI displays.
  try {
    if (highQualityGPU && !process.env.FORCE_DPI && screen && typeof screen.getPrimaryDisplay === 'function') {
      const scale = (screen.getPrimaryDisplay().scaleFactor || 1);
      // Only apply reasonable values
      if (scale && scale > 1) {
        console.log('[MAIN] Auto-applying force-device-scale-factor:', scale);
        app.commandLine.appendSwitch('force-device-scale-factor', String(scale));
      }
    }
  } catch (e) {
    appendMainLog('apply-auto-force-dpi-failed', e?.message || String(e));
  }

  if (process.platform === 'win32' && process.env.NODE_ENV !== 'development') {
    try {
      app.setLoginItemSettings({
        openAtLogin: true,
        path: process.execPath,
        args: []
      });
      console.log('[MAIN] Windows auto-launch enabled at login');
    } catch (e) {
      appendMainLog('set-login-item-failed', e?.message || String(e));
    }
  }

  createWindow(serverStarted);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

ipcMain.handle('run-electron-dev', async (event, projectPath) => {
  if (app.isPackaged) {
    return { success: false, error: 'Developer mode is unavailable in packaged builds' };
  }
  if (typeof projectPath !== 'string' || !path.isAbsolute(projectPath)) {
    return { success: false, error: 'A valid absolute project path is required' };
  }

  const packageJsonPath = path.join(projectPath, 'package.json');
  if (!fs.existsSync(packageJsonPath)) {
    return { success: false, error: 'Project package.json was not found' };
  }

  const command = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'npm';
  const args = process.platform === 'win32'
    ? ['/d', '/s', '/c', 'npm.cmd run electron:dev']
    : ['run', 'electron:dev'];
  const child = spawn(command, args, {
    cwd: projectPath,
    detached: true,
    stdio: 'ignore',
    shell: false
  });
  child.once('error', error => {
    appendMainLog('run-electron-dev-failed', error.message);
  });
  child.unref();
  return { success: true };
});

// Allow renderer to request an application restart (used after changing graphics)
ipcMain.handle('request-restart', async (event) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents || !event.senderFrame?.isMainFrame) {
    return { success: false, error: 'Restart is available only from the application window' };
  }
  try {
    appendMainLog('request-restart', { requestedAt: new Date().toISOString() });
    // Relaunch the app and exit current process
    app.relaunch();
    app.exit(0);
    return { success: true };
  } catch (e) {
    appendMainLog('request-restart-failed', e?.message || String(e));
    return { success: false, error: e?.message || String(e) };
  }
});

app.on('before-quit', () => {
  if (localFallbackServer?.listening) {
    localFallbackServer.close((error) => {
      if (error) appendMainLog('local-fallback-server-close-failed', error.message);
    });
  }
});

app.on('window-all-closed', () => {
  // Kill the server process if it's running
  if (serverProcess && !serverProcess.killed) {
    console.log('[Server] Stopping backend server...');
    serverProcess.kill();
  }
  
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
