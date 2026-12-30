export type OrderTableColumnKey =
  | 'rowNumber'
  | 'registration'
  | 'delivery'
  | 'status'
  | 'type'
  | 'orderNumber'
  | 'quotation'
  | 'client'
  | 'quantity'
  | 'items'
  | 'price'
  | 'totalPrice'
  | 'progress'
  | 'cost'
  | 'purchases'
  | 'supplyItems'
  | 'stages'
  | 'actions';

export type OrderTableColumnVisibility = Record<OrderTableColumnKey, boolean>;

export const DEFAULT_ORDER_TABLE_COLUMN_VISIBILITY: OrderTableColumnVisibility = {
  rowNumber: true,
  registration: true,
  delivery: true,
  status: true,
  type: true,
  orderNumber: true,
  quotation: true,
  client: true,
  quantity: true,
  items: true,
  price: false,
  totalPrice: false,
  progress: true,
  cost: true,
  purchases: true,
  supplyItems: true,
  stages: true,
  actions: true
};
