export type StatusColor = 'warning' | 'success' | 'danger' | 'info' | 'neutral';

const statusGroups: Record<Exclude<StatusColor, 'neutral'>, string[]> = {
  warning: [
    'pending', 'waiting', 'wait', 'sent', 'delayed', 'late', 'maintenance', 'under_maintenance',
    'paused', 'processing', 'permission', 'permit', 'exc', 'excused', 'leave', 'vacation', 'expired', 'waiting_purchases', 'partial', 'stalled',
    'قيد الانتظار', 'بانتظار', 'انتظار', 'قيد المعالجة', 'صيانة', 'قيد الصيانة', 'متأخر', 'متاخر', 'متأخرة',
    'إجازة', 'اجازة', 'متغيب بإذن', 'قيد الإصلاح', 'قيد الاصلاح',
    'اذن', 'إذن', 'تصريح', 'استثناء'
  ],
  success: [
    'running', 'active', 'in_progress', 'working', 'completed', 'complete', 'done',
    'received', 'delivered', 'approved', 'accepted', 'present', 'presentidle', 'workingonduty', 'new', 'fixed', 'produced', 'in_factory',
    'جاري التشغيل', 'جارى التشغيل', 'قيد التشغيل', 'قيد التنفيذ', 'قيد العمل', 'تشغيل', 'نشط', 'حاضر', 'موافق', 'موافقة', 'الموافقة',
    'تم الانتهاء', 'تم التسليم', 'تم الاستلام', 'تم الصرف', 'مكتمل', 'مكتملة', 'مستلم', 'مستلمة',
    'استلام', 'معتمد', 'معتمدة', 'تعمل', 'عاملة', 'نشطة', 'جديد'
  ],
  danger: [
    'stopped', 'stop', 'cancelled', 'canceled', 'rejected', 'not_working', 'overdue', 'past_due',
    'unavailable', 'not_available', 'absent', 'failed', 'disabled', 'out_of_service', 'not_present',
    'توقف', 'متوقف', 'متوقفة', 'إلغاء', 'الغاء', 'ملغي', 'ملغى', 'ملغاة', 'لا تعمل', 'لا يعمل',
    'غير متوفر', 'غير متاحة', 'غير متاح', 'غائب', 'غير حاضر', 'مرفوض', 'مرفوضة', 'فشل'
  ],
  info: [
    'available', 'in_stock', 'متوفر', 'متوفرة', 'متاحة', 'متاح'
  ]
};

export const getStatusColorClass = (status?: string | null): string => {
  if (!status) return 'status-color--neutral';

  const normalized = status.trim().toLowerCase().replace(/[\s-]+/g, '_');
  for (const [color, values] of Object.entries(statusGroups) as [Exclude<StatusColor, 'neutral'>, string[]][]) {
    if (values.some(value => value.includes(' ') ? status.trim().toLowerCase().includes(value.toLowerCase()) : normalized === value)) {
      return `status-color--${color}`;
    }
  }

  return 'status-color--neutral';
};
