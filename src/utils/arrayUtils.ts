export const uniqueByKey = <T>(items: T[], selector: (item: T) => string | undefined | null): T[] => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const value = selector(item);
    if (!value) return false;
    const normalized = value.trim().toLowerCase();
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
};
