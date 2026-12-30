import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { 
  FileBarChart, 
  FileSpreadsheet, 
  Search,
  X, 
  Users, 
  Timer, 
  TrendingUp, 
  Briefcase,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  DollarSign,
  Calculator,
  Wallet
} from 'lucide-react';
import { Employee, Section, EmployeeMonthlyReportItem } from '../types';
import { useApp } from '../AppContext';
import { soundService } from '../soundService';

interface MonthlyReportModalProps {
  showReportModal: boolean;
  setShowReportModal: (show: boolean) => void;
  reportMonth: string;
  monthlyReportData: {
    report: EmployeeMonthlyReportItem[];
    totalBasicSalaries: number;
    totalOTCost: number;
    totalAllowancesCost: number;
    totalDueAll: number;
  };
  isAr: boolean;
  employees: Employee[];
  sections: Section[];
  exportToExcel: () => void;
  printMonthlyReport: () => void;
  onEmployeeClick: (employeeId: string) => void;
}

// تعريف مكون الصف بشكل مستقل خارج المكون الرئيسي
// هذا يمنع إعادة بناء "نوع المكون" في كل مرة تتغير فيها اللغة أو الدوال
const ReportRow = React.memo(({ 
  row, 
  onEmployeeClick, 
  t,
  selected,
  onRowClick,
  index
}: { 
  row: EmployeeMonthlyReportItem; 
  onEmployeeClick: (id: string) => void; 
  t: any;
  selected?: boolean;
  onRowClick: (index: number) => void;
  index: number;
}) => (
  <tr data-index={index} onClick={() => onRowClick(index)} className={`transition-colors group/row cursor-pointer ${selected ? 'bg-blue-50/80 border-l-4 border-blue-500' : 'hover:bg-blue-50/20'}`}>
    <td className="p-4">
      <motion.div whileHover={{ scale: 1.02, x: -5 }} transition={{ type: "spring", stiffness: 400, damping: 10 }}>
        <button 
          onClick={(e) => { e.stopPropagation(); onEmployeeClick(row.id); }}
          className="font-black text-gray-700 text-xs hover:text-blue-600 transition-colors text-right w-full"
        >
          {row.name}
        </button>
      </motion.div>
    </td>
    <td className="p-4 text-center text-[10px] font-bold text-gray-500">
      <motion.div whileHover={{ scale: 1.1 }} className="cursor-default">{row.position}</motion.div>
    </td>
    <td className="p-4 text-center font-black text-gray-600 tabular-nums text-xs">
      <motion.div whileHover={{ scale: 1.2, color: '#702638' }}>{row.workDays}</motion.div>
    </td>
    <td className="p-4 text-center font-black text-emerald-600 tabular-nums text-xs">
      <motion.div whileHover={{ scale: 1.2, y: -2 }}>{row.present}</motion.div>
    </td>
    <td className="p-4 text-center font-black text-red-400 tabular-nums text-xs">
      <motion.div whileHover={{ scale: 1.2, y: -2 }}>{row.absent}</motion.div>
    </td>
    <td className="p-4 text-center font-black text-orange-400 tabular-nums text-xs">
      <motion.div whileHover={{ scale: 1.2, y: -2 }}>{row.late}</motion.div>
    </td>
    <td className="p-4 text-center font-black text-blue-400 tabular-nums text-xs">
      <motion.div whileHover={{ scale: 1.2, y: -2 }}>{row.excused}</motion.div>
    </td>
    <td className="p-4 text-center font-black text-blue-600 tabular-nums bg-blue-50/30 text-xs">
      <motion.div whileHover={{ scale: 1.1, backgroundColor: 'rgba(112, 38, 56, 0.1)' }} className="rounded-lg py-1">
        {row.overtime} <span className="text-[8px] font-bold">{row.overtime === 1 ? t('hour') : t('hours')}</span>
      </motion.div>
    </td>
    <td className="p-4 text-center font-black text-gray-700 tabular-nums text-xs">
      <motion.div whileHover={{ scale: 1.05 }}>{row.salary.toLocaleString()}</motion.div>
    </td>
    <td className="p-4 text-center font-black text-gray-700 tabular-nums text-xs">
      <motion.div whileHover={{ scale: 1.05 }}>{row.overtimeCost.toLocaleString()}</motion.div>
    </td>
    <td className="p-4 text-center font-black text-blue-500 tabular-nums text-xs">
      <motion.div whileHover={{ scale: 1.05 }}>{row.allowancesCost.toLocaleString()}</motion.div>
    </td>
    <td className="p-4 text-center font-black text-purple-600 tabular-nums bg-purple-50/30 text-xs">
      <motion.div 
        whileHover={{ scale: 1.1, filter: "brightness(1.1)" }} 
        className="shadow-sm rounded-lg py-1 bg-purple-100/50"
      >
        {row.totalDue.toLocaleString()}
      </motion.div>
    </td>
  </tr>
));

const MonthlyReportModal: React.FC<MonthlyReportModalProps> = ({
  showReportModal,
  setShowReportModal,
  reportMonth,
  monthlyReportData,
  isAr,
  employees,
  sections,
  exportToExcel,
  printMonthlyReport,
  onEmployeeClick
}) => {
  const { t } = useTranslation();
  const { setActiveTab, setEmployeesSubTab } = useApp();

  const [searchTerm, setSearchTerm] = useState('');

  // Virtualization Logic
  const [startIndex, setStartIndex] = useState(0);
  const rowHeight = 55; 
  const visibleRows = 15;

  // إعادة تعيين الفهرس عند البحث لضمان ظهور النتائج من البداية
  useEffect(() => {
    setStartIndex(0);
  }, [searchTerm]);

  // Sorting Logic
  const [sortConfig, setSortConfig] = useState<{ key: keyof EmployeeMonthlyReportItem; direction: 'asc' | 'desc' } | null>(null);

  const requestSort = (key: keyof EmployeeMonthlyReportItem) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortedData = useMemo(() => {
    let items = [...monthlyReportData.report];

    // منطق البحث السريع
    if (searchTerm) {
      const lowTerm = searchTerm.toLowerCase();
      items = items.filter(item => 
        item.name.toLowerCase().includes(lowTerm) || 
        item.position.toLowerCase().includes(lowTerm)
      );
    }

    if (sortConfig !== null) {
      items.sort((a, b) => {
        const aValue = a[sortConfig.key];
        const bValue = b[sortConfig.key];

        if (typeof aValue === 'string' && typeof bValue === 'string') {
          const comparison = aValue.localeCompare(bValue, isAr ? 'ar' : 'en');
          return sortConfig.direction === 'asc' ? comparison : -comparison;
        }

        if (Number(aValue) < Number(bValue)) {
          return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (Number(aValue) > Number(bValue)) {
          return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }
    return items;
  }, [monthlyReportData.report, sortConfig, isAr, searchTerm]);

  const SortIcon = ({ columnKey }: { columnKey: keyof EmployeeMonthlyReportItem }) => {
    if (sortConfig?.key !== columnKey) {
      return <ArrowUpDown size={10} className="text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />;
    }
    return sortConfig.direction === 'asc' 
      ? <ChevronUp size={10} className="text-blue-600" /> 
      : <ChevronDown size={10} className="text-blue-600" />;
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const newIndex = Math.floor(e.currentTarget.scrollTop / rowHeight);
    if (Math.abs(newIndex - startIndex) > 3) setStartIndex(Math.max(0, newIndex - 5));
  };

  // تحسين تصدير إكسيل مع التنسيقات والألوان
  const handleExportExcel = useCallback(async () => {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet('Monthly Report');

    const headers = [
      t('employeeName'), t('position'), t('workDays'), t('pres'), t('abs'),
      t('late'), t('exc'), t('ot'), isAr ? 'الراتب المستحق' : t('salary'), t('totalOTCost'),
      t('allowances'), isAr ? 'اجمالي المستحق' : t('due')
    ];

    ws.addRow(headers);

    sortedData.forEach(row => {
      ws.addRow([
        row.name, row.position, row.workDays, row.present, row.absent,
        row.late, row.excused, row.overtime, row.salary, row.overtimeCost,
        row.allowancesCost, row.totalDue
      ]);
    });

    // Header style
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    ws.getRow(1).alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
      cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    });

    // Apply column specific formatting
    ws.columns = [
      { width: 30 }, { width: 20 }, { width: 10 }, { width: 8 }, { width: 8 },
      { width: 8 }, { width: 8 }, { width: 10 }, { width: 12 }, { width: 12 },
      { width: 12 }, { width: 15 }
    ];

    // Style body cells
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.alignment = { horizontal: 'center', vertical: 'middle' };
      row.eachCell((cell, colNumber) => {
        cell.font = { size: 10 };
        cell.border = { top: { style: 'thin', color: { argb: 'FFE2E8F0' } }, left: { style: 'thin', color: { argb: 'FFE2E8F0' } }, right: { style: 'thin', color: { argb: 'FFE2E8F0' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
        if (colNumber === 1) cell.font = { bold: true, size: 10 };
        if (colNumber === 4) cell.font = { color: { argb: 'FF059669' }, bold: true };
        if (colNumber === 5) cell.font = { color: { argb: 'FFDC2626' }, bold: true };
        if (colNumber === 6) cell.font = { color: { argb: 'FFEA580C' }, bold: true };
        if (colNumber === 7 || colNumber === 8) cell.font = { color: { argb: 'FF2563EB' }, bold: true };
        if (colNumber === 12) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F3FF' } }, cell.font = { color: { argb: 'FF7C3AED' }, bold: true };
      });
    });

    await workbook.xlsx.writeFile(`Report_${reportMonth.replace('/', '-')}.xlsx`);
  }, [sortedData, isAr, t, reportMonth]);

  const virtualReport = useMemo(() => {
    return sortedData.slice(startIndex, startIndex + visibleRows + 10);
  }, [sortedData, startIndex]);

  const paddingTop = startIndex * rowHeight;
  const paddingBottom = Math.max(0, (sortedData.length - (startIndex + virtualReport.length)) * rowHeight);

  const [selectedIndexState, setSelectedIndexState] = useState<number>(() => sortedData.length > 0 ? 0 : -1);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // reset selection when data changes
    setSelectedIndexState(sortedData.length > 0 ? 0 : -1);
  }, [sortedData]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!showReportModal) return;
      if (!['ArrowDown','ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      setSelectedIndexState(prev => {
        if (prev === -1) return 0;
        const next = e.key === 'ArrowDown' ? Math.min(sortedData.length - 1, prev + 1) : Math.max(0, prev - 1);
        // adjust virtual window
        if (next < startIndex) setStartIndex(Math.max(0, next - 5));
        if (next > startIndex + visibleRows - 1) setStartIndex(next - visibleRows + 5);
        // scroll into view
        requestAnimationFrame(() => {
          const rowEl = containerRef.current?.querySelector(`[data-index=\"${next}\"]`) as HTMLElement | null;
          if (rowEl) rowEl.scrollIntoView({ block: 'nearest' });
        });
        return next;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showReportModal, sortedData.length, startIndex, visibleRows]);

  return (
    <AnimatePresence>
      {showReportModal && (
        <div 
          className="fixed bg-white z-[30] overflow-y-auto scrollbar-right"
          style={{
            top: 'var(--header-height)',
            bottom: 'var(--ticker-height)',
            left: isAr ? '0' : 'var(--sidebar-width)',
            right: isAr ? 'var(--sidebar-width)' : '0',
          }}
        >
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            className="w-full min-h-full p-8 md:p-12 relative"
          >
            <div className="flex justify-between items-center mb-8 border-b border-gray-100 pb-6 print:hidden">
              <div className="flex items-center gap-6">
                <div className="w-16 h-16 neu-inset rounded-2xl flex items-center justify-center text-blue-600 shadow-lg bg-blue-50">
                  <FileBarChart size={36} />
                </div>
                <div className="flex flex-col gap-1">
                  <h2 className="text-3xl font-black text-gray-800 leading-tight">
                    {`${t('performanceAndDues')}: ${reportMonth}`}
                  </h2>
                  <div className="flex items-center gap-4">
                    <p className="text-[11px] text-gray-400 font-bold uppercase tracking-widest">
                      {t('detailedLogAttendance')}
                    </p>
                    <div className="h-4 w-px bg-gray-200" />
                    <div className="flex items-center gap-2 text-[11px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100">
                      {sortedData.length} {isAr ? 'موظف' : 'Employees'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-1 max-w-sm relative">
                <div className={`absolute ${isAr ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 text-gray-400`}>
                  <Search size={18} />
                </div>
                <input
                  type="text"
                  placeholder={isAr ? 'بحث سريع عن موظف...' : 'Quick employee search...'}
                  className={`w-full ${isAr ? 'pr-10 pl-10' : 'pl-10 pr-10'} py-3 bg-gray-50 border border-gray-100 rounded-2xl text-xs font-bold focus:bg-white focus:border-blue-500 transition-all outline-none shadow-inner`}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button 
                    onClick={() => setSearchTerm('')}
                    className={`absolute ${isAr ? 'left-3' : 'right-3'} top-1/2 -translate-y-1/2 text-gray-300 hover:text-red-500 transition-colors`}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex gap-4 shrink-0">
                <button onClick={handleExportExcel} className="neu-button p-4 rounded-xl text-emerald-600 shadow-md flex items-center gap-2 font-black text-xs hover:scale-105 transition-all">
                  <FileSpreadsheet size={20} /> {t('exportExcel')}
                </button>
                <button onClick={() => setShowReportModal(false)} className="neu-button p-4 rounded-xl text-gray-400 hover:text-red-500">
                  <X size={24} />
                </button>
              </div>
            </div>

            {/* بطاقات الملخص */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-6 mb-10 print:hidden">
               <div className="neu-flat p-6 rounded-[30px] border-b-4 border-blue-500">
                  <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Users size={12} /> {t('totalStaff')}</p>
                  <p className="text-3xl font-black text-gray-700 tabular-nums">{employees.length}</p>
               </div>
               <div className="neu-flat p-6 rounded-[30px] border-b-4 border-orange-500">
                  <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Timer size={12} /> {t('totalBasicSalaries')}</p>
                  <p className="text-2xl font-black text-orange-600 tabular-nums">{monthlyReportData.totalBasicSalaries.toLocaleString()}</p>
               </div>
               <div onClick={() => { setShowReportModal(false); setActiveTab?.('employees'); setEmployeesSubTab?.('overtime'); soundService.playActive(); }} className="neu-flat cursor-pointer p-6 rounded-[30px] border-b-4 border-emerald-500">
                  <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><TrendingUp size={12} /> {t('totalOTCost')}</p>
                  <p className="text-2xl font-black text-emerald-600 tabular-nums">
                    {monthlyReportData.totalOTCost.toLocaleString()}
                  </p>
               </div>
               <div className="neu-flat p-6 rounded-[30px] border-b-4 border-blue-400">
                  <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Wallet size={12} /> {t('allowances')}</p>
                  <p className="text-2xl font-black text-blue-500 tabular-nums">{monthlyReportData.totalAllowancesCost.toLocaleString()}</p>
               </div>
               <div className="neu-flat p-6 rounded-[30px] border-b-4 border-purple-500">
                  <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Briefcase size={12} /> {t('totalDue')}</p>
                  <p className="text-2xl font-black text-purple-600 tabular-nums">{monthlyReportData.totalDueAll.toLocaleString()}</p>
               </div>
            </div>

            {/* الجدول التفصيلي للتقرير */}
            <div ref={containerRef} onScroll={handleScroll} className="neu-inset rounded-[40px] overflow-y-auto bg-white/50 print:shadow-none print:border shadow-inner max-h-[60vh] scrollbar-right">
              <table className="w-full text-right print:text-[8px] border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
                <thead className="table-brand-header">
                  <tr>
                    <th 
                      className="p-4 text-[9px] font-black text-white uppercase tracking-widest cursor-pointer transition-colors group"
                      onClick={() => requestSort('name')}
                    >
                      <div className="flex items-center gap-2">{t('employeeName')} <SortIcon columnKey="name" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-white uppercase tracking-widest text-center cursor-pointer transition-colors group"
                      onClick={() => requestSort('position')}
                    >
                      <div className="flex items-center justify-center gap-2">{t('position')} <SortIcon columnKey="position" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-white uppercase tracking-widest text-center cursor-pointer transition-colors group"
                      onClick={() => requestSort('workDays')}
                    >
                      <div className="flex items-center justify-center gap-2">{t('workDays')} <SortIcon columnKey="workDays" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-emerald-200 uppercase tracking-widest text-center cursor-pointer transition-colors group"
                      onClick={() => requestSort('present')}
                    >
                      <div className="flex items-center justify-center gap-2">{t('pres')} <SortIcon columnKey="present" /></div></th>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-red-500 uppercase tracking-widest text-center cursor-pointer hover:bg-red-100/50 transition-colors group"
                      onClick={() => requestSort('absent')}
                    >
                      <div className="flex items-center justify-center gap-2">{t('abs')} <SortIcon columnKey="absent" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-orange-500 uppercase tracking-widest text-center cursor-pointer hover:bg-orange-100/50 transition-colors group"
                      onClick={() => requestSort('late')}
                    >
                      <div className="flex items-center justify-center gap-2">{t('late')} <SortIcon columnKey="late" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-blue-500 uppercase tracking-widest text-center cursor-pointer hover:bg-blue-100/50 transition-colors group"
                      onClick={() => requestSort('excused')}
                    >
                      <div className="flex items-center justify-center gap-2">{t('exc')} <SortIcon columnKey="excused" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-blue-600 uppercase tracking-widest text-center bg-blue-50/50 cursor-pointer hover:bg-blue-100 transition-colors group"
                      onClick={() => requestSort('overtime')}
                    >
                      <div className="flex items-center justify-center gap-2">{t('ot')} <SortIcon columnKey="overtime" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-gray-600 uppercase tracking-widest text-center cursor-pointer hover:bg-gray-200 transition-colors group"
                      onClick={() => requestSort('salary')}
                    >
                      <div className="flex items-center justify-center gap-2">{isAr ? 'الراتب المستحق' : t('salary')} <SortIcon columnKey="salary" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-gray-600 uppercase tracking-widest text-center cursor-pointer hover:bg-gray-200 transition-colors group"
                      onClick={() => requestSort('overtimeCost')}
                    >
                      <div className="flex items-center justify-center gap-2">{t('totalOTCost')} <SortIcon columnKey="overtimeCost" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-blue-500 uppercase tracking-widest text-center cursor-pointer hover:bg-blue-100/50 transition-colors group"
                      onClick={() => requestSort('allowancesCost')}
                    >
                      <div className="flex items-center justify-center gap-2">{t('allowances')} <SortIcon columnKey="allowancesCost" /></div>
                    </th>
                    <th 
                      className="p-4 text-[9px] font-black text-purple-600 uppercase tracking-widest text-center bg-purple-50/30 cursor-pointer hover:bg-purple-100 transition-colors group"
                      onClick={() => requestSort('totalDue')}
                    >
                      <div className="flex items-center justify-center gap-2">{isAr ? 'اجمالي المستحق' : t('due')} <SortIcon columnKey="totalDue" /></div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paddingTop > 0 && <tr><td colSpan={12} style={{ height: paddingTop }} /></tr>}
                  {virtualReport.map((row, idx) => {
                    const globalIndex = startIndex + idx;
                    return (
                      <ReportRow 
                        key={row.id} 
                        row={row} 
                        onEmployeeClick={onEmployeeClick} 
                        t={t} 
                        selected={selectedIndexState === globalIndex}
                        onRowClick={(i) => setSelectedIndexState(i)}
                        index={globalIndex}
                      />
                    );
                  })}
                  {paddingBottom > 0 && <tr><td colSpan={12} style={{ height: paddingBottom }} /></tr>}
                </tbody>
              </table>
            </div>
            
            <div className="mt-10 pt-10 border-t border-gray-100 flex justify-end gap-4 print:hidden">
               <button onClick={() => setShowReportModal(false)} className="px-12 py-4 neu-button rounded-2xl text-gray-500 font-black active:scale-95 transition-all">{t('close')}</button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default MonthlyReportModal;
