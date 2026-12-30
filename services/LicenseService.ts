import { deviceService } from '@/services/deviceService';
import { setLocalStorageItem } from '../src/utils/localStorage';
import { fetchApi } from '../src/services/api';
import { getTrustedTime, updateTrustedClock } from '../src/services/trustedClock';
import { MAX_CLOCK_DRIFT_MS, TRIAL_DURATION_MS } from '../src/shared/licenseTrial';
import { verifyLicenseKey as validateLicenseKey } from '../src/shared/licenseKey';

export interface LicenseStatus {
  status: 'active' | 'trial' | 'trial_expired' | 'expired';
  trialDaysLeft?: number;
  expiryDate?: number;
  activationDate?: number;
  trialStartDate?: number;
  trialEndDate?: number;
  trustedTime?: number;
  licenseKey?: string;
  message?: string;
  errorCode?: string;
}

interface LocalLicenseRecord {
  fingerprint: string;
  isActivated: boolean;
  licenseKey: string | null;
  expiryDate: number;
  activationDate?: number;
  firstSeen: number;
  lastSeen: number;
  trialDuration: number;
  deviceInfo?: Record<string, any>;
  licenseType?: 'month' | 'year';
}

class LicenseService {
  private readonly STORAGE_KEY = 'zanoun_client_license';

  private readRecord(): LocalLicenseRecord | null {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as LocalLicenseRecord;
      if (!parsed || !parsed.fingerprint) return null;
      return parsed;
    } catch (e) {
      console.warn('Failed to read local license record:', e);
      return null;
    }
  }

  private writeRecord(record: LocalLicenseRecord): boolean {
    return setLocalStorageItem(this.STORAGE_KEY, JSON.stringify(record));
  }

  private isLocalFallback(): boolean {
    return typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('localFallback');
  }

  private async getLocalTrustedTime(): Promise<number> {
    const requestStartedAt = performance.now();
    const result = await window.electronAPI?.getTrustedNetworkTime?.();
    const responseReceivedAt = performance.now();
    if (!Number.isFinite(result?.trustedTime)) {
      throw new Error('The computer did not return a trusted network time.');
    }

    updateTrustedClock(result.trustedTime, requestStartedAt, responseReceivedAt);
    const trustedTime = getTrustedTime(responseReceivedAt);
    if (!trustedTime) {
      throw new Error('Could not establish a trusted clock from the computer.');
    }
    return trustedTime;
  }

  private getTrimmedFingerprint(fingerprint: string): string {
    return fingerprint.substring(5, fingerprint.length - 10);
  }

  private buildDateDigitsForLicense(date: Date, mode: 'month' | 'year'): string[] {
    const startDay = date.getDate();
    const endDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();

    const startDayCode = String(startDay).padStart(2, '0');
    const endDayCode = String(endDay).padStart(2, '0');
    const monthCode = String(month).padStart(2, '0');
    const yearCode = String(year).padStart(4, '0');

    if (mode === 'month') {
      return [
        startDayCode[0], startDayCode[1],
        endDayCode[0], endDayCode[1],
        monthCode[0], monthCode[1],
        String(year % 100).padStart(2, '0')[0], String(year % 100).padStart(2, '0')[1]
      ];
    }

    return [
      startDayCode[0], startDayCode[1],
      endDayCode[0], endDayCode[1],
      monthCode[0], monthCode[1],
      yearCode[0], yearCode[1], yearCode[2], yearCode[3]
    ];
  }

  generateLicenseKey(fingerprint: string, activationDate: Date | string, duration: 'month' | 'year' = 'month'): string {
    if (!fingerprint || fingerprint.length < 16) {
      throw new Error('INVALID_FINGERPRINT');
    }

    const date = new Date(activationDate);
    if (Number.isNaN(date.getTime())) {
      throw new Error('INVALID_DATE');
    }

    const trimmedFingerprint = this.getTrimmedFingerprint(fingerprint);
    const interleavedDigits = this.buildDateDigitsForLicense(date, duration);

    let rest = '';
    for (let i = 0; i < trimmedFingerprint.length; i++) {
      rest += trimmedFingerprint[i];
      if (i < interleavedDigits.length) {
        rest += interleavedDigits[i];
      }
    }

    const startDay = date.getDate();
    const endDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    const prod = duration === 'year'
      ? Number(String(startDay).padStart(2, '0')) * Number(String(endDay).padStart(2, '0')) * Number(String(month).padStart(2, '0')) * Number(String(year).padStart(4, '0'))
      : Number(String(startDay).padStart(2, '0')) * Number(String(endDay).padStart(2, '0')) * Number(String(month).padStart(2, '0')) * Number(String(year % 100).padStart(2, '0'));

    return `${String(prod)}${rest}`;
  }

  private verifyLicenseKey(fingerprint: string, licenseKey: string) {
    return validateLicenseKey(fingerprint, licenseKey);
  }

  async getFingerprint(): Promise<string> {
    return await deviceService.getFingerprint();
  }

  private checkOfflineLicense(
    fingerprint: string,
    deviceInfo: Record<string, any>,
    record: LocalLicenseRecord | null,
    trustedNow: number,
  ): LicenseStatus {
    const now = trustedNow;
    if (!record) {
      const firstSeen = now;
      const trialRecord: LocalLicenseRecord = {
        fingerprint,
        isActivated: false,
        licenseKey: null,
        expiryDate: firstSeen + TRIAL_DURATION_MS,
        firstSeen,
        lastSeen: now,
        trialDuration: TRIAL_DURATION_MS,
        deviceInfo,
      };
      if (!this.writeRecord(trialRecord)) {
        return {
          status: 'expired',
          message: 'The local trial record could not be saved.',
          errorCode: 'LICENSE_STORAGE_FAILED',
        };
      }
      return {
        status: 'trial',
        trialDaysLeft: Math.ceil(TRIAL_DURATION_MS / (24 * 60 * 60 * 1000)),
        expiryDate: trialRecord.expiryDate,
        activationDate: firstSeen,
        trialStartDate: firstSeen,
        trialEndDate: trialRecord.expiryDate,
        trustedTime: now,
      };
    }

    if (
      record.fingerprint !== fingerprint ||
      !Number.isFinite(record.expiryDate) ||
      !Number.isFinite(record.firstSeen) ||
      !Number.isFinite(record.lastSeen)
    ) {
      return {
        status: 'expired',
        message: 'The local license record is invalid. Activate a valid license for this device.',
        errorCode: 'LOCAL_LICENSE_INVALID',
      };
    }

    if (now + MAX_CLOCK_DRIFT_MS < record.lastSeen) {
      return {
        status: 'expired',
        message: 'The system clock is earlier than the last verified license time.',
        errorCode: 'DATE_ROLLBACK_DETECTED',
      };
    }

    const currentTrustedNow = Math.max(now, record.lastSeen);
    if (!record.isActivated) {
      const expiryDate = Math.min(record.expiryDate, record.firstSeen + TRIAL_DURATION_MS);
      if (expiryDate <= currentTrustedNow) {
        return {
          status: 'trial_expired',
          trialDaysLeft: 0,
          expiryDate,
          activationDate: record.firstSeen,
          trialStartDate: record.firstSeen,
          trialEndDate: expiryDate,
          trustedTime: currentTrustedNow,
          message: 'The local trial has expired. Enter a license key to activate this device.',
        };
      }
      if (!this.writeRecord({ ...record, expiryDate, lastSeen: currentTrustedNow, deviceInfo })) {
        return {
          status: 'expired',
          message: 'The local trial record could not be updated.',
          errorCode: 'LICENSE_STORAGE_FAILED',
        };
      }
      return {
        status: 'trial',
        trialDaysLeft: Math.ceil((expiryDate - currentTrustedNow) / (24 * 60 * 60 * 1000)),
        expiryDate,
        activationDate: record.firstSeen,
        trialStartDate: record.firstSeen,
        trialEndDate: expiryDate,
        trustedTime: currentTrustedNow,
      };
    }

    if (!record.licenseKey) {
      return {
        status: 'expired',
        message: 'The local activated license record is missing its key.',
        errorCode: 'LOCAL_LICENSE_INVALID',
      };
    }

    if (record.expiryDate <= currentTrustedNow) {
      return {
        status: 'expired',
        message: 'The locally verified license has expired.',
        errorCode: 'LICENSE_DATE_EXPIRED',
      };
    }

    const validation = this.verifyLicenseKey(fingerprint, record.licenseKey);
    if (!validation.valid) {
      return {
        status: 'expired',
        message: 'The locally stored license is invalid or expired.',
        errorCode: validation.error || 'INVALID_LICENSE',
      };
    }

    if (!this.writeRecord({ ...record, lastSeen: currentTrustedNow, deviceInfo })) {
      return {
        status: 'expired',
        message: 'The verified license time could not be saved locally.',
        errorCode: 'LICENSE_SERVER_UNAVAILABLE',
      };
    }

    return {
      status: 'active',
      expiryDate: record.expiryDate,
      activationDate: record.activationDate,
      licenseKey: record.licenseKey,
      trustedTime: currentTrustedNow,
    };
  }

  async checkLicense(): Promise<LicenseStatus> {
    const fingerprint = await deviceService.getFingerprint();
    const deviceInfo = deviceService.getDeviceInfo();
    const record = this.readRecord();

    try {
      const requestStartedAt = performance.now();
      const response = await fetchApi('/api/license/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fingerprint,
          deviceInfo,
          trialStartDate: record && !record.isActivated ? record.firstSeen : undefined,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const responseReceivedAt = performance.now();
      const result = await response.json() as LicenseStatus;

      if (Number.isFinite(result.trustedTime)) {
        updateTrustedClock(result.trustedTime!, requestStartedAt, responseReceivedAt);
      }

      if (!response.ok) {
        if (result.errorCode) {
          return {
            status: 'expired',
            message: result.message,
            errorCode: result.errorCode,
            trustedTime: result.trustedTime,
            trialDaysLeft: 0,
          };
        }
        throw new Error(`License server returned HTTP ${response.status}`);
      }

      if (!['active', 'trial', 'trial_expired', 'expired'].includes(result.status)) {
        throw new Error('License server returned an invalid status.');
      }
      if (result.errorCode === 'TIME_SOURCE_UNAVAILABLE' || result.errorCode === 'TIME_SYNC_REQUIRED') {
        return result;
      }
      if (!Number.isFinite(result.trustedTime)) {
        throw new Error('License server response is missing trusted time.');
      }
      if ((result.status === 'active' || result.status === 'trial') &&
          (!Number.isFinite(result.expiryDate) || !result.expiryDate)) {
        throw new Error('License server response is missing an expiry date.');
      }

      if (result.expiryDate) {
        const firstSeen = result.trialStartDate || result.activationDate || record?.firstSeen || result.trustedTime!;
        this.writeRecord({
          fingerprint,
          isActivated: result.status === 'active',
          licenseKey: result.licenseKey || null,
          expiryDate: result.expiryDate,
          activationDate: result.activationDate,
          firstSeen,
          lastSeen: result.trustedTime!,
          trialDuration: TRIAL_DURATION_MS,
          deviceInfo,
        });
      }
      return result;
    } catch (error) {
      console.error('Authoritative license check failed.', error);
      if (this.isLocalFallback()) {
        try {
          const trustedTime = await this.getLocalTrustedTime();
          return this.checkOfflineLicense(fingerprint, deviceInfo, record, trustedTime);
        } catch (timeError) {
          console.error('Local license check could not obtain trusted network time.', timeError);
          return {
            status: 'expired',
            message: 'Connect this computer to the internet so Windows can verify trusted time.',
            errorCode: 'TIME_SOURCE_UNAVAILABLE',
            trialDaysLeft: 0,
          };
        }
      }
      return {
        status: 'expired',
        message: 'The license server could not be reached. Check the server and this computer’s network connection.',
        errorCode: 'LICENSE_SERVER_UNAVAILABLE',
        trialDaysLeft: 0,
      };
    }
  }

  async activate(licenseKey: string): Promise<{ status: string; expiryDate?: number; activationDate?: number; trustedTime?: number; error?: string; errorCode?: string }> {
    const fingerprint = await deviceService.getFingerprint();
    const trustedTime = getTrustedTime();
    if (!trustedTime) {
      return { status: 'error', error: 'Connect to the internet to verify secure time.', errorCode: 'TIME_SOURCE_UNAVAILABLE' };
    }
    const validation = this.verifyLicenseKey(fingerprint, licenseKey);
    if (!validation.valid) {
      return { status: 'error', error: validation.error || 'INVALID_LICENSE' };
    }

    if (this.isLocalFallback()) {
      const now = trustedTime;
      const existing = this.readRecord();
      const duration = validation.duration === 'year' ? 365 : 30;
      const expiryDate = now + duration * 24 * 60 * 60 * 1000;
      if (!this.writeRecord({
        fingerprint,
        isActivated: true,
        licenseKey,
        expiryDate,
        activationDate: now,
        firstSeen: existing?.firstSeen || now,
        lastSeen: now,
        trialDuration: TRIAL_DURATION_MS,
        deviceInfo: existing?.deviceInfo || deviceService.getDeviceInfo(),
        licenseType: validation.duration,
      })) {
        return {
          status: 'error',
          error: 'Could not save this license on the computer.',
          errorCode: 'LICENSE_STORAGE_FAILED',
        };
      }
      return { status: 'success', expiryDate, activationDate: now, trustedTime: now };
    }

    try {
      const requestStartedAt = performance.now();
      const response = await fetchApi('/api/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fingerprint, licenseKey }),
        signal: AbortSignal.timeout(10_000),
      });
      const responseReceivedAt = performance.now();
      const result = await response.json();
      if (Number.isFinite(result.trustedTime)) {
        updateTrustedClock(result.trustedTime, requestStartedAt, responseReceivedAt);
      }
      if (!response.ok || result.status !== 'success' || !Number.isFinite(result.expiryDate)) {
        return {
          status: 'error',
          error: result.error || `License server returned HTTP ${response.status}`,
          errorCode: result.errorCode,
          trustedTime: result.trustedTime,
        };
      }

      const now = result.trustedTime as number;
      const existing = this.readRecord();
      this.writeRecord({
        fingerprint,
        isActivated: true,
        licenseKey,
        expiryDate: result.expiryDate,
        activationDate: now,
        firstSeen: existing?.firstSeen || now,
        lastSeen: now,
        trialDuration: TRIAL_DURATION_MS,
        deviceInfo: existing?.deviceInfo || deviceService.getDeviceInfo(),
      });
      return {
        status: 'success',
        expiryDate: result.expiryDate,
        activationDate: result.activationDate || now,
        trustedTime: now,
      };
    } catch (error) {
      console.error('License activation request failed.', error);
      return {
        status: 'error',
        error: 'Could not reach the license server. Connect and try again.',
        errorCode: 'LICENSE_SERVER_UNAVAILABLE',
      };
    }
  }
}

export const licenseService = new LicenseService();
