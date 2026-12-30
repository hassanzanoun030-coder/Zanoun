export const toLocalDay = (value: number | string | Date): string => {
  const d = value instanceof Date ? value : new Date(typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const getTodayLocal = () => toLocalDay(new Date());

// An unfinished section task stays active until today.
export const getActivityDays = (startTs: unknown, endTs?: unknown) => {
  const startDay = toLocalDay(startTs as any);
  const endDay = endTs ? toLocalDay(endTs as any) : getTodayLocal();
  return { startDay, endDay: endDay && endDay >= startDay ? endDay : startDay };
};

export const ALL_TIME_START = '1970-01-01';
export const ALL_TIME_END = '2999-12-31';

export const isAllTimeRange = (start: string, end: string) => start === ALL_TIME_START && end === ALL_TIME_END;
