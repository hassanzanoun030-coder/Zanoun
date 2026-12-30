import React, { useMemo } from 'react';
import { format } from 'date-fns';
import { Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTableToolbar } from '../common/TableToolbar';
import {
  sectionWorkedInRange,
  technicianWorkedOnSectionDuring
} from '../../services/technicianWorkUtils';

interface ProductionReportTableProps {
  isAr: boolean;
  productionStats: any[];
  startDate: string;
  endDate: string;
  overtimeHistory: any[];
  onSendEmail?: (data: any) => void;
  onRowClick?: (order: any) => void;
  sections?: any[];
}

const calculateSectionProgress = (order: any, sectionName: string) => {
  const items = order.items.filter((item: any) => item.sections.includes(sectionName));
  const totalQuantity = items.reduce((sum: number, item: any) => sum + item.quantity, 0);
  const completedQuantity = items.reduce((sum: number, item: any) => {
    const status = item.statusPerSection?.[sectionName];
    if (status === 'completed') return sum + item.quantity;
    if (status === 'running') return sum + item.quantity * 0.5;
    return sum;
  }, 0);
  return totalQuantity > 0 ? (completedQuantity / totalQuantity) * 100 : 0;
};

const getSectionProgressColor = (progress: number) => {
  if (progress >= 100) return 'text-green-600'; // مكتمل
  if (progress >= 50) return 'text-emerald-600'; // قيد التشغيل
  if (progress > 0) return 'text-orange-600'; // قيد الانتظار جزئي
  return 'text-gray-600'; // قيد الانتظار
};

const ProductionReportTable: React.FC<ProductionReportTableProps> = ({
  isAr,
  productionStats,
  startDate,
  endDate,
  overtimeHistory,
  onSendEmail,
  onRowClick,
  sections = []
}) => {
  const { t } = useTranslation();

  const getStatusInfo = (status: string) => {
    const statusMap: Record<string, { label: string; color: string }> = isAr ? {
      pending: { label: 'قيد الانتظار', color: 'text-orange-600' },
      in_progress: { label: 'قيد التنفيذ', color: 'text-emerald-600' },
      completed: { label: 'مكتمل', color: 'text-green-600' },
      delayed: { label: 'متأخر', color: 'text-orange-600' }
    } : {
      pending: { label: 'Pending', color: 'text-orange-600' },
      in_progress: { label: 'In Progress', color: 'text-emerald-600' },
      completed: { label: 'Completed', color: 'text-green-600' },
      delayed: { label: 'Delayed', color: 'text-orange-600' }
    };
    return statusMap[status] || { label: status, color: 'text-gray-600' };
  };

  const isOvertime = (order: any, section: string) => {
    return order.items.some((item: any) => {
      return overtimeHistory.some((ot: any) =>
        ot.date >= startDate && ot.date <= endDate &&
        technicianWorkedOnSectionDuring(
          item,
          section,
          ot.employeeId,
          ot.startTime,
          ot.endTime
        )
      );
    });
  };

  const tableRef = React.useRef<HTMLDivElement>(null);
  const toolbar = useTableToolbar({ storageKey: 'report-production', total: productionStats.length, tableRef, resetKey: `${startDate}-${endDate}` });
  const pagedStats = toolbar.slice(productionStats);

  return (
    <div ref={tableRef}>
    <table className="w-full text-right border-collapse border border-gray-200 print:text-[8px] [&_th]:border-x-2 [&_th]:border-slate-300 [&_td]:border-x-2 [&_td]:border-slate-300" dir={isAr ? "rtl" : "ltr"}>
      <thead className="bg-blue-600/10 sticky top-0 z-10">
        <tr>
          <th className="border border-gray-200 p-2 text-blue-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-blue-600/10">{isAr ? "عرض السعر" : "Quotation"}</th>
          <th className="border border-gray-200 p-2 text-blue-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-blue-600/10">{isAr ? "العميل" : "Client"}</th>
          <th className="border border-gray-200 p-2 text-blue-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-blue-600/10">{isAr ? "المندوب" : "Representative"}</th>
          <th className="border border-gray-200 p-2 text-blue-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-blue-600/10">{isAr ? "التاريخ" : "Date"}</th>
          <th className="border border-gray-200 p-2 text-blue-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-blue-600/10">{isAr ? "تاريخ التسليم" : "Delivery Date"}</th>
          <th className="border border-gray-200 p-2 text-blue-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-blue-600/10">{isAr ? "الصنف" : "Item"}</th>
          <th className="border border-gray-200 p-2 text-blue-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-blue-600/10">{isAr ? "الأقسام النشطة ونسبة التنفيذ" : "Active Depts & Progress"}</th>
          <th className="border border-gray-200 p-2 text-blue-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-blue-600/10">{isAr ? "الحالة" : "Status"}</th>
          <th className="border border-gray-200 p-2 text-blue-900 font-black uppercase text-[9px] tracking-tight whitespace-nowrap bg-blue-600/10 print:hidden">{isAr ? "إجراءات" : "Actions"}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-200">
        {pagedStats.map(order => {
          const activeSections: string[] = [];
          order.items.forEach((item: any) => {
            (item.sections || []).forEach((section: string) => {
              if (sectionWorkedInRange(item, section, startDate, endDate) && !activeSections.includes(section)) {
                activeSections.push(section);
              }
            });
          });

          const statusInfo = getStatusInfo(order.status);

          return (
                <tr
            key={`prod-order-${order.id}`}
            className={`transition-colors ${onRowClick ? 'hover:bg-blue-50 cursor-pointer' : 'hover:bg-blue-50'}`}
            onClick={() => onRowClick?.(order)}
          >
              <td className="border border-gray-200 p-2 font-mono text-[10px] text-blue-600 font-bold">{order.quotationId || `#${order.id}`}</td>
              <td className="border border-gray-200 p-2 font-bold text-gray-700 text-[11px]">{order.clientName}</td>
              <td className="border border-gray-200 p-2 text-gray-600 text-[10px]">{order.representative || "-"}</td>
              <td className="border border-gray-200 p-2 text-gray-400 text-[10px] whitespace-nowrap">{order.registrationDate}</td>
              <td className="border border-gray-200 p-2 text-gray-400 text-[10px] whitespace-nowrap">{order.deliveryDate || "-"}</td>
              <td className="border border-gray-200 p-2 text-gray-600 text-[10px]">
                <div className="flex flex-col gap-1">
                  {(order.items || []).length > 0 ? (
                    (order.items || []).map((item: any, index: number) => (
                      <div key={`item-${index}`} className="flex items-center gap-2">
                        <span className="font-bold text-blue-600">{item.quantity}</span>
                        <span>{item.itemName}</span>
                      </div>
                    ))
                  ) : (
                    <span className="text-gray-400 italic">-</span>
                  )}
                </div>
              </td>
              <td className="border border-gray-200 p-2">
                <div className="flex flex-wrap gap-1">
                  {activeSections.map(sectionId => {
                    const progress = calculateSectionProgress(order, sectionId);
                    const progressColor = getSectionProgressColor(progress);
                    const sectionObj = sections.find(s => s.id === sectionId || s.name === sectionId);
                    const sectionName = sectionObj ? (isAr ? (sectionObj.nameAr || sectionObj.name) : (sectionObj.nameEn || sectionObj.name)) : sectionId;
                    return (
                      <div key={`section-${sectionId}`} className="min-w-[80px]">
                        <span className={`text-[10px] font-bold ${progressColor}`}>({sectionName} - {progress.toFixed(0)}%)</span>
                      </div>
                    );
                  })}
                  {activeSections.length === 0 && <span className="text-gray-300 text-[10px] italic">-</span>}
                </div>
              </td>
              <td className={`border border-gray-200 p-2 font-black text-[10px] ${statusInfo.color}`}>{statusInfo.label}</td>
              <td className="border border-gray-200 p-2 text-center print:hidden">
                {onSendEmail && (
                  <button onClick={() => onSendEmail(order)} className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title={isAr ? "إرسال التقرير بالإيميل" : "Send report via email"}>
                    <Mail size={14} />
                  </button>
                )}
              </td>
            </tr>
          );
        })}
        {productionStats.length === 0 && (
          <tr>
            <td colSpan={7} className="p-12 text-center text-gray-400 font-bold uppercase italic border border-gray-200">
              {isAr ? "لا توجد أوامر تشغيل تم العمل عليها في هذه الفترة" : "No operation orders worked on in this period"}
            </td>
          </tr>
        )}
      </tbody>
    </table>
    </div>
  );
};

export default ProductionReportTable;
