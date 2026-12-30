const DATE_FIELDS = [
  'registrationTimestamp',
  'createdAt',
  'createdDate',
  'createdOn',
  'timestamp',
  'registrationDate',
  'orderDate',
  'requestDate',
  'date',
  'receiptDate',
  'hireDate',
  'updatedAt'
] as const;

const toTimestamp = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 0 && value < 100_000_000_000 ? value * 1000 : value;
  }
  if (typeof value !== 'string' || !value.trim()) return null;

  const numericValue = Number(value);
  if (Number.isFinite(numericValue)) {
    if (numericValue <= 0) return null;
    return numericValue < 100_000_000_000 ? numericValue * 1000 : numericValue;
  }

  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const getRecordTimestamp = (record: unknown): number | null => {
  if (!record || typeof record !== 'object') return null;
  const row = record as Record<string, unknown>;

  for (const field of DATE_FIELDS) {
    const timestamp = toTimestamp(row[field]);
    if (timestamp !== null) return timestamp;
  }

  return null;
};

export const sortNewestFirst = <T,>(rows: readonly T[]): T[] => rows
  .map((row, index) => ({ row, index, timestamp: getRecordTimestamp(row) }))
  .sort((left, right) => {
    if (left.timestamp !== null && right.timestamp !== null) {
      return right.timestamp - left.timestamp || left.index - right.index;
    }
    if (left.timestamp !== null) return -1;
    if (right.timestamp !== null) return 1;
    return right.index - left.index;
  })
  .map(({ row }) => row);