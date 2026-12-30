const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { registerRememberedCredentialHandlers } = require('../rememberedCredentials.cjs');

function createCredentialHandlers({ encryptionAvailable = true, windowUrl = 'file:///app/dist/index.html' } = {}) {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-credentials-'));
  const handlers = new Map();
  const webContents = { getURL: () => windowUrl };
  const win = { webContents, isDestroyed: () => false };
  const ipcMain = { handle: (channel, handler) => handlers.set(channel, handler) };
  const safeStorage = {
    isEncryptionAvailable: () => encryptionAvailable,
    encryptString: value => Buffer.from(value),
    decryptString: value => Buffer.from(value).toString(),
  };
  registerRememberedCredentialHandlers({
    app: { getPath: () => userDataPath },
    ipcMain,
    safeStorage,
    getWindow: () => win,
  });
  const event = { sender: webContents, senderFrame: { isMainFrame: true } };

  return {
    event,
    handlers,
    userDataPath,
    cleanup: () => fs.rmSync(userDataPath, { recursive: true, force: true }),
  };
}

test('secure credential handlers save, load and clear credentials', async () => {
  const fixture = createCredentialHandlers();
  try {
    const credentials = { username: ' user ', password: 'test-password' };
    assert.deepEqual(await fixture.handlers.get('remembered-credentials:save')(fixture.event, credentials), { success: true });
    assert.deepEqual(await fixture.handlers.get('remembered-credentials:load')(fixture.event), {
      success: true,
      username: 'user',
      password: 'test-password',
    });
    assert.deepEqual(await fixture.handlers.get('remembered-credentials:clear')(fixture.event), { success: true });
    assert.deepEqual(await fixture.handlers.get('remembered-credentials:load')(fixture.event), {
      success: true,
      username: '',
      password: '',
    });
  } finally {
    fixture.cleanup();
  }
});

test('credential handlers accept trusted IPC calls when Electron omits senderFrame', async () => {
  const fixture = createCredentialHandlers();
  try {
    const eventWithoutFrame = { sender: fixture.event.sender };
    assert.deepEqual(
      await fixture.handlers.get('remembered-credentials:save')(eventWithoutFrame, {
        username: 'user',
        password: 'test-password',
      }),
      { success: true }
    );
    assert.deepEqual(await fixture.handlers.get('remembered-credentials:load')(eventWithoutFrame), {
      success: true,
      username: 'user',
      password: 'test-password',
    });
  } finally {
    fixture.cleanup();
  }
});

test('credential handlers accept the app main frame when its webContents identity differs', async () => {
  const fixture = createCredentialHandlers();
  try {
    const equivalentAppWindow = {
      sender: { getURL: () => 'file:///app/dist/index.html' },
      senderFrame: { isMainFrame: true, url: 'file:///app/dist/index.html' },
    };
    assert.deepEqual(
      await fixture.handlers.get('remembered-credentials:save')(equivalentAppWindow, {
        username: 'user',
        password: 'test-password',
      }),
      { success: true }
    );
  } finally {
    fixture.cleanup();
  }
});

test('credential handlers reject subframes and windows outside the active app document', async () => {
  const fixture = createCredentialHandlers();
  try {
    const requests = [
      {
        sender: { getURL: () => 'file:///app/dist/index.html' },
        senderFrame: { isMainFrame: false, url: 'file:///app/dist/index.html' },
      },
      {
        sender: { getURL: () => 'https://example.com/' },
        senderFrame: { isMainFrame: true, url: 'https://example.com/' },
      },
    ];
    for (const event of requests) {
      const result = await fixture.handlers.get('remembered-credentials:load')(event);
      assert.equal(result.success, false);
      assert.equal(result.errorCode, 'UNTRUSTED_CREDENTIAL_WINDOW');
    }
  } finally {
    fixture.cleanup();
  }
});

test('secure credential handlers reject invalid, untrusted and unavailable-storage requests', async () => {
  const fixture = createCredentialHandlers({ encryptionAvailable: false });
  try {
    assert.deepEqual(
      await fixture.handlers.get('remembered-credentials:save')(fixture.event, { username: 'user', password: 'pass' }),
      { success: false, error: 'OS-backed encryption is unavailable' }
    );
    assert.deepEqual(
      await fixture.handlers.get('remembered-credentials:load')(fixture.event),
      { success: false, error: 'OS-backed encryption is unavailable', errorCode: 'ENCRYPTION_UNAVAILABLE' }
    );

    const untrustedEvent = { sender: {}, senderFrame: { isMainFrame: true } };
    assert.deepEqual(
      await fixture.handlers.get('remembered-credentials:save')(untrustedEvent, { username: 'user', password: 'pass' }),
      {
        success: false,
        error: 'Credential access is only available to the application window',
        errorCode: 'UNTRUSTED_CREDENTIAL_WINDOW',
      }
    );

    const invalidFixture = createCredentialHandlers();
    try {
      assert.deepEqual(
        await invalidFixture.handlers.get('remembered-credentials:save')(invalidFixture.event, { username: '', password: 'pass' }),
        { success: false, error: 'Invalid remembered credentials' }
      );
    } finally {
      invalidFixture.cleanup();
    }
  } finally {
    fixture.cleanup();
  }
});

test('credential loading recovers a legacy password when the current credential file is unreadable', async () => {
  const fixture = createCredentialHandlers();
  try {
    fs.writeFileSync(path.join(fixture.userDataPath, 'remembered-credentials.bin'), 'invalid encrypted data');
    fs.writeFileSync(path.join(fixture.userDataPath, 'remembered-password.bin'), 'legacy-password');

    assert.deepEqual(await fixture.handlers.get('remembered-credentials:load')(fixture.event), {
      success: true,
      username: '',
      password: 'legacy-password',
    });
  } finally {
    fixture.cleanup();
  }
});

test('credential loading reports unreadable encrypted data without returning a false success', async () => {
  const fixture = createCredentialHandlers();
  try {
    fs.writeFileSync(path.join(fixture.userDataPath, 'remembered-credentials.bin'), 'invalid encrypted data');

    const result = await fixture.handlers.get('remembered-credentials:load')(fixture.event);
    assert.equal(result.success, false);
    assert.equal(result.errorCode, 'CREDENTIALS_UNREADABLE');
  } finally {
    fixture.cleanup();
  }
});

test('saving new credentials replaces an unreadable file and restores future reads', async () => {
  const fixture = createCredentialHandlers();
  try {
    fs.writeFileSync(path.join(fixture.userDataPath, 'remembered-credentials.bin'), 'invalid encrypted data');

    assert.deepEqual(
      await fixture.handlers.get('remembered-credentials:save')(fixture.event, { username: 'user', password: 'new-password' }),
      { success: true }
    );
    assert.deepEqual(await fixture.handlers.get('remembered-credentials:load')(fixture.event), {
      success: true,
      username: 'user',
      password: 'new-password',
    });
  } finally {
    fixture.cleanup();
  }
});

test('saving updated credentials replaces the previous password and username', async () => {
  const fixture = createCredentialHandlers();
  try {
    const save = fixture.handlers.get('remembered-credentials:save');
    assert.deepEqual(await save(fixture.event, { username: 'old-user', password: 'old-password' }), { success: true });
    assert.deepEqual(await save(fixture.event, { username: 'new-user', password: 'new-password' }), { success: true });
    assert.deepEqual(await fixture.handlers.get('remembered-credentials:load')(fixture.event), {
      success: true,
      username: 'new-user',
      password: 'new-password',
    });
  } finally {
    fixture.cleanup();
  }
});
