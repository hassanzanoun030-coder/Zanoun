import React, { useMemo, useState, useRef } from 'react';
import { useApp, useAppData, useAppFilters} from '../AppContext';
import { useTranslation } from 'react-i18next';
import { reportingService } from '../services/reportingService';
import { pdfService } from '../services/pdfService';
import { format } from 'date-fns';
import { Clock, FileText, Download } from 'lucide-react';
import { getEmployeeSalaryForDate } from '../src/utils/salaryUtils';

interface OvertimeDetailsProps {
  startDate?: string;
  endDate?: string;
}

const OvertimeDetails: React.FC<OvertimeDetailsProps> = ({ startDate: startDateProp, endDate: endDateProp }) => {
  const { settings, user } = useApp();
  const { overtimeHistory, employees } = useAppData();
  const { dateRange } = useAppFilters();
  const { t } = useTranslation();
  const isAr = settings.language === 'ar';
  const startDate = startDateProp || dateRange.from || new Date().toISOString().split('T')[0];
  const endDate = endDateProp || dateRange.to || new Date().toISOString().split('T')[0];
  const containerRef = useRef<HTMLDivElement | null>(null);

  const sessionsInRange = useMemo(() => (
    overtimeHistory.filter(s => s.date >= startDate && s.date <= endDate)
  ), [overtimeHistory, startDate, endDate]);

  const summary = useMemo(() => {
    const map = new Map<string, { employeeId?: string; employeeName: string; sessions: any[]; totalHours: number; overtimeCost: number }>();

    sessionsInRange.forEach(s => {
      const empId = s.employeeId || s.employeeName || 'unknown';
      const empName = s.employeeName || (employees.find(e => e.id === s.employeeId)?.name) || 'Unknown';
      const duration = Math.max(0, (s.endTime - s.startTime) / (1000 * 60 * 60));
      const cur = map.get(empId) || { employeeId: s.employeeId, employeeName: empName, sessions: [], totalHours: 0, overtimeCost: 0 };
      cur.sessions.push({ ...s, duration });
      cur.totalHours += duration;
      const employee = employees.find(e => e.id === s.employeeId);
      const dailyRate = employee ? getEmployeeSalaryForDate(employee, s.date) / 30 : 0;
      cur.overtimeCost += duration * (dailyRate / 8) * 1.5;
      map.set(empId, cur);
    });

    // Convert to array and round the date-specific overtime totals.
    const out: Array<{ employeeId?: string; employeeName: string; sessions: any[]; totalHours: number; overtimeCost: number }> = [];
    map.forEach(v => {
      out.push({ ...v, totalHours: +v.totalHours.toFixed(2), overtimeCost: +v.overtimeCost.toFixed(2) });
    });

    // Sort by totalHours desc
    out.sort((a, b) => b.totalHours - a.totalHours);
    return out;
  }, [sessionsInRange, employees]);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const toggle = (id: string) => setExpanded(prev => ({ ...prev, [id]: !prev[id] }));

  const handleExportExcel = async () => {
    const data = summary.map(s => ({ employeeName: s.employeeName, totalHours: s.totalHours, overtimeCost: s.overtimeCost }));
    await reportingService.exportOvertimeSummaryToExcel(data, isAr, settings.companyName, user?.username);
  };

  const handleExportPDF = async () => {
    if (!containerRef.current) return;
    await pdfService.generateFromElement(containerRef.current, isAr ? 'ملخص_الإضافي.pdf' : 'Overtime_Summary.pdf', false, user?.username);
  };

  return (
    <div className="p-4" ref={containerRef}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-black text-gray-700 flex items-center gap-2"><Clock /> {isAr ? 'تفاصيل الساعات الإضافية' : 'Overtime Details'}</h2>
        <div className="flex items-center gap-2">
          <button onClick={handleExportExcel} className="px-3 py-1 bg-slate-100 rounded-lg hover:bg-slate-200 flex items-center gap-2"><Download /> {isAr ? 'تصدير إكسل' : 'Export Excel'}</button>
          <button onClick={handleExportPDF} className="px-3 py-1 bg-slate-100 rounded-lg hover:bg-slate-200 flex items-center gap-2"><FileText /> {isAr ? 'تصدير PDF' : 'Export PDF'}</button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-right border-collapse border border-gray-200" dir={isAr ? 'rtl' : 'ltr'}>
          <thead className="bg-indigo-50 sticky top-0">
            <tr>
              <th className="p-2 border">{isAr ? 'الموظف' : 'Employee'}</th>
              <th className="p-2 border">{isAr ? 'إجمالي الساعات' : 'Total Hrs'}</th>
              <th className="p-2 border">{isAr ? 'المستحق عن الإضافي' : 'OT Due'}</th>
              <th className="p-2 border">{isAr ? 'تفاصيل' : 'Details'}</th>
            </tr>
          </thead>
          <tbody>
            {summary.map(row => (
              <React.Fragment key={row.employeeId || row.employeeName}>
                <tr className="hover:bg-indigo-50">
                  <td className="p-2 border font-bold">{row.employeeName}</td>
                  <td className="p-2 border text-center">{row.totalHours}</td>
                  <td className="p-2 border text-center">{row.overtimeCost.toLocaleString()}</td>
                  <td className="p-2 border text-center">
                    <button onClick={() => toggle(row.employeeId || row.employeeName)} className="px-2 py-1 bg-slate-100 rounded hover:bg-slate-200">{expanded[row.employeeId || row.employeeName] ? (isAr ? 'إخفاء' : 'Hide') : (isAr ? 'عرض' : 'Show')}</button>
                  </td>
                </tr>
                {expanded[row.employeeId || row.employeeName] && (
                  <tr>
                    <td colSpan={4} className="p-2 border bg-gray-50">
                      <table className="w-full text-sm">
                        <thead>
                          <tr>
                            <th className="p-1 border">{isAr ? 'التاريخ' : 'Date'}</th>
                            <th className="p-1 border">{isAr ? 'بداية' : 'Start'}</th>
                            <th className="p-1 border">{isAr ? 'نهاية' : 'End'}</th>
                            <th className="p-1 border">{isAr ? 'المدة' : 'Duration'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {row.sessions.map((s: any) => (
                            <tr key={s.id}>
                              <td className="p-1 border">{s.date}</td>
                              <td className="p-1 border">{format(new Date(s.startTime), 'HH:mm')}</td>
                              <td className="p-1 border">{format(new Date(s.endTime), 'HH:mm')}</td>
                              <td className="p-1 border">{(+s.duration.toFixed(2))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}

            {summary.length === 0 && (
              <tr>
                <td colSpan={4} className="p-8 text-center text-gray-400">{isAr ? 'لا توجد بيانات للساعات الإضافية لهذه الفترة' : 'No overtime data for this period'}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default OvertimeDetails;
