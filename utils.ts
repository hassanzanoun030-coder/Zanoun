export const generateId = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback for older environments if necessary, though randomUUID is widely supported now
  return Math.random().toString(36).substring(2, 11);
};

export const isTimeInRange = (time: string, start: string, end: string) => {
  const [h, m] = time.split(':').map(Number);
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const t = h * 60 + m;
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  return s <= e ? (t >= s && t <= e) : (t >= s || t <= e);
};

export const getStatusMap = (isAr: boolean): Record<string, { label: string, color: string }> => {
  return isAr ? {
    'pending': { label: 'قيد التشغيل', color: 'text-blue-600' },
    'in_progress': { label: 'قيد التشغيل', color: 'text-blue-600' },
    'delayed': { label: 'قيد التشغيل', color: 'text-orange-600' },
    'completed': { label: 'تم الانتهاء', color: 'text-green-600' },
    'delivered': { label: 'تم التسليم', color: 'text-purple-600' }
  } : {
    'pending': { label: 'In Progress', color: 'text-blue-600' },
    'in_progress': { label: 'In Progress', color: 'text-blue-600' },
    'delayed': { label: 'In Progress', color: 'text-orange-600' },
    'completed': { label: 'Finished', color: 'text-green-600' },
    'delivered': { label: 'Delivered', color: 'text-purple-600' }
  };
};
