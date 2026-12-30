import assert from 'node:assert/strict';
import test from 'node:test';
import { clearTrustedClock, getTrustedTime, updateTrustedClock } from './trustedClock.js';

test('trusted time advances from a monotonic anchor, independent of wall-clock changes', () => {
  clearTrustedClock();
  const trustedTime = 1_800_000_000_000;

  assert.equal(updateTrustedClock(trustedTime, 100, 300), true);
  assert.equal(getTrustedTime(300), trustedTime + 100);
  assert.equal(getTrustedTime(1_300), trustedTime + 1_100);
});

test('invalid or backwards clock samples are rejected', () => {
  clearTrustedClock();
  assert.equal(updateTrustedClock(Number.NaN, 100, 200), false);
  assert.equal(updateTrustedClock(1_800_000_000_000, 200, 100), false);
  assert.equal(getTrustedTime(300), null);
});
