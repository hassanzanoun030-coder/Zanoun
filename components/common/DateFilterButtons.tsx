import React, { useRef, useState, useMemo, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

interface DateFilterButtonsProps {
  onDateChange: (range: { from: string; to: string }) => void;
  currentRange?: { from: string; to: string };
  isAr?: boolean;
  followUpMode?: boolean;
}

const pad = (n: number) => n.toString().padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const DateFilterButtons: React.FC<DateFilterButtonsProps> = ({
  onDateChange,
  currentRange,
  isAr = false,
  followUpMode = false
}) => {
  const now = new Date();
  const initialRangeRef = useRef({
    from: currentRange?.from || '',
    to: currentRange?.to || '',
  });
  const isModified = (currentRange?.from || '') !== initialRangeRef.current.from
    || (currentRange?.to || '') !== initialRangeRef.current.to;
  const [activeFilter, setActiveFilter] = useState<'all' | 'today' | 'month' | 'year' | 'custom' | null>(null);
  const [openDropdown, setOpenDropdown] = useState<'all' | 'today' | 'month' | 'year' | 'custom' | null>(null);
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  
  const [customFrom, setCustomFrom] = useState(currentRange?.from || '');
  const [customTo, setCustomTo] = useState(currentRange?.to || '');
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedDay, setSelectedDay] = useState(now.getDate());
  const [displayMonth, setDisplayMonth] = useState(now.getMonth());
  const [displayYear, setDisplayYear] = useState(now.getFullYear());

  const containerRef = useRef<HTMLDivElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelTop, setPanelTop] = useState<number>(0);
  const [panelLeft, setPanelLeft] = useState<number>(0);
  const [panelWidth, setPanelWidth] = useState<number>(320);
  const [mounted, setMounted] = useState<boolean>(typeof window !== 'undefined');

  const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const years = useMemo(() => {
    const startYear = now.getFullYear() - 5;
    return Array.from({ length: 50 }, (_, i) => startYear + i);
  }, [now]);

  const currentMonthDays = new Date(displayYear, displayMonth + 1, 0).getDate();

  useEffect(() => {
    const from = currentRange?.from || '';
    const to = currentRange?.to || '';
    setCustomFrom(from);
    setCustomTo(to);
    if (!from && !to) {
      setActiveFilter('all');
      return;
    }
    if (from && to && from === to) {
      setActiveFilter('today');
      return;
    }
    const fromParts = from.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const toParts = to.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (fromParts && toParts && fromParts[1] === toParts[1] && fromParts[2] === toParts[2] && fromParts[3] === '01') {
      setActiveFilter('month');
      setSelectedYear(Number(fromParts[1]));
      setSelectedMonth(Number(fromParts[2]) - 1);
      setDisplayYear(Number(fromParts[1]));
      setDisplayMonth(Number(fromParts[2]) - 1);
      return;
    }
    if (from && to && from.endsWith('-01-01') && to.endsWith('-12-31')) {
      setActiveFilter('year');
      setSelectedYear(Number(from.slice(0, 4)));
      setDisplayYear(Number(from.slice(0, 4)));
      return;
    }
    if (from && to) {
      setActiveFilter('custom');
      const customDate = from.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (customDate) {
        setSelectedYear(Number(customDate[1]));
        setSelectedMonth(Number(customDate[2]) - 1);
        setSelectedDay(Number(customDate[3]));
        setDisplayYear(Number(customDate[1]));
        setDisplayMonth(Number(customDate[2]) - 1);
      }
    }
  }, [currentRange?.from, currentRange?.to]);

  useLayoutEffect(() => {
    if (!openDropdown && !isFilterMenuOpen) return;
    const button = filterButtonRef.current;
    if (!button) return;

    const buttonRect = button.getBoundingClientRect();
    const width = isFilterMenuOpen ? 224 : Math.min(Math.max(buttonRect.width + 24, 300), 420);
    const maxWidth = Math.max(280, window.innerWidth - 24);
    const safeWidth = Math.min(width, maxWidth);
    const preferredLeft = isAr ? buttonRect.right - safeWidth : buttonRect.left;
    const maxLeft = Math.max(12, window.innerWidth - safeWidth - 12);
    const left = Math.min(Math.max(preferredLeft, 12), maxLeft);
    const spaceBelow = window.innerHeight - buttonRect.bottom - 12;
    const panelHeight = isFilterMenuOpen
      ? 240
      : openDropdown === 'custom' ? 320 : openDropdown === 'today' ? 300 : 260;
    const preferredTop = spaceBelow < panelHeight && buttonRect.top > panelHeight
      ? buttonRect.top - panelHeight - 8
      : buttonRect.bottom + 10;
    const finalTop = Math.min(Math.max(preferredTop, 12), Math.max(12, window.innerHeight - panelHeight - 12));

    setPanelLeft(Math.max(12, left));
    setPanelTop(finalTop);
    setPanelWidth(safeWidth);
  }, [openDropdown, isFilterMenuOpen, displayMonth, displayYear, isAr]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!openDropdown && !isFilterMenuOpen) return;
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        !containerRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setOpenDropdown(null);
        setIsFilterMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [openDropdown, isFilterMenuOpen]);

  const handleShowAll = () => {
    setActiveFilter('all');
    onDateChange({ from: '', to: '' });
    setOpenDropdown(null);
    setIsFilterMenuOpen(false);
  };

  const handleOpenDropdown = (filter: 'today' | 'month' | 'year' | 'custom') => {
    setIsFilterMenuOpen(false);
    if (filter === 'today') {
      setDisplayMonth(selectedMonth);
      setDisplayYear(selectedYear);
    }
    if (filter === 'month') {
      setDisplayMonth(selectedMonth);
      setDisplayYear(selectedYear);
      setDisplayYear(selectedYear);
    }
    if (filter === 'year') {
      setDisplayYear(selectedYear);
    }
    setOpenDropdown(prev => prev === filter ? null : filter);
  };

  const handleSelectToday = (date: string, day: number) => {
    setSelectedDay(day);
    const selectedDate = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (selectedDate) {
      setSelectedYear(Number(selectedDate[1]));
      setSelectedMonth(Number(selectedDate[2]) - 1);
      setDisplayYear(Number(selectedDate[1]));
      setDisplayMonth(Number(selectedDate[2]) - 1);
    }
    setActiveFilter('today');
    onDateChange({ from: date, to: date });
    setOpenDropdown(null);
  };

  const handleSelectMonth = (month: number) => {
    setSelectedMonth(month);
    const first = new Date(selectedYear, month, 1);
    const last = new Date(selectedYear, month + 1, 0);
    setActiveFilter('month');
    onDateChange({ from: toDateStr(first), to: toDateStr(last) });
    setOpenDropdown(null);
  };

  const handleSelectYear = (year: number) => {
    setSelectedYear(year);
    setDisplayYear(year);
    setActiveFilter('year');
    onDateChange({ from: `${year}-01-01`, to: `${year}-12-31` });
    setOpenDropdown(null);
  };

  const handleApplyCustom = () => {
    if (customFrom && customTo) {
      setActiveFilter('custom');
      onDateChange({ from: customFrom, to: customTo });
      setOpenDropdown(null);
    }
  };

  const filterOptions = [
    { value: 'all', label: isAr ? 'الكل' : 'All' },
    { value: 'today', label: isAr ? 'اليوم' : 'Day' },
    { value: 'month', label: isAr ? 'الشهر' : 'Month' },
    { value: 'year', label: isAr ? 'السنة' : 'Year' },
    { value: 'custom', label: isAr ? 'مخصص' : 'Custom range' },
  ] as const;
  const activeFilterValue = activeFilter ?? 'all';
  const activeFilterLabel =
    activeFilterValue === 'month' ? `${monthNames[selectedMonth]} ${selectedYear}` :
    activeFilterValue === 'year' ? String(selectedYear) :
    activeFilterValue === 'custom' && customFrom && customTo ? `${customFrom} - ${customTo}` :
    filterOptions.find(option => option.value === activeFilterValue)?.label ?? filterOptions[0].label;

  const selectFilter = (filter: typeof filterOptions[number]['value']) => {
    if (filter === 'all') {
      handleShowAll();
      return;
    }
    handleOpenDropdown(filter);
  };

  return (
    <div
      ref={containerRef}
      className="relative z-[10006]"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setIsFilterMenuOpen(false);
          setOpenDropdown(null);
        }
      }}
    >
      <button
        ref={filterButtonRef}
        type="button"
        onClick={() => {
          setOpenDropdown(null);
          setIsFilterMenuOpen(open => !open);
        }}
        aria-controls="date-filter-options"
        aria-expanded={isFilterMenuOpen}
        title={activeFilterLabel}
        data-filter-modified={isModified ? 'true' : 'false'}
        className="fc-filter-rectangle flex items-center gap-2 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--zanoun-primary)]"
      >
        <CalendarRange size={15} className="shrink-0" />
        <span className="max-w-56 flex-1 truncate text-start">{activeFilterLabel}</span>
        <ChevronDown size={14} className={`shrink-0 transition-transform ${isFilterMenuOpen ? 'rotate-180' : ''}`} />
      </button>

      {mounted && isFilterMenuOpen && createPortal(
        <div
          ref={panelRef}
          id="date-filter-options"
          role="group"
          aria-label={isAr ? 'فلاتر التاريخ' : 'Date filters'}
          className="fixed z-[2147483647] w-56 rounded-xl border border-[var(--zanoun-border)] bg-white p-2 text-[var(--zanoun-text)] shadow-xl"
          style={{ top: panelTop, left: panelLeft, width: panelWidth, maxHeight: 'calc(100vh - 24px)', overflowY: 'auto' }}
        >
          {filterOptions.map(option => (
            <button
              key={option.value}
              type="button"
              aria-current={activeFilterValue === option.value ? 'true' : undefined}
              onClick={() => selectFilter(option.value)}
              className={`flex w-full items-center rounded-lg px-3 py-2 text-start text-xs font-bold transition-colors ${
                activeFilterValue === option.value
                  ? 'bg-[var(--zanoun-primary)] text-white'
                  : 'text-[var(--zanoun-text)] hover:bg-[var(--zanoun-primary-soft)] hover:text-[var(--zanoun-primary)]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>,
        document.body
      )}

      {mounted && openDropdown && createPortal(
          <div
            ref={panelRef}
            className={`pointer-events-auto fixed z-[2147483647] overflow-hidden rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-[0_28px_60px_-24px_rgba(15,23,42,0.45)] ${followUpMode ? 'ring-1 ring-slate-100/80' : ''}`}
            style={{ top: panelTop, left: panelLeft, minWidth: panelWidth, maxWidth: 'min(90vw, 420px)' }}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <span className="text-[11px] font-black uppercase tracking-[0.24em] text-slate-500">
                  {openDropdown === 'today' ? (isAr ? 'اختر اليوم' : 'Select Today') :
                   openDropdown === 'month' ? (isAr ? 'اختر الشهر' : 'Select Month') :
                   openDropdown === 'year' ? (isAr ? 'اختر السنة' : 'Select Year') :
                   (isAr ? 'اختر نطاق مخصص' : 'Select Custom Range')}
                </span>
                <button
                  type="button"
                  onClick={() => setOpenDropdown(null)}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600 transition hover:bg-slate-200"
                >
                  {isAr ? 'إغلاق' : 'Close'}
                </button>
              </div>

              {openDropdown === 'today' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/80 px-2 py-2">
                    <button onClick={() => {
                      setDisplayMonth(month => {
                        if (month === 0) {
                          setDisplayYear(year => year - 1);
                          return 11;
                        }
                        return month - 1;
                      });
                    }} className="rounded-full bg-white p-2 text-slate-600 shadow-sm transition hover:bg-slate-100">
                      <ChevronLeft size={14} />
                    </button>
                    <span className="text-sm font-black text-slate-700">{monthNames[displayMonth]} {displayYear}</span>
                    <button onClick={() => {
                      setDisplayMonth(month => {
                        if (month === 11) {
                          setDisplayYear(year => year + 1);
                          return 0;
                        }
                        return month + 1;
                      });
                    }} className="rounded-full bg-white p-2 text-slate-600 shadow-sm transition hover:bg-slate-100">
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-2">
                    {Array.from({ length: currentMonthDays }, (_, i) => i + 1).map(day => (
                      <button
                        key={day}
                        onClick={() => handleSelectToday(`${displayYear}-${pad(displayMonth + 1)}-${pad(day)}`, day)}
                        className={`h-9 rounded-2xl text-[11px] font-bold transition-all ${
                          selectedDay === day && displayMonth === selectedMonth && displayYear === selectedYear
                            ? 'bg-blue-600 text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-blue-600 hover:text-white'
                        }`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {openDropdown === 'month' && (
                <div className="grid grid-cols-3 gap-2">
                  {monthNames.map((month, idx) => (
                    <button
                      key={month}
                      onClick={() => handleSelectMonth(idx)}
                      className={`h-10 rounded-2xl text-[11px] font-black transition-all ${
                        selectedMonth === idx ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-blue-100'
                      }`}
                    >
                      {month}
                    </button>
                  ))}
                </div>
              )}

              {openDropdown === 'year' && (
                <div className="grid grid-cols-5 gap-2 max-h-72 overflow-y-auto pr-1">
                  {years.map(year => (
                    <button
                      key={year}
                      onClick={() => handleSelectYear(year)}
                      className={`h-9 rounded-2xl text-[11px] font-black transition-all ${
                        selectedYear === year ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-blue-100'
                      }`}
                    >
                      {year}
                    </button>
                  ))}
                </div>
              )}

              {openDropdown === 'custom' && (
                <div className="space-y-3">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">{isAr ? 'من' : 'From'}</label>
                    <input
                      type="date"
                      value={customFrom}
                      onChange={e => setCustomFrom(e.target.value)}
                      className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs outline-none transition focus:border-blue-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">{isAr ? 'إلى' : 'To'}</label>
                    <input
                      type="date"
                      value={customTo}
                      onChange={e => setCustomTo(e.target.value)}
                      className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs outline-none transition focus:border-blue-600 focus:bg-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleApplyCustom}
                      className="flex-1 rounded-2xl bg-blue-600 px-4 py-2 text-[11px] font-black text-white transition hover:bg-blue-700"
                    >
                      {isAr ? 'تطبيق' : 'Apply'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(null)}
                      className="flex-1 rounded-2xl bg-slate-100 px-4 py-2 text-[11px] font-black text-slate-700 transition hover:bg-slate-200"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}
          </div>,
        document.body
      )}
    </div>
  );
};
