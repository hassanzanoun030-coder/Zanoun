import { OperationOrder } from './types';

export const calculateActiveSectionsToday = (order: OperationOrder, today: string) => {
  const activeSectionsToday: string[] = [];
  
  order.items.forEach(item => {
    if (!item.statusPerSection) return;
    Object.entries(item.statusPerSection).forEach(([sectionId, status]) => {
      const startTs = item.actualStartTimestampPerSection?.[sectionId];
      const endTs = item.actualEndTimestampPerSection?.[sectionId];
      const startedToday = startTs && new Date(startTs).toISOString().split('T')[0] === today;
      const endedToday = endTs && new Date(endTs).toISOString().split('T')[0] === today;
      const isRunning = status === 'running';
      
      if ((startedToday || endedToday || isRunning) && !activeSectionsToday.includes(sectionId)) {
        activeSectionsToday.push(sectionId);
      }
    });
  });
  
  return activeSectionsToday;
};

export const calculateSectionProgress = (order: OperationOrder, sectionName: string) => {
  const itemsRequiringSection = order.items.filter(item => item.sections.includes(sectionName));
  const totalQty = itemsRequiringSection.reduce((sum, item) => sum + item.quantity, 0);
  const completedQty = itemsRequiringSection.reduce((sum, item) => {
    const sectionId = sectionName; // أو البحث عن المعرف إذا كان المدخل اسماً
    
    // 1. إذا كانت الحالة مكتملة، نعتبر الكمية كاملة 100%
    const status = item.statusPerSection?.[sectionId];
    if (status === 'completed') return sum + item.quantity;

    // 2. التحقق من وجود كمية منتجة محددة يدوياً (الميزة الجديدة)
    const produced = item.producedQuantityPerSection?.[sectionId];
    if (produced !== undefined && produced !== null) {
      return sum + Math.min(produced, item.quantity);
    }

    // 3. المنطق الاحتياطي: إذا كان يعمل ولم نحدد كمية، نفترض 50%
    if (status === 'running') return sum + (item.quantity * 0.5);
    return sum;
  }, 0);
  
  return totalQty > 0 ? (completedQty / totalQty) * 100 : 0;
};
