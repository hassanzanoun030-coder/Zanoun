import assert from 'node:assert/strict';
import test from 'node:test';
import type { Client } from '../../types';
import { groupDuplicateCustomers, normalizeCustomerName } from './customerRecords';

const customer = (values: Partial<Client>): Client => ({
  id: 'client-default',
  name: 'Customer',
  phone: '',
  email: '',
  type: 'customer',
  ...values,
});

test('groups customer records with case and whitespace differences without losing contact details', () => {
  const grouped = groupDuplicateCustomers([
    customer({ id: 'first', name: '  Example   Customer ' }),
    customer({ id: 'second', name: 'example customer', phone: '555-0100', email: 'test@example.com' }),
  ]);

  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].id, 'first');
  assert.deepEqual(grouped[0].duplicateIds, ['first', 'second']);
  assert.equal(grouped[0].phone, '555-0100');
  assert.equal(grouped[0].email, 'test@example.com');
});

test('does not group suppliers with customers or customers with distinct names', () => {
  const grouped = groupDuplicateCustomers([
    customer({ id: 'customer-1', name: 'Example' }),
    customer({ id: 'customer-2', name: 'Different' }),
    customer({ id: 'supplier-1', name: 'Example', type: 'supplier' }),
  ]);

  assert.deepEqual(grouped.map(client => client.id), ['customer-1', 'customer-2']);
});

test('normalizes composed Unicode and repeated whitespace consistently', () => {
  assert.equal(normalizeCustomerName('  Café  Client '), normalizeCustomerName('Cafe\u0301 Client'));
});
