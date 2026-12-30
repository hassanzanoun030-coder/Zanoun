
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp, useAppFilters} from '../../AppContext';
import { Calendar, ChevronDown } from 'lucide-react';

interface DateRangeFilterProps {
  customDateRange?: { from: string; to: string };
  setCustomDateRange?: (range: { from: string; to: string }) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  /** نص أبيض وخلفية داكنة — لشريط المشتريات وغيره */
  appearance?: 'default' | 'onDark';
  /** show or hide the inline date inputs (used to hide them on Reports filter bar) */
  showDateInputs?: boolean;
}

type PresetType = 'all' | 'today' | 'month' | 'year' | 'custom';

const pad = (n: number) => n.toString().padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const DateRangeFilter: React.FC<DateRangeFilterProps> = ({ 
  customDateRange, 
  setCustomDateRange,
  appearance = 'default',
  showDateInputs = true,
}) => {
  const { isAr, setDateRange: setGlobalDateRange } = useApp();
  const { dateRange: globalDateRange } = useAppFilters();

  const dateRange = customDateRange || globalDateRange;
  const setDateRange = setCustomDateRange || setGlobalDateRange;
  const initialDateRangeRef = useRef({
    from: dateRange.from || '',
    to: dateRange.to || '',
  });
  const isModified = (dateRange.from || '') !== initialDateRangeRef.current.from
    || (dateRange.to || '') !== initialDateRangeRef.current.to;

  const dark = appearance === 'onDark';
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [preset, setPreset] = useState<PresetType>('all');
  const [customFrom, setCustomFrom] = useState(dateRange.from || '');
  const [customTo, setCustomTo] = useState(dateRange.to || '');
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showDateInputs) return;

    if (!dateRange.from && !dateRange.to) {
      setPreset('all');
      setCustomFrom('');
      setCustomTo('');
      return;
    }

    const fromDate = new Date(dateRange.from || dateRange.to || '');
    const toDate = new Date(dateRange.to || dateRange.from || '');

    if (!Number.isNaN(fromDate.getTime()) && !Number.isNaN(toDate.getTime())) {
      if (fromDate.toDateString() === toDate.toDateString()) {
        setPreset('today');
      } else if (
        fromDate.getDate() === 1 &&
        toDate.getDate() === new Date(fromDate.getFullYear(), fromDate.getMonth() + 1, 0).getDate() &&
        fromDate.getMonth() === toDate.getMonth() &&
        fromDate.getFullYear() === toDate.getFullYear()
      ) {
        setPreset('month');
      } else if (
        fromDate.getDate() === 1 &&
        toDate.getDate() === 31 &&
        fromDate.getMonth() === 0 &&
        toDate.getMonth() === 11 &&
        fromDate.getFullYear() === toDate.getFullYear()
      ) {
        setPreset('year');
      } else {
        setPreset('custom');
      }
    }

    setCustomFrom(dateRange.from || '');
    setCustomTo(dateRange.to || '');
  }, [dateRange, showDateInputs]);

  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;

    const calculatePosition = () => {
      const button = triggerRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const panelHeight = 320;
      const top = rect.bottom + 8 + panelHeight > viewportHeight ? rect.top - panelHeight - 8 : rect.bottom + 8;
      const left = Math.min(Math.max(rect.left, 12), Math.max(window.innerWidth - 280 - 12, 12));
      setMenuPosition({ top, left });
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsMenuOpen(false);
    };

    calculatePosition();
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('scroll', calculatePosition, true);
    window.addEventListener('resize', calculatePosition);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('scroll', calculatePosition, true);
      window.removeEventListener('resize', calculatePosition);
    };
  }, [isMenuOpen]);

  const handleSelectAll = () => {
    setDateRange({ from: '', to: '' });
    setPreset('all');
    setIsMenuOpen(false);
  };

  const handleSelectToday = () => {
    const today = new Date();
    const iso = toDateStr(today);
    setDateRange({ from: iso, to: iso });
    setPreset('today');
    setIsMenuOpen(false);
  };

  const handleSelectMonth = () => {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    setDateRange({ from: toDateStr(from), to: toDateStr(to) });
    setPreset('month');
    setIsMenuOpen(false);
  };

  const handleSelectYear = () => {
    const now = new Date();
    const from = new Date(now.getFullYear(), 0, 1);
    const to = new Date(now.getFullYear(), 11, 31);
    setDateRange({ from: toDateStr(from), to: toDateStr(to) });
    setPreset('year');
    setIsMenuOpen(false);
  };

  const handleCustomApply = () => {
    if (customFrom && customTo) {
      setDateRange({ from: customFrom, to: customTo });
      setPreset('custom');
      setIsMenuOpen(false);
    }
  };

  const label = preset === 'today'
    ? (isAr ? 'اليوم' : 'Today')
    : preset === 'month'
      ? (isAr ? 'الشهر' : 'Month')
      : preset === 'year'
        ? (isAr ? 'السنة' : 'Year')
        : preset === 'custom'
          ? (isAr ? 'مخصص' : 'Custom')
          : (isAr ? 'الكل' : 'All');

  if (!showDateInputs) return null;

  return (
    <div className="flex items-center gap-2 shrink-0">
      <div className="relative">
        <button
          ref={triggerRef}
          onClick={() => setIsMenuOpen((prev) => !prev)}
          title={label}
          data-filter-modified={isModified ? 'true' : 'false'}
          className="fc-filter-rectangle flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide transition-all duration-200 shrink-0"
        >
          <Calendar size={13} />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <ChevronDown size={12} className={`transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} />
        </button>

        {isMenuOpen && createPortal(
          <div
            ref={menuRef}
            style={{ top: menuPosition.top, left: menuPosition.left }}
            className={`fixed z-[10006] w-72 rounded-2xl border p-3 shadow-2xl backdrop-blur-none ${dark ? 'border-white/20 bg-slate-900/95 text-white' : 'border-slate-200 bg-white/95 text-slate-700'}`}
          >
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'all', label: isAr ? 'الكل' : 'All' },
                { id: 'today', label: isAr ? 'اليوم' : 'Today' },
                { id: 'month', label: isAr ? 'الشهر' : 'Month' },
                { id: 'year', label: isAr ? 'السنة' : 'Year' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.id === 'all') handleSelectAll();
                    else if (item.id === 'today') handleSelectToday();
                    else if (item.id === 'month') handleSelectMonth();
                    else if (item.id === 'year') handleSelectYear();
                  }}
                  className={`rounded-xl px-3 py-2 text-[10px] font-black uppercase transition-all ${preset === item.id
                    ? (dark ? 'bg-sky-500 text-white' : 'bg-sky-100 text-sky-700')
                    : (dark ? 'bg-white/10 text-white/80 hover:bg-white/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mt-3 rounded-2xl border border-dashed border-slate-300/70 p-3">
              <div className="mb-2 text-[10px] font-black uppercase tracking-wide text-slate-500">
                {isAr ? 'مخصص' : 'Custom'}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className={`w-full rounded-xl border px-2 py-2 text-[10px] font-bold outline-none ${dark ? 'border-white/10 bg-slate-800 text-white [color-scheme:dark]' : 'border-slate-200 bg-white text-slate-700'}`}
                />
                <span className={dark ? 'text-white/60' : 'text-slate-400'}>-</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className={`w-full rounded-xl border px-2 py-2 text-[10px] font-bold outline-none ${dark ? 'border-white/10 bg-slate-800 text-white [color-scheme:dark]' : 'border-slate-200 bg-white text-slate-700'}`}
                />
              </div>
              <button
                onClick={handleCustomApply}
                className={`mt-2 w-full rounded-xl px-3 py-2 text-[10px] font-black uppercase transition-all ${dark ? 'bg-sky-500 text-white hover:bg-sky-400' : 'bg-sky-600 text-white hover:bg-sky-500'}`}
              >
                {isAr ? 'تطبيق' : 'Apply'}
              </button>
            </div>
          </div>,
          document.body
        )}
      </div>
    </div>
  );
};
