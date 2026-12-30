export type SidebarRecord = {
  id?: string | number;
  orderId?: string | number;
  type?: string;
  image?: string;
  images?: string[];
  machines?: SidebarRecord[];
};

const collectionMenuItems: Record<string, string[]> = {
  orders: ['sales', 'orders'],
  operationOrders: ['orders', 'invoices'],
  products: ['inventory'],
  finishedProducts: ['finished-products'],
  purchaseRequests: ['purchases', 'purchasing'],
  purchaseOrders: ['purchasing'],
  maintenanceRequests: ['maintenance'],
  costSheets: ['costs'],
  employees: ['employees'],
  attendance: ['employees'],
  overtimeHistory: ['employees'],
  materialPrices: ['inventory'],
  salesReps: ['sales-reps'],
  quotations: ['quotations'],
  inboxMessages: ['messages'],
};

const getRecordId = (record: SidebarRecord): string | null =>
  record.id !== undefined && record.id !== null
    ? String(record.id)
    : record.orderId !== undefined && record.orderId !== null
      ? String(record.orderId)
      : null;

export const getNewSidebarItems = (
  collection: string,
  previousRecords: SidebarRecord[],
  currentRecords: SidebarRecord[],
): string[] => {
  const previousIds = new Set(previousRecords.map(getRecordId).filter((id): id is string => id !== null));
  const addedRecords = currentRecords.filter(record => {
    const id = getRecordId(record);
    return id !== null && !previousIds.has(id);
  });

  if (collection === 'finishedProducts') {
    return addedRecords.some(record => !!record.image || !!record.images?.some(Boolean))
      ? ['finished-products', 'catalog']
      : ['finished-products'];
  }

  if (collection === 'clients' && addedRecords.length > 0) {
    const menuItems = new Set<string>();
    for (const record of addedRecords) {
      if (record.type === 'supplier') menuItems.add('clients');
      if (record.type === 'customer') menuItems.add('customers');
    }
    return [...menuItems];
  }

  if (collection === 'sections') {
    const menuItems = new Set<string>();
    if (addedRecords.length > 0) menuItems.add('pos');

    const previousMachineIds = new Set(
      previousRecords.flatMap(section => section.machines || [])
        .map(getRecordId)
        .filter((id): id is string => id !== null),
    );
    const addedMachine = currentRecords.some(section =>
      (section.machines || []).some(machine => {
        const id = getRecordId(machine);
        return id !== null && !previousMachineIds.has(id);
      }),
    );
    if (addedMachine) menuItems.add('devices');
    return [...menuItems];
  }

  if (addedRecords.length === 0) return [];

  return collectionMenuItems[collection] || [];
};
