export const TRIAL_DAYS = 3;
export const TRIAL_DURATION_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;
export const MAX_CLOCK_DRIFT_MS = 2 * 60 * 1000;
export function isSystemClockSynchronized(systemTime, trustedTime) {
    return Number.isFinite(systemTime) &&
        Number.isFinite(trustedTime) &&
        Math.abs(systemTime - trustedTime) <= MAX_CLOCK_DRIFT_MS;
}
export function getTrialStartDate(reportedStart, trustedNow) {
    const timestamp = Number(reportedStart);
    return Number.isFinite(timestamp) && timestamp > 0
        ? Math.min(timestamp, trustedNow)
        : trustedNow;
}
export function capTrialExpiry(firstSeen, expiryDate) {
    const maximumExpiry = firstSeen + TRIAL_DURATION_MS;
    return Number.isFinite(expiryDate)
        ? Math.min(expiryDate, maximumExpiry)
        : maximumExpiry;
}
