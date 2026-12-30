import { OperationOrder, PurchaseOrder, PurchaseRequest, PurchaseRequestItem } from '../../types';

const normalizeLink = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value).trim().toLocaleLowerCase();

export const getOperationOrderForPurchaseRequest = (
  request: Pick<PurchaseRequest, 'orderId' | 'orderNumber' | 'quotationId' | 'clientName'>,
  operationOrders: OperationOrder[],
): OperationOrder | undefined => {
  const orderId = normalizeLink(request.orderId);
  if (orderId) {
    const linkedOrder = operationOrders.find(order => normalizeLink(order.id) === orderId);
    if (linkedOrder) return linkedOrder;
  }

  const clientName = normalizeLink(request.clientName);
  const orderNumber = normalizeLink(request.orderNumber);
  if (orderNumber) {
    const matchingOrders = operationOrders.filter(order =>
      normalizeLink(order.orderNumber) === orderNumber &&
      (!clientName || normalizeLink(order.clientName) === clientName),
    );
    if (matchingOrders.length === 1) return matchingOrders[0];
  }

  const quotationId = normalizeLink(request.quotationId);
  if (quotationId) {
    const matchingOrders = operationOrders.filter(order =>
      normalizeLink(order.quotationId) === quotationId &&
      (!clientName || normalizeLink(order.clientName) === clientName),
    );
    if (matchingOrders.length === 1) return matchingOrders[0];
  }

  return undefined;
};

export const getPurchaseRequestRepresentative = (
  request: Pick<PurchaseRequest, 'orderId' | 'orderNumber' | 'quotationId' | 'clientName' | 'representative'>,
  operationOrders: OperationOrder[],
): string => {
  const orderRepresentative = getOperationOrderForPurchaseRequest(request, operationOrders)?.representative?.trim();
  return orderRepresentative || request.representative?.trim() || '';
};

export const getPurchaseOrderRepresentative = (
  purchaseOrder: PurchaseOrder,
  requests: PurchaseRequest[],
  operationOrders: OperationOrder[],
): string => {
  const request = requests.find(item => normalizeLink(item.id) === normalizeLink(purchaseOrder.requestId));
  if (request) {
    const requestRepresentative = getPurchaseRequestRepresentative(request, operationOrders);
    if (requestRepresentative) return requestRepresentative;
  }

  const linkedOrder = operationOrders.find(order => normalizeLink(order.id) === normalizeLink(purchaseOrder.orderId));
  return linkedOrder?.representative?.trim() || purchaseOrder.representative?.trim() || '';
};

export const getPurchaseRequestsForOperationOrder = (
  order: Pick<OperationOrder, 'id' | 'orderNumber' | 'quotationId' | 'supplyRequestNumber' | 'purchaseRequestNumber'>,
  requests: PurchaseRequest[],
  purchaseOrders: PurchaseOrder[] = [],
): PurchaseRequest[] => {
  const requestIds = new Set([
    order.supplyRequestNumber,
    order.purchaseRequestNumber,
  ].map(normalizeLink).filter(Boolean));
  const orderId = normalizeLink(order.id);
  const orderNumber = normalizeLink(order.orderNumber);
  const quotationId = normalizeLink(order.quotationId);
  const linkedPurchaseOrders = purchaseOrders.filter(purchaseOrder =>
    normalizeLink(purchaseOrder.orderId) === orderId ||
    requestIds.has(normalizeLink(purchaseOrder.id)),
  );
  linkedPurchaseOrders.forEach(purchaseOrder => {
    const requestId = normalizeLink(purchaseOrder.requestId);
    if (requestId) requestIds.add(requestId);
  });

  const directlyLinked = requests.filter(request =>
    normalizeLink(request.orderId) === orderId ||
    requestIds.has(normalizeLink(request.id)),
  );
  if (directlyLinked.length > 0) return directlyLinked;

  const linkedByOrderNumber = requests.filter(request =>
    Boolean(orderNumber) && normalizeLink(request.orderNumber) === orderNumber,
  );
  if (linkedByOrderNumber.length > 0) return linkedByOrderNumber;

  return quotationId
    ? requests.filter(request => normalizeLink(request.quotationId) === quotationId)
    : [];
};

export const isPurchaseRequestItemProcessed = (
  item: PurchaseRequestItem,
  purchaseOrders: PurchaseOrder[],
): boolean => {
  if (
    item.isReceived ||
    item.receivedAt ||
    item.invoiceNumber ||
    Number(item.availableQty) > 0 ||
    item.isIssued ||
    item.issuedAt ||
    Number(item.issuedQuantity) > 0
  ) {
    return true;
  }

  const normalizedName = normalizeLink(item.itemName);
  return purchaseOrders.some(order => order.items.some(orderItem => {
    const matchesRequestItem = orderItem.requestItemId
      ? orderItem.requestItemId === item.id
      : normalizeLink(orderItem.itemName) === normalizedName;
    return matchesRequestItem && (
      orderItem.status === 'available' ||
      orderItem.status === 'partial' ||
      Boolean(orderItem.invoiceNumber || orderItem.issuedAt || orderItem.isIssued) ||
      Number(orderItem.availableQty) > 0 ||
      Number(orderItem.issuedQuantity) > 0
    );
  }));
};
