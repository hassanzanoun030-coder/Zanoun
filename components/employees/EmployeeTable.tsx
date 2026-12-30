import React, { useState, useEffect } from 'react';
import { Edit3, Trash2, FileText, TrendingUp } from 'lucide-react';
import { Employee, AttendanceRecord } from '../../types';
import { useTranslation } from 'react-i18next';
import { getStatusColorClass } from '../../utils/statusColors';

interface EmployeeTableProps {
  isAr: boolean;
  employees: Employee[];
  attendance: AttendanceRecord[];
  currency: string;
  onEdit: (emp: Employee) => void;
  onDelete: (id: string) => void;
  onReport: (emp: Employee) => void;
  onAdjustSalary: (emp: Employee) => void;
}

const EmployeeRow = React.memo(({ emp, currency, attendance, isAr, t, onEdit, onDelete, onReport, onAdjustSalary, index, selected, onRowClick }: {
  emp: Employee;
  attendance: AttendanceRecord[];
  currency: string;
  isAr: boolean;
  t: any;
  onEdit: (emp: Employee) => void;
  onDelete: (id: string) => void;
  onReport: (emp: Employee) => void;
  onAdjustSalary: (emp: Employee) => void;
  index: number;
  selected?: boolean;
  onRowClick?: (i: number) => void;
}) => {
  const lastPeriod = emp.workPeriods && emp.workPeriods.length > 0 ? emp.workPeriods[emp.workPeriods.length - 1] : null;
  let status = null;
  
  if (!emp.contractStartDate) {
    status = { label: t('new'), color: getStatusColorClass('new') };
  } else if (lastPeriod && lastPeriod.startDate && !lastPeriod.stopDate) {
    status = { label: t('status_present'), color: getStatusColorClass('present') };
  } else if (lastPeriod && lastPeriod.stopDate) {
    if (lastPeriod.stopReason === 'leave') status = { label: t('status_leave'), color: getStatusColorClass('leave') };
    else if (lastPeriod.stopReason === 'final') status = { label: t('status_not_present'), color: getStatusColorClass('absent') };
  }

  return (
    <tr
      id={`emp-row-${index}`}
      tabIndex={0}
      role="row"
      data-selected={selected || undefined}
      onClick={() => onRowClick && onRowClick(index)}
      className={`h-[30px] transition-colors cursor-pointer focus:outline-none ${selected ? 'bg-blue-50/60 ring-1 ring-blue-200' : ''}`}
    >
      <td className="h-[30px] px-2 py-0 text-center text-[11px] font-black text-gray-500">{index + 1}</td>
      <td className="h-[30px] px-2 py-0">
        <div className="flex min-w-0 items-center gap-2">
          <div className="w-6 h-6 neu-button rounded-lg flex items-center justify-center text-blue-500 overflow-hidden shrink-0 border border-white/70">
            {emp.photo ? (
              <img loading="lazy" decoding="async" src={emp.photo} alt={emp.name} className="w-full h-full object-cover object-center rounded-lg" referrerPolicy="no-referrer" />
            ) : (
              <span className="text-[9px] font-black">{emp.name.charAt(0)}</span>
            )}
          </div>
          <span className="truncate text-[11px] font-bold text-gray-700">{emp.name}</span>
        </div>
      </td>
      <td className="h-[30px] px-2 py-0 text-[11px] font-semibold text-gray-500">{emp.position}</td>
      <td className="h-[30px] px-2 py-0 text-[11px] font-bold text-emerald-700 tabular-nums">
        {(emp.salary || 0).toLocaleString()} {currency}
      </td>
      <td className="h-[30px] px-2 py-0">
        {status && (
          <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[8px] font-bold leading-none ${status.color}`}>
            {status.label}
          </span>
        )}
      </td>
      <td className="h-[30px] px-2 py-0 text-[11px] font-semibold text-orange-700 tabular-nums">{emp.monthlyExpenses || 0} {currency}</td>
      <td className="h-[30px] px-2 py-0">
        <div className="flex justify-center gap-1">
          <button onClick={() => onEdit(emp)} className="neu-button flex h-6 w-6 items-center justify-center rounded-md text-blue-600 transition-colors hover:bg-blue-50" title={t('edit')}><Edit3 size={12} /></button>
          <button onClick={() => onAdjustSalary(emp)} className="neu-button flex h-6 w-6 items-center justify-center rounded-md text-emerald-700 transition-colors hover:bg-emerald-50" title={t('salaryAdjustment')}><TrendingUp size={12} /></button>
          <button onClick={() => onReport(emp)} className="neu-button flex h-6 w-6 items-center justify-center rounded-md text-blue-700 transition-colors hover:bg-blue-50" title={t('employeeReport')}><FileText size={12} /></button>
          <button onClick={() => onDelete(emp.id)} className="neu-button flex h-6 w-6 items-center justify-center rounded-md text-red-600 transition-colors hover:bg-red-50" title={t('delete')}><Trash2 size={12} /></button>
        </div>
      </td>
    </tr>
  );
});

const EmployeeTable: React.FC<EmployeeTableProps> = React.memo(({ isAr, employees, attendance, currency, onEdit, onDelete, onReport, onAdjustSalary }) => {
  const { t } = useTranslation();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(employees.length ? 0 : null);

  useEffect(() => {
    setSelectedIndex(employees.length ? 0 : null);
  }, [employees.length]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!employees || employees.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => {
        const next = prev === null ? 0 : Math.min(employees.length - 1, prev + 1);
        const el = document.getElementById(`emp-row-${next}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return next;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => {
        const next = prev === null ? 0 : Math.max(0, prev - 1);
        const el = document.getElementById(`emp-row-${next}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return next;
      });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex !== null) onEdit(employees[selectedIndex]);
    }
  };

  return (
    <div className="employee-table-fullwidth overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm" tabIndex={0} onKeyDown={onKeyDown}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-right table-sticky" dir={isAr ? 'rtl' : 'ltr'}>
          <thead className="bg-gray-100/80">
            <tr>
              <th className="px-2 py-1 text-[10px] font-bold text-center">{isAr ? 'م' : 'No.'}</th>
              <th className="px-2 py-1 text-[10px] font-bold">{t('name')}</th>
              <th className="px-2 py-1 text-[10px] font-bold">{t('position')}</th>
              <th className="px-2 py-1 text-[10px] font-bold">{t('salary')}</th>
              <th className="px-2 py-1 text-[10px] font-bold">{t('status')}</th>
              <th className="px-2 py-1 text-[10px] font-bold">{t('monthlyExpenses')}</th>
              <th className="px-2 py-1 text-[10px] font-bold text-center">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {employees.map((emp, index) => (
              <EmployeeRow 
                key={emp.id}
                emp={emp}
                attendance={attendance}
                index={index}
                currency={currency}
                isAr={isAr}
                t={t}
                selected={selectedIndex === index}
                onRowClick={(i) => setSelectedIndex(i)}
                onEdit={onEdit}
                onDelete={onDelete}
                onReport={onReport}
                onAdjustSalary={onAdjustSalary}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});

export default EmployeeTable;
