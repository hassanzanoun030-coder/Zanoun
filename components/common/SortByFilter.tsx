import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, ArrowUpDown, CalendarClock, CalendarDays, Check, CheckCircle2, DollarSign, Hash, RotateCcw, SortAsc, SortDesc, UserRound, UsersRound, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SortFilterConfig } from '../../AppContext';

interface SortByFilterProps {
  config?: SortFilterConfig;
  isAr: boolean;
}

const sortOptionIcons: Record<string, React.ReactNode> = {
  registration: <CalendarClock size={14} />,
  date: <CalendarClock size={14} />,
  deadline: <CalendarDays size={14} />,
  orderNumber: <Hash size={14} />,
  number: <Hash size={14} />,
  total: <DollarSign size={14} />,
  client: <UserRound size={14} />,
  clientName: <UserRound size={14} />,
  representative: <UsersRound size={14} />,
  name: <UserRound size={14} />,
  status: <CheckCircle2 size={14} />,
  progress: <Activity size={14} />
};

const SortByFilter: React.FC<SortByFilterProps> = ({ config, isAr }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isEnabled = Boolean(config?.options.length);

  useEffect(() => {
    if (!isOpen || !isEnabled) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 248;
      const left = isAr ? rect.right - width : rect.left;
      setPosition({
        top: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - 360)),
        left: Math.max(8, Math.min(left, window.innerWidth - width - 8))
      });
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    updatePosition();
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isAr, isEnabled, isOpen]);

  useEffect(() => {
    if (!isEnabled) setIsOpen(false);
  }, [isEnabled]);

  const menu = isOpen && config && createPortal(
    <div
      ref={menuRef}
      role="menu"
      dir={isAr ? 'rtl' : 'ltr'}
      style={{ position: 'fixed', top: position.top, left: position.left, width: 248, zIndex: 2147483647 }}
      className="rounded-2xl border border-[#d5b58c] bg-white p-3 shadow-2xl"
    >
      <div className="mb-2 flex items-center justify-between border-b border-gray-100 pb-2">
        <span className="text-xs font-black text-[#702638]">{isAr ? 'ترتيب حسب' : 'Sort by'}</span>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="flex h-6 w-6 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-[#702638]"
          aria-label={isAr ? 'إغلاق' : 'Close'}
        >
          <X size={14} />
        </button>
      </div>

      <div className="max-h-56 space-y-1 overflow-y-auto" role="group" aria-label={isAr ? 'خيارات الترتيب' : 'Sort options'}>
        {config.options.map(option => {
          const isSelected = config.value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={isSelected}
              onClick={() => {
                config.onValueChange(option.value);
                setIsOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-start text-xs font-bold transition ${
                isSelected ? 'bg-[#f6edda] text-[#702638]' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                {option.icon || sortOptionIcons[option.value]}
                <span className="truncate">{option.label}</span>
              </span>
              {isSelected && <Check size={14} className="shrink-0 text-[#702638]" />}
            </button>
          );
        })}
      </div>

      <div className="mt-3 border-t border-gray-100 pt-3">
        <span className="mb-2 block px-1 text-[10px] font-black text-gray-400">
          {isAr ? 'اتجاه الترتيب' : 'Sort order'}
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              config.onOrderChange('asc');
              setIsOpen(false);
            }}
            className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold transition ${
              config.order === 'asc' ? 'bg-[#f6edda] text-[#702638]' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'
            }`}
          >
            <SortAsc size={15} />
            {t('orders.asc')}
          </button>
          <button
            type="button"
            onClick={() => {
              config.onOrderChange('desc');
              setIsOpen(false);
            }}
            className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold transition ${
              config.order === 'desc' ? 'bg-[#f6edda] text-[#702638]' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'
            }`}
          >
            <SortDesc size={15} />
            {t('orders.desc')}
          </button>
          <button
            type="button"
            onClick={() => {
              config.onOrderChange(null);
              setIsOpen(false);
            }}
            className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold transition ${
              config.order === null ? 'bg-[#f6edda] text-[#702638]' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'
            }`}
          >
            <RotateCcw size={14} />
            {isAr ? 'مسح' : 'Clear'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="fc-toolbar-action"
        title={isAr ? 'ترتيب حسب' : 'Sort by'}
        aria-label={isAr ? 'ترتيب حسب' : 'Sort by'}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        disabled={!isEnabled}
        onClick={() => setIsOpen(open => !open)}
      >
        <ArrowUpDown size={16} />
      </button>
      {menu}
    </>
  );
};

export default SortByFilter;
