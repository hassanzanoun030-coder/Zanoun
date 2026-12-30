export interface FinishedProductOrderHistoryEntry {
  orderId: string;
  orderNumber?: string;
  quotationNumber?: string;
  clientName?: string;
  representative?: string;
  date: string;
  quantity: number;
  unitPrice?: number;
  createdAt?: number;
}

export const normalizeFinishedProductName = (value?: string) =>
  (value || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱٲٳٵ]/g, 'ا')
    .replace(/[ىی]/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/[ۀہ]/g, 'ه')
    .replace(/([\u0600-\u06FF])\1{2,}/g, '$1')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

export const mergeFinishedProductFromOrder = (
  existingProducts: any[],
  order: any,
  item: any,
  fallbackImage?: string
) => {
  const safeExisting = Array.isArray(existingProducts) ? [...existingProducts] : [];
  const itemName = (item?.itemName || '').trim();
  const normalizedName = normalizeFinishedProductName(itemName);

  if (!itemName || !normalizedName || item?.autoAddToProducts === false) {
    return safeExisting;
  }

  const orderStamp: FinishedProductOrderHistoryEntry = {
    orderId: order?.id || '',
    orderNumber: order?.orderNumber || undefined,
    quotationNumber: order?.quotationId || undefined,
    clientName: order?.clientName || '',
    representative: order?.representative || '',
    date: order?.registrationDate || new Date().toISOString().split('T')[0],
    quantity: Number(item?.quantity ?? 0),
    unitPrice: Number(item?.unitPrice ?? 0) || undefined,
    createdAt: order?.registrationTimestamp || Date.now(),
  };

  const idx = safeExisting.findIndex((product) => normalizeFinishedProductName(product?.name) === normalizedName);

  if (idx === -1) {
    const maxCode = safeExisting.reduce((max, product) => {
      const value = Number(product?.code || 0);
      return Number.isFinite(value) ? Math.max(max, value) : max;
    }, 1000);

    return [
      ...safeExisting,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        code: String(maxCode + 1),
        name: itemName,
        image: fallbackImage || '',
        technicalSpecs: item?.technicalSpecs || '',
        rawMaterials: [],
        sections: [],
        minQuantity: 0,
        stock: 0,
        totalCost: 0,
        sellingPrice: Number(item?.unitPrice ?? 0) || 0,
        isNew: true,
        orderHistory: [orderStamp],
      }
    ];
  }

  const previous = safeExisting[idx];
  const nextHistory = Array.isArray(previous?.orderHistory) ? [...previous.orderHistory] : [];
  const exists = nextHistory.some((entry) => entry.orderId === orderStamp.orderId && entry.quotationNumber === orderStamp.quotationNumber);

  if (!exists) {
    nextHistory.push(orderStamp);
  }

  const updated = {
    ...previous,
    name: itemName,
    image: previous?.image || fallbackImage || '',
    technicalSpecs: previous?.technicalSpecs || item?.technicalSpecs || '',
    sellingPrice: Number(item?.unitPrice ?? previous?.sellingPrice ?? 0) || 0,
    orderHistory: nextHistory,
  };

  safeExisting[idx] = updated;
  return safeExisting;
};
