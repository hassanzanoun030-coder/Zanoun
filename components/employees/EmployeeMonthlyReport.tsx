import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Users, DollarSign, TrendingUp, Briefcase, Gift, MinusCircle, Calculator } from 'lucide-react';
import { Employee, AttendanceRecord, EmployeeMonthlyReportItem } from '../../types';

interface EmployeeMonthlyReportProps {
  employees: Employee[];
  reportData: {
    report: EmployeeMonthlyReportItem[];
    totalBasicSalaries: number;
    totalMonthlyBaseSalaries: number;
    totalExpectedSalaries: number;
    totalOTCost: number;
    totalAllowancesCost: number;
    totalDeductionsCost: number;
    totalDueAll: number;
  };
  attendance: AttendanceRecord[];
  reportMonth: string;
  isAr: boolean;
  settings?: {
    weeklyHolidays?: string[];
    annualHolidays?: Array<{ date?: string; name?: string }>;
  };
  viewMode?: 'table' | 'sheet';
  onEmployeeClick: (emp: Employee) => void;
}

const buildMonthDays = (reportMonth: string, isAr: boolean) => {
  const [year, month] = reportMonth.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1;
    const date = new Date(year, month - 1, day);
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const weekdayLabel = date.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { weekday: 'short' });
    const weekdayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    return { day, iso, weekdayLabel, weekdayName };
  });
};

const EmployeeMonthlyReport: React.FC<EmployeeMonthlyReportProps> = ({
  employees,
  reportData,
  attendance,
  reportMonth,
  isAr,
  settings,
  viewMode = 'table',
  onEmployeeClick
}) => {
  const { t } = useTranslation();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);

  const monthDays = useMemo(() => buildMonthDays(reportMonth, isAr), [reportMonth, isAr]);

  const getHolidayType = (day: { iso: string; weekdayName: string }) => {
    const weeklyHoliday = settings?.weeklyHolidays?.includes(day.weekdayName);
    const annualHoliday = settings?.annualHolidays?.some((holiday) => holiday.date === day.iso);
    if (annualHoliday) return 'annual' as const;
    if (weeklyHoliday) return 'weekly' as const;
    return null;
  };

  useEffect(() => {
    if (!reportData.report.length) {
      setSelectedEmployeeId(null);
      return;
    }

    if (!selectedEmployeeId || !reportData.report.some((row) => row.id === selectedEmployeeId)) {
      setSelectedEmployeeId(reportData.report[0].id);
    }
  }, [reportData.report, selectedEmployeeId]);

  const handleSelectRow = (rowId: string, employee: Employee | undefined) => {
    setSelectedEmployeeId(rowId);
    if (employee) {
      onEmployeeClick(employee);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!reportData.report.length) return;

    const currentIndex = reportData.report.findIndex((row) => row.id === selectedEmployeeId);
    const safeIndex = currentIndex >= 0 ? currentIndex : 0;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextIndex = Math.min(safeIndex + 1, reportData.report.length - 1);
      setSelectedEmployeeId(reportData.report[nextIndex].id);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const nextIndex = Math.max(safeIndex - 1, 0);
      setSelectedEmployeeId(reportData.report[nextIndex].id);
    }
  };

  const sheetRows = useMemo(() => {
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    return reportData.report.map((row) => {
      const employeeRecords = attendance.filter((record) => record.employeeId === row.id && record.date.startsWith(reportMonth));
      const cells = monthDays.map((day) => {
        const record = employeeRecords.find((item) => item.date === day.iso);
        const status = record?.status;
        const isFuture = day.iso > todayIso;
        const holidayType = getHolidayType(day);

        // Helper to compute ISO date offset
        const getIsoOffset = (iso: string, offsetDays: number) => {
          const d = new Date(iso);
          if (Number.isNaN(d.getTime())) return null;
          d.setDate(d.getDate() + offsetDays);
          return d.toISOString().split('T')[0];
        };

        let isPresent = false;
        let isAbsent = false;
        let hasRecord = false;

        if (record) {
          hasRecord = true;
          isPresent = status === 'present' || status === 'late' || status === 'excused';
          isAbsent = status === 'absent';
        } else if (holidayType) {
          // Default: treat calendar holiday as present (ح), unless surrounded by unattended days
          const prevIso = getIsoOffset(day.iso, -1);
          const nextIso = getIsoOffset(day.iso, 1);
          const prevRecord = prevIso ? employeeRecords.find(r => r.date === prevIso) : undefined;
          const nextRecord = nextIso ? employeeRecords.find(r => r.date === nextIso) : undefined;

          const prevUnattended = !prevRecord || prevRecord.status === 'absent' || prevRecord.status === 'excused';
          const nextUnattended = !nextRecord || nextRecord.status === 'absent' || nextRecord.status === 'excused';

          if (prevUnattended && nextUnattended) {
            // If both surrounding days are unattended -> mark holiday as absent (deductible)
            isAbsent = true;
          } else {
            // Otherwise holiday counts as presence
            isPresent = true;
          }
        } else {
          // No record and not a holiday -> no record (show ×)
          // This is different from absent (غ) which is an actual recorded absence
        }

        let statusLetter = 'ح';
        if (isPresent) {
          statusLetter = 'ح';
        } else if (isAbsent) {
          statusLetter = 'غ';
        } else if (!hasRecord && !holidayType) {
          statusLetter = '×';
        } else if (holidayType) {
          statusLetter = isAbsent ? 'غ' : 'ح';
        }

        return {
          day,
          isPresent,
          isAbsent,
          isFuture,
          holidayType,
          hasRecord,
          overtimeHours: record?.overtimeHours || 0,
          statusLetter
        };
      });
      return { row, cells };
    });
  }, [attendance, monthDays, reportData.report, reportMonth]);

  const renderSummaryCards = () => (
    <div className="flex flex-nowrap gap-3 mb-10 overflow-x-auto pb-2">
      <div className="neu-flat p-4 rounded-[24px] border-b-4 border-blue-500 flex-1 basis-0 min-w-[140px]">
        <p className="min-h-8 text-[10px] leading-tight font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Users size={12} className="shrink-0" /> {t('totalStaff')}</p>
        <p className="text-xl font-black text-gray-700 tabular-nums">{reportData.report.length}</p>
      </div>
      <div className="neu-flat p-4 rounded-[24px] border-b-4 border-amber-500 flex-1 basis-0 min-w-[140px]">
        <p className="min-h-8 text-[10px] leading-tight font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Calculator size={12} className="shrink-0" /> {t('totalExpectedSalaries')}</p>
        <p className="text-xl font-black text-indigo-600 tabular-nums">{reportData.totalExpectedSalaries.toLocaleString()}</p>
      </div>
      <div className="neu-flat p-4 rounded-[24px] border-b-4 border-indigo-500 flex-1 basis-0 min-w-[140px]">
        <p className="min-h-8 text-[10px] leading-tight font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><DollarSign size={12} className="shrink-0" /> {t('totalMonthlyBaseSalaries')}</p>
        <p className="text-xl font-black text-amber-600 tabular-nums">{reportData.totalMonthlyBaseSalaries.toLocaleString()}</p>
      </div>
      <div className="neu-flat p-4 rounded-[24px] border-b-4 border-emerald-500 flex-1 basis-0 min-w-[140px]">
        <p className="min-h-8 text-[10px] leading-tight font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><TrendingUp size={12} className="shrink-0" /> {t('totalOTCost')}</p>
        <p className="text-xl font-black text-emerald-600 tabular-nums">{reportData.totalOTCost.toLocaleString()}</p>
      </div>
      <div className="neu-flat p-4 rounded-[24px] border-b-4 border-blue-400 flex-1 basis-0 min-w-[140px]">
        <p className="min-h-8 text-[10px] leading-tight font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Gift size={12} className="shrink-0" /> {t('allowances')}</p>
        <p className="text-xl font-black text-blue-500 tabular-nums">{reportData.totalAllowancesCost.toLocaleString()}</p>
      </div>
      <div className="neu-flat p-4 rounded-[24px] border-b-4 border-red-500 flex-1 basis-0 min-w-[140px]">
        <p className="min-h-8 text-[10px] leading-tight font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><MinusCircle size={12} className="shrink-0" /> {t('totalDeductions')}</p>
        <p className="text-xl font-black text-red-600 tabular-nums">{reportData.totalDeductionsCost.toLocaleString()}</p>
      </div>
      <div className="neu-flat p-4 rounded-[24px] border-b-4 border-purple-500 flex-1 basis-0 min-w-[140px]">
        <p className="min-h-8 text-[10px] leading-tight font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Briefcase size={12} className="shrink-0" /> {t('totalDue')}</p>
        <p className="text-xl font-black text-purple-600 tabular-nums">{reportData.totalDueAll.toLocaleString()}</p>
      </div>
    </div>
  );

  if (viewMode === 'sheet') {
    return (
      <div
        className="neu-flat p-0 rounded-[0px] bg-white/50 employees-fullwidth"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (!selectedEmployeeId && reportData.report.length) {
            setSelectedEmployeeId(reportData.report[0].id);
          }
        }}
      >
        {renderSummaryCards()}
        <div className="neu-inset rounded-[0px] overflow-hidden bg-white/50 shadow-inner">
          <div className="overflow-x-auto">
            <table className="min-w-full text-center border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
              <thead className="table-brand-header sticky top-0 z-20 bg-[#702638] text-white">
                <tr className="bg-[#702638]">
                  <th className="sticky left-0 z-30 min-w-[40px] w-10 bg-[#702638] p-1 text-[10px] font-black uppercase tracking-widest border-r border-white/20">{isAr ? 'م' : 'No.'}</th>
                  <th className="sticky left-[40px] z-20 min-w-[160px] bg-[#702638] p-1 text-[10px] font-black uppercase tracking-widest text-right border-r border-white/20">{t('employeeName')}</th>
                  {monthDays.map((day) => {
                    const holidayType = getHolidayType(day);
                    const headerClass = holidayType === 'annual'
                      ? 'bg-violet-600 text-violet-50 border-violet-300'
                      : holidayType === 'weekly'
                        ? 'bg-amber-500 text-amber-900 border-amber-300'
                        : 'bg-[#702638] text-white border-white/20';

                    return (
                      <th key={`${day.iso}-num`} className={`min-w-[32px] w-[32px] p-1 text-[10px] font-black uppercase tracking-wider border-r last:border-r-0 ${headerClass}`}>
                        {day.day}
                      </th>
                    );
                  })}
                </tr>
                <tr className="sticky top-[30px] z-20 bg-[#702638]">
                  <th className="sticky left-0 z-30 min-w-[40px] w-10 bg-[#702638] p-1 text-[8px] font-black uppercase tracking-widest border-r border-white/20" />
                  <th className="sticky left-[40px] z-20 min-w-[160px] bg-[#702638] p-1 text-[8px] font-black uppercase tracking-widest text-right border-r border-white/20" />
                  {monthDays.map((day) => {
                    const holidayType = getHolidayType(day);
                    const headerClass = holidayType === 'annual'
                      ? 'bg-violet-600 text-violet-50 border-violet-300'
                      : holidayType === 'weekly'
                        ? 'bg-amber-500 text-amber-900 border-amber-300'
                        : 'bg-[#702638] text-white border-white/20';

                    return (
                      <th key={`${day.iso}-weekday`} className={`min-w-[32px] w-[32px] p-1 text-[8px] font-black uppercase tracking-wider border-r last:border-r-0 ${headerClass}`}>
                        <div className="flex h-8 w-6 items-center justify-center mx-auto">
                          <span className="whitespace-nowrap leading-none text-[8px]" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                            {day.weekdayLabel}
                          </span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sheetRows.map(({ row, cells }, index) => {
                  const isSelected = selectedEmployeeId === row.id;
                  return (
                      <tr key={row.id} className={`transition-colors border-b border-slate-200 ${isSelected ? 'bg-blue-100/70 shadow-[inset_0_0_0_2px_rgba(12,113,236,0.18)]' : 'hover:bg-blue-50/20'}`}>
                      <td className="sticky left-0 z-10 bg-white/90 w-10 p-1 text-center text-[10px] font-black text-slate-500 border-r border-slate-200">{index + 1}</td>
                      <td className="sticky left-[40px] z-10 bg-white/90 min-w-[160px] p-2 text-right text-[10px] font-black text-slate-700 border-r border-slate-200">
                        <button
                          onClick={() => {
                            const emp = employees.find((employee) => employee.id === row.id);
                            handleSelectRow(row.id, emp);
                          }}
                          className={`hover:text-blue-600 transition-colors ${isSelected ? 'text-blue-700 font-black' : ''}`}
                        >
                          {row.name}
                        </button>
                      </td>
                      {cells.map((cell) => (
                        <td key={`${row.id}-${cell.day.iso}`} className="p-1 border-r border-slate-200 last:border-r-0">
                          {cell.isFuture ? (
                            <div className="flex min-h-[40px] min-w-[28px] flex-col items-center justify-center rounded-lg border border-transparent bg-transparent" />
                          ) : (
                            <div className={`flex min-h-[40px] min-w-[28px] flex-col items-center justify-center rounded-lg border ${cell.holidayType === 'annual'
                              ? 'border-violet-500 bg-violet-500 text-white'
                              : cell.holidayType === 'weekly'
                                ? 'border-amber-500 bg-amber-500 text-white'
                                : cell.isAbsent
                                  ? 'border-red-600 bg-red-600 text-white'
                                  : !cell.hasRecord
                                    ? 'border-gray-400 bg-gray-400 text-white'
                                    : 'border-emerald-600 bg-emerald-600 text-white'}`}>
                              <div className="flex flex-col items-center gap-1">
                                <span className={`text-[10px] font-black text-white`}>{cell.statusLetter}</span>
                                {cell.overtimeHours > 0 ? (
                                  <div className="mt-0.5 px-1.5 py-0.5 rounded-md bg-blue-50 border border-blue-100 text-[8px] font-bold text-blue-600">
                                    {cell.overtimeHours}
                                  </div>
                                ) : (
                                  <div className="h-3" />
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="neu-flat p-0 rounded-[0px] bg-white/50 employees-fullwidth">
      {renderSummaryCards()}

      <div className="neu-inset rounded-[0px] overflow-hidden bg-white/50 shadow-inner">
        <table className="w-full text-right" dir={isAr ? 'rtl' : 'ltr'}>
          <thead className="table-brand-header sticky top-0 z-20 shadow-sm bg-[#702638] text-white">
            <tr>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{isAr ? 'م' : 'No.'}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-white">{t('employeeName')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('position')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('workDays')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('pres')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('abs')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('late')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('exc')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('ot')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('monthlySalary')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('salary')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('totalOTCost')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('allowances')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('deductions')}</th>
              <th className="p-4 text-[9px] font-black uppercase tracking-widest text-center text-white">{t('due')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {reportData.report.map((row, index) => {
              const isSelected = selectedEmployeeId === row.id;
              return (
                  <tr key={row.id} className={`transition-colors ${isSelected ? 'bg-blue-100/70' : 'hover:bg-blue-50/20'}`}>
                    <td className="p-2 w-10 text-center text-[10px] font-black text-gray-500">{index + 1}</td>
                  <td className="p-4">
                    <button 
                      onClick={() => {
                        const emp = employees.find(e => e.id === row.id);
                        handleSelectRow(row.id, emp);
                      }}
                      className={`font-black text-xs hover:text-blue-600 transition-colors text-right w-full ${isSelected ? 'text-blue-700' : 'text-gray-700'}`}
                    >
                      {row.name}
                    </button>
                  </td>
                <td className="p-4 text-center text-[10px] font-bold text-gray-500">{row.position}</td>
                <td className="p-4 text-center font-black text-gray-600 tabular-nums text-xs">{row.workDays}</td>
                <td className="p-4 text-center font-black text-emerald-600 tabular-nums text-xs">{row.present}</td>
                <td className="p-4 text-center font-black text-red-400 tabular-nums text-xs">{row.absent}</td>
                <td className="p-4 text-center font-black text-orange-400 tabular-nums text-xs">{row.late}</td>
                <td className="p-4 text-center font-black text-blue-400 tabular-nums text-xs">{row.excused}</td>
                <td className="p-4 text-center font-black text-blue-600 tabular-nums bg-blue-50/30 text-xs">
                  {row.overtime} <span className="text-[8px] font-bold">{row.overtime === 1 ? t('hour') : t('hours')}</span>
                </td>
                <td className="p-4 text-center font-black text-gray-700 tabular-nums text-xs">
                  {(() => {
                    const emp = employees.find((employee) => employee.id === row.id);
                    return (emp?.salary ?? 0).toLocaleString();
                  })()}
                </td>
                <td className="p-4 text-center font-black text-gray-700 tabular-nums text-xs">{row.salary.toLocaleString()}</td>
                <td className="p-4 text-center font-black text-gray-700 tabular-nums text-xs">{row.overtimeCost.toLocaleString()}</td>
                <td className="p-4 text-center font-black text-blue-500 tabular-nums text-xs">{row.allowancesCost.toLocaleString()}</td>
                <td className="p-4 text-center font-black text-red-500 tabular-nums text-xs">{row.deductionsCost.toLocaleString()}</td>
                  <td className="p-4 text-center font-black text-purple-600 tabular-nums bg-purple-50/30 text-xs">{row.totalDue.toLocaleString()}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default EmployeeMonthlyReport;
