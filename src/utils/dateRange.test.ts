import assert from 'node:assert/strict';
import test from 'node:test';
import { isDateWithinRange } from './dateRange';

test('includes ISO timestamp records throughout the selected end date', () => {
  assert.equal(
    isDateWithinRange('2026-10-22T15:56:19', { from: '2026-10-22', to: '2026-10-22' }),
    true,
  );
});

test('excludes records outside selected date bounds and invalid dates', () => {
  assert.equal(isDateWithinRange('2026-10-21T23:59:59', { from: '2026-10-22' }), false);
  assert.equal(isDateWithinRange('not-a-date', { to: '2026-10-22' }), false);
});
