import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanupExpiredStorageMarkers, getLocalStorageItem, setLocalStorageItem } from './localStorage';

const installStorage = (initial: Record<string, string> = {}, maxBytes = Infinity) => {
  const store = new Map(Object.entries(initial));
  const storage = {
    get length() {
      return store.size;
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    removeItem: (key: string) => store.delete(key),
    setItem: (key: string, value: string) => {
      const existingValue = store.get(key);
      const currentSize = Array.from(store.entries()).reduce(
        (size, [storedKey, storedValue]) => size + storedKey.length + storedValue.length,
        0,
      );
      const nextSize = currentSize - (existingValue ? key.length + existingValue.length : 0) + key.length + value.length;
      if (nextSize > maxBytes) {
        const error = new Error('Storage quota exceeded');
        error.name = 'QuotaExceededError';
        throw error;
      }
      store.set(key, value);
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  return store;
};

test('cleans expired notification markers but preserves recent markers and application data', () => {
  const now = new Date('2026-10-15T12:00:00Z').getTime();
  const store = installStorage({
    'notif-employee-contract-e1-2026-10-10': 'true',
    'notif-deadline-reminder-order1-2026-10-16': 'true',
    'last_shift_start_notified_2026-10-15': 'true',
    'AdFactoryDB2_products': '[{"id":"p1"}]',
  });

  const removed = cleanupExpiredStorageMarkers(now);

  assert.equal(removed, 1);
  assert.equal(store.has('notif-employee-contract-e1-2026-10-10'), false);
  assert.equal(store.has('notif-deadline-reminder-order1-2026-10-16'), true);
  assert.equal(store.has('last_shift_start_notified_2026-10-15'), true);
  assert.equal(store.has('AdFactoryDB2_products'), true);
});

test('retries quota-limited writes after pruning expired markers', () => {
  const now = new Date('2026-10-15T12:00:00Z');
  const staleDate = new Date(now);
  staleDate.setDate(staleDate.getDate() - 3);
  const staleKey = `notif-global-shift-start-${staleDate.toISOString().slice(0, 10)}`;
  const store = installStorage({ [staleKey]: 'x'.repeat(100), appData: 'y'.repeat(20) }, 130);

  assert.equal(setLocalStorageItem('new-setting', 'saved'), true);
  assert.equal(store.has(staleKey), false);
  assert.equal(store.get('new-setting'), 'saved');
  assert.equal(store.get('appData'), 'y'.repeat(20));
});

test('does not throw or erase application data when persistent data alone exceeds quota', () => {
  const store = installStorage({ AdFactoryDB2_products: 'x'.repeat(100) }, 20);

  assert.equal(setLocalStorageItem('zanoun_app_settings', 'new-settings'), false);
  assert.equal(getLocalStorageItem('zanoun_app_settings'), 'new-settings');
  assert.equal(store.has('AdFactoryDB2_products'), true);
});
