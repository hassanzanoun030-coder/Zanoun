import test from 'node:test';
import assert from 'node:assert/strict';
import { getStatusColorClass } from './statusColors';

test('groups pending and delayed statuses into the warning color', () => {
  assert.equal(getStatusColorClass('pending'), 'status-color--warning');
  assert.equal(getStatusColorClass('متأخر'), 'status-color--warning');
});

test('groups running, completed, and attendance statuses into success', () => {
  assert.equal(getStatusColorClass('in_progress'), 'status-color--success');
  assert.equal(getStatusColorClass('قيد التنفيذ'), 'status-color--success');
  assert.equal(getStatusColorClass('حاضر'), 'status-color--success');
  assert.equal(getStatusColorClass('approved'), 'status-color--success');
  assert.equal(getStatusColorClass('present'), 'status-color--success');
  assert.equal(getStatusColorClass('absent'), 'status-color--danger');
  assert.equal(getStatusColorClass('late'), 'status-color--warning');
  assert.equal(getStatusColorClass('excused'), 'status-color--warning');
});

test('keeps stopped and unavailable statuses red and available statuses blue', () => {
  assert.equal(getStatusColorClass('not_working'), 'status-color--danger');
  assert.equal(getStatusColorClass('overdue'), 'status-color--danger');
  assert.equal(getStatusColorClass('غير متوفر'), 'status-color--danger');
  assert.equal(getStatusColorClass('available'), 'status-color--info');
  assert.equal(getStatusColorClass('متوفر'), 'status-color--info');
});
