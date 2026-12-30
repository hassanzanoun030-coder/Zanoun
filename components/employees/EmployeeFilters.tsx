import ExpandableSearch from '../common/ExpandableSearch';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Users, Briefcase, StretchHorizontal, Calendar, Image as ImageIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { Employee, Section } from '../../types';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

const MonthPicker: React.FC<{ value: string; onChange: (month: string) => void; isAr: boolean; compact?: boolean }> = ({
  value,
  onChange,
  isAr,
  compact = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [displayYear, setDisplayYear] = useState(() => Number(value.slice(0, 4)) || new Date().getFullYear());
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const monthDate = new Date(`${value}-01T00:00:00`);
  const locale = isAr ? 'ar-EG' : 'en-US';
  const monthLabel = Number.isNaN(monthDate.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { month: compact ? 'short' : 'long', year: 'numeric' }).format(monthDate);
  const monthNames = Array.from({ length: 12 }, (_, month) =>
    new Intl.DateTimeFormat(locale, { month: 'short' }).format(new Date(2024, month, 1))
  );

  useEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 264;
      const height = 290;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      const top = rect.bottom + height + 8 > window.innerHeight && rect.top > height + 8
        ? rect.top - height - 8
        : rect.bottom + 8;
      setPosition({ top, left });
    };
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!buttonRef.current?.contains(target) && !popoverRef.current?.contains(target)) setIsOpen(false);
    };

    updatePosition();
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  const selectMonth = (month: number) => {
    onChange(`${displayYear}-${String(month + 1).padStart(2, '0')}`);
    setIsOpen(false);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => {
          setDisplayYear(Number(value.slice(0, 4)) || new Date().getFullYear());
          setIsOpen(open => !open);
        }}
        className={`flex items-center justify-between gap-2 neu-inset rounded-xl outline-none font-bold text-gray-700 border border-white/50 hover:border-blue-300 focus:border-blue-400 transition-colors ${compact ? 'h-8 px-2 text-[10px] min-w-[112px]' : 'h-11 px-3 text-xs min-w-[180px]'}`}
      >
        <span className="truncate">{monthLabel}</span>
        <Calendar size={compact ? 13 : 16} className="shrink-0 text-blue-500" />
      </button>
      {isOpen && createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={isAr ? 'اختيار الشهر' : 'Choose month'}
          dir={isAr ? 'rtl' : 'ltr'}
          style={{ position: 'fixed', top: position.top, left: position.left, width: 264, zIndex: 10050 }}
          className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_12px_36px_rgba(15,23,42,0.2)]"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setDisplayYear(year => year - 1)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"
              aria-label={isAr ? 'السنة السابقة' : 'Previous year'}
            >
              {isAr ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
            <span className="text-sm font-black text-slate-800 tabular-nums">{displayYear}</span>
            <button
              type="button"
              onClick={() => setDisplayYear(year => year + 1)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"
              aria-label={isAr ? 'السنة التالية' : 'Next year'}
            >
              {isAr ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {monthNames.map((name, month) => {
              const isSelected = Number(value.slice(0, 4)) === displayYear && Number(value.slice(5, 7)) === month + 1;
              return (
                <button
                  key={month}
                  type="button"
                  onClick={() => selectMonth(month)}
                  aria-pressed={isSelected}
                  className={`h-9 rounded-lg px-2 text-xs font-bold transition-colors ${isSelected ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'}`}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              const today = new Date();
              setDisplayYear(today.getFullYear());
              onChange(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`);
              setIsOpen(false);
            }}
            className="mt-3 w-full rounded-lg border-t border-slate-100 pt-2 text-xs font-bold text-blue-600 hover:text-blue-800"
          >
            {isAr ? 'هذا الشهر' : 'This month'}
          </button>
        </div>,
        document.body
      )}
    </>
  );
};

interface EmployeeFiltersProps {
  isAr: boolean;
  searchTerm: string;
  setSearchTerm: (s: string) => void;
  nameFilter: string;
  setNameFilter: (s: string) => void;
  sectionFilter: string;
  setSectionFilter: (s: string) => void;
  employees: Employee[];
  sections: Section[];
  activeSubTab: 'list' | 'attendance' | 'archive' | 'report' | 'add' | 'detailed' | 'settings' | 'detailedReport';
  viewMode: 'standard' | 'compact' | 'list' | 'table' | 'icon';
  setViewMode: (m: 'standard' | 'compact' | 'list' | 'table' | 'icon') => void;
  attendanceDate: string;
  setAttendanceDate: (d: string) => void;
  reportMonth: string;
  setReportMonth: (m: string) => void;
  reportViewMode?: 'table' | 'sheet';
  setReportViewMode?: (m: 'table' | 'sheet') => void;
  compact?: boolean;
}

const EmployeeFilters: React.FC<EmployeeFiltersProps> = ({
  isAr, searchTerm, setSearchTerm, nameFilter, setNameFilter, sectionFilter, setSectionFilter,
  employees, sections, activeSubTab, viewMode, setViewMode, attendanceDate, setAttendanceDate, 
  reportMonth, setReportMonth,
  reportViewMode, setReportViewMode,
  compact = false
}) => {
  const { t } = useTranslation();
  const now = new Date();
  const todayDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const employeeViewModes = [
    { id: 'table', icon: StretchHorizontal, label: isAr ? 'عرض الجدول' : 'Table view' },
    { id: 'icon', icon: ImageIcon, label: isAr ? 'عرض البطاقات' : 'Card view' }
  ] as const;

  const handleAttendanceDateChange = (value: string) => {
    if (value > todayDate) {
      toast.error(isAr ? 'لا يمكن تسجيل الحضور ليوم لم يأتِ بعد' : 'Attendance cannot be recorded for a future date');
      return;
    }
    setAttendanceDate(value);
  };

  if (compact) {
    return (
      <div className="flex items-center gap-3 h-full w-full">
        <ExpandableSearch value={searchTerm} onChange={setSearchTerm} placeholder={t('searchPlaceholder')} />
        
        {activeSubTab !== 'report' && (
          <div className="flex items-center gap-2 neu-inset px-3 rounded-xl bg-white/20 filter-item-height shrink-0">
            <div className="filter-icon-custom"><Users size={12} className="text-blue-500" /></div>
            <select 
              className="bg-transparent border-none outline-none font-black text-[10px] text-gray-600 cursor-pointer max-w-[100px] h-full"
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
            >
              <option value="all">{t('allEmployees')}</option>
              {employees.map(e => <option key={e.id} value={e.name}>{e.name}</option>)}
            </select>
          </div>
        )}

        <div className="flex items-center gap-2 neu-inset px-3 rounded-xl bg-white/20 filter-item-height shrink-0">
          <div className="filter-icon-custom"><Briefcase size={12} className="text-blue-500" /></div>
          <select 
            className="bg-transparent border-none outline-none font-black text-[10px] text-gray-600 cursor-pointer max-w-[100px] h-full"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
          >
            <option value="all">{t('allDepartments')}</option>
            {sections.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
          </select>
        </div>

        {(activeSubTab === 'list' || activeSubTab === 'archive') && (
          <div className="flex gap-1 bg-white/20 p-1 rounded-xl neu-inset filter-item-height shrink-0">
            {employeeViewModes.map(mode => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`p-1.5 rounded-lg transition-all flex items-center justify-center filter-icon-custom ${viewMode === mode.id ? 'neu-button text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
                title={mode.label}
                aria-label={mode.label}
                aria-pressed={viewMode === mode.id}
              >
                <mode.icon size={12} />
              </button>
            ))}
          </div>
        )}

        {activeSubTab === 'attendance' && (
          <div className="flex items-center gap-2 h-full shrink-0">
            <div className="filter-icon-custom"><Calendar className="text-blue-500" size={14} /></div>
            <input 
              type="date" 
              max={todayDate}
              className="px-1 neu-inset rounded-lg outline-none font-black text-gray-700 tabular-nums border-none text-[10px] filter-item-height w-28"
              value={attendanceDate}
              onChange={e => handleAttendanceDateChange(e.target.value)}
            />
          </div>
        )}

        {activeSubTab === 'report' && (
          <div className="flex items-center gap-2 h-full shrink-0">
            <MonthPicker value={reportMonth} onChange={setReportMonth} isAr={isAr} compact />
            {setReportViewMode && (
              <div className="flex gap-1 bg-white/20 p-1 rounded-xl neu-inset filter-item-height shrink-0">
                {[
                  { id: 'table', label: isAr ? 'جدول' : 'Table' },
                  { id: 'sheet', label: isAr ? 'شيت' : 'Sheet' }
                ].map(mode => (
                  <button
                    key={mode.id}
                    onClick={() => setReportViewMode(mode.id as 'table' | 'sheet')}
                    className={`px-2.5 rounded-lg text-[10px] font-black transition-all ${reportViewMode === mode.id ? 'neu-button text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

      </div>
    );
  }

  return (
    <div className="flex flex-row justify-between items-center gap-6 print:hidden bg-white/40 p-6 rounded-[35px] border border-white/60 shadow-sm mb-8">
      <div className="flex items-center gap-4 flex-1">
        <ExpandableSearch value={searchTerm} onChange={setSearchTerm} placeholder={t('searchPlaceholder')} />
        
        {activeSubTab !== 'report' && (
          <div className="flex items-center gap-2 neu-inset px-4 py-2 rounded-2xl bg-white/20">
            <Users size={16} className="text-blue-500" />
            <select 
              className="bg-transparent border-none outline-none font-black text-xs text-gray-600 cursor-pointer max-w-[120px]"
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
            >
              <option value="all">{t('allEmployees')}</option>
              {employees.map(e => <option key={e.id} value={e.name}>{e.name}</option>)}
            </select>
          </div>
        )}

        <div className="flex items-center gap-2 neu-inset px-4 py-2 rounded-2xl bg-white/20">
          <Briefcase size={16} className="text-blue-500" />
          <select 
            className="bg-transparent border-none outline-none font-black text-xs text-gray-600 cursor-pointer"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
          >
            <option value="all">{t('allDepartments')}</option>
            {sections.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
          </select>
        </div>

        {(activeSubTab === 'list' || activeSubTab === 'archive') && (
          <div className="flex gap-1 bg-white/20 p-1 rounded-xl neu-inset">
            {employeeViewModes.map(mode => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`p-2 rounded-lg transition-all ${viewMode === mode.id ? 'neu-button text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
                title={mode.label}
                aria-label={mode.label}
                aria-pressed={viewMode === mode.id}
              >
                <mode.icon size={18} />
              </button>
            ))}
          </div>
        )}
      </div>

      {activeSubTab === 'attendance' && (
        <div className="flex items-center gap-4">
          <Calendar className="text-blue-500" size={20} />
          <input 
            type="date" 
            max={todayDate}
            className="p-3 neu-inset rounded-xl outline-none font-black text-gray-700 tabular-nums border-none text-sm"
            value={attendanceDate}
            onChange={e => handleAttendanceDateChange(e.target.value)}
          />
        </div>
      )}

      {activeSubTab === 'report' && (
        <div className="flex items-center gap-4">
          <MonthPicker value={reportMonth} onChange={setReportMonth} isAr={isAr} />
          {setReportViewMode && (
            <div className="flex gap-2 bg-white/20 p-1 rounded-2xl neu-inset">
              {[
                { id: 'table', label: isAr ? 'جدول' : 'Table' },
                { id: 'sheet', label: isAr ? 'شيت' : 'Sheet' }
              ].map(mode => (
                <button
                  key={mode.id}
                  onClick={() => setReportViewMode(mode.id as 'table' | 'sheet')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${reportViewMode === mode.id ? 'neu-button text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  );
};

export default React.memo(EmployeeFilters);
