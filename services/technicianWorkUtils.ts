import { OperationOrderItem, TechnicianWorkEntry } from '../types';
import { toLocalDay } from './reportDateUtils';

export const closeTechnicianWorkSession = (
  entry: TechnicianWorkEntry,
  endTimestamp: number
): TechnicianWorkEntry => {
  const startTimestamp = entry.lastStartTimestamp || 0;
  if (!startTimestamp || endTimestamp < startTimestamp) {
    return { ...entry, lastStartTimestamp: 0 };
  }

  return {
    ...entry,
    workMinutes: (entry.workMinutes || 0) + (endTimestamp - startTimestamp) / 60000,
    lastStartTimestamp: 0,
    workSessions: [
      ...(entry.workSessions || []),
      { startTimestamp, endTimestamp }
    ]
  };
};

const overlapsRange = (
  startTimestamp: number,
  endTimestamp: number,
  startDate: string,
  endDate: string
) => {
  if (!startTimestamp || endTimestamp < startTimestamp) return false;
  const firstDay = toLocalDay(startTimestamp);
  const lastDay = toLocalDay(endTimestamp);
  return firstDay <= endDate && lastDay >= startDate;
};

export const technicianWorkedInRange = (
  entry: TechnicianWorkEntry | undefined,
  startDate: string,
  endDate: string,
  now = Date.now()
) => {
  if (!entry) return false;
  const hasClosedSession = (entry.workSessions || []).some(session =>
    overlapsRange(session.startTimestamp, session.endTimestamp, startDate, endDate)
  );
  return hasClosedSession || Boolean(
    entry.lastStartTimestamp &&
    overlapsRange(entry.lastStartTimestamp, now, startDate, endDate)
  );
};

export const technicianWorkedDuring = (
  entry: TechnicianWorkEntry | undefined,
  startTimestamp: number,
  endTimestamp: number,
  now = Date.now()
) => {
  if (!entry || endTimestamp <= startTimestamp) return false;
  const hasClosedSession = (entry.workSessions || []).some(session =>
    session.startTimestamp < endTimestamp && session.endTimestamp > startTimestamp
  );
  return hasClosedSession || Boolean(
    entry.lastStartTimestamp &&
    entry.lastStartTimestamp < endTimestamp &&
    now > startTimestamp
  );
};

export const technicianWorkedOnSectionDuring = (
  item: OperationOrderItem,
  sectionId: string,
  employeeId: string | undefined,
  startTimestamp: number,
  endTimestamp: number
) => {
  const technicianEntries = item.technicianWorkPerSection?.[sectionId] || {};
  if (employeeId) {
    return technicianWorkedDuring(technicianEntries[employeeId], startTimestamp, endTimestamp);
  }
  return Object.values(technicianEntries).some(entry =>
    technicianWorkedDuring(entry, startTimestamp, endTimestamp)
  );
};

export const sectionWorkedInRange = (
  item: OperationOrderItem,
  sectionId: string,
  startDate: string,
  endDate: string,
  now = Date.now()
) => {
  const status = item.statusPerSection?.[sectionId];
  const actualStart = item.actualStartTimestampPerSection?.[sectionId] || 0;
  const actualEnd = item.actualEndTimestampPerSection?.[sectionId] || 0;
  const lastStart = item.lastStartTimestampPerSection?.[sectionId] || 0;
  const pauseLog = item.pauseLogPerSection?.[sectionId] || [];
  const completionLog = item.completionLogPerSection?.[sectionId] || [];

  if (status === 'running' && lastStart &&
      overlapsRange(lastStart, now, startDate, endDate)) return true;

  const technicianEntries = item.technicianWorkPerSection?.[sectionId] || {};
  if (Object.values(technicianEntries).some(entry =>
    technicianWorkedInRange(entry, startDate, endDate, now)
  )) return true;

  const eventTimestamps = [
    actualStart,
    actualEnd,
    item.lastPauseTimestampPerSection?.[sectionId] || 0,
    ...pauseLog.map(entry => entry.timestamp),
    ...completionLog.map(entry => entry.timestamp)
  ].filter(Boolean);
  if (eventTimestamps.some(timestamp => {
    const day = toLocalDay(timestamp);
    return day >= startDate && day <= endDate;
  })) return true;

  return status === 'completed' && pauseLog.length === 0 && actualStart > 0 &&
    actualEnd > 0 && overlapsRange(actualStart, actualEnd, startDate, endDate);
};

export const technicianWorkedOnSectionInRange = (
  item: OperationOrderItem,
  sectionId: string,
  employeeId: string,
  startDate: string,
  endDate: string,
  now = Date.now()
) => {
  const entry = item.technicianWorkPerSection?.[sectionId]?.[employeeId];
  if (technicianWorkedInRange(entry, startDate, endDate, now)) return true;

  return Boolean(
    item.technicianIdsPerSection?.[sectionId]?.includes(employeeId) &&
    entry?.lastStartTimestamp &&
    sectionWorkedInRange(item, sectionId, startDate, endDate, now)
  );
};
