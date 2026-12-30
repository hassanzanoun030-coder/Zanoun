const { spawn, spawnSync } = require('child_process');
const readline = require('readline');

const SERVER_CMD = 'npx';
const SERVER_ARGS = ['tsx', 'server.ts'];
const RESTART_DELAY = 2500;
let serverProc = null;
let busy = false;
let attempts = 0;
const MAX_ATTEMPTS = 8;

function log(...args) { console.log('[auto-recover]', ...args); }

function runSync(cmd, args) {
  try {
    return spawnSync(cmd, args, { stdio: 'inherit', shell: true });
  } catch (e) {
    log('runSync error', e && e.message);
  }
}

function freePort(port) {
  log(`Attempting to free port ${port} (netstat/taskkill)`);
  try {
    const res = spawnSync('netstat', ['-ano'], { encoding: 'utf8', shell: true });
    const out = res.stdout || '';
    const lines = out.split(/\r?\n/);
    const pids = new Set();
    lines.forEach((line) => {
      if (line.indexOf(':' + port) !== -1) {
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (/^\d+$/.test(pid)) pids.add(pid);
      }
    });
    if (pids.size === 0) {
      log('No process found on port', port);
    }
    for (const pid of pids) {
      log('Killing PID', pid);
      spawnSync('taskkill', ['/PID', pid, '/F'], { stdio: 'inherit', shell: true });
    }
  } catch (e) {
    log('freePort error', e && e.message);
  }
  log(`Also trying npx kill-port ${port} as fallback`);
  runSync('npx', ['kill-port', String(port)]);
}

function installModule(mod) {
  log('Installing missing module', mod);
  runSync('npm', ['install', mod, '--no-audit', '--no-fund']);
}

function typeCheck() {
  log('Running TypeScript check (npx tsc --noEmit)');
  runSync('npx', ['tsc', '--noEmit']);
}

function restartServer(delay = RESTART_DELAY) {
  if (serverProc) {
    try { serverProc.kill(); } catch (e) {}
    serverProc = null;
  }
  setTimeout(startServer, delay);
}

function handleLine(line) {
  if (!line) return;
  const s = line.toString();
  if (/EADDRINUSE|address already in use|listen EADDRINUSE/i.test(s)) {
    const m = s.match(/:(\d+)\s|port (\d+)/i);
    let port = 3000;
    if (m) port = m[1] || m[2] || port;
    log('Detected EADDRINUSE for port', port);
    freePort(port);
    restartServer(1000);
  }

  const miss = s.match(/Cannot find module ['"](.+?)['"]/i) || s.match(/Error: Cannot find module ['"](.+?)['"]/i);
  if (miss) {
    const mod = miss[1];
    log('Detected missing module:', mod);
    installModule(mod);
    restartServer(1000);
  }

  if (/error TS\d+:|TS\d+: error/i.test(s) || /Cannot find name|Cannot find type definition/i.test(s)) {
    log('Detected TypeScript error; running type check to surface issues');
    typeCheck();
  }
}

function attachStreams(proc) {
  const rlOut = readline.createInterface({ input: proc.stdout });
  const rlErr = readline.createInterface({ input: proc.stderr });
  rlOut.on('line', handleLine);
  rlErr.on('line', handleLine);
  proc.stdout.on('data', (c) => process.stdout.write(c));
  proc.stderr.on('data', (c) => process.stderr.write(c));
}

function startServer() {
  if (busy) return;
  if (attempts >= MAX_ATTEMPTS) {
    log('Max restart attempts reached. Exiting.');
    process.exit(1);
  }
  attempts++;
  log('Starting server (attempt', attempts + ')');
  serverProc = spawn(SERVER_CMD, SERVER_ARGS, {
    env: { ...process.env, NODE_ENV: 'development' },
    shell: true,
  });
  attachStreams(serverProc);
  serverProc.on('error', (err) => { log('server spawn error', err && err.message); });
  serverProc.on('exit', (code, sig) => {
    log('Server exited with', code, sig);
    if (code !== 0) {
      log('Restarting after exit...');
      setTimeout(startServer, RESTART_DELAY);
    }
  });
}

process.on('SIGINT', () => {
  log('Shutting down auto-recover');
  if (serverProc) try { serverProc.kill(); } catch (e) {}
  process.exit(0);
});

startServer();
