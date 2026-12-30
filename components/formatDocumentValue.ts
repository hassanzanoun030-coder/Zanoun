const arabicIndicDigits = /[\u0660-\u0669\u06f0-\u06f9]/g;

export const normalizeDocumentDigits = (value: string | number) =>
  String(value).replace(arabicIndicDigits, (digit) =>
    String(digit.charCodeAt(0) >= 0x06f0 ? digit.charCodeAt(0) - 0x06f0 : digit.charCodeAt(0) - 0x0660),
  );

export const normalizeDocumentTextValues = <T,>(value: T): T => {
  if (typeof value === 'string') return normalizeDocumentDigits(value) as T;
  if (Array.isArray(value)) return value.map(normalizeDocumentTextValues) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, normalizeDocumentTextValues(entry)]),
    ) as T;
  }
  return value;
};

export const formatDocumentNumber = (value: number | null | undefined) =>
  new Intl.NumberFormat('en-US', {
    numberingSystem: 'latn',
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

export const formatDocumentDate = (value: string | number | Date | null | undefined, includeTime = false) => {
  if (value === null || value === undefined || value === '') return '';

  const rawValue = String(value);
  const dateOnlyMatch = rawValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = dateOnlyMatch
    ? new Date(Date.UTC(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3])))
    : value instanceof Date
      ? value
      : new Date(value);

  if (Number.isNaN(date.getTime())) return normalizeDocumentDigits(rawValue);

  return new Intl.DateTimeFormat('en-US', {
    numberingSystem: 'latn',
    calendar: 'gregory',
    ...(includeTime
      ? { dateStyle: 'medium' as const, timeStyle: 'short' as const }
      : { year: 'numeric' as const, month: '2-digit' as const, day: '2-digit' as const }),
    ...(dateOnlyMatch ? { timeZone: 'UTC' } : {}),
  }).format(date);
};
