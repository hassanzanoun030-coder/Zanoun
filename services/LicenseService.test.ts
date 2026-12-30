import assert from 'node:assert/strict';
import test from 'node:test';
import { licenseService } from './LicenseService';
import { clearTrustedClock } from '../src/services/trustedClock';

const setupOfflineEnvironment = () => {
  const values = new Map<string, string>();
  const originals = new Map<string, PropertyDescriptor | undefined>();
  const defineGlobal = (key: string, value: unknown) => {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  };
  defineGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
    key: (index: number) => Array.from(values.keys())[index] ?? null,
    get length() { return values.size; },
  });
  defineGlobal('window', {
    location: { origin: 'http://localhost:3000', search: '?localFallback=1', href: 'http://localhost:3000/?localFallback=1' },
    screen: { width: 1920, height: 1080 },
    electronAPI: { getTrustedNetworkTime: async () => ({ trustedTime: Date.now() }) },
  });
  defineGlobal('fetch', async () => {
    throw new Error('offline test');
  });
  clearTrustedClock();

  return {
    values,
    restore() {
      clearTrustedClock();
      originals.forEach((descriptor, key) => {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
      });
    },
  };
};

const createActivatedRecord = async (now: number) => {
  const fingerprint = await licenseService.getFingerprint();
  const keyDate = new Date(now);
  const licenseKey = licenseService.generateLicenseKey(fingerprint, keyDate);
  const expiryDate = new Date(keyDate.getFullYear(), keyDate.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
  return {
    fingerprint,
    isActivated: true,
    licenseKey,
    expiryDate,
    activationDate: now - 60_000,
    firstSeen: now - 60_000,
    lastSeen: now - 10_000,
    trialDuration: 3 * 24 * 60 * 60 * 1000,
  };
};

test('allows offline access only for a valid activated license saved on this device', async (t) => {
  const environment = setupOfflineEnvironment();
  t.after(environment.restore);
  const now = Date.now();
  const record = await createActivatedRecord(now);
  environment.values.set('zanoun_client_license', JSON.stringify(record));

  const result = await licenseService.checkLicense();

  assert.equal(result.status, 'active');
  assert.equal(result.errorCode, undefined);
  assert.ok(Number(JSON.parse(environment.values.get('zanoun_client_license')!).lastSeen) >= record.lastSeen);
});

test('allows an active license whose embedded key date has passed', async (t) => {
  const environment = setupOfflineEnvironment();
  t.after(environment.restore);
  const now = Date.now();
  const fingerprint = await licenseService.getFingerprint();
  const record = {
    fingerprint,
    isActivated: true,
    licenseKey: licenseService.generateLicenseKey(fingerprint, new Date(2020, 0, 15)),
    expiryDate: now + 30 * 24 * 60 * 60 * 1000,
    firstSeen: now - 60_000,
    lastSeen: now - 10_000,
    trialDuration: 3 * 24 * 60 * 60 * 1000,
  };
  environment.values.set('zanoun_client_license', JSON.stringify(record));

  const result = await licenseService.checkLicense();

  assert.equal(result.status, 'active');
  assert.equal(result.errorCode, undefined);
});

test('continues an unexpired local trial using trusted network time', async (t) => {
  const environment = setupOfflineEnvironment();
  t.after(environment.restore);
  const now = Date.now();
  const record = await createActivatedRecord(now);
  environment.values.set('zanoun_client_license', JSON.stringify({
    ...record,
    isActivated: false,
    licenseKey: null,
  }));

  const result = await licenseService.checkLicense();

  assert.equal(result.status, 'trial');
  assert.equal(result.errorCode, undefined);
});

test('starts a local trial when the license server is unavailable', async (t) => {
  const environment = setupOfflineEnvironment();
  t.after(environment.restore);

  const result = await licenseService.checkLicense();
  const record = JSON.parse(environment.values.get('zanoun_client_license')!);

  assert.equal(result.status, 'trial');
  assert.equal(record.isActivated, false);
  assert.equal(record.expiryDate - record.firstSeen, 3 * 24 * 60 * 60 * 1000);
});

test('activates and stores a matching license locally without the application server', async (t) => {
  const environment = setupOfflineEnvironment();
  t.after(environment.restore);

  await licenseService.checkLicense();
  const fingerprint = await licenseService.getFingerprint();
  const licenseKey = licenseService.generateLicenseKey(fingerprint, new Date());

  const result = await licenseService.activate(licenseKey);
  const record = JSON.parse(environment.values.get('zanoun_client_license')!);

  assert.equal(result.status, 'success');
  assert.equal(record.isActivated, true);
  assert.equal(record.licenseKey, licenseKey);
});

test('rejects offline access when the clock is moved back beyond allowed drift', async (t) => {
  const environment = setupOfflineEnvironment();
  t.after(environment.restore);
  const record = await createActivatedRecord(Date.now() + 10 * 60 * 1000);
  environment.values.set('zanoun_client_license', JSON.stringify(record));

  const result = await licenseService.checkLicense();

  assert.equal(result.status, 'expired');
  assert.equal(result.errorCode, 'DATE_ROLLBACK_DETECTED');
});
