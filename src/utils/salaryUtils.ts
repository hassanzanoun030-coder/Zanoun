import { Employee, AttendanceRecord, EmployeeMonthlyReportItem } from '../../types';
import { getEmployeeWorkPeriodState } from './employeeUtils';

export const getEmployeeSalaryForDate = (emp: Employee, date: string): number => {
  const history = (emp.salaryHistory || [])
    .map((adjustment, index) => ({ adjustment, index }))
    .filter(({ adjustment }) => Boolean(adjustment.date))
    .sort((a, b) => a.adjustment.date.localeCompare(b.adjustment.date) || a.index - b.index);
  if (history.length === 0) return emp.salary;

  const effectiveAdjustments = history.filter(({ adjustment }) => adjustment.date <= date);
  if (effectiveAdjustments.length > 0) {
    return effectiveAdjustments[effectiveAdjustments.length - 1].adjustment.newSalary;
  }
  return history[0].adjustment.oldSalary;
};

/**
 * Calculates monthly salary and attendance metrics for an employee.
 * 
 * @param emp The employee object
 * @param empAttendance Array of attendance records for the month
 * @returns An object containing calculated salary, overtime, and attendance counts
 */
export const calculateEmployeeMonthlySalary = (
  emp: Employee,
  empAttendance: AttendanceRecord[],
  // Note: use unified 30-day month for payroll calculations (per requirements)
  _daysInMonth: number = 30,
  workingHoursPerDay: number = 8,
  reportMonth?: string,
  annualLeaveSettings?: Record<string, number>,
  // optional holiday settings: weekly names (e.g., ['Friday']) and annual holidays [{date:'YYYY-MM-DD'}]
  holidaySettings?: { weekly?: string[]; annual?: Array<{ date?: string }> },
  // optional date up to which salary should be computed (used for current-month due calculations)
  asOfDate?: string
): EmployeeMonthlyReportItem => {
  const { stopDate } = getEmployeeWorkPeriodState(emp);
  const activeAttendance = empAttendance.filter(a => {
    if (!stopDate || !a.date) return true;
    return a.date <= stopDate;
  });

  const attendanceByDate = new Map(activeAttendance.map(a => [a.date, a]));

  const getDateOffset = (dateStr: string, offsetDays: number) => {
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return null;
    parsed.setDate(parsed.getDate() + offsetDays);
    return parsed.toISOString().split('T')[0];
  };

  const isHolidayWithoutAttendanceAround = (record: AttendanceRecord) => {
    if (!record.isHoliday) return false;
    const previousDate = getDateOffset(record.date, -1);
    const nextDate = getDateOffset(record.date, 1);
    const previousRecord = previousDate ? attendanceByDate.get(previousDate) : undefined;
    const nextRecord = nextDate ? attendanceByDate.get(nextDate) : undefined;
    const previousIsUnattended = !previousRecord || previousRecord.status === 'absent' || previousRecord.status === 'excused';
    const nextIsUnattended = !nextRecord || nextRecord.status === 'absent' || nextRecord.status === 'excused';
    return previousIsUnattended && nextIsUnattended;
  };

  let presentCount = 0; // strictly 'present' status
  let lateCount = 0; // number of days marked late
  let excusedCount = 0; // number of days marked excused (permission)
  let absentCount = 0;
  let holidayCount = 0; // weekly/annual holidays (paid)
  const paidSalaryDates: string[] = [];

  // First, count any explicit attendance records
  activeAttendance.forEach((record) => {
    if (record.isHoliday && isHolidayWithoutAttendanceAround(record)) {
      absentCount += 1;
      return;
    }

    if (record.isHoliday) {
      holidayCount += 1;
      paidSalaryDates.push(record.date);
      return;
    }

    if (record.status === 'absent') {
      absentCount += 1;
    } else if (record.status === 'present') {
      presentCount += 1;
      paidSalaryDates.push(record.date);
    } else if (record.status === 'late') {
      lateCount += 1;
      paidSalaryDates.push(record.date);
    } else if (record.status === 'excused') {
      excusedCount += 1;
      paidSalaryDates.push(record.date);
    }
  });

  // Next, detect calendar holidays within the report month that have NO attendance record,
  // and treat them as holiday-present unless both surrounding days are unattended.
  if (reportMonth && holidaySettings) {
    const [yearStr, monthStr] = reportMonth.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!Number.isNaN(year) && !Number.isNaN(month)) {
      const daysInMonth = new Date(year, month, 0).getDate();
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        // skip if there is already an attendance record for this date
        if (attendanceByDate.has(iso)) continue;

        // check weekly holiday by weekday name
        const dateObj = new Date(iso);
        if (Number.isNaN(dateObj.getTime())) continue;
        const weekdayName = dateObj.toLocaleDateString('en-US', { weekday: 'long' });
        const isWeekly = holidaySettings.weekly?.includes(weekdayName);
        const isAnnual = holidaySettings.annual?.some(h => h.date === iso);

        if (isWeekly || isAnnual) {
          // determine surrounding attendance
          const prevIso = (() => { const d = new Date(iso); d.setDate(d.getDate()-1); return d.toISOString().split('T')[0]; })();
          const nextIso = (() => { const d = new Date(iso); d.setDate(d.getDate()+1); return d.toISOString().split('T')[0]; })();
          const prevRecord = attendanceByDate.get(prevIso);
          const nextRecord = attendanceByDate.get(nextIso);
          const prevUnattended = !prevRecord || prevRecord.status === 'absent' || prevRecord.status === 'excused';
          const nextUnattended = !nextRecord || nextRecord.status === 'absent' || nextRecord.status === 'excused';

          if (prevUnattended && nextUnattended) {
            absentCount += 1;
          } else {
            holidayCount += 1;
            paidSalaryDates.push(iso);
          }
        }
      }
    }
  }

  // Per requirement: use unified 30-day month for payroll
  const daysForCalc = 30;
  const dailyRateForDate = (date: string) => getEmployeeSalaryForDate(emp, date) / daysForCalc;
  const totalOvertime = activeAttendance.reduce((sum, record) => sum + (record.overtimeHours || 0), 0);
  const calculatedSalary = paidSalaryDates.reduce((sum, date) => sum + dailyRateForDate(date), 0);
  const overtimeCost = activeAttendance.reduce((sum, record) => (
    sum + (record.overtimeHours || 0) * dailyRateForDate(record.date) / workingHoursPerDay * 1.5
  ), 0);
  const deductionCost = activeAttendance.reduce((sum, record) => {
    const deductionHours = (record.deductionHours || 0) +
      ((record.status === 'late' || record.status === 'excused') ? (record.hours || 0) : 0);
    return sum + deductionHours * dailyRateForDate(record.date) / workingHoursPerDay;
  }, 0);

  // Basic salary after hourly deductions (late/permission hours)
  const basicSalaryAfterDeductions = Math.max(0, calculatedSalary - deductionCost);
  // Total work days shown in report: present + late + excused (exclude calendar holidays)
  const workDays = presentCount + lateCount + excusedCount;
  
  let totalAllowances = (emp.allowances || []).reduce((sum, a) => sum + (a.amount || 0), 0);

  // Annual Leave Allowance Logic
  if (reportMonth && annualLeaveSettings && emp.contractStartDate && emp.workSystem) {
    const [reportYear, reportMonthNum] = reportMonth.split('-').map(Number);
    const [startYear, startMonthNum] = emp.contractStartDate.split('-').map(Number);
    
    const monthsDiff = (reportYear - startYear) * 12 + (reportMonthNum - startMonthNum);
    
    // If it's exactly 12 months, or 24, 36, etc.
    if (monthsDiff > 0 && monthsDiff % 12 === 0) {
      const leaveDays = annualLeaveSettings[emp.workSystem] || 0;
      if (leaveDays > 0) {
        const anniversaryDate = `${reportYear}-${String(reportMonthNum).padStart(2, '0')}-${emp.contractStartDate.slice(8, 10)}`;
        const leaveAllowance = dailyRateForDate(anniversaryDate) * leaveDays;
        totalAllowances += leaveAllowance;
      }
    }
  }
  
  const totalDue = basicSalaryAfterDeductions + overtimeCost + totalAllowances;

  return {
    id: emp.id,
    name: emp.name,
    position: emp.position,
    department: emp.sectionId,
    workDays,
    // Present should include automatic holiday-presence days
    present: presentCount + holidayCount,
    absent: absentCount,
    late: lateCount,
    excused: excusedCount,
    overtime: totalOvertime,
    salary: basicSalaryAfterDeductions,
    overtimeCost,
    allowancesCost: totalAllowances,
    deductionsCost: deductionCost,
    totalDue
  };
};

export const calculateEmployeeBasicSalaryDue = (
  emp: Employee,
  empAttendance: AttendanceRecord[],
  asOfDate: string = new Date().toISOString().split('T')[0],
  workingHoursPerDay: number = 8
): number => {
  const currentMonth = asOfDate.slice(0, 7);
  const empMonthAttendance = empAttendance
    .filter(a => a.employeeId === emp.id)
    .filter(a => a.date.startsWith(currentMonth) && a.date <= asOfDate);

  const dailyRateForDate = (date: string) => getEmployeeSalaryForDate(emp, date) / 30;
  const salaryBeforeDeductions = empMonthAttendance.reduce((sum, record) => {
    const isPaidDay = record.status === 'present' || record.status === 'late' || record.status === 'excused';
    return sum + (isPaidDay ? dailyRateForDate(record.date) : 0);
  }, 0);
  const deductionAmount = empMonthAttendance.reduce((sum, record) => {
    const deductionHours = (record.status === 'late' || record.status === 'excused') ? (record.hours || 0) : 0;
    return sum + deductionHours * dailyRateForDate(record.date) / workingHoursPerDay;
  }, 0);
  return Math.max(0, salaryBeforeDeductions - deductionAmount);
};
