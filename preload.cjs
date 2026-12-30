const { contextBridge, ipcRenderer } = require('electron');
const platform = typeof process === 'undefined' ? 'unknown' : process.platform;

contextBridge.exposeInMainWorld('emergencyControls', {
  requestAction: (action) => ipcRenderer.invoke('emergency-control-action', action),
});

contextBridge.exposeInMainWorld('electronAPI', {
  openItemInFolder: (filePath) => ipcRenderer.invoke('quickstart-open-item', filePath),
  runElectronDev: (projectPath) => ipcRenderer.invoke('run-electron-dev', projectPath),
  platform,
  printPreview: () => ipcRenderer.invoke('print-preview'),
  getPrinters: () => ipcRenderer.invoke('print:get-printers'),
  printDocument: (options) => ipcRenderer.invoke('print:document', options),
  saveRememberedCredentials: (credentials) => ipcRenderer.invoke('remembered-credentials:save', credentials),
  loadRememberedCredentials: () => ipcRenderer.invoke('remembered-credentials:load'),
  clearRememberedCredentials: () => ipcRenderer.invoke('remembered-credentials:clear'),
  loginToLocalDataServer: (credentials) => ipcRenderer.invoke('local-data-server-login', credentials),
  toggleReducedGraphics: (enable) => ipcRenderer.invoke('toggle-reduced-graphics', enable),
  requestRestart: () => ipcRenderer.invoke('request-restart'),
  openDateTimeSettings: () => ipcRenderer.invoke('system:open-date-time-settings'),
  getTrustedNetworkTime: () => ipcRenderer.invoke('trusted-time:get'),
  windowControl: (action) => ipcRenderer.invoke('window-control', action),
  setEmergencySessionUser: (user) => ipcRenderer.send('emergency-session-user', user),
  getEmergencyRecoveryState: () => ipcRenderer.sendSync('emergency-recovery-state'),
  acknowledgeEmergencyRecovery: (action) => ipcRenderer.send('emergency-recovery-ack', action),
});

// Forward renderer errors and unhandled rejections to main process for debugging
try {
  window.addEventListener('error', (event) => {
    try {
      ipcRenderer.send('renderer-error', {
        type: 'error',
        message: event.message,
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
        error: event.error ? (event.error.stack || String(event.error)) : null
      });
    } catch (e) {}
  });

  window.addEventListener('unhandledrejection', (event) => {
    try {
      const reason = event.reason;
      ipcRenderer.send('renderer-error', {
        type: 'unhandledrejection',
        message: reason && reason.message ? reason.message : String(reason),
        error: reason && reason.stack ? reason.stack : null
      });
    } catch (e) {}
  });

  // Patch console.error to forward messages as well
  const _consoleError = console.error;
  console.error = function () {
    try {
      const args = Array.from(arguments).map(a => (a && a.stack) ? a.stack : a);
      ipcRenderer.send('renderer-error', {
        type: 'console-error',
        args
      });
    } catch (e) {}
    _consoleError.apply(console, arguments);
  };
} catch (e) {}

// Send DPI/reporting info to main for diagnostics
try {
  const dpiInfo = {
    devicePixelRatio: typeof window.devicePixelRatio !== 'undefined' ? window.devicePixelRatio : null,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    screenWidth: window.screen ? window.screen.width : null,
    screenHeight: window.screen ? window.screen.height : null
  };
  ipcRenderer.send('renderer-dpi', dpiInfo);
} catch (e) {}
