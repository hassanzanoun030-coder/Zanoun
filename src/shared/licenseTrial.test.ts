import assert from 'node:assert/strict';
import test from 'node:test';
import {
  capTrialExpiry,
  getTrialStartDate,
  isSystemClockSynchronized,
  MAX_CLOCK_DRIFT_MS,
  TRIAL_DURATION_MS,
} from './licenseTrial.js';

test('trial starts no later than trusted server time', () => {
  const trustedNow = 1_800_000_000_000;
  assert.equal(getTrialStartDate(trustedNow + 60_000, trustedNow), trustedNow);
  assert.equal(getTrialStartDate(trustedNow - 60_000, trustedNow), trustedNow - 60_000);
});

test('trial expires within three days and never extends an earlier expiry', () => {
  const firstSeen = 1_800_000_000_000;
  const oldSevenDayExpiry = firstSeen + 7 * 24 * 60 * 60 * 1000;
  assert.equal(capTrialExpiry(firstSeen, oldSevenDayExpiry), firstSeen + TRIAL_DURATION_MS);
  assert.equal(capTrialExpiry(firstSeen, firstSeen + 2 * 24 * 60 * 60 * 1000), firstSeen + 2 * 24 * 60 * 60 * 1000);
});

test('system time must stay within the trusted-time tolerance', () => {
  const trustedTime = 1_800_000_000_000;
  assert.equal(isSystemClockSynchronized(trustedTime + MAX_CLOCK_DRIFT_MS, trustedTime), true);
  assert.equal(isSystemClockSynchronized(trustedTime + MAX_CLOCK_DRIFT_MS + 1, trustedTime), false);
  assert.equal(isSystemClockSynchronized(Number.NaN, trustedTime), false);
});
