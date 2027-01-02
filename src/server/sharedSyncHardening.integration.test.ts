import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import express from 'express';
import { createServer } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { io as createSocketClient, type Socket } from 'socket.io-client';
import { createServerSession, resolveServerSession, revokeServerSessions } from './clientSessions.js';
import { configureClientSocketSecurity, emitAuthorizedSharedUpdate } from './clientSocketSecurity.js';
import { registerClientRecordLockHandlers } from './clientRecordLocks.js';
import { createHttpCorsMiddleware, getAllowedOrigins } from './httpCors.js';
import { createSharedDatabaseSyncRouter } from './sharedDatabaseSync.js';

process.env.SHARED_DATABASE_BACKEND = 'file';

const initialDatabase = {
  products: [{ id: 'existing', name: 'Existing product' }],
};

const getHostName = () => process.env.COMPUTERNAME || process.env.HOSTNAME || 'unknown';

const createAuthorization = (permissions: Record<string, string> = { inventory: 'full' }) => {
  const session = createServerSession({
    username: 'integration-user',
    userId: crypto.randomUUID(),
    role: 'admin',
    scope: 'client',
    permissions,
  });
  return `Bearer ${session.token}`;
};

const listen = async (server: ReturnType<typeof createServer>) => {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
};

const addProduct = (url: string, authorization: string, version: string, id: string) =>
  fetch(`${url}/sync`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
      'If-Match': version,
    },
    body: JSON.stringify({
      type: 'products',
      data: { operation: 'add', item: { id, name: id } },
    }),
  });

type ProcessSyncServer = {
  child: ChildProcess;
  url: string;
  authorization: string;
  getOutput: () => string;
};

const startProcessSyncServer = async (
  databasePath: string,
  crashMode?: 'before-rename' | 'after-save'
): Promise<ProcessSyncServer> => {
  const syncModuleUrl = pathToFileURL(path.resolve('src/server/sharedDatabaseSync.ts')).href;
  const sessionModuleUrl = pathToFileURL(path.resolve('src/server/clientSessions.ts')).href;
  const childScript = `
    import express from 'express';
    import { createServer } from 'node:http';
    import fs from 'node:fs';
    import { createSharedDatabaseSyncRouter } from ${JSON.stringify(syncModuleUrl)};
    import { createServerSession } from ${JSON.stringify(sessionModuleUrl)};
    const databasePath = process.env.SYNC_TEST_DATABASE;
    const app = express();
    app.use(express.json({ limit: '2kb' }));
    app.use(createSharedDatabaseSyncRouter({
      databasePath,
      onChanged: (collection) => {
        const current = JSON.parse(fs.readFileSync(databasePath, 'utf8'));
        if (!current.products.some((item) => item.id.startsWith('process-'))) {
          throw new Error('Notification preceded persisted data');
        }
        process.stdout.write('NOTIFIED:' + collection + '\\n');
        if (process.env.SYNC_TEST_CRASH_MODE === 'after-save') process.exit(24);
      },
      writeDatabase: process.env.SYNC_TEST_CRASH_MODE === 'before-rename'
        ? (targetPath, serialized) => {
            fs.writeFileSync(targetPath + '.crashed.tmp', serialized.slice(0, 12), 'utf8');
            process.exit(23);
          }
        : undefined,
    }));
    const server = createServer(app);
    const session = createServerSession({
      username: 'process-test',
      userId: process.pid.toString(),
      role: 'admin',
      scope: 'client',
      permissions: { inventory: 'full' }
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      process.stdout.write('READY:' + JSON.stringify({
        url: 'http://127.0.0.1:' + address.port,
        token: session.token
      }) + '\\n');
    });
  `;

  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', childScript], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      SHARED_DATABASE_BACKEND: 'file',
      SYNC_TEST_DATABASE: databasePath,
      SYNC_TEST_CRASH_MODE: crashMode || '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => { output += chunk; });
  child.stderr.on('data', (chunk: string) => { stderr += chunk; });

  const ready = await new Promise<{ url: string; token: string }>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out starting isolated sync process')), 10_000);
    const checkReady = () => {
      const line = output.split(/\r?\n/).find(value => value.startsWith('READY:'));
      if (!line) return;
      try {
        const ready = JSON.parse(line.slice('READY:'.length));
        clearTimeout(timeout);
        resolve(ready);
      } catch {
        clearTimeout(timeout);
        child.kill();
        reject(new Error('Isolated sync process returned an invalid startup message'));
      }
    };
    child.stdout.on('data', checkReady);
    child.once('error', error => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('exit', code => {
      if (code !== null && code !== 0) {
        clearTimeout(timeout);
        child.kill();
        reject(new Error(`Isolated sync process exited before ready (${code}): ${stderr}`));
      }
    });
    timeout.unref();
  });

  return {
    child,
    url: ready.url,
    authorization: `Bearer ${ready.token}`,
    getOutput: () => output,
  };
};

const stopProcess = async (child: ChildProcess) => {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>(resolve => {
    child.once('exit', () => resolve());
    child.kill();
  });
};

const waitForProcessExit = async (child: ChildProcess) => {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>(resolve => child.once('exit', () => resolve()));
};

const waitForFileRemoval = async (filePath: string) => {
  const deadline = Date.now() + 1000;
  while (fs.existsSync(filePath) && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
};

test('CORS accepts configured origins and rejects arbitrary browser origins', async () => {
  const allowedOrigins = new Set(['https://app.example.test']);
  const app = express();
  app.use(...createHttpCorsMiddleware(allowedOrigins));
  app.get('/probe', (_request, response) => response.json({ ok: true }));
  const server = createServer(app);
  const url = await listen(server);

  try {
    const allowed = await fetch(`${url}/probe`, { headers: { Origin: 'https://app.example.test' } });
    const rejected = await fetch(`${url}/probe`, { headers: { Origin: 'https://attacker.example' } });
    const sameOrigin = await fetch(`${url}/probe`, { headers: { Origin: url } });

    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('Access-Control-Allow-Origin'), 'https://app.example.test');
    assert.equal(allowed.headers.get('Access-Control-Allow-Credentials'), null);
    assert.equal(rejected.status, 403);
    assert.equal(rejected.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(sameOrigin.status, 200);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('production CORS defaults closed while development has explicit localhost origins', () => {
  assert.equal(getAllowedOrigins({ NODE_ENV: 'production' }).size, 0);
  assert.ok(getAllowedOrigins({ NODE_ENV: 'development' }).has('http://localhost:5173'));
  assert.deepEqual(
    [...getAllowedOrigins({ NODE_ENV: 'production', ZANOUN_ALLOWED_ORIGINS: 'https://one.test, https://two.test' })],
    ['https://one.test', 'https://two.test'],
  );
});

test('independent server processes use the shared file lock and ETag to prevent lost writes', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-multiprocess-sync-'));
  const databasePath = path.join(directory, 'shared.json');
  fs.writeFileSync(databasePath, JSON.stringify(initialDatabase), 'utf8');
  let first: ProcessSyncServer | undefined;
  let second: ProcessSyncServer | undefined;

  try {
    first = await startProcessSyncServer(databasePath);
    second = await startProcessSyncServer(databasePath);
    const initialRead = await fetch(`${first.url}/database/shared`, {
      headers: { Authorization: first.authorization },
    });
    assert.equal(initialRead.status, 200);
    const originalVersion = initialRead.headers.get('ETag');
    assert.ok(originalVersion);

    const [firstWrite, secondWrite] = await Promise.all([
      addProduct(first.url, first.authorization, originalVersion, 'process-a'),
      addProduct(second.url, second.authorization, originalVersion, 'process-b'),
    ]);
    const successfulWrites = [firstWrite, secondWrite].filter(response => response.status === 200);
    const unsuccessfulWrites = [firstWrite, secondWrite].filter(response => response.status !== 200);
    assert.equal(successfulWrites.length, 1);
    assert.ok(unsuccessfulWrites.every(response => response.status === 409 || response.status === 503));

    const successResponse = successfulWrites[0];
    const persisted = JSON.parse(fs.readFileSync(databasePath, 'utf8'));
    const persistedVersion = `"${crypto.createHash('sha256').update(fs.readFileSync(databasePath, 'utf8')).digest('hex')}"`;
    assert.equal(successResponse.headers.get('ETag'), persistedVersion);
    assert.equal(persisted.products.filter((item: { id: string }) => item.id.startsWith('process-')).length, 1);

    const afterWrite = await fetch(`${second.url}/database/shared`, {
      headers: { Authorization: second.authorization },
    });
    assert.equal(afterWrite.headers.get('ETag'), persistedVersion);

    const loser = unsuccessfulWrites[0] === firstWrite ? first : second;
    const losingId = loser === first ? 'process-a' : 'process-b';
    const staleRetry = await addProduct(loser.url, loser.authorization, originalVersion, losingId);
    assert.equal(staleRetry.status, 409);
    assert.equal(JSON.parse(fs.readFileSync(databasePath, 'utf8')).products.length, 2);
    assert.ok((first.getOutput() + second.getOutput()).includes('NOTIFIED:products'));
  } finally {
    if (first) await stopProcess(first.child);
    if (second) await stopProcess(second.child);
    revokeServerSessions('client');
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('a process crash before atomic rename preserves old data and leaves a recoverable orphan lock', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-crash-before-rename-'));
  const databasePath = path.join(directory, 'shared.json');
  fs.writeFileSync(databasePath, JSON.stringify(initialDatabase), 'utf8');
  let crashingProcess: ProcessSyncServer | undefined;
  let recoveryProcess: ProcessSyncServer | undefined;

  try {
    crashingProcess = await startProcessSyncServer(databasePath, 'before-rename');
    const before = await fetch(`${crashingProcess.url}/database/shared`, {
      headers: { Authorization: crashingProcess.authorization },
    });
    const originalVersion = before.headers.get('ETag');
    assert.ok(originalVersion);

    await addProduct(
      crashingProcess.url,
      crashingProcess.authorization,
      originalVersion,
      'process-crashed-before-rename',
    ).catch(() => undefined);
    await waitForProcessExit(crashingProcess.child);
    assert.equal(crashingProcess.child.exitCode, 23);
    assert.deepEqual(JSON.parse(fs.readFileSync(databasePath, 'utf8')), initialDatabase);
    assert.equal(fs.existsSync(`${databasePath}.crashed.tmp`), true);
    assert.equal(fs.existsSync(`${databasePath}.sync-lock`), true);
    assert.equal(crashingProcess.getOutput().includes('NOTIFIED:'), false);

    recoveryProcess = await startProcessSyncServer(databasePath);
    const recoveredWrite = await addProduct(
      recoveryProcess.url,
      recoveryProcess.authorization,
      originalVersion,
      'process-recovered-after-crash',
    );
    assert.equal(recoveredWrite.status, 200);
    await waitForFileRemoval(`${databasePath}.sync-lock`);
    assert.equal(fs.existsSync(`${databasePath}.sync-lock`), false);
    assert.equal(JSON.parse(fs.readFileSync(databasePath, 'utf8')).products.length, 2);
  } finally {
    if (crashingProcess) await stopProcess(crashingProcess.child);
    if (recoveryProcess) await stopProcess(recoveryProcess.child);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('a crash after persistence but before the HTTP response is resolved by reloading the saved ETag', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-crash-after-save-'));
  const databasePath = path.join(directory, 'shared.json');
  fs.writeFileSync(databasePath, JSON.stringify(initialDatabase), 'utf8');
  let crashingProcess: ProcessSyncServer | undefined;
  let recoveryProcess: ProcessSyncServer | undefined;

  try {
    crashingProcess = await startProcessSyncServer(databasePath, 'after-save');
    const before = await fetch(`${crashingProcess.url}/database/shared`, {
      headers: { Authorization: crashingProcess.authorization },
    });
    const originalVersion = before.headers.get('ETag');
    assert.ok(originalVersion);

    await addProduct(
      crashingProcess.url,
      crashingProcess.authorization,
      originalVersion,
      'process-persisted-before-crash',
    ).catch(() => undefined);
    await waitForProcessExit(crashingProcess.child);
    assert.equal(crashingProcess.child.exitCode, 24);
    assert.ok(crashingProcess.getOutput().includes('NOTIFIED:products'));
    assert.equal(
      JSON.parse(fs.readFileSync(databasePath, 'utf8')).products.filter(
        (item: { id: string }) => item.id === 'process-persisted-before-crash'
      ).length,
      1,
    );

    recoveryProcess = await startProcessSyncServer(databasePath);
    const staleRetry = await addProduct(
      recoveryProcess.url,
      recoveryProcess.authorization,
      originalVersion,
      'process-persisted-before-crash',
    );
    assert.equal(staleRetry.status, 409);
    const current = await fetch(`${recoveryProcess.url}/database/shared`, {
      headers: { Authorization: recoveryProcess.authorization },
    });
    const currentVersion = current.headers.get('ETag');
    const currentData = await current.json();
    assert.ok(currentVersion);
    assert.equal(currentData.products.filter((item: { id: string }) => item.id === 'process-persisted-before-crash').length, 1);
    assert.equal(fs.existsSync(`${databasePath}.sync-lock`), false);
  } finally {
    if (crashingProcess) await stopProcess(crashingProcess.child);
    if (recoveryProcess) await stopProcess(recoveryProcess.child);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('only proven same-host dead-owner locks are recovered; live or unverifiable locks remain', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-lock-recovery-'));
  const databasePath = path.join(directory, 'shared.json');
  const lockPath = `${databasePath}.sync-lock`;
  fs.writeFileSync(databasePath, JSON.stringify(initialDatabase), 'utf8');
  const app = express();
  app.use(express.json({ limit: '2kb' }));
  app.use(createSharedDatabaseSyncRouter({ databasePath, onChanged: () => undefined }));
  const server = createServer(app);
  const url = await listen(server);
  const authorization = createAuthorization();

  try {
    const versionResponse = await fetch(`${url}/database/shared`, { headers: { Authorization: authorization } });
    const version = versionResponse.headers.get('ETag');
    assert.ok(version);

    fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, host: getHostName() }), 'utf8');
    const activeLockResponse = await addProduct(url, authorization, version, 'blocked-live-lock');
    assert.equal(activeLockResponse.status, 503);
    assert.equal(fs.existsSync(lockPath), true);

    fs.writeFileSync(lockPath, 'malformed lock record', 'utf8');
    const unverifiableLockResponse = await addProduct(url, authorization, version, 'blocked-malformed-lock');
    assert.equal(unverifiableLockResponse.status, 503);
    assert.equal(fs.readFileSync(lockPath, 'utf8'), 'malformed lock record');

    const exitedOwner = spawn(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let exitedPidText = '';
    exitedOwner.stdout.setEncoding('utf8');
    exitedOwner.stdout.on('data', (chunk: string) => { exitedPidText += chunk; });
    await new Promise<void>(resolve => exitedOwner.once('exit', () => resolve()));
    assert.ok(Number(exitedPidText) > 0);
    fs.writeFileSync(lockPath, JSON.stringify({ pid: Number(exitedPidText), host: getHostName() }), 'utf8');

    const recovered = await addProduct(url, authorization, version, 'recovered-after-dead-owner');
    assert.equal(recovered.status, 200);
    assert.equal(fs.existsSync(lockPath), false);

    const partialTemporaryFile = `${databasePath}.${process.pid}.crashed.tmp`;
    fs.writeFileSync(partialTemporaryFile, '{"products":[', 'utf8');
    const read = await fetch(`${url}/database/shared`, { headers: { Authorization: authorization } });
    assert.equal(read.status, 200);
    assert.equal((await read.json()).products[1].id, 'recovered-after-dead-owner');
    assert.equal(fs.existsSync(partialTemporaryFile), true);
  } finally {
    revokeServerSessions('client');
    await new Promise<void>(resolve => server.close(() => resolve()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('a lock release failure is reported and blocks later writes without replacing saved data', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-lock-release-'));
  const databasePath = path.join(directory, 'shared.json');
  const lockPath = `${databasePath}.sync-lock`;
  fs.writeFileSync(databasePath, JSON.stringify(initialDatabase), 'utf8');
  const app = express();
  app.use(express.json({ limit: '2kb' }));
  app.use(createSharedDatabaseSyncRouter({
    databasePath,
    onChanged: () => undefined,
    writeDatabase: (targetPath, serialized) => {
      const tempPath = `${targetPath}.test-temp`;
      fs.writeFileSync(tempPath, serialized, 'utf8');
      fs.renameSync(tempPath, targetPath);
      fs.renameSync(lockPath, `${lockPath}.owned`);
      fs.mkdirSync(lockPath);
    },
  }));
  const server = createServer(app);
  const url = await listen(server);
  const authorization = createAuthorization();

  try {
    const versionResponse = await fetch(`${url}/database/shared`, { headers: { Authorization: authorization } });
    const version = versionResponse.headers.get('ETag');
    assert.ok(version);

    const saved = await addProduct(url, authorization, version, 'saved-before-lock-release-failure');
    assert.equal(saved.status, 200);
    assert.equal(JSON.parse(fs.readFileSync(databasePath, 'utf8')).products[1].id, 'saved-before-lock-release-failure');
    assert.equal(fs.statSync(lockPath).isDirectory(), true);

    const blockedVersion = saved.headers.get('ETag');
    assert.ok(blockedVersion);
    const blocked = await addProduct(url, authorization, blockedVersion, 'must-not-overwrite');
    assert.equal(blocked.status, 503);
    assert.equal(JSON.parse(fs.readFileSync(databasePath, 'utf8')).products.length, 2);
  } finally {
    revokeServerSessions('client');
    await new Promise<void>(resolve => server.close(() => resolve()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('real Socket.IO clients require sessions and only receive post-save non-sensitive update events', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-socket-sync-'));
  const databasePath = path.join(directory, 'shared.json');
  fs.writeFileSync(databasePath, JSON.stringify(initialDatabase), 'utf8');
  const allowedOrigins = new Set<string>();
  const app = express();
  app.use(express.json({ limit: '2kb' }));
  let socketServer!: SocketServer;
  let persistedBeforeNotification = false;
  const recordLocks = new Map<string, any>();
  app.use(createSharedDatabaseSyncRouter({
    databasePath,
    onChanged: collection => {
      persistedBeforeNotification = JSON.parse(fs.readFileSync(databasePath, 'utf8'))
        .products.some((item: { id: string }) => item.id === 'socket-product');
      emitAuthorizedSharedUpdate(socketServer, collection);
    },
  }));
  const server = createServer(app);
  socketServer = new SocketServer(server, {
    cors: {
      origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
      credentials: false,
    },
  });
  configureClientSocketSecurity(socketServer, allowedOrigins);
  socketServer.on('connection', socket => {
    registerClientRecordLockHandlers(socketServer, socket, recordLocks);
  });
  const url = await listen(server);
  allowedOrigins.add(url);
  const writerAuthorization = createAuthorization();
  const viewerAuthorization = createAuthorization({ inventory: 'view' });
  const writerToken = writerAuthorization.slice('Bearer '.length);
  const viewerToken = viewerAuthorization.slice('Bearer '.length);
  let writer: Socket | undefined;
  let viewer: Socket | undefined;
  let unprivilegedViewer: Socket | undefined;
  let unauthenticated: Socket | undefined;
  let disallowedOrigin: Socket | undefined;

  const connectClient = (token: string, origin = url) => createSocketClient(url, {
    auth: { token },
    transports: ['websocket'],
    extraHeaders: { Origin: origin },
    reconnection: false,
    timeout: 3_000,
  });

  try {
    unauthenticated = connectClient('');
    const unauthenticatedRejected = await new Promise<boolean>(resolve => {
      unauthenticated?.once('connect_error', () => resolve(true));
      unauthenticated?.once('connect', () => resolve(false));
    });
    assert.equal(unauthenticatedRejected, true);
    unauthenticated.disconnect();

    disallowedOrigin = connectClient(writerToken, 'https://attacker.example');
    const disallowedOriginRejected = await new Promise<boolean>(resolve => {
      disallowedOrigin?.once('connect_error', () => resolve(true));
      disallowedOrigin?.once('connect', () => resolve(false));
    });
    assert.equal(disallowedOriginRejected, true);
    disallowedOrigin.disconnect();

    writer = connectClient(writerToken);
    viewer = connectClient(viewerToken);
    const noPermissionAuthorization = createAuthorization({});
    unprivilegedViewer = connectClient(noPermissionAuthorization.slice('Bearer '.length));
    await Promise.all([
      new Promise<void>((resolve, reject) => {
        writer?.once('connect', () => resolve());
        writer?.once('connect_error', reject);
      }),
      new Promise<void>((resolve, reject) => {
        viewer?.once('connect', () => resolve());
        viewer?.once('connect_error', reject);
      }),
      new Promise<void>((resolve, reject) => {
        unprivilegedViewer?.once('connect', () => resolve());
        unprivilegedViewer?.once('connect_error', reject);
      }),
    ]);

    let receivedUpdates = 0;
    let unauthorizedUpdates = 0;
    let receivedLocks = 0;
    viewer.on('data-updated', () => { receivedUpdates += 1; });
    unprivilegedViewer.on('data-updated', () => { unauthorizedUpdates += 1; });
    viewer.on('record-locked', () => { receivedLocks += 1; });
    writer.emit('data-updated', { type: 'all', passwordHash: 'must-not-be-relayed' });
    await new Promise(resolve => setTimeout(resolve, 75));
    assert.equal(receivedUpdates, 0);
    assert.equal(unauthorizedUpdates, 0);

    const writerSession = resolveServerSession(writerAuthorization, 'client');
    assert.ok(writerSession);
    const lockReceived = new Promise<{ recordId: string; userId: string; userName: string }>(resolve => {
      viewer?.once('record-locked', resolve);
    });
    writer.emit('lock-record', { recordId: 'order-1', userId: 'spoofed-id', userName: 'Spoofed name' });
    const lockPayload = await lockReceived;
    assert.deepEqual(lockPayload, {
      recordId: 'order-1',
      userId: writerSession.userId,
      userName: writerSession.username,
    });
    viewer.emit('lock-record', { recordId: 'order-2', userId: writerSession.userId, userName: writerSession.username });
    viewer.emit('unlock-record', { recordId: 'order-1', userId: writerSession.userId });
    await new Promise(resolve => setTimeout(resolve, 75));
    assert.equal(recordLocks.get('order-1').userId, writerSession.userId);
    assert.equal(recordLocks.has('order-2'), false);
    assert.equal(receivedLocks, 1);

    const forbiddenWrite = await addProduct(url, viewerAuthorization, '"not-current"', 'forbidden-product');
    assert.equal(forbiddenWrite.status, 403);
    assert.equal(receivedUpdates, 0);

    const versionResponse = await fetch(`${url}/database/shared`, {
      headers: { Authorization: writerAuthorization },
    });
    const version = versionResponse.headers.get('ETag');
    assert.ok(version);
    const updateReceived = new Promise<{ type: string; passwordHash?: string }>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Socket update notification timed out')), 3_000);
      viewer?.once('data-updated', payload => {
        clearTimeout(timeout);
        resolve(payload);
      });
    });
    const writeResponse = await addProduct(url, writerAuthorization, version, 'socket-product');
    assert.equal(writeResponse.status, 200);
    const notification = await updateReceived;
    assert.deepEqual(notification, { type: 'products' });
    assert.equal(persistedBeforeNotification, true);
    assert.equal(receivedUpdates, 1);
    assert.equal(unauthorizedUpdates, 0);
    const unlockReceived = new Promise<{ recordId: string; userId: string }>(resolve => {
      viewer?.once('record-unlocked', resolve);
    });
    writer.emit('unlock-record', { recordId: 'order-1', userId: 'spoofed-id' });
    assert.deepEqual(await unlockReceived, { recordId: 'order-1', userId: writerSession.userId });
    assert.equal(recordLocks.has('order-1'), false);
  } finally {
    unauthenticated?.disconnect();
    disallowedOrigin?.disconnect();
    writer?.disconnect();
    viewer?.disconnect();
    unprivilegedViewer?.disconnect();
    await new Promise<void>(resolve => socketServer.close(() => resolve()));
    revokeServerSessions('client');
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
