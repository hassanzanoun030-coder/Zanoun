import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Calendar, CalendarDays, CalendarClock, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../../AppContext';

interface QuickDateFilterProps {
  onChange: (range: { from: string; to: string }) => void;
  currentRange?: { from?: string; to?: string };
}

const pad = (n: number) => n.toString().padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const QuickDateFilter: React.FC<QuickDateFilterProps> = ({ onChange, currentRange }) => {
  const { isAr } = useApp();
  const now = new Date();
  const initialRangeRef = useRef({
    from: currentRange?.from || '',
    to: currentRange?.to || '',
  });
  const isModified = (currentRange?.from || '') !== initialRangeRef.current.from
    || (currentRange?.to || '') !== initialRangeRef.current.to;

  const [activeFilter, setActiveFilter] = useState<'all' | 'today' | 'month' | 'year' | 'custom' | null>(null);
  const [openFilter, setOpenFilter] = useState<'all' | 'today' | 'month' | 'year' | 'custom' | null>(null);
  const [customFrom, setCustomFrom] = useState<string>(currentRange?.from || '');
  const [customTo, setCustomTo] = useState<string>(currentRange?.to || '');
  const [selectedMonth, setSelectedMonth] = useState<number>(currentRange?.from ? new Date(currentRange.from).getMonth() : now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(currentRange?.from ? new Date(currentRange.from).getFullYear() : now.getFullYear());
  const [selectedDay, setSelectedDay] = useState<number>(currentRange?.from ? new Date(currentRange.from).getDate() : now.getDate());
  const [displayedMonth, setDisplayedMonth] = useState<number>(currentRange?.from ? new Date(currentRange.from).getMonth() : now.getMonth());
  const [displayedYear, setDisplayedYear] = useState<number>(currentRange?.from ? new Date(currentRange.from).getFullYear() : now.getFullYear());
  
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const [dropdownPositions, setDropdownPositions] = useState({
    menu: { top: 0, left: 0 },
    month: { top: 0, left: 0 },
    year: { top: 0, left: 0 },
    custom: { top: 0, left: 0 },
    today: { top: 0, left: 0 },
  });
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const calculatePositions = () => {
      const positionForFilter = (width: number, height: number) => {
        const button = filterButtonRef.current;
        if (!button) return null;
        const rect = button.getBoundingClientRect();
        const panelWidth = Math.min(width, window.innerWidth - 24);
        const left = isAr ? rect.right - panelWidth : rect.left;
        const maxLeft = Math.max(12, window.innerWidth - panelWidth - 12);
        const top = window.innerHeight - rect.bottom < height && rect.top > height
          ? rect.top - height - 8
          : rect.bottom + 8;
        return { top, left: Math.min(Math.max(left, 12), maxLeft) };
      };

      setDropdownPositions(prev => ({
        menu: positionForFilter(224, 240) || prev.menu,
        month: positionForFilter(288, 280) || prev.month,
        year: positionForFilter(256, 280) || prev.year,
        custom: positionForFilter(320, 180) || prev.custom,
        today: positionForFilter(320, 360) || prev.today,
      }));
    };

    if (openFilter || isMenuOpen) {
      const handlePointerDown = (event: MouseEvent | TouchEvent) => {
        const target = event.target as Node;
        if (wrapperRef.current?.contains(target) || filterMenuRef.current?.contains(target)) {
          return;
        }
        setOpenFilter(null);
        setIsMenuOpen(false);
      };

      calculatePositions();
      document.addEventListener('mousedown', handlePointerDown);
      document.addEventListener('touchstart', handlePointerDown, { passive: true });
      window.addEventListener('scroll', calculatePositions);
      window.addEventListener('resize', calculatePositions);
      return () => {
        document.removeEventListener('mousedown', handlePointerDown);
        document.removeEventListener('touchstart', handlePointerDown);
        window.removeEventListener('scroll', calculatePositions);
        window.removeEventListener('resize', calculatePositions);
      };
    }
  }, [openFilter, isMenuOpen, isAr]);
  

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

  const toggleFilter = (filter: 'today' | 'month' | 'year' | 'custom') => {
    if (filter === 'today') {
      const todayValue = toDateStr(new Date());
      setSelectedDay(new Date().getDate());
      setSelectedMonth(new Date().getMonth());
      setSelectedYear(new Date().getFullYear());
      setDisplayedMonth(new Date().getMonth());
      setDisplayedYear(new Date().getFullYear());
      setActiveFilter('today');
      onChange({ from: todayValue, to: todayValue });
    }
    if (filter === 'month') {
      setDisplayedMonth(selectedMonth);
      setDisplayedYear(selectedYear);
    }
    setOpenFilter(prev => prev === filter ? null : filter);
  };

  const handleSelectDay = (day: number) => {
    const selected = new Date(displayedYear, displayedMonth, day);
    const iso = toDateStr(selected);
    setSelectedDay(day);
    setSelectedMonth(displayedMonth);
    setSelectedYear(displayedYear);
    setDisplayedMonth(displayedMonth);
    setDisplayedYear(displayedYear);
    setActiveFilter('today');
    onChange({ from: iso, to: iso });
    setOpenFilter(null);
  };

  const handleAll = () => {
    setActiveFilter('all');
    onChange({ from: '', to: '' });
    setOpenFilter(null);
    setIsMenuOpen(false);
  };

  const handleFilterSelect = (filter: 'all' | 'today' | 'month' | 'year' | 'custom') => {
    setIsMenuOpen(false);
    if (filter === 'all') {
      handleAll();
      return;
    }
    toggleFilter(filter);
  };

  const handleSelectMonth = (month: number) => {
    setSelectedMonth(month);
    setSelectedYear(displayedYear);
    const first = new Date(displayedYear, month, 1);
    const last = new Date(displayedYear, month + 1, 0);
    setActiveFilter('month');
    onChange({ from: toDateStr(first), to: toDateStr(last) });
    setOpenFilter(null);
  };

  const handleSelectYear = (year: number) => {
    setSelectedYear(year);
    setActiveFilter('year');
    onChange({ from: `${year}-01-01`, to: `${year}-12-31` });
    setOpenFilter(null);
  };

  const handleCustomApply = () => {
    if (customFrom && customTo) {
      setActiveFilter('custom');
      onChange({ from: customFrom, to: customTo });
      setOpenFilter(null);
    }
  };

  React.useEffect(() => {
    if (!currentRange?.from && !currentRange?.to) {
      setActiveFilter('all');
      setCustomFrom('');
      setCustomTo('');
    } else if (currentRange?.from && currentRange?.to) {
      const fromDate = new Date(currentRange.from);
      const toDate = new Date(currentRange.to);
      if (!Number.isNaN(fromDate.getTime()) && !Number.isNaN(toDate.getTime())) {
        if (fromDate.toDateString() === toDate.toDateString()) {
          setActiveFilter('today');
          setSelectedDay(fromDate.getDate());
          setSelectedMonth(fromDate.getMonth());
          setSelectedYear(fromDate.getFullYear());
        } else if (
          fromDate.getDate() === 1 &&
          toDate.getDate() === new Date(fromDate.getFullYear(), fromDate.getMonth() + 1, 0).getDate() &&
          fromDate.getMonth() === toDate.getMonth() &&
          fromDate.getFullYear() === toDate.getFullYear()
        ) {
          setActiveFilter('month');
          setSelectedMonth(fromDate.getMonth());
          setSelectedYear(fromDate.getFullYear());
        } else if (
          fromDate.getDate() === 1 &&
          toDate.getDate() === 31 &&
          fromDate.getMonth() === 0 &&
          toDate.getMonth() === 11 &&
          fromDate.getFullYear() === toDate.getFullYear()
        ) {
          setActiveFilter('year');
          setSelectedYear(fromDate.getFullYear());
        } else {
          setActiveFilter('custom');
          setCustomFrom(currentRange.from);
          setCustomTo(currentRange.to);
        }
      }
    }
  }, [currentRange]);

  const monthNames = Array.from({ length: 12 }, (_, month) =>
    new Intl.DateTimeFormat(isAr ? 'ar-EG' : 'en-US', { month: 'long' }).format(new Date(2024, month, 1))
  );
  const formatDateLabel = (year: number, month: number, day: number) =>
    new Intl.DateTimeFormat(isAr ? 'ar-EG' : 'en-US', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(year, month, day));
  const selectedDateLabel = formatDateLabel(selectedYear, selectedMonth, selectedDay);
  const selectedMonthLabel = `${monthNames[selectedMonth]} ${selectedYear}`;
  const selectedCustomLabel = customFrom && customTo
    ? `${customFrom} - ${customTo}`
    : isAr ? 'مخصص' : 'Custom';
  const activeFilterLabel = activeFilter === 'today'
    ? selectedDateLabel
    : activeFilter === 'month'
      ? selectedMonthLabel
      : activeFilter === 'year'
        ? String(selectedYear)
        : activeFilter === 'custom'
          ? selectedCustomLabel
          : isAr ? 'الكل' : 'All';
  const currentYear = now.getFullYear();
  const startYear = currentYear - 5;
  const years = currentYear <= 2050
    ? Array.from({ length: 2050 - startYear + 1 }, (_, i) => startYear + i)
    : Array.from({ length: 10 }, (_, i) => currentYear - 5 + i);

  return (
    <div ref={wrapperRef} className="flex flex-col gap-2 relative overflow-visible">
      <div className="relative">
        <button
          ref={filterButtonRef}
          type="button"
          onClick={() => {
            setOpenFilter(null);
            setIsMenuOpen((isOpen) => !isOpen);
          }}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          title={activeFilterLabel}
          data-filter-modified={isModified ? 'true' : 'false'}
          className="fc-filter-rectangle flex items-center gap-2 text-xs font-black transition-all duration-200 shrink-0"
        >
          <Calendar size={14} />
          <span className="min-w-0 flex-1 truncate text-start">{activeFilterLabel}</span>
          <ChevronDown size={14} className={`transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} />
        </button>

        {isMenuOpen && createPortal(
          <div
            ref={filterMenuRef}
            role="menu"
            style={{ top: dropdownPositions.menu.top, left: dropdownPositions.menu.left }}
            className="fixed z-[10006] w-56 rounded-xl border border-slate-200 bg-white p-2 text-slate-700 shadow-2xl"
          >
            {([
              { id: 'all', label: isAr ? 'الكل' : 'All', icon: Calendar },
              { id: 'today', label: isAr ? 'اليوم' : 'Today', icon: Calendar },
              { id: 'month', label: isAr ? 'الشهر' : 'Month', icon: CalendarDays },
              { id: 'year', label: isAr ? 'السنة' : 'Year', icon: CalendarClock },
              { id: 'custom', label: isAr ? 'مخصص' : 'Custom', icon: Calendar },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="menuitemradio"
                aria-checked={activeFilter === id}
                onClick={() => handleFilterSelect(id)}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-xs font-bold transition-colors ${
                  activeFilter === id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                }`}
              >
                <Icon size={14} />
                <span className="flex-1">{label}</span>
                {activeFilter === id && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>,
          document.body
        )}
      </div>

      <>
          {openFilter === 'today' && createPortal(
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              style={{ top: dropdownPositions.today.top, left: dropdownPositions.today.left }}
              className="fixed z-[10006] bg-white border border-slate-200 rounded-lg shadow-2xl p-3 w-80 min-w-max"
            >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => changeDisplayedMonth(-1)}
                      className="p-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <span className="text-xs font-semibold text-slate-600">{monthNames[displayedMonth]} {displayedYear}</span>
                    <button
                      type="button"
                      onClick={() => changeDisplayedMonth(1)}
                      className="p-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-semibold text-slate-500">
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
                  {Array.from({ length: new Date(displayedYear, displayedMonth + 1, 0).getDate() }, (_, i) => i + 1).map((day) => {
                    const selected = day === selectedDay && displayedMonth === selectedMonth && displayedYear === selectedYear && activeFilter === 'today';
                    return (
                      <button
                        key={day}
                        onClick={() => handleSelectDay(day)}
                        className={`h-10 rounded-lg text-xs font-semibold transition-all ${
                          selected
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-blue-100'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </motion.div>,
            document.body
          )}

          {openFilter === 'month' && createPortal(
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              style={{ top: dropdownPositions.month.top, left: dropdownPositions.month.left }}
              className="fixed bg-white border border-slate-200 rounded-lg shadow-2xl p-3 z-[10006] w-72 min-w-max"
            >
              <div className="flex items-center justify-between mb-3 gap-2">
                <button
                  type="button"
                  onClick={() => changeDisplayedYear(-1)}
                  className="p-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="text-xs font-semibold text-slate-600">{displayedYear}</span>
                <button
                  type="button"
                  onClick={() => changeDisplayedYear(1)}
                  className="p-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {monthNames.map((month, index) => (
                  <button
                    key={month}
                    onClick={() => handleSelectMonth(index)}
                    className={`h-10 flex items-center justify-center rounded text-xs font-semibold transition-all ${
                      index === selectedMonth && selectedYear === displayedYear && activeFilter === 'month'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-blue-100'
                    }`}
                  >
                    {month}
                  </button>
                ))}
              </div>
            </div>,
            document.body
          )}

          {openFilter === 'year' && createPortal(
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              style={{ top: dropdownPositions.year.top, left: dropdownPositions.year.left }}
              className="fixed bg-white border border-slate-200 rounded-lg shadow-2xl p-3 z-[10006] w-64 min-w-max"
            >
              <div className="grid grid-cols-5 gap-2">
                {years.map((year) => (
                  <button
                    key={year}
                    onClick={() => handleSelectYear(year)}
                    className={`h-8 flex items-center justify-center rounded text-xs font-semibold transition-all ${
                      year === selectedYear && activeFilter === 'year'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-blue-100'
                    }`}
                  >
                    {year}
                  </button>
                ))}
              </div>
            </div>,
            document.body
          )}
      </>

      {/* Date Range Inputs - Show in Portal when custom filter is active */}
      {openFilter === 'custom' && createPortal(
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          style={{ top: dropdownPositions.custom.top, left: dropdownPositions.custom.left }}
          className="fixed bg-white border border-slate-200 rounded-lg shadow-2xl p-4 z-[10006] w-72 min-w-max"
        >
          <div className="flex items-center gap-2 px-2 py-2">
            <div className="flex items-center gap-1.5">
              <Calendar size={12} className="text-slate-400" />
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="bg-transparent border-none outline-none text-xs font-bold text-slate-700 focus:text-slate-900 w-32"
                placeholder="من"
              />
            </div>
            <span className="text-slate-300">-</span>
            <div className="flex items-center gap-1.5">
              <Calendar size={12} className="text-slate-400" />
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="bg-transparent border-none outline-none text-xs font-bold text-slate-700 focus:text-slate-900 w-32"
                placeholder="إلى"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button
              onClick={handleCustomApply}
              className="flex-1 px-3 py-2 bg-blue-500 text-white text-xs font-bold rounded-lg hover:bg-blue-600 transition-colors"
            >
              {isAr ? 'تطبيق' : 'Apply'}
            </button>
            <button
              onClick={() => setOpenFilter(null)}
              className="flex-1 px-3 py-2 bg-gray-100 text-gray-600 text-xs font-bold rounded-lg hover:bg-gray-200 transition-colors"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default QuickDateFilter;
