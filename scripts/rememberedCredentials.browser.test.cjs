const assert = require('node:assert/strict');
const test = require('node:test');

test('browser password credentials are used when Electron secure storage is unavailable', async () => {
  const { saveRememberedCredentials, loadRememberedCredentials, clearRememberedCredentials } =
    await import('../src/utils/rememberedCredentials.ts');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const previousPasswordCredential = Object.getOwnPropertyDescriptor(globalThis, 'PasswordCredential');
  let storedCredential;
  let silentAccessPrevented = false;

  class TestPasswordCredential {
    constructor({ id, name, password }) {
      this.id = id;
      this.name = name;
      this.password = password;
    }
  }

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { isSecureContext: true },
  });
  Object.defineProperty(globalThis, 'PasswordCredential', {
    configurable: true,
    value: TestPasswordCredential,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      credentials: {
        get: async () => storedCredential,
        store: async credential => {
          storedCredential = credential;
          return credential;
        },
        preventSilentAccess: async () => {
          silentAccessPrevented = true;
        },
      },
    },
  });

  try {
    assert.equal(await saveRememberedCredentials({ username: ' user ', password: 'secret' }), 'secure');
    assert.equal(storedCredential.id, 'user');
    assert.equal(storedCredential.password, 'secret');
    assert.deepEqual(await loadRememberedCredentials(), {
      success: true,
      username: 'user',
      password: 'secret',
    });

    await clearRememberedCredentials();
    assert.equal(silentAccessPrevented, true);
  } finally {
    for (const [key, descriptor] of [
      ['window', previousWindow],
      ['navigator', previousNavigator],
      ['PasswordCredential', previousPasswordCredential],
    ]) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test('unsupported browser credential services defer saving to the native browser password manager', async () => {
  const { saveRememberedCredentials, loadRememberedCredentials } =
    await import('../src/utils/rememberedCredentials.ts');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const previousPasswordCredential = Object.getOwnPropertyDescriptor(globalThis, 'PasswordCredential');

  class TestPasswordCredential {
    constructor(data) {
      Object.assign(this, data);
    }
  }

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { isSecureContext: true },
  });
  Object.defineProperty(globalThis, 'PasswordCredential', {
    configurable: true,
    value: TestPasswordCredential,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      credentials: {
        get: async () => {
          throw new DOMException('Unavailable', 'NotSupportedError');
        },
        store: async () => {
          throw new DOMException('Unavailable', 'NotSupportedError');
        },
      },
    },
  });

  try {
    assert.equal(await saveRememberedCredentials({ username: 'user', password: 'secret' }), 'browser');
    assert.deepEqual(await loadRememberedCredentials(), {
      success: true,
      username: '',
      password: '',
      storageMode: 'browser',
    });
  } finally {
    for (const [key, descriptor] of [
      ['window', previousWindow],
      ['navigator', previousNavigator],
      ['PasswordCredential', previousPasswordCredential],
    ]) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
