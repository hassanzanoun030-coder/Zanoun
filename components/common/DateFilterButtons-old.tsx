import React, { useLayoutEffect, useMemo, useRef, useState, CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface DateFilterButtonsProps {
  onDateChange: (range: { from: string; to: string }) => void;
  currentRange?: { from: string; to: string };
  isAr?: boolean;
  followUpMode?: boolean;
}

interface DropdownPosition {
  top: number;
  left?: number;
  right?: number;
}

const pad = (n: number) => n.toString().padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const getDropdownPosition = (button: HTMLButtonElement | null): DropdownPosition => {
  if (!button) return { top: 0, left: 0 };
  const rect = button.getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = window.innerHeight;
  const dropdownHeight = 360;
  const dropdownWidth = 340;
  const spaceBelow = viewportHeight - rect.bottom;
  
  // Position above if not enough space below
  const top = spaceBelow < dropdownHeight && rect.top > dropdownHeight
    ? rect.top - dropdownHeight - 8
    : rect.bottom + 8;
  
  // Center horizontally with viewport padding
  const left = Math.min(Math.max(rect.left, 12), Math.max(viewportWidth - dropdownWidth - 12, 12));
  
  return { top: Math.max(0, top), left };
};

export const DateFilterButtons: React.FC<DateFilterButtonsProps> = ({
  onDateChange,
  currentRange,
  isAr = false,
  followUpMode = false
}) => {
  const now = new Date();
  const today = toDateStr(now);
  const [activeFilter, setActiveFilter] = useState<'all' | 'today' | 'month' | 'year' | 'custom' | null>(null);
  const [openFilter, setOpenFilter] = useState<'all' | 'today' | 'month' | 'year' | 'custom' | null>(null);
  const [customFrom, setCustomFrom] = useState(currentRange?.from || '');
  const [customTo, setCustomTo] = useState(currentRange?.to || '');
  const [selectedTodayDate, setSelectedTodayDate] = useState(currentRange?.from || today);
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [displayedMonth, setDisplayedMonth] = useState(now.getMonth());
  const [displayedYear, setDisplayedYear] = useState(now.getFullYear());

  const allButtonRef = useRef<HTMLButtonElement>(null);
  const todayButtonRef = useRef<HTMLButtonElement>(null);
  const monthButtonRef = useRef<HTMLButtonElement>(null);
  const yearButtonRef = useRef<HTMLButtonElement>(null);
  const customButtonRef = useRef<HTMLButtonElement>(null);
  const buttonRefs = {
    all: allButtonRef,
    today: todayButtonRef,
    month: monthButtonRef,
    year: yearButtonRef,
    custom: customButtonRef
  } as const;
  const [dropdownPositions, setDropdownPositions] = useState<Record<string, DropdownPosition>>({
    all: { top: 0, left: 0 },
    today: { top: 0, left: 0 },
    month: { top: 0, left: 0 },
    year: { top: 0, left: 0 },
    custom: { top: 0, left: 0 }
  });
  const [positionsCalculated, setPositionsCalculated] = useState(false);

  const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const years = useMemo(() => {
    const startYear = now.getFullYear() - 5;
    return Array.from({ length: 2050 - startYear + 1 }, (_, i) => startYear + i);
  }, [now]);

  const currentMonthDays = new Date(displayedYear, displayedMonth + 1, 0).getDate();
  const selectedTodayDay = selectedTodayDate ? new Date(selectedTodayDate).getDate() : null;

  const filters = [
    { id: 'all', labelAr: 'الكل', labelEn: 'All', icon: Calendar },
    { id: 'today', labelAr: 'اليوم', labelEn: 'Today', icon: Calendar },
    { id: 'month', labelAr: 'الشهر', labelEn: 'Month', icon: Calendar },
    { id: 'year', labelAr: 'السنة', labelEn: 'Year', icon: Calendar }
  ];

  const calculateDropdownPositions = () => {
    const positions: Record<string, DropdownPosition> = {
      all: getDropdownPosition(allButtonRef.current),
      today: getDropdownPosition(todayButtonRef.current),
      month: getDropdownPosition(monthButtonRef.current),
      year: getDropdownPosition(yearButtonRef.current),
      custom: getDropdownPosition(customButtonRef.current)
    };

    setDropdownPositions(positions);
    setPositionsCalculated(true);
    return positions;
  };

  const handleFilterClick = (filterId: string) => {
    if (openFilter === filterId) {
      setOpenFilter(null);
      return;
    }

    if (filterId === 'all') {
      setActiveFilter('all');
      onDateChange({ from: '', to: '' });
      setOpenFilter(null);
      return;
    }

    // For other filters, just set openFilter first
    // The useLayoutEffect will calculate positions when it opens
    setOpenFilter(filterId as any);
    
    if (filterId === 'today') {
      const fromDate = currentRange?.from ? new Date(currentRange.from) : now;
      if (!Number.isNaN(fromDate.getTime())) {
        setSelectedTodayDate(toDateStr(fromDate));
        setDisplayedMonth(fromDate.getMonth());
        setDisplayedYear(fromDate.getFullYear());
      } else {
        setSelectedTodayDate(today);
        setDisplayedMonth(now.getMonth());
        setDisplayedYear(now.getFullYear());
      }
      return;
    }

    if (filterId === 'month') {
      if (currentRange?.from) {
        const fromDate = new Date(currentRange.from);
        if (!Number.isNaN(fromDate.getTime())) {
          setSelectedMonth(fromDate.getMonth());
        } else {
          setSelectedMonth(now.getMonth());
        }
      } else {
        setSelectedMonth(now.getMonth());
      }
      return;
    }

    if (filterId === 'year') {
      if (currentRange?.from) {
        const fromDate = new Date(currentRange.from);
        if (!Number.isNaN(fromDate.getTime())) {
          setSelectedYear(fromDate.getFullYear());
        } else {
          setSelectedYear(now.getFullYear());
        }
      } else {
        setSelectedYear(now.getFullYear());
      }
      return;
    }

    if (filterId === 'custom') {
      setCustomFrom(currentRange?.from || '');
      setCustomTo(currentRange?.to || '');
      return;
    }
  };

  const changeDisplayedMonth = (delta: number) => {
    setDisplayedMonth((prev) => {
      const next = prev + delta;
      if (next < 0) {
        setDisplayedYear((year) => year - 1);
        return 11;
      }
      if (next > 11) {
        setDisplayedYear((year) => year + 1);
        return 0;
      }
      return next;
    });
  };

  const changeDisplayedYear = (delta: number) => {
    setDisplayedYear((prev) => prev + delta);
  };

  const handleTodayDateSelect = (date: string) => {
    if (date) {
      setSelectedTodayDate(date);
      setSelectedMonth(new Date(date).getMonth());
      setSelectedYear(new Date(date).getFullYear());
      setActiveFilter('today');
      onDateChange({ from: date, to: date });
      setOpenFilter(null);
    }
  };

  const handleSelectMonth = (month: number) => {
    setSelectedMonth(month);
    const first = new Date(now.getFullYear(), month, 1);
    const last = new Date(now.getFullYear(), month + 1, 0);
    setActiveFilter('month');
    onDateChange({ from: toDateStr(first), to: toDateStr(last) });
    setOpenFilter(null);
  };

  const handleSelectYear = (year: number) => {
    setSelectedYear(year);
    setActiveFilter('year');
    onDateChange({ from: `${year}-01-01`, to: `${year}-12-31` });
    setOpenFilter(null);
  };

  useLayoutEffect(() => {
    if (!openFilter) {
      setPositionsCalculated(false);
      return;
    }

    // Use requestAnimationFrame to ensure DOM is updated before calculating position
    const frameId = requestAnimationFrame(() => {
      calculateDropdownPositions();
    });

    window.addEventListener('scroll', calculateDropdownPositions);
    window.addEventListener('resize', calculateDropdownPositions);
    
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', calculateDropdownPositions);
      window.removeEventListener('resize', calculateDropdownPositions);
    };
  }, [openFilter]);

  const handleCustomApply = () => {
    if (customFrom && customTo) {
      setActiveFilter('custom');
      onDateChange({ from: customFrom, to: customTo });
      setOpenFilter(null);
    }
  };

  return (
    <div className="flex items-center gap-2 flex-wrap bg-slate-100/70 rounded-[28px] p-2 shadow-sm">
      {filters.map(filter => {
        const Icon = filter.icon;
        const isActive = activeFilter === filter.id;
        const isOpen = openFilter === filter.id;

        return (
          <div key={filter.id} className="relative">
            <button
              type="button"
              ref={filter.id === 'all' ? allButtonRef : filter.id === 'today' ? todayButtonRef : filter.id === 'month' ? monthButtonRef : filter.id === 'year' ? yearButtonRef : customButtonRef}
              onClick={() => handleFilterClick(filter.id)}
              className={`relative overflow-hidden flex items-center gap-2 px-4 py-2.5 rounded-[28px] border transition-all duration-200 ${
                isActive
                  ? 'border-blue-200 bg-blue-600 text-white shadow-[0_15px_40px_-20px_rgba(112,38,56,0.75)]'
                  : 'bg-white/90 border-slate-200 text-slate-700 hover:border-blue-200 hover:bg-slate-100'
              }`}
              title={isAr ? filter.labelAr : filter.labelEn}
              aria-pressed={isActive}
            >
              {isActive && (
                <motion.span
                  layoutId="date-filter-pill"
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-blue-600 shadow-sm"
                />
              )}

              <span className="relative z-10 flex items-center gap-1.5">
                <Icon size={14} />
                <span className="text-xs font-bold whitespace-nowrap">
                  {isAr ? filter.labelAr : filter.labelEn}
                </span>
              </span>
              <ChevronDown size={12} className={`relative z-10 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {isOpen && filter.id === 'all' && createPortal(
                <>
                  <div className="fixed inset-0 z-[9998] bg-transparent" onClick={() => setOpenFilter(null)} />
                  <motion.div
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    style={{ top: `${dropdownPositions.all.top}px`, left: `${dropdownPositions.all.left}px`, minWidth: `${allButtonRef.current?.offsetWidth}px`, maxWidth: 'min(90vw, 360px)' }}
                    className="fixed z-[9999] bg-white/95 border border-slate-200 shadow-[0_30px_90px_-30px_rgba(15,23,42,0.35)] rounded-[32px] p-4 pointer-events-auto"
                  >
                    <div className="space-y-3">
                      <p className="text-xs text-gray-600">
                        {isAr ? 'حدد خيار عرض الكل أو أعد ضبط التواريخ.' : 'Select the All option or reset the date range.'}
                      </p>
                      <button
                        onClick={() => {
                          setActiveFilter('all');
                          onDateChange({ from: '', to: '' });
                          setOpenFilter(null);
                        }}
                        className="w-full px-3 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition-colors"
                      >
                        {isAr ? 'عرض الكل' : 'Show All'}
                      </button>
                    </div>
                  </motion.div>
                </>,
                document.body
              )}

              {isOpen && filter.id === 'today' && createPortal(
                <>
                  <div className="fixed inset-0 z-[9998] bg-transparent" onClick={() => setOpenFilter(null)} />
                  <motion.div
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    style={{ top: `${dropdownPositions.today.top}px`, left: `${dropdownPositions.today.left}px`, minWidth: `${todayButtonRef.current?.offsetWidth}px`, maxWidth: 'min(90vw, 360px)' }}
                    className="fixed z-[9999] bg-white/95 border border-slate-200 shadow-[0_30px_90px_-30px_rgba(15,23,42,0.35)] rounded-[32px] p-4 pointer-events-auto"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => changeDisplayedMonth(-1)}
                            className="p-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                          >
                            <ChevronLeft size={14} />
                          </button>
                          <span className="text-xs font-semibold text-gray-600">{monthNames[displayedMonth]} {displayedYear}</span>
                          <button
                            type="button"
                            onClick={() => changeDisplayedMonth(1)}
                            className="p-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                          >
                            <ChevronRight size={14} />
                          </button>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-gray-500">
                          <button
                            type="button"
                            onClick={() => changeDisplayedYear(-1)}
                            className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                          >
                            -
                          </button>
                          <span>{displayedYear}</span>
                          <button
                            type="button"
                            onClick={() => changeDisplayedYear(1)}
                            className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-7 gap-2">
                        {Array.from({ length: currentMonthDays }, (_, index) => {
                          const day = index + 1;
                          const selected = selectedTodayDay === day && activeFilter === 'today' && selectedMonth === displayedMonth && selectedYear === displayedYear;
                          return (
                            <button
                              key={day}
                              onClick={() => handleTodayDateSelect(`${displayedYear}-${pad(displayedMonth + 1)}-${pad(day)}`)}
                              className={`h-10 rounded-lg text-xs font-semibold transition-all ${selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-blue-100'}`}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                </>,
                document.body
              )}

              {isOpen && filter.id === 'month' && createPortal(
                <>
                  <div className="fixed inset-0 z-[9998] bg-transparent" onClick={() => setOpenFilter(null)} />
                  <motion.div
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    style={{ top: `${dropdownPositions.month.top}px`, left: `${dropdownPositions.month.left}px`, minWidth: `${monthButtonRef.current?.offsetWidth}px`, maxWidth: 'min(90vw, 360px)' }}
                    className="fixed z-[9999] bg-white/95 border border-slate-200 shadow-[0_30px_90px_-30px_rgba(15,23,42,0.35)] rounded-[32px] p-4 pointer-events-auto"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      {monthNames.map((month, index) => (
                        <button
                          key={month}
                          onClick={() => handleSelectMonth(index)}
                          className={`h-10 rounded-lg text-xs font-semibold transition-all ${
                            selectedMonth === index && activeFilter === 'month' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-blue-100'
                          }`}
                        >
                          {month}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </>,
                document.body
              )}

              {isOpen && filter.id === 'year' && createPortal(
                <>
                  <div className="fixed inset-0 z-[9998] bg-transparent" onClick={() => setOpenFilter(null)} />
                  <motion.div
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    style={{ top: `${dropdownPositions.year.top}px`, left: `${dropdownPositions.year.left}px`, minWidth: `${yearButtonRef.current?.offsetWidth}px`, maxWidth: 'min(90vw, 360px)' }}
                    className="fixed z-[9999] bg-white/95 border border-slate-200 shadow-[0_30px_90px_-30px_rgba(15,23,42,0.35)] rounded-[32px] p-4 pointer-events-auto"
                  >
                    <div className="grid grid-cols-5 gap-2 max-h-72 overflow-y-auto">
                      {years.map((year) => (
                        <button
                          key={year}
                          onClick={() => handleSelectYear(year)}
                          className={`h-8 rounded-lg text-xs font-semibold transition-all ${
                            selectedYear === year && activeFilter === 'year' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-blue-100'
                          }`}
                        >
                          {year}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </>,
                document.body
              )}
            </AnimatePresence>
          </div>
        );
      })}

      <div className="relative">
        <button
          type="button"
          ref={customButtonRef}
          onClick={() => handleFilterClick('custom')}
          className={`relative overflow-hidden flex items-center gap-2 px-4 py-2.5 rounded-[28px] border transition-all duration-200 ${
            openFilter === 'custom'
              ? 'border-blue-200 bg-blue-600 text-white shadow-[0_15px_40px_-20px_rgba(112,38,56,0.75)]'
              : 'bg-white/90 border-slate-200 text-slate-700 hover:border-blue-200 hover:bg-slate-100'
          }`}
          title={isAr ? 'مخصص' : 'Custom'}
          aria-pressed={openFilter === 'custom'}
        >
          {openFilter === 'custom' && (
            <motion.span
              layoutId="date-filter-pill"
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className="absolute inset-0 rounded-xl bg-blue-600 shadow-sm"
            />
          )}

          <span className="relative z-10 flex items-center gap-1.5">
            <CalendarRange size={14} />
            <span className="text-xs font-bold whitespace-nowrap">
              {isAr ? 'مخصص' : 'Custom'}
            </span>
          </span>
          <ChevronDown size={12} className={`relative z-10 transition-transform ${openFilter === 'custom' ? 'rotate-180' : ''}`} />
        </button>

        <AnimatePresence>
          {openFilter === 'custom' && createPortal(
            <>
              <div className="fixed inset-0 z-[9998] bg-transparent" onClick={() => setOpenFilter(null)} />
              <motion.div
                initial={{ opacity: 0, y: -10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.95 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                style={{ top: `${dropdownPositions.custom.top}px`, left: `${dropdownPositions.custom.left}px`, minWidth: `${customButtonRef.current?.offsetWidth}px`, maxWidth: 'min(90vw, 360px)' }}
                className="fixed z-[9999] bg-white/95 border border-slate-200 shadow-[0_30px_90px_-30px_rgba(15,23,42,0.35)] rounded-[32px] p-4 pointer-events-auto"
              >
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-600">{isAr ? 'من' : 'From'}</label>
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-gray-700 outline-none focus:border-blue-300"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-600">{isAr ? 'إلى' : 'To'}</label>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-gray-700 outline-none focus:border-blue-300"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={handleCustomApply}
                    className="flex-1 px-2 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    {isAr ? 'تطبيق' : 'Apply'}
                  </button>
                  <button
                    onClick={() => setOpenFilter(null)}
                    className="flex-1 px-2 py-1.5 bg-gray-100 text-gray-600 text-xs font-bold rounded-lg hover:bg-gray-200 transition-colors"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              </div>
            </motion.div>
            </>,
            document.body
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
