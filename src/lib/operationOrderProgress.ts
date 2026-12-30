export interface ItemSectionProgress {
  quantity?: number;
  deliveredQuantity?: number;
  sections?: string[];
  producedQuantityPerSection?: Record<string, number>;
  statusPerSection?: Record<string, string>;
}

export const getDeliveredQuantityFloor = (
  deliveredQuantity: unknown,
  totalQuantity: number,
): number => {
  const total = Number(totalQuantity);
  const delivered = Number(deliveredQuantity);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(delivered)) return 0;
  return Math.min(total, Math.max(0, delivered));
};

export const getFinishedQuantityAcrossSections = (
  item: ItemSectionProgress,
  totalQuantity: number,
): number => {
  const total = Number(totalQuantity);
  if (!Number.isFinite(total) || total <= 0) return 0;

  const deliveredQuantity = getDeliveredQuantityFloor(item.deliveredQuantity, total);
  const sections = item.sections || [];
  if (sections.length === 0) {
    const recordedQuantities = Object.values(item.producedQuantityPerSection || {})
      .map(Number)
      .filter(Number.isFinite);
    const finishedQuantity = recordedQuantities.length > 0
      ? Math.min(total, Math.max(0, Math.max(...recordedQuantities)))
      : 0;
    return Math.max(finishedQuantity, deliveredQuantity);
  }

  const finishedQuantity = Math.min(total, ...sections.map(section => {
    const recordedQuantity = item.producedQuantityPerSection?.[section];
    if (recordedQuantity !== undefined && recordedQuantity !== null) {
      const quantity = Number(recordedQuantity);
      return Number.isFinite(quantity) ? Math.max(0, quantity) : 0;
    }
    return item.statusPerSection?.[section] === 'completed' ? total : 0;
  }));

  return Math.max(finishedQuantity, deliveredQuantity);
};

export const syncDeliveredQuantityToSections = <T extends ItemSectionProgress>(
  items: T[],
): T[] => items.map(item => {
  const total = Number(item.quantity);
  const delivered = getDeliveredQuantityFloor(item.deliveredQuantity, total);
  if (delivered === 0 || !item.sections?.length) return item;

  let hasChanges = false;
  const producedQuantityPerSection = { ...(item.producedQuantityPerSection || {}) };
  item.sections.forEach(section => {
    const currentQuantity = Number(producedQuantityPerSection[section]);
    const normalizedCurrent = Number.isFinite(currentQuantity) ? Math.max(0, currentQuantity) : 0;
    if (normalizedCurrent < delivered) {
      producedQuantityPerSection[section] = delivered;
      hasChanges = true;
    }
  });

  return hasChanges ? { ...item, producedQuantityPerSection } : item;
});
