import React from 'react';
import { Mail, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useTableToolbar } from '../common/TableToolbar';
import { technicianWorkedOnSectionDuring } from '../../services/technicianWorkUtils';

interface OvertimeReportTableProps {
  isAr: boolean;
  orders: any[];
  overtimeHistory: any[];
  startDate: string;
  endDate: string;
  onSendEmail?: (data: any) => void;
}

const OvertimeReportTable: React.FC<OvertimeReportTableProps> = ({
  isAr,
  orders,
  overtimeHistory,
  startDate,
  endDate,
  onSendEmail
}) => {
  const { t } = useTranslation();

  const relevantOvertime = overtimeHistory.filter(session => session.date >= startDate && session.date <= endDate);
  const tableRef = React.useRef<HTMLDivElement>(null);
  const toolbar = useTableToolbar({ storageKey: 'report-overtime', total: relevantOvertime.length, tableRef, resetKey: `${startDate}-${endDate}` });
  const pagedOvertime = toolbar.slice(relevantOvertime);

  return (
    <div ref={tableRef}>
    <table className="w-full text-right border-collapse border border-gray-200 print:text-[8px] [&_th]:border-x-2 [&_th]:border-slate-300 [&_td]:border-x-2 [&_td]:border-slate-300" dir={isAr ? "rtl" : "ltr"}>
      <thead className="bg-orange-600/10 sticky top-0 z-10">
        <tr>
          <th className="border border-gray-200 p-2 text-orange-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-orange-600/10">{isAr ? "الموظف" : "Employee"}</th>
          <th className="border border-gray-200 p-2 text-orange-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-orange-600/10">{isAr ? "عرض السعر" : "Quotation"}</th>
          <th className="border border-gray-200 p-2 text-orange-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-orange-600/10">{isAr ? "العميل" : "Client"}</th>
          <th className="border border-gray-200 p-2 text-orange-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-orange-600/10">{isAr ? "المندوب" : "Representative"}</th>
          <th className="border border-gray-200 p-2 text-orange-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-orange-600/10">{isAr ? "التاريخ" : "Date"}</th>
          <th className="border border-gray-200 p-2 text-orange-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-orange-600/10">{isAr ? "البداية" : "Start"}</th>
          <th className="border border-gray-200 p-2 text-orange-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-orange-600/10">{isAr ? "النهاية" : "End"}</th>
          <th className="border border-gray-200 p-2 text-orange-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-orange-600/10">{isAr ? "المدة" : "Duration"}</th>
          <th className="border border-gray-200 p-2 text-orange-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-orange-600/10 print:hidden">{isAr ? "إجراءات" : "Actions"}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-200">
        {pagedOvertime.map(ot => {
          const linkedOrders = orders.filter(order => {
            return order.items.some((item: any) => {
              return (item.sections || []).some((sectionId: string) =>
                technicianWorkedOnSectionDuring(
                  item,
                  sectionId,
                  ot.employeeId,
                  ot.startTime,
                  ot.endTime
                )
              );
            });
          });

          return (
            <tr key={ot.id} className="hover:bg-orange-50 transition-colors">
              <td className="border border-gray-200 p-2 font-bold text-gray-700 text-[11px]">{ot.employeeName}</td>
              <td className="border border-gray-200 p-2 font-mono text-[10px] text-orange-600 font-bold">
                {linkedOrders.length > 0 ? linkedOrders.map(o => o.quotationId || `#${o.id}`).join(", ") : "-"}
              </td>
              <td className="border border-gray-200 p-2 text-gray-700 text-[10px]">
                {linkedOrders.length > 0 ? Array.from(new Set(linkedOrders.map(o => o.clientName))).join(", ") : "-"}
              </td>
              <td className="border border-gray-200 p-2 text-gray-600 text-[10px]">
                {linkedOrders.length > 0 ? Array.from(new Set(linkedOrders.map(o => o.representative || "-"))).join(", ") : "-"}
              </td>
              <td className="border border-gray-200 p-2 text-gray-400 text-[10px] whitespace-nowrap">{ot.date}</td>
              <td className="border border-gray-200 p-2 text-gray-600 text-[10px] whitespace-nowrap">{format(new Date(ot.startTime), 'HH:mm')}</td>
              <td className="border border-gray-200 p-2 text-gray-600 text-[10px] whitespace-nowrap">{format(new Date(ot.endTime), 'HH:mm')}</td>
              <td className="border border-gray-200 p-2 font-black text-orange-600 text-[11px]">
                <div className="flex items-center gap-1">
                  <Clock size={10} />
                  <span>{((ot.endTime - ot.startTime) / (1000 * 60 * 60)).toFixed(1)} {isAr ? "ساعة" : "hrs"}</span>
                </div>
              </td>
              <td className="border border-gray-200 p-2 text-center print:hidden">
                {onSendEmail && (
                  <button onClick={() => onSendEmail(ot)} className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title={isAr ? "إرسال التقرير بالإيميل" : "Send report via email"}>
                    <Mail size={14} />
                  </button>
                )}
              </td>
            </tr>
          );
        })}
        {relevantOvertime.length === 0 && (
          <tr>
            <td colSpan={9} className="p-12 text-center text-gray-400 font-bold uppercase italic border border-gray-200">
              {isAr ? "لا توجد سجلات وقت إضافي لهذه الفترة" : "No overtime records for this period"}
            </td>
          </tr>
        )}
      </tbody>
    </table>
    </div>
  );
};


export default OvertimeReportTable;
