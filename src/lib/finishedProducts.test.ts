import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeFinishedProductFromOrder } from './finishedProducts';

test('marks a finished product automatically created from an order as new', () => {
  const products = mergeFinishedProductFromOrder([], {
    id: 'order-1',
    quotationId: 'quote-1',
    registrationDate: '2026-10-25',
  }, {
    itemName: 'New product',
    quantity: 2,
  });

  assert.equal(products.length, 1);
  assert.equal(products[0].isNew, true);
});

test('does not mark an existing finished product as newly added when an order is merged', () => {
  const existingProduct = {
    id: 'product-1',
    name: 'Existing product',
    isNew: false,
    orderHistory: [],
  };
  const products = mergeFinishedProductFromOrder([existingProduct], {
    id: 'order-1',
    quotationId: 'quote-1',
  }, {
    itemName: 'Existing product',
    quantity: 2,
  });

  assert.equal(products.length, 1);
  assert.equal(products[0].isNew, false);
});

test('does not add or update a finished product when automatic addition is disabled', () => {
  const existingProduct = {
    id: 'product-1',
    name: 'Existing product',
    sellingPrice: 10,
    orderHistory: [],
  };
  const newProductResult = mergeFinishedProductFromOrder([], {
    id: 'order-1',
  }, {
    itemName: 'New product',
    autoAddToProducts: false,
  });
  const existingProductResult = mergeFinishedProductFromOrder([existingProduct], {
    id: 'order-1',
  }, {
    itemName: 'Existing product',
    quantity: 2,
    autoAddToProducts: false,
  });

  assert.equal(newProductResult.length, 0);
  assert.deepEqual(existingProductResult, [existingProduct]);
});
