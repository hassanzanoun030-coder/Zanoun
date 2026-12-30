import assert from 'node:assert/strict';
import test from 'node:test';
import { OperationOrder, PurchaseOrder, PurchaseRequest, PurchaseRequestItem } from '../../types';
import { getPurchaseRequestsForOperationOrder, isPurchaseRequestItemProcessed } from './orderSupplyRequests';

const order: Pick<OperationOrder, 'id' | 'orderNumber' | 'quotationId' | 'supplyRequestNumber' | 'purchaseRequestNumber'> = {
  id: 'order-1',
  orderNumber: 'OP-1',
  quotationId: 'quotation-1',
  supplyRequestNumber: 'request-1',
  purchaseRequestNumber: 'po-1',
};

const request = (values: Partial<PurchaseRequest>): PurchaseRequest => ({
  id: 'request-default',
  department: 'Purchasing',
  items: [],
  status: 'pending',
  date: '2026-10-22',
  ...values,
});

test('links supply requests by operation order ID and supply request ID', () => {
  const byOrder = request({ id: 'request-by-order', orderId: order.id });
  const byRequestId = request({ id: order.supplyRequestNumber });

  assert.deepEqual(
    getPurchaseRequestsForOperationOrder(order, [byOrder, byRequestId]).map(item => item.id),
    [byOrder.id, byRequestId.id],
  );
});

test('resolves a supply request through the purchase-order ID stored on the operation order', () => {
  const linkedRequest = request({ id: 'request-linked-by-po', orderId: 'another-order' });
  const purchaseOrder = {
    id: 'po-1',
    requestId: linkedRequest.id,
    orderId: order.id,
    date: '2026-10-22',
    items: [],
    status: 'pending',
  } satisfies PurchaseOrder;

  assert.deepEqual(
    getPurchaseRequestsForOperationOrder(order, [linkedRequest], [purchaseOrder]),
    [linkedRequest],
  );
});

test('uses the order number when older requests have no direct link', () => {
  const linked = request({ id: 'legacy-request', orderNumber: order.orderNumber });
  const unrelated = request({ id: 'unrelated', orderNumber: 'OP-2' });

  assert.deepEqual(getPurchaseRequestsForOperationOrder(order, [unrelated, linked]), [linked]);
});

test('links older records when stored identifiers have different primitive types or casing', () => {
  const linked = request({ id: 'REQUEST-1', orderId: 1 } as unknown as Partial<PurchaseRequest>);
  const linkedThroughPurchaseOrder = request({ id: 'request-linked-by-po' });
  const purchaseOrder = {
    id: 2,
    requestId: 'request-linked-by-po',
    orderId: 'ORDER-1',
    date: '2026-10-22',
    items: [],
    status: 'pending',
  } as unknown as PurchaseOrder;

  assert.deepEqual(
    getPurchaseRequestsForOperationOrder(order, [linked, linkedThroughPurchaseOrder], [purchaseOrder]),
    [linked, linkedThroughPurchaseOrder],
  );
});

test('uses quotation ID only when no direct or order-number link exists', () => {
  const linked = request({ id: 'quotation-request', quotationId: order.quotationId });
  assert.deepEqual(getPurchaseRequestsForOperationOrder(order, [linked]), [linked]);
});

test('allows deletion of an unreceived and unissued request item', () => {
  const item: PurchaseRequestItem = {
    id: 'request-item-1',
    itemName: 'Material',
    quantity: 5,
    specs: '',
  };
  const linkedPurchaseOrder: PurchaseOrder = {
    id: 'po-1',
    requestId: 'request-1',
    date: '2026-10-22',
    items: [{
      id: 'po-item-1',
      requestItemId: item.id,
      itemName: item.itemName,
      quantity: item.quantity,
      specs: '',
      status: 'not_available',
    }],
    status: 'pending',
  };

  assert.equal(isPurchaseRequestItemProcessed(item, [linkedPurchaseOrder]), false);
});

test('blocks deletion after the request item is received, issued, or invoiced', () => {
  const item: PurchaseRequestItem = {
    id: 'request-item-1',
    itemName: 'Material',
    quantity: 5,
    specs: '',
  };

  assert.equal(isPurchaseRequestItemProcessed({ ...item, availableQty: 1 }, []), true);
  assert.equal(isPurchaseRequestItemProcessed({ ...item, issuedQuantity: 1 }, []), true);
  assert.equal(isPurchaseRequestItemProcessed({ ...item, invoiceNumber: 'INV-1' }, []), true);
});

test('blocks deletion when a linked purchase order records receipt', () => {
  const item: PurchaseRequestItem = {
    id: 'request-item-1',
    itemName: 'Material',
    quantity: 5,
    specs: '',
  };
  const receivedPurchaseOrder: PurchaseOrder = {
    id: 'po-1',
    requestId: 'request-1',
    date: '2026-10-22',
    items: [{
      id: 'po-item-1',
      requestItemId: item.id,
      itemName: item.itemName,
      quantity: item.quantity,
      specs: '',
      status: 'available',
      availableQty: 1,
    }],
    status: 'pending',
  };

  assert.equal(isPurchaseRequestItemProcessed(item, [receivedPurchaseOrder]), true);
});
