export const TRIAL_DAYS = 3;
export const TRIAL_DURATION_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;
export const MAX_CLOCK_DRIFT_MS = 2 * 60 * 1000;

export function isSystemClockSynchronized(systemTime: number, trustedTime: number): boolean {
  return Number.isFinite(systemTime) &&
    Number.isFinite(trustedTime) &&
    Math.abs(systemTime - trustedTime) <= MAX_CLOCK_DRIFT_MS;
}

export function getTrialStartDate(reportedStart: unknown, trustedNow: number): number {
  const timestamp = Number(reportedStart);
  return Number.isFinite(timestamp) && timestamp > 0
    ? Math.min(timestamp, trustedNow)
    : trustedNow;
}

export function capTrialExpiry(firstSeen: number, expiryDate: number): number {
  const maximumExpiry = firstSeen + TRIAL_DURATION_MS;
  return Number.isFinite(expiryDate)
    ? Math.min(expiryDate, maximumExpiry)
    : maximumExpiry;
}
