const PERMISSION_KEYS = [
  'pos', 'orders', 'purchases', 'purchasing', 'inventory', 'finishedProducts',
  'costs', 'employees', 'clients', 'customers', 'reports', 'maintenance',
  'settings', 'sales', 'salesReps', 'invoices', 'signatures', 'messages',
  'quotations'
];

function sanitizeUser(user) {
  if (!user || typeof user !== 'object' || typeof user.id !== 'string' ||
      typeof user.username !== 'string' ||
      !['hassan', 'manager', 'admin', 'department', 'purchases_manager'].includes(user.role)) {
    return null;
  }

  const permissions = {};
  for (const key of PERMISSION_KEYS) {
    const value = user.permissions?.[key];
    permissions[key] = ['full', 'view', 'none'].includes(value) ? value : 'none';
  }
  if (user.permissions?.sectionPermissions && typeof user.permissions.sectionPermissions === 'object') {
    permissions.sectionPermissions = Object.fromEntries(
      Object.entries(user.permissions.sectionPermissions)
        .filter(([key, value]) => key.length <= 200 && ['full', 'view', 'none'].includes(value))
    );
  }

  return {
    id: user.id,
    username: user.username,
    role: user.role,
    permissions,
    ...(typeof user.jobTitle === 'string' ? { jobTitle: user.jobTitle } : {}),
    ...(typeof user.canExport === 'boolean' ? { canExport: user.canExport } : {}),
    ...(typeof user.canPrint === 'boolean' ? { canPrint: user.canPrint } : {}),
  };
}

function createControlsHtml() {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: transparent; }
    body { display: flex; align-items: center; justify-content: center; font-family: Arial, sans-serif; }
    nav { display: flex; align-items: center; justify-content: center; gap: 3px; width: 100%; height: 100%; padding: 3px; border: 1px solid rgba(148,163,184,.32); border-radius: 9px; background: rgba(226,232,240,.94); box-shadow: 0 2px 8px rgba(15,23,42,.22); -webkit-app-region: drag; }
    button { display: flex; width: 36px; height: 28px; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 6px; color: #334155; background: transparent; cursor: pointer; -webkit-app-region: no-drag; }
    button:hover { color: #2563eb; background: #fff; }
    button[data-action="logout"]:hover { color: #dc2626; }
    button[data-action="restart"]:hover { color: #059669; }
    button:focus-visible { outline: 2px solid #3b82f6; outline-offset: 1px; }
    svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  </style>
</head>
<body>
  <nav aria-label="أدوات استعادة التطبيق">
    <button type="button" data-action="hub" title="مركز الإدارات" aria-label="مركز الإدارات">
      <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
    </button>
    <button type="button" data-action="logout" title="تسجيل الخروج" aria-label="تسجيل الخروج">
      <svg viewBox="0 0 24 24"><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></svg>
    </button>
    <button type="button" data-action="restart" title="إعادة تشغيل التطبيق" aria-label="إعادة تشغيل التطبيق">
      <svg viewBox="0 0 24 24"><path d="M20 7v5h-5"/><path d="M20 12a8 8 0 1 1-2.34-5.66L20 9"/></svg>
    </button>
  </nav>
  <script>
    document.querySelectorAll('button[data-action]').forEach(button => {
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          const result = await window.emergencyControls.requestAction(button.dataset.action);
          if (!result || !result.success) {
            window.alert('تعذر تنفيذ الإجراء. حاول مرة أخرى.');
            button.disabled = false;
          }
        } catch {
          window.alert('تعذر الاتصال بعملية التطبيق الرئيسية.');
          button.disabled = false;
        }
      });
    });
  </script>
</body>
</html>`;
}

function registerEmergencyControls({ app, BrowserWindow, ipcMain, getMainWindow, preloadPath, appendMainLog }) {
  let controlsWindow = null;
  let emergencyUser = null;
  let recoveryAction = null;
  let recoveryReloadPending = false;
  let recoveryReloadScheduled = false;

  const isMainRenderer = event => {
    const mainWindow = getMainWindow();
    return mainWindow && !mainWindow.isDestroyed() &&
      event.sender === mainWindow.webContents && event.senderFrame?.isMainFrame;
  };

  const positionControls = () => {
    const mainWindow = getMainWindow();
    if (!controlsWindow || controlsWindow.isDestroyed() || !mainWindow || mainWindow.isDestroyed()) return;
    const bounds = mainWindow.getBounds();
    const width = 126;
    const x = Math.max(bounds.x + 4, Math.min(
      bounds.x + Math.round(bounds.width * 0.38),
      bounds.x + bounds.width - width - 4
    ));
    controlsWindow.setBounds({ x, y: bounds.y + 1, width, height: 36 });
  };

  const setControlsVisibility = () => {
    const mainWindow = getMainWindow();
    if (!controlsWindow || controlsWindow.isDestroyed()) return;
    if (emergencyUser && mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
      positionControls();
      controlsWindow.showInactive();
    } else {
      controlsWindow.hide();
    }
  };

  const attachToMainWindow = mainWindow => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const update = () => {
      positionControls();
      setControlsVisibility();
    };
    for (const event of ['move', 'resize', 'maximize', 'unmaximize', 'restore', 'show']) {
      mainWindow.on(event, update);
    }
    mainWindow.on('minimize', () => controlsWindow?.hide());
    mainWindow.on('closed', () => controlsWindow?.close());
    mainWindow.webContents.on('render-process-gone', () => {
      if (!recoveryReloadPending || recoveryReloadScheduled || mainWindow.isDestroyed()) return;
      recoveryReloadScheduled = true;
      setTimeout(() => {
        recoveryReloadPending = false;
        recoveryReloadScheduled = false;
        if (!mainWindow.isDestroyed()) mainWindow.webContents.reload();
      }, 100);
    });
    update();
  };

  const createControlsWindow = () => {
    const mainWindow = getMainWindow();
    if (!mainWindow || mainWindow.isDestroyed() || controlsWindow) return;
    controlsWindow = new BrowserWindow({
      parent: mainWindow,
      width: 126,
      height: 36,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: true,
      skipTaskbar: true,
      show: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        backgroundThrottling: false,
        preload: preloadPath,
      },
    });
    controlsWindow.setAlwaysOnTop(true, 'floating');
    controlsWindow.setMenuBarVisibility(false);
    controlsWindow.on('closed', () => { controlsWindow = null; });
    void controlsWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(createControlsHtml())}`);
    positionControls();
    setControlsVisibility();
  };

  ipcMain.on('emergency-session-user', (event, user) => {
    if (!isMainRenderer(event)) return;
    emergencyUser = sanitizeUser(user);
    setControlsVisibility();
  });

  ipcMain.on('emergency-recovery-state', event => {
    if (!isMainRenderer(event)) {
      event.returnValue = null;
      return;
    }
    event.returnValue = { user: emergencyUser, action: recoveryAction };
  });

  ipcMain.on('emergency-recovery-ack', (event, action) => {
    if (!isMainRenderer(event) || action !== recoveryAction) return;
    recoveryAction = null;
  });

  ipcMain.handle('emergency-control-action', async (event, action) => {
    if (!controlsWindow || event.sender !== controlsWindow.webContents ||
        !event.senderFrame?.isMainFrame || !['hub', 'logout', 'restart'].includes(action)) {
      return { success: false };
    }

    const mainWindow = getMainWindow();
    if (!mainWindow || mainWindow.isDestroyed()) return { success: false };

    if (action === 'restart') {
      appendMainLog('emergency-restart-requested', { requestedAt: new Date().toISOString() });
      app.relaunch();
      app.exit(0);
      return { success: true };
    }

    if (action === 'hub' && !emergencyUser) return { success: false };
    recoveryAction = action;
    if (action === 'logout') {
      emergencyUser = null;
      setControlsVisibility();
    }
    recoveryReloadPending = true;
    appendMainLog('emergency-renderer-recovery', { action, requestedAt: new Date().toISOString() });
    mainWindow.webContents.forcefullyCrashRenderer();
    return { success: true };
  });

  return {
    attachToMainWindow,
    createControlsWindow,
    isRecoveryReloadPending: () => recoveryReloadPending,
  };
}

module.exports = { registerEmergencyControls };
