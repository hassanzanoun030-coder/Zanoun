import React, { useMemo } from 'react';
import { Mail, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useTableToolbar } from '../common/TableToolbar';
import { toLocalDay } from '../../services/reportDateUtils';

interface MachineOperationReportTableProps {
  isAr: boolean;
  operationOrders: any[];
  sections: any[];
  startDate: string;
  endDate: string;
  onSendEmail?: (data: any) => void;
}

const MachineOperationReportTable: React.FC<MachineOperationReportTableProps> = ({
  isAr,
  operationOrders,
  sections,
  startDate,
  endDate,
  onSendEmail
}) => {
  const { t } = useTranslation();

  const machineOperations = useMemo(() => {
    const records: any[] = [];
    operationOrders.forEach(order => {
      order.items.forEach((item: any) => {
        if (item.machineAssignmentsPerSection) {
          Object.entries(item.machineAssignmentsPerSection).forEach(([sectionId, machines]: [string, any]) => {
            const timestamp = item.actualEndTimestampPerSection?.[sectionId] || 
                             item.actualStartTimestampPerSection?.[sectionId] || 
                             order.registrationTimestamp;

            if (!timestamp) return;
            const recordDate = new Date(timestamp);
            const recordDateStr = toLocalDay(recordDate);

            const include = recordDateStr >= startDate && recordDateStr <= endDate;

            if (!include) return;

            Object.entries(machines).forEach(([machineId, assignment]: [string, any]) => {
              if (assignment.workMinutes && assignment.workMinutes > 0) {
                let machineName = machineId;
                sections.forEach(s => {
                  const m = s.machines?.find((m: any) => m.id === machineId || m.name === machineId);
                  if (m) machineName = m.name;
                });

                records.push({
                  id: `${order.id}-${item.itemName}-${machineId}-${timestamp}`,
                  machineName,
                  orderId: order.orderNumber || order.id.slice(0, 8),
                  timestamp,
                  duration: assignment.workMinutes / 60
                });
              }
            });
          });
        }
      });
    });
    return records;
  }, [operationOrders, sections, startDate, endDate]);

  const tableRef = React.useRef<HTMLDivElement>(null);
  const toolbar = useTableToolbar({ storageKey: 'report-machine-operation', total: machineOperations.length, tableRef, resetKey: `${startDate}-${endDate}` });
  const pagedOperations = toolbar.slice(machineOperations);

  return (
    <div ref={tableRef}>
    <table className="w-full text-right border-collapse border border-gray-200 print:text-[8px] [&_th]:border-x-2 [&_th]:border-slate-300 [&_td]:border-x-2 [&_td]:border-slate-300" dir={isAr ? "rtl" : "ltr"}>
      <thead className="bg-indigo-600/10 sticky top-0 z-10">
        <tr>
          <th className="border border-gray-200 p-2 text-indigo-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-indigo-600/10">{isAr ? "الماكينة" : "Machine"}</th>
          <th className="border border-gray-200 p-2 text-indigo-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-indigo-600/10">{isAr ? "أمر التشغيل" : "Operation Order"}</th>
          <th className="border border-gray-200 p-2 text-indigo-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-indigo-600/10">{isAr ? "التاريخ" : "Date"}</th>
          <th className="border border-gray-200 p-2 text-indigo-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-indigo-600/10">{isAr ? "المدة" : "Duration"}</th>
          <th className="border border-gray-200 p-2 text-indigo-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-indigo-600/10 print:hidden">{isAr ? "إجراءات" : "Actions"}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-200">
        {pagedOperations.map(op => (
          <tr key={op.id} className="hover:bg-indigo-50 transition-colors">
            <td className="border border-gray-200 p-2 font-bold text-gray-700 text-[11px]">{op.machineName}</td>
            <td className="border border-gray-200 p-2 font-mono text-[10px] text-blue-600 font-bold">{op.orderId}</td>
            <td className="border border-gray-200 p-2 text-gray-400 text-[10px] whitespace-nowrap">{format(new Date(op.timestamp), 'yyyy-MM-dd HH:mm')}</td>
            <td className="border border-gray-200 p-2 font-black text-blue-600 text-[11px]">
              <div className="flex items-center gap-1">
                <Clock size={10} />
                <span>{op.duration.toFixed(1)} {isAr ? "ساعة" : "hrs"}</span>
              </div>
            </td>
            <td className="border border-gray-200 p-2 text-center print:hidden">
              {onSendEmail && (
                <button onClick={() => onSendEmail(op)} className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title={isAr ? "إرسال التقرير بالإيميل" : "Send report via email"}>
                  <Mail size={14} />
                </button>
              )}
            </td>
          </tr>
        ))}
        {machineOperations.length === 0 && (
          <tr>
            <td colSpan={5} className="p-12 text-center text-gray-400 font-bold uppercase italic border border-gray-200">
              {isAr ? "لا توجد سجلات تشغيل ماكينات لهذه الفترة" : "No machine operation records for this period"}
            </td>
          </tr>
        )}
      </tbody>
    </table>
    </div>
  );
};


export default MachineOperationReportTable;
