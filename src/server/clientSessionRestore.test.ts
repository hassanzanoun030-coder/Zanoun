import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { createServer } from 'node:http';
import { createServerSession, revokeServerSessions } from './clientSessions.js';
import { setupServerAPI } from './serverAPI.js';

test('restores a shared user from a valid client session without returning password data', async t => {
  const dataDirectory = path.join(process.cwd(), `.client-session-restore-${process.pid}`);
  const previousDataDirectory = process.env.ZANOUN_DATA_DIR;
  fs.mkdirSync(dataDirectory, { recursive: true });
  fs.writeFileSync(path.join(dataDirectory, 'shared_database.json'), JSON.stringify({
    users: [{
      id: 'user-1',
      username: 'operator',
      role: 'admin',
      password: 'must-not-be-returned',
      passwordHash: 'must-not-be-returned-either',
      permissions: { inventory: 'read' },
    }],
    sections: [],
  }));
  process.env.ZANOUN_DATA_DIR = dataDirectory;

  const app = express();
  setupServerAPI(app);
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const session = createServerSession({
    username: 'operator',
    userId: 'user-1',
    role: 'admin',
    scope: 'client',
    permissions: { inventory: 'read' },
  });

  t.after(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    revokeServerSessions('client');
    if (previousDataDirectory === undefined) delete process.env.ZANOUN_DATA_DIR;
    else process.env.ZANOUN_DATA_DIR = previousDataDirectory;
    fs.rmSync(dataDirectory, { recursive: true, force: true });
  });

  const url = `http://127.0.0.1:${address.port}/api/client/session`;
  const restored = await fetch(url, { headers: { Authorization: `Bearer ${session.token}` } });
  assert.equal(restored.status, 200);
  const restoredData = await restored.json();
  assert.equal(restoredData.authenticated, true);
  assert.equal(restoredData.user.username, 'operator');
  assert.equal('password' in restoredData.user, false);
  assert.equal('passwordHash' in restoredData.user, false);

  const unauthorized = await fetch(url);
  assert.equal(unauthorized.status, 401);
});
