import test from 'node:test';
import assert from 'node:assert/strict';
import { getNewSidebarItems } from './sidebarNewRecords';

test('marks only destinations with newly added records', () => {
  assert.deepEqual(
    getNewSidebarItems('operationOrders', [{ id: 'existing' }], [{ id: 'existing' }, { id: 'new' }]),
    ['orders', 'invoices'],
  );
});

test('does not mark a collection for updates or deletions', () => {
  assert.deepEqual(
    getNewSidebarItems('products', [{ id: 'existing' }], [{ id: 'existing' }]),
    [],
  );
  assert.deepEqual(getNewSidebarItems('products', [{ id: 'deleted' }], []), []);
});

test('routes new customers and suppliers to their respective menus', () => {
  assert.deepEqual(
    getNewSidebarItems('clients', [], [
      { id: 'customer-1', type: 'customer' },
      { id: 'supplier-1', type: 'supplier' },
    ]),
    ['customers', 'clients'],
  );
});

test('marks equipment only when a machine is added to a section', () => {
  assert.deepEqual(
    getNewSidebarItems(
      'sections',
      [{ id: 'section-1', machines: [{ id: 'machine-1' }] }],
      [{ id: 'section-1', machines: [{ id: 'machine-1' }, { id: 'machine-2' }] }],
    ),
    ['devices'],
  );
});

test('marks messages when a new inbox message arrives', () => {
  assert.deepEqual(getNewSidebarItems('inboxMessages', [], [{ id: 'message-1' }]), ['messages']);
});

test('marks both purchase-request menus when new supply requests are added', () => {
  assert.deepEqual(
    getNewSidebarItems('purchaseRequests', [], [{ id: 'request-1' }]),
    ['purchases', 'purchasing'],
  );
});

test('marks staff menu for attendance and overtime additions', () => {
  assert.deepEqual(getNewSidebarItems('attendance', [], [{ id: 'attendance-1' }]), ['employees']);
  assert.deepEqual(getNewSidebarItems('overtimeHistory', [], [{ id: 'overtime-1' }]), ['employees']);
});

test('marks every menu destination for collections that feed multiple lists', () => {
  assert.deepEqual(getNewSidebarItems('orders', [], [{ id: 'order-1' }]), ['sales', 'orders']);
  assert.deepEqual(
    getNewSidebarItems('operationOrders', [], [{ id: 'operation-order-1' }]),
    ['orders', 'invoices'],
  );
  assert.deepEqual(
    getNewSidebarItems('purchaseRequests', [], [{ id: 'request-1' }]),
    ['purchases', 'purchasing'],
  );
});

test('marks all other automatically linked menus when a record is added', () => {
  const cases: Array<[string, string]> = [
    ['products', 'inventory'],
    ['finishedProducts', 'finished-products'],
    ['purchaseOrders', 'purchasing'],
    ['maintenanceRequests', 'maintenance'],
    ['costSheets', 'costs'],
    ['employees', 'employees'],
    ['materialPrices', 'inventory'],
    ['salesReps', 'sales-reps'],
    ['quotations', 'quotations'],
    ['inboxMessages', 'messages'],
  ];

  for (const [collection, menuItem] of cases) {
    assert.deepEqual(
      getNewSidebarItems(collection, [], [{ id: `${collection}-new` }]),
      [menuItem],
      `Expected ${collection} additions to mark ${menuItem}`,
    );
  }
});

test('marks the catalog when a finished product with images is added', () => {
  assert.deepEqual(
    getNewSidebarItems('finishedProducts', [], [{ id: 'product-with-image', image: 'data:image/png;base64,abc' }]),
    ['finished-products', 'catalog'],
  );
  assert.deepEqual(
    getNewSidebarItems('finishedProducts', [], [{ id: 'product-without-image' }]),
    ['finished-products'],
  );
});
