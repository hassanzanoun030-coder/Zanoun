import React from 'react';
import { Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getStatusColorClass } from '../../utils/statusColors';
import { useTableToolbar } from '../common/TableToolbar';

interface EmployeeReportTableProps {
  isAr: boolean;
  employeeStats: any[];
  onSendEmail?: (data: any) => void;
}

const EmployeeReportTable: React.FC<EmployeeReportTableProps> = ({
  isAr,
  employeeStats: allEmployeeStats,
  onSendEmail
}) => {
  const { t } = useTranslation();
  const tableRef = React.useRef<HTMLTableElement>(null);
  const toolbar = useTableToolbar({ storageKey: 'report-employees', total: allEmployeeStats.length, tableRef });
  const employeeStats = toolbar.slice(allEmployeeStats);
  const getStatusClassName = (status: string) => {
    if ([t('reports.workingOnDuty'), 'workingOnDuty', 'على رأس العمل'].includes(status)) {
      return getStatusColorClass('working');
    }
    if ([t('reports.presentIdle'), 'presentIdle', 'حاضر (بدون مهمة)'].includes(status)) {
      return getStatusColorClass('present');
    }
    if ([t('late'), 'late', 'متأخر'].includes(status)) {
      return getStatusColorClass('late');
    }
    if ([t('exc'), 'exc', 'استثناء'].includes(status)) {
      return getStatusColorClass('excused');
    }
    return 'border-slate-200 bg-slate-100 text-slate-700';
  };

  const employeeRowGroups = React.useMemo(() => {
    const groups: Record<number, number> = {};
    let index = 0;

    while (index < employeeStats.length) {
      const currentName = employeeStats[index].employeeName;
      let span = 1;
      while (
        index + span < employeeStats.length &&
        employeeStats[index + span].employeeName === currentName
      ) {
        span += 1;
      }
      groups[index] = span;
      index += span;
    }

    return groups;
  }, [employeeStats]);

  const sectionRowGroups = React.useMemo(() => {
    const groups: Record<number, number> = {};
    let index = 0;

    while (index < employeeStats.length) {
      const currentEmployee = employeeStats[index].employeeName;
      const currentSection = employeeStats[index].sectionName;
      let span = 1;

      while (
        index + span < employeeStats.length &&
        employeeStats[index + span].employeeName === currentEmployee &&
        employeeStats[index + span].sectionName === currentSection
      ) {
        span += 1;
      }

      groups[index] = span;
      for (let j = 1; j < span; j += 1) {
        groups[index + j] = 0;
      }
      index += span;
    }

    return groups;
  }, [employeeStats]);

  return (
    <table ref={tableRef} className="w-full text-right border-collapse border border-gray-200 print:text-[8px] [&_th]:border-x-2 [&_th]:border-slate-300 [&_td]:border-x-2 [&_td]:border-slate-300" dir={isAr ? "rtl" : "ltr"}>
      <thead className="bg-green-600/10 sticky top-0 z-10">
        <tr>
          <th className="border border-gray-200 p-2 text-green-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-green-600/10">{isAr ? "الموظف" : "Employee"}</th>
          <th className="border border-gray-200 p-2 text-green-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-green-600/10">{isAr ? "القسم" : "Section"}</th>
          <th className="border border-gray-200 p-2 text-green-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-green-600/10">{isAr ? "عرض السعر" : "Quotation"}</th>
          <th className="border border-gray-200 p-2 text-green-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-green-600/10">{isAr ? "العميل" : "Client"}</th>
          <th className="border border-gray-200 p-2 text-green-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-green-600/10">{isAr ? "المندوب" : "Representative"}</th>
          <th className="border border-gray-200 p-2 text-green-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-green-600/10">{isAr ? "الحالة" : "Status"}</th>
          <th className="border border-gray-200 p-2 text-green-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-green-600/10">{isAr ? "إضافي" : "OT"}</th>
          <th className="border border-gray-200 p-2 text-green-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-green-600/10">{isAr ? "التاريخ" : "Date"}</th>
          <th className="border border-gray-200 p-2 text-green-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-green-600/10 print:hidden">{isAr ? "إجراءات" : "Actions"}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-200">
        {employeeStats.map((stat, rowIndex) => {
          const rowSpan = employeeRowGroups[rowIndex] || 0;
          const sectionRowSpan = sectionRowGroups[rowIndex] || 0;
          return (
            <tr key={stat.id} className="hover:bg-green-50 transition-colors">
              {rowSpan > 0 && (
                <td rowSpan={rowSpan} className="border border-gray-200 p-2 font-bold text-gray-700 text-[11px] align-top">
                  {stat.employeeName}
                </td>
              )}
              {sectionRowSpan > 0 && (
                <td rowSpan={sectionRowSpan} className="border border-gray-200 p-2 text-gray-600 text-[10px] align-top">
                  {stat.sectionName}
                </td>
              )}
              <td className="border border-gray-200 p-2 font-mono text-[10px] text-green-600 font-bold">{stat.quotationId || stat.orderId}</td>
              <td className="border border-gray-200 p-2 text-gray-700 text-[10px]">{stat.clientName}</td>
              <td className="border border-gray-200 p-2 text-gray-600 text-[10px]">{stat.representative || "-"}</td>
              <td className="border border-gray-200 p-2">
                <span className={`inline-flex rounded-full border px-2 py-0.5 text-[9px] font-bold ${getStatusClassName(String(stat.status || ''))}`}>
                  {stat.status}
                </span>
              </td>
              <td className="border border-gray-200 p-2 text-center font-black text-blue-600 text-[10px] tabular-nums">{stat.overtime || "-"}</td>
              <td className="border border-gray-200 p-2 text-gray-400 text-[10px] whitespace-nowrap">{stat.date}</td>
              <td className="border border-gray-200 p-2 text-center print:hidden">
                {onSendEmail && (
                  <button onClick={() => onSendEmail(stat)} className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title={isAr ? "إرسال التقرير بالإيميل" : "Send report via email"}>
                    <Mail size={14} />
                  </button>
                )}
              </td>
            </tr>
          );
        })}
        {employeeStats.length === 0 && (
          <tr>
            <td colSpan={9} className="p-12 text-center text-gray-400 font-bold uppercase italic border border-gray-200">
              {isAr ? "لا توجد بيانات موظفين لهذه الفترة" : "No employee data for this period"}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
};

export default EmployeeReportTable;
