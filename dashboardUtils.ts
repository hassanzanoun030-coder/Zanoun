import { useTranslation } from 'react-i18next';

// Define all possible order statuses based on orders.json
export const ALL_ORDER_STATUSES = [
  'pending',
  'in_progress',
  'completed',
  'delayed',
  'delivered',
  'received',
  'rejected',
];

// Define a mapping for status to color
// These colors are illustrative and should be aligned with your UI's design system
// الألوان المقترحة لكل حالة لضمان وضوح الرؤية
export const ORDER_STATUS_COLORS: Record<string, string> = {
  pending: '#FFC107', // أصفر - قيد الانتظار
  in_progress: '#2196F3', // أزرق - قيد التنفيذ
  completed: '#4CAF50', // أخضر - مكتمل
  delayed: '#F44336', // أحمر - متأخر
  delivered: '#00796B', // أخضر داكن (زمردي) - تم التسليم
  received: '#9C27B0', // بنفسجي - تم الاستلام
  rejected: '#424242', // رمادي داكن (أسود) - مرفوض
};

/**
 * Prepares dashboard data for charts/tables, ensuring all statuses are present
 * even if their count is zero.
 *
 * @param aggregatedData An array of objects, each with a 'status' (string) and 'count' (number).
 *                       Example: [{ status: 'pending', count: 5 }, { status: 'completed', count: 12 }]
 * @param t The translation function from react-i18next.
 * @returns An array of objects suitable for charting, including status key, translated label, value, and color.
 */
export const prepareOrderStatusesForDashboard = (
  aggregatedData: { status: string; count: number }[],
  t: (key: string) => string
) => {
  return ALL_ORDER_STATUSES.map(statusKey => {
    const existingData = aggregatedData.find(d => d.status === statusKey);
    return {
      status: statusKey,
      label: t(`orders:status_${statusKey}`), // Use translation key from orders.json
      value: existingData ? existingData.count : 0,
      color: ORDER_STATUS_COLORS[statusKey] || '#CCCCCC', // Default color if not found
    };
  });
};