export const isDateWithinRange = (
  value: string | number | Date | null | undefined,
  range: { from?: string; to?: string },
): boolean => {
  const dateValue = value instanceof Date ? value.toISOString() : String(value ?? '');
  const isoDate = dateValue.match(/^(\d{4}-\d{2}-\d{2})/);
  const dateKey = isoDate?.[1] || (() => {
    const parsed = new Date(dateValue);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
  })();

  if (!dateKey) return false;
  return (!range.from || dateKey >= range.from) &&
    (!range.to || dateKey <= range.to);
};
