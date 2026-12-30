import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

interface MachineDateFilterProps {
  currentRange: { from: string; to: string };
  onChange: (range: { from: string; to: string }) => void;
  isAr?: boolean;
}

type DateMode = 'day' | 'month' | 'year';

const pad = (value: number) => value.toString().padStart(2, '0');
const toDateString = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const monthNames = {
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
};
const weekDays = { ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] };
const getInitialDate = (range: { from: string; to: string }) => {
  const parsed = range.from ? new Date(`${range.from}T00:00:00`) : new Date();
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

const MachineDateFilter: React.FC<MachineDateFilterProps> = ({ currentRange, onChange, isAr = true }) => {
  const initialRangeRef = useRef({ from: currentRange.from, to: currentRange.to });
  const isModified = currentRange.from !== initialRangeRef.current.from
    || currentRange.to !== initialRangeRef.current.to;
  const initialDate = getInitialDate(currentRange);
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<DateMode>('day');
  const [draftDate, setDraftDate] = useState(initialDate);
  const [displayedMonth, setDisplayedMonth] = useState(initialDate.getMonth());
  const [displayedYear, setDisplayedYear] = useState(initialDate.getFullYear());
  const wrapperRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [panelPosition, setPanelPosition] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!wrapperRef.current?.contains(target) && !panelRef.current?.contains(target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    const updatePanelPosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const panelWidth = Math.min(560, window.innerWidth - 24);
      setPanelPosition({
        top: rect.bottom + 8,
        left: isAr ? Math.max(12, rect.right - panelWidth) : Math.min(rect.left, window.innerWidth - panelWidth - 12)
      });
    };
    updatePanelPosition();
    window.addEventListener('resize', updatePanelPosition);
    window.addEventListener('scroll', updatePanelPosition, true);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      window.removeEventListener('resize', updatePanelPosition);
      window.removeEventListener('scroll', updatePanelPosition, true);
    };
  }, [isOpen, isAr]);

  const language = isAr ? 'ar' : 'en';
  const selectedDate = getInitialDate(currentRange);
  const selectedLabel = currentRange.from && currentRange.from === currentRange.to
    ? selectedDate.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })
    : currentRange.from && currentRange.to ? `${currentRange.from} - ${currentRange.to}` : (isAr ? 'الكل' : 'All');
  const monthLabel = `${monthNames[language][displayedMonth]} ${displayedYear}`;
  const daysInMonth = new Date(displayedYear, displayedMonth + 1, 0).getDate();
  const firstDay = new Date(displayedYear, displayedMonth, 1).getDay();
  const years = Array.from({ length: 20 }, (_, index) => displayedYear - 9 + index);

  const chooseDay = (day: number) => setDraftDate(new Date(displayedYear, displayedMonth, day));
  const chooseMonth = (month: number) => setDraftDate(new Date(displayedYear, month, Math.min(draftDate.getDate(), new Date(displayedYear, month + 1, 0).getDate())));
  const chooseYear = (year: number) => setDraftDate(new Date(year, draftDate.getMonth(), Math.min(draftDate.getDate(), new Date(year, draftDate.getMonth() + 1, 0).getDate())));
  const changeDisplayedMonth = (month: number) => {
    const nextDate = new Date(displayedYear, month, Math.min(draftDate.getDate(), new Date(displayedYear, month + 1, 0).getDate()));
    setDisplayedMonth(month);
    setDraftDate(nextDate);
  };
  const changeDisplayedYear = (year: number) => {
    const nextDate = new Date(year, displayedMonth, Math.min(draftDate.getDate(), new Date(year, displayedMonth + 1, 0).getDate()));
    setDisplayedYear(year);
    setDraftDate(nextDate);
  };

  const apply = () => {
    if (mode === 'day') {
      const value = toDateString(draftDate);
      onChange({ from: value, to: value });
    } else if (mode === 'month') {
      onChange({ from: toDateString(new Date(draftDate.getFullYear(), draftDate.getMonth(), 1)), to: toDateString(new Date(draftDate.getFullYear(), draftDate.getMonth() + 1, 0)) });
    } else {
      onChange({ from: `${draftDate.getFullYear()}-01-01`, to: `${draftDate.getFullYear()}-12-31` });
    }
    setIsOpen(false);
  };
  const clear = () => { onChange({ from: '', to: '' }); setIsOpen(false); };
  const shiftMonth = (delta: number) => {
    const next = new Date(displayedYear, displayedMonth + delta, 1);
    setDisplayedMonth(next.getMonth());
    setDisplayedYear(next.getFullYear());
  };
  const modeLabels = isAr ? { day: 'اليوم', month: 'الشهر', year: 'السنة' } : { day: 'DAY', month: 'MONTH', year: 'YEAR' };

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button ref={triggerRef} type="button" onClick={() => {
        if (!isOpen) {
          const date = getInitialDate(currentRange);
          setMode('day'); setDraftDate(date); setDisplayedMonth(date.getMonth()); setDisplayedYear(date.getFullYear());
        }
        setIsOpen((open) => !open);
      }} data-filter-modified={isModified ? 'true' : 'false'} className="fc-filter-rectangle flex items-center gap-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zanoun-primary)]" title={selectedLabel}>
        <Calendar size={14} className="shrink-0" /><span className="min-w-0 flex-1 truncate text-start">{selectedLabel}</span><ChevronDown size={14} className={`shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && createPortal(<div ref={(node) => {
        panelRef.current = node;
        if (node) node.setAttribute('data-machine-date-filter-panel', 'true');
      }} style={{ top: panelPosition.top, left: panelPosition.left }} className="fixed z-[2147483647] w-[min(560px,calc(100vw-24px))] rounded-lg border border-slate-200 bg-white p-2 shadow-2xl">
        <div className="mb-3 grid grid-cols-3 gap-2 rounded-md bg-slate-50 p-1">
          {(['day', 'month', 'year'] as DateMode[]).map((item) => (
            <button type="button" key={item} onClick={() => setMode(item)} className={`h-9 rounded-md text-xs font-black transition ${mode === item ? 'bg-violet-700 text-white shadow-sm' : 'text-violet-950 hover:bg-violet-100'}`}>
              {isAr ? `${item === 'day' ? '1. اليوم' : item === 'month' ? '2. الشهر' : '3. السنة'}` : modeLabels[item]}
            </button>
          ))}
        </div>

        <section className="rounded-md border border-slate-200 bg-slate-50/40 p-2">
          {mode === 'day' && <>
            <div className="mb-3 flex items-center justify-between gap-2 rounded-md bg-white px-3 py-2 text-sm font-bold text-violet-950"><button type="button" onClick={() => shiftMonth(-1)} aria-label={isAr ? 'الشهر السابق' : 'Previous month'}><ChevronLeft size={17} /></button><div className="flex min-w-0 flex-1 items-center justify-center gap-2"><select value={displayedMonth} onChange={(event) => changeDisplayedMonth(Number(event.target.value))} aria-label={isAr ? 'اختيار الشهر' : 'Select month'} className="min-w-0 rounded border border-slate-200 bg-white px-2 py-1 text-center text-sm font-bold text-violet-950 outline-none focus:border-violet-500">{monthNames[language].map((month, index) => <option key={month} value={index}>{month}</option>)}</select><select value={displayedYear} onChange={(event) => changeDisplayedYear(Number(event.target.value))} aria-label={isAr ? 'اختيار السنة' : 'Select year'} className="rounded border border-slate-200 bg-white px-2 py-1 text-center text-sm font-bold text-violet-950 outline-none focus:border-violet-500">{years.map((year) => <option key={year} value={year}>{year}</option>)}</select></div><button type="button" onClick={() => shiftMonth(1)} aria-label={isAr ? 'الشهر التالي' : 'Next month'}><ChevronRight size={17} /></button></div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-violet-950">{weekDays[language].map((day) => <span key={day} className="py-1">{day}</span>)}{Array.from({ length: firstDay }, (_, index) => <span key={`empty-${index}`} />)}{Array.from({ length: daysInMonth }, (_, index) => { const day = index + 1; const selected = draftDate.getDate() === day && draftDate.getMonth() === displayedMonth && draftDate.getFullYear() === displayedYear; return <button type="button" key={day} onClick={() => chooseDay(day)} className={`h-8 rounded text-xs ${selected ? 'bg-violet-700 text-white' : 'text-violet-950 hover:bg-violet-100'}`}>{day}</button>; })}</div>
          </>}
          {mode === 'month' && <div className="grid grid-cols-3 gap-2">{monthNames[language].map((month, index) => <button type="button" key={month} onClick={() => chooseMonth(index)} className={`h-11 rounded border text-sm font-semibold ${draftDate.getMonth() === index && draftDate.getFullYear() === displayedYear ? 'border-violet-700 bg-violet-700 text-white' : 'border-slate-200 text-violet-950 hover:bg-violet-50'}`}>{month}</button>)}</div>}
          {mode === 'year' && <div className="grid max-h-60 grid-cols-3 gap-2 overflow-y-auto">{years.map((year) => <button type="button" key={year} onClick={() => chooseYear(year)} className={`h-9 rounded border text-sm font-semibold ${draftDate.getFullYear() === year ? 'border-violet-700 bg-violet-700 text-white' : 'border-slate-200 text-violet-950 hover:bg-violet-50'}`}>{year}</button>)}</div>}
        </section>
        <div className="mt-3 flex gap-2 border-t border-slate-200 pt-3"><button type="button" onClick={clear} className="h-9 flex-1 rounded border border-violet-200 bg-white text-xs font-bold text-violet-800 hover:bg-violet-50">{isAr ? 'مسح' : 'Clear'}</button><button type="button" onClick={apply} className="h-9 flex-1 rounded bg-violet-700 text-xs font-bold text-white hover:bg-violet-800">{isAr ? 'تطبيق' : 'Apply'}</button></div>
      </div>, document.body)}
    </div>
  );
};

export default MachineDateFilter;