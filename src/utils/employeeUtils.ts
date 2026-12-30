import { Employee } from '../../types';

export const getEmployeeWorkPeriodState = (employee: Pick<Employee, 'workPeriods'>) => {
  const lastPeriod = employee.workPeriods && employee.workPeriods.length > 0
    ? employee.workPeriods[employee.workPeriods.length - 1]
    : null;

  if (lastPeriod?.startDate && !lastPeriod.stopDate) {
    return { isActive: true, isArchived: false, stopDate: undefined };
  }

  if (lastPeriod?.stopDate) {
    return { isActive: false, isArchived: true, stopDate: lastPeriod.stopDate };
  }

  return { isActive: true, isArchived: false, stopDate: undefined };
};

export const isAttendanceRecordActiveForEmployee = (employee: Pick<Employee, 'workPeriods'>, record?: { date?: string }) => {
  const { stopDate } = getEmployeeWorkPeriodState(employee);
  if (!stopDate || !record?.date) return true;
  return record.date <= stopDate;
};
