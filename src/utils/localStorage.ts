const DATE_SUFFIX_PATTERN = /(\d{4}-\d{2}-\d{2})$/;
const EXPIRING_MARKER_PREFIXES = [
  'notif-low-stock-',
  'notif-global-',
  'notif-pre-',
  'notif-deadline-reminder-',
  'notif-employee-',
];
const EXPIRING_OVERTIME_PREFIXES = ['ot_reminder_', 'ot_modal_reminder_'];
const MARKER_RETENTION_DAYS = 1;
const volatileValues = new Map<string, string>();

const isQuotaExceededError = (error: unknown): boolean =>
  typeof DOMException !== 'undefined' && error instanceof DOMException
    ? error.name === 'QuotaExceededError' || error.code === 22 || error.code === 1014
    : !!error &&
      typeof error === 'object' &&
      'name' in error &&
      (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');

const isExpiringMarker = (key: string): boolean =>
  EXPIRING_MARKER_PREFIXES.some(prefix => key.startsWith(prefix)) ||
  /^last_(?:shift_end|shift_start|break_start|break_end)_(?:pre_)?notified_/.test(key);

export const cleanupExpiredStorageMarkers = (now = Date.now()): number => {
  const oldestRetainedDate = new Date(now);
  oldestRetainedDate.setDate(oldestRetainedDate.getDate() - MARKER_RETENTION_DAYS);
  const oldestRetainedDateString = oldestRetainedDate.toISOString().slice(0, 10);
  const expiredKeys = new Set<string>();
  const isExpired = (key: string): boolean => {
    if (isExpiringMarker(key)) {
      const date = key.match(DATE_SUFFIX_PATTERN)?.[1];
      return !!date && date < oldestRetainedDateString;
    }

    const overtimePrefix = EXPIRING_OVERTIME_PREFIXES.find(prefix => key.startsWith(prefix));
    if (!overtimePrefix) return false;
    const endTime = Number(key.slice(overtimePrefix.length));
    return Number.isFinite(endTime) && endTime < now - 24 * 60 * 60 * 1000;
  };

  if (typeof localStorage !== 'undefined') {
    try {
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key && isExpired(key)) expiredKeys.add(key);
      }
    } catch (error) {
      console.warn('Could not inspect notification markers in local storage:', error);
    }
  }

  volatileValues.forEach((_value, key) => {
    if (isExpired(key)) expiredKeys.add(key);
  });

  expiredKeys.forEach(key => {
    volatileValues.delete(key);
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.warn(`Could not remove expired notification marker "${key}":`, error);
    }
  });

  return expiredKeys.size;
};

export const getLocalStorageItem = (key: string): string | null => {
  const volatileValue = volatileValues.get(key);
  if (volatileValue !== undefined) return volatileValue;
  if (typeof localStorage === 'undefined') return volatileValues.get(key) ?? null;

  try {
    const value = localStorage.getItem(key);
    if (value !== null) {
      volatileValues.delete(key);
      return value;
    }
  } catch (error) {
    console.warn(`Could not read "${key}" from local storage:`, error);
  }

  return volatileValues.get(key) ?? null;
};

export const setLocalStorageItem = (key: string, value: string): boolean => {
  if (typeof localStorage === 'undefined') {
    console.error(`Could not save "${key}": local storage is unavailable.`);
    volatileValues.set(key, value);
    return false;
  }

  try {
    localStorage.setItem(key, value);
    volatileValues.delete(key);
    return true;
  } catch (error) {
    if (!isQuotaExceededError(error)) {
      volatileValues.set(key, value);
      console.error(`Could not save "${key}" to local storage:`, error);
      return false;
    }
  }

  cleanupExpiredStorageMarkers();

  try {
    localStorage.setItem(key, value);
    volatileValues.delete(key);
    return true;
  } catch (error) {
    volatileValues.set(key, value);
    console.error(
      `Could not save "${key}" to local storage after removing expired notification markers. Existing application data was preserved.`,
      error,
    );
    return false;
  }
};
