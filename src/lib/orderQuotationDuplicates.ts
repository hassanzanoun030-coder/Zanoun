import type { OperationOrder } from '../../types';

type OrderQuotationReference = Pick<OperationOrder, 'id' | 'quotationId'>;

const normalizeQuotationId = (quotationId?: string | null): string => {
  const normalized = quotationId?.trim().toLowerCase() || '';
  return normalized === '0' ? '' : normalized;
};

export const hasDuplicateOrderQuotationId = (
  quotationId: string | null | undefined,
  orders: readonly OrderQuotationReference[],
  excludedOrderId?: string
): boolean => {
  const normalizedQuotationId = normalizeQuotationId(quotationId);
  if (!normalizedQuotationId) return false;

  return orders.some(order =>
    order.id !== excludedOrderId &&
    normalizeQuotationId(order.quotationId) === normalizedQuotationId
  );
};

export const getDuplicateOrderQuotationIds = (
  orders: readonly OrderQuotationReference[]
): Set<string> => {
  const orderIdsByQuotationId = new Map<string, string[]>();

  orders.forEach(order => {
    const normalizedQuotationId = normalizeQuotationId(order.quotationId);
    if (!normalizedQuotationId) return;

    const orderIds = orderIdsByQuotationId.get(normalizedQuotationId) || [];
    orderIds.push(order.id);
    orderIdsByQuotationId.set(normalizedQuotationId, orderIds);
  });

  return new Set(
    [...orderIdsByQuotationId.values()]
      .filter(orderIds => orderIds.length > 1)
      .flat()
  );
};
