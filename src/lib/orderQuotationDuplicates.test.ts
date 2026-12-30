import assert from 'node:assert/strict';
import test from 'node:test';
import { getDuplicateOrderQuotationIds, hasDuplicateOrderQuotationId } from './orderQuotationDuplicates';

const orders = [
  { id: 'first', quotationId: ' QT-1025 ' },
  { id: 'second', quotationId: 'qt-1025' },
  { id: 'third', quotationId: 'QT-2040' },
  { id: 'no-quotation', quotationId: '0' },
];

test('detects duplicate quotation numbers or names regardless of whitespace and case', () => {
  assert.equal(hasDuplicateOrderQuotationId('qt-1025', orders), true);
  assert.equal(hasDuplicateOrderQuotationId(' QT-2040 ', orders), true);
});

test('ignores the current order while editing and treats empty or zero values as unassigned', () => {
  assert.equal(hasDuplicateOrderQuotationId('QT-2040', orders, 'third'), false);
  assert.equal(hasDuplicateOrderQuotationId('', orders), false);
  assert.equal(hasDuplicateOrderQuotationId('0', orders), false);
});

test('marks every work order sharing a quotation reference', () => {
  assert.deepEqual(
    [...getDuplicateOrderQuotationIds(orders)].sort(),
    ['first', 'second']
  );
});
