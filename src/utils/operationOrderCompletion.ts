import type { OperationOrder } from '../../types';

export const getOperationOrderCompletionTimestamp = (order: OperationOrder): number | null => {
  const completedStatus = [...(order.statusHistory || [])]
    .reverse()
    .find(entry => entry.status === 'completed' && Number.isFinite(entry.ts) && entry.ts > 0);
  if (completedStatus) return completedStatus.ts;

  const sectionCompletionTimestamps = (order.items || []).flatMap(item =>
    Object.values(item.completionLogPerSection || {}).flatMap(entries =>
      entries.map(entry => entry.timestamp).filter(timestamp => Number.isFinite(timestamp) && timestamp > 0)
    )
  );
  return sectionCompletionTimestamps.length ? Math.max(...sectionCompletionTimestamps) : null;
};
