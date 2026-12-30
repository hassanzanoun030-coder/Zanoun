import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutList, 
  Play, 
  Clock, 
  CheckCircle2, 
  Truck, 
  LayoutGrid, 
  Grid3X3, 
  StretchHorizontal,
  SortAsc,
  SortDesc,
  ArrowUpDown,
  CalendarClock,
  Calendar,
  RotateCcw,
  ShoppingBag,
  Square,
  Hourglass,
  Flag,
  FileText,
  FileBarChart,
  X,
  Activity
} from 'lucide-react';
import { OperationOrder, OperationOrderItem, SectionItemStatus, Product, AppSettings, PurchaseRequestItem, OrderFilterStatus } from '../../types';
import { useTimer } from '../../hooks/useTimer';
import { useClickOutside } from '../../hooks/useClickOutside';
import { getStatusColorClass } from '../../utils/statusColors';
import DisplayFilterSelect from '../common/DisplayFilterSelect';

interface SoundService {
  playActive: () => void;
  playSuccess: (soundType?: string, customData?: string) => void;
  playError: () => void;
  playAlert: () => void;
  playOpen: () => void;
  playClose: () => void;
  playInactive: () => void;
  startAlarm: () => void;
  stopAlarm: () => void;
}

interface StatusFilterButtonsProps {
  isAr: boolean;
  statusFilter: OrderFilterStatus;
  setStatusFilter: (filter: OrderFilterStatus) => void;
  filterCounts: Record<string, number>;
}

export const StatusFilterButtons: React.FC<StatusFilterButtonsProps> = ({ 
  isAr, 
  statusFilter, 
  setStatusFilter, 
  filterCounts 
}) => {
  const { t } = useTranslation();
  const buttons = [
    { id: 'all', label: t('orders.all'), icon: <LayoutList size={14} /> },
    { id: 'running', label: t('orders.running'), icon: <Play size={14} /> },
    { id: 'active', label: t('orders.active'), icon: <Activity size={14} /> },
    { id: 'pending', label: t('orders.pending'), icon: <Hourglass size={14} /> },
    { id: 'completed', label: t('orders.completed'), icon: <CheckCircle2 size={14} /> },
    { id: 'delivered', label: t('orders.status_delivered'), icon: <Truck size={14} /> }
  ];

  return (
    <div className="print:hidden">
      <DisplayFilterSelect
        value={statusFilter}
        onChange={(value) => setStatusFilter(value as OrderFilterStatus)}
        ariaLabel={isAr ? 'فلتر حالة أوامر التشغيل' : 'Operation order status filter'}
        isAr={isAr}
        options={buttons.map((button) => ({
          value: button.id,
          label: button.label,
          icon: button.icon,
          count: filterCounts[button.id] || 0
        }))}
      />
    </div>
  );
};

interface ViewModeToggleProps {
  isAr: boolean;
  orderViewMode: 'standard' | 'compact' | 'list' | 'sheet';
  updateSettings: (settings: Partial<AppSettings>) => void;
}

export const ViewModeToggle: React.FC<ViewModeToggleProps> = ({ 
  isAr, 
  orderViewMode, 
  updateSettings 
}) => {
  const { t } = useTranslation();
  return (
    <div className="neu-flat p-0.5 rounded-xl flex gap-0.5 print:hidden">
      <button onClick={() => updateSettings({ orderViewMode: 'standard' })} className={`p-1 rounded-lg transition-all ${orderViewMode === 'standard' ? 'neu-inset text-blue-500' : 'text-gray-400 hover:text-blue-500'}`} title={t('orders.view_standard')} aria-label={t('orders.view_standard')}><LayoutGrid size={14} /></button>
      <button onClick={() => updateSettings({ orderViewMode: 'compact' })} className={`p-1 rounded-lg transition-all ${orderViewMode === 'compact' ? 'neu-inset text-blue-500' : 'text-gray-400 hover:text-blue-500'}`} title={t('orders.view_compact')} aria-label={t('orders.view_compact')}><Grid3X3 size={14} /></button>
      <button onClick={() => updateSettings({ orderViewMode: 'list' })} className={`p-1 rounded-lg transition-all ${orderViewMode === 'list' ? 'neu-inset text-blue-500' : 'text-gray-400 hover:text-blue-500'}`} title={t('orders.view_list')} aria-label={t('orders.view_list')}><StretchHorizontal size={14} /></button>
      <button onClick={() => updateSettings({ orderViewMode: 'sheet' })} className={`p-1 rounded-lg transition-all ${orderViewMode === 'sheet' ? 'neu-inset text-blue-500' : 'text-gray-400 hover:text-blue-500'}`} title={t('orders.view_table')} aria-label={t('orders.view_table')}><LayoutList size={14} /></button>
    </div>
  );
};

interface SortMenuProps {
  isAr: boolean;
  showSortMenu: boolean;
  setShowSortMenu: (show: boolean) => void;
  sortOrder: 'asc' | 'desc' | null;
  setSortOrder: (order: 'asc' | 'desc' | null) => void;
  sortBy: 'registration' | 'deadline' | 'orderNumber';
  setSortBy: (by: 'registration' | 'deadline' | 'orderNumber') => void;
  size?: number;
  soundService: SoundService;
}

export const SectionFilterMenu: React.FC<{
  isAr: boolean;
  sections: any[];
  sectionFilter: string | null;
  setSectionFilter: (filter: string | null) => void;
  size?: number;
  soundService: SoundService;
  getSectionDisplayName: (name: string) => string;
}> = ({
  isAr,
  sections,
  sectionFilter,
  setSectionFilter,
  size = 14,
  soundService,
  getSectionDisplayName
}) => {
  const { t } = useTranslation();
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  
  useClickOutside(menuRef, () => {
    if (showMenu) setShowMenu(false);
  });

  return (
    <div className="relative" ref={menuRef}>
            <button 
              onClick={() => setShowMenu(!showMenu)}
              className={`neu-button p-1.5 md:p-2 rounded-xl transition-all flex items-center justify-center filter-icon-custom shrink-0 ${sectionFilter ? 'neu-inset text-blue-600' : 'text-gray-400'}`}
              title={t('orders.selectSections')}
            >
        <LayoutGrid size={size} />
      </button>

      <AnimatePresence>
        {showMenu && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className={`absolute top-full mt-2 ${isAr ? 'right-0' : 'left-0'} z-[9999] p-4 neu-flat rounded-2xl bg-white/95 backdrop-blur-md border border-white/20 shadow-2xl min-w-[200px]`}
          >
            <div className="flex flex-col gap-2 filter-font-custom">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('orders.selectSections')}</span>
              <div className="max-h-[300px] overflow-y-auto pr-1 flex flex-col gap-1">
                <button 
                  onClick={() => { setSectionFilter(null); setShowMenu(false); soundService.playActive(); }}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-black transition-all ${!sectionFilter ? 'bg-blue-50 text-blue-600 border border-blue-100' : 'text-gray-500 hover:bg-gray-50'}`}
                >
                  {t('orders.all')}
                  {!sectionFilter && <CheckCircle2 size={12} />}
                </button>
                {sections.map(s => (
                  <button 
                    key={s.id}
                    onClick={() => { setSectionFilter(s.name); setShowMenu(false); soundService.playActive(); }}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-black transition-all ${sectionFilter === s.name ? 'bg-blue-50 text-blue-600 border border-blue-100' : 'text-gray-500 hover:bg-gray-50'}`}
                  >
                    {getSectionDisplayName(s.name)}
                    {sectionFilter === s.name && <CheckCircle2 size={12} />}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const SortMenu: React.FC<SortMenuProps> = ({ 
  isAr, 
  showSortMenu, 
  setShowSortMenu, 
  sortOrder, 
  setSortOrder, 
  sortBy, 
  setSortBy, 
  size = 18,
  soundService
}) => {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuRect, setMenuRect] = useState<DOMRect | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!showSortMenu || !buttonRef.current) return;
    setMenuRect(buttonRef.current.getBoundingClientRect());
  }, [showSortMenu, sortBy, sortOrder, isAr]);

  useEffect(() => {
    if (!showSortMenu) return;

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setShowSortMenu(false);
    };

    const updatePosition = () => {
      if (buttonRef.current) {
        setMenuRect(buttonRef.current.getBoundingClientRect());
      }
    };

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);

    return () => {
      window.removeEventListener('resize', updatePosition, true);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [showSortMenu, setShowSortMenu]);

  const computeLeft = () => {
    if (!menuRect) return 0;
    const width = 240;
    if (isAr) {
      return Math.min(Math.max(menuRect.right - width, 10), window.innerWidth - width - 10);
    }
    return Math.min(Math.max(menuRect.left, 10), window.innerWidth - width - 10);
  };

  const menu = showSortMenu && menuRect && (
    <AnimatePresence>
      <motion.div
        ref={menuRef}
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.95 }}
        className="z-[9999] p-4 neu-flat rounded-2xl bg-white/95 backdrop-blur-md border border-white/20 shadow-2xl min-w-[220px]"
        style={{
          position: 'fixed',
          top: menuRect.bottom + 10,
          left: computeLeft(),
          minWidth: 220
        }}
      >
        <div className="flex flex-col gap-4 filter-font-custom">
          <div className="space-y-2">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('orders.sortBy')}</span>
            <div className="flex flex-col gap-2">
              <button 
                onClick={() => { setSortBy('registration'); setShowSortMenu(false); soundService.playActive(); }}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-black transition-all ${sortBy === 'registration' ? 'bg-blue-50 text-blue-600 border border-blue-100' : 'text-gray-500 hover:bg-gray-50'}`}
              >
                <div className="flex items-center gap-2">
                  <CalendarClock size={14} />
                  {t('orders.registrationDate')}
                </div>
                {sortBy === 'registration' && <CheckCircle2 size={12} />}
              </button>
              <button 
                onClick={() => { setSortBy('deadline'); setShowSortMenu(false); soundService.playActive(); }}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-black transition-all ${sortBy === 'deadline' ? 'bg-blue-50 text-blue-600 border border-blue-100' : 'text-gray-500 hover:bg-gray-50'}`}
              >
                <div className="flex items-center gap-2">
                  <Calendar size={14} />
                  {t('orders.deadline')}
                </div>
                {sortBy === 'deadline' && <CheckCircle2 size={12} />}
              </button>
              <button
                onClick={() => { setSortBy('orderNumber'); setShowSortMenu(false); soundService.playActive(); }}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-black transition-all ${sortBy === 'orderNumber' ? 'bg-blue-50 text-blue-600 border border-blue-100' : 'text-gray-500 hover:bg-gray-50'}`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-black">#</span>
                  {t('orders.orderNumberLabel')}
                </div>
                {sortBy === 'orderNumber' && <CheckCircle2 size={12} />}
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-gray-100 pt-3">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('orders.sortBy')}</span>
            <div className="flex gap-2">
              <button 
                onClick={() => { setSortOrder('asc'); setShowSortMenu(false); soundService.playActive(); }}
                className={`flex-1 flex flex-col items-center gap-1 p-2 rounded-xl transition-all ${sortOrder === 'asc' ? 'bg-blue-50 text-blue-600 border border-blue-100' : 'text-gray-400 hover:bg-gray-50'}`}
              >
                <SortAsc size={16} />
                <span className="text-[8px] font-black uppercase">{t('orders.asc')}</span>
              </button>
              <button 
                onClick={() => { setSortOrder('desc'); setShowSortMenu(false); soundService.playActive(); }}
                className={`flex-1 flex flex-col items-center gap-1 p-2 rounded-xl transition-all ${sortOrder === 'desc' ? 'bg-blue-50 text-blue-600 border border-blue-100' : 'text-gray-400 hover:bg-gray-50'}`}
              >
                <SortDesc size={16} />
                <span className="text-[8px] font-black uppercase">{t('orders.desc')}</span>
              </button>
              <button 
                onClick={() => { setSortOrder(null); setShowSortMenu(false); soundService.playActive(); }}
                className={`flex-1 flex flex-col items-center gap-1 p-2 rounded-xl transition-all ${sortOrder === null ? 'bg-gray-100 text-gray-600' : 'text-gray-400 hover:bg-gray-50'}`}
              >
                <RotateCcw size={16} />
                <span className="text-[8px] font-black uppercase">{t('orders.clear')}</span>
              </button>
            </div>
          </div>
          
          <button 
            onClick={() => setShowSortMenu(false)}
            className="w-full py-2 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 transition-all shadow-lg shadow-blue-200"
          >
            {t('orders.close')}
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );

  return (
    <div className="relative">
      <button 
        ref={buttonRef}
        onClick={() => setShowSortMenu(!showSortMenu)}
        className={`neu-button p-1.5 md:p-2 rounded-xl transition-all flex items-center gap-2 filter-icon-custom ${sortOrder ? 'neu-inset text-blue-600' : 'text-gray-400'}`}
        title={t('orders.sortBy')}
        aria-label={t('orders.sortBy')}
      >
        {sortOrder === 'asc' ? <SortAsc size={size} /> : sortOrder === 'desc' ? <SortDesc size={size} /> : <ArrowUpDown size={size} />}
      </button>
      {mounted && menuRect && createPortal(menu, document.body)}
    </div>
  );
};

interface PurchaseStatusIconsProps {
  isAr: boolean;
  purchaseInfo: { status: string; items: PurchaseRequestItem[]; totalCost?: number };
  products: Product[];
  size?: number;
  quotationTotal?: number;
}

export const PurchaseStatusIcons: React.FC<PurchaseStatusIconsProps> = ({ 
  isAr, 
  purchaseInfo, 
  products, 
  size = 12,
  quotationTotal = 0
}) => {
  const { t } = useTranslation();
  
  const purchaseTotal = purchaseInfo.totalCost ?? 0;
  const quotationAmount = quotationTotal ?? 0;
  const percentage = quotationAmount > 0 ? Math.round((purchaseTotal / quotationAmount) * 100) : 0;
  
  // Color coding based on percentage for purchases (cost ratio)
  let bgColor = 'bg-gray-100';
  let textColor = 'text-gray-500';
  let borderColor = 'border-gray-200';
  
  if (purchaseInfo.status !== 'none') {
    if (percentage > 70) {
      bgColor = 'bg-red-500';
      textColor = 'text-white';
      borderColor = 'border-red-600';
    } else if (percentage > 40) {
      bgColor = 'bg-orange-500';
      textColor = 'text-white';
      borderColor = 'border-orange-600';
    } else {
      bgColor = 'bg-emerald-500';
      textColor = 'text-white';
      borderColor = 'border-emerald-600';
    }
  }

  if (purchaseInfo.status === 'none') {
    return (
      <div className="flex flex-col items-center gap-1">
        <div className="w-10 h-10 rounded-lg bg-gray-50 border border-gray-200 flex items-center justify-center shadow-inner">
          <span className="text-[12px] leading-none font-black text-gray-300 tracking-tight">0%</span>
        </div>
        <span className="text-[7px] font-black text-gray-400 uppercase tracking-tighter">{t('orders.noPurchases')}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1 group">
      <motion.div 
        whileHover={{ scale: 1.1 }}
        className={`w-10 h-10 rounded-lg ${bgColor} ${textColor} border ${borderColor} flex items-center justify-center shadow-lg transition-all duration-300`}
        title={`${t('orders.purchasePercentage')}: ${percentage}% (${purchaseTotal.toLocaleString()} / ${quotationAmount.toLocaleString()})`}
      >
        <span className="text-[12px] leading-none font-black tracking-tight">{percentage}%</span>
      </motion.div>
      <span className="text-[7px] font-black text-blue-600 uppercase tracking-tighter group-hover:text-blue-700 transition-colors">
        {t('orders.purchases')}
      </span>
    </div>
  );
};

interface CostStatusIconsProps {
  isAr: boolean;
  costValue: number;
  quotationTotal: number;
}

export const CostStatusIcons: React.FC<CostStatusIconsProps> = ({
  isAr,
  costValue,
  quotationTotal
}) => {
  const { t } = useTranslation();
  const percentage = quotationTotal > 0 ? Math.round((costValue / quotationTotal) * 100) : 0;

  let bgColor = 'bg-gray-100';
  let textColor = 'text-gray-500';
  let borderColor = 'border-gray-200';

  if (percentage > 70) {
    bgColor = 'bg-red-500';
    textColor = 'text-white';
    borderColor = 'border-red-600';
  } else if (percentage > 40) {
    bgColor = 'bg-orange-500';
    textColor = 'text-white';
    borderColor = 'border-orange-600';
  } else if (percentage > 0) {
    bgColor = 'bg-emerald-500';
    textColor = 'text-white';
    borderColor = 'border-emerald-600';
  }

  return (
    <div className="flex flex-col items-center gap-1 group">
      <motion.div
        whileHover={{ scale: 1.1 }}
        className={`w-10 h-10 rounded-lg ${bgColor} ${textColor} border ${borderColor} flex items-center justify-center shadow-lg transition-all duration-300`}
        title={`${t('orders.costPercentage')}: ${percentage}% (${costValue.toLocaleString()} / ${quotationTotal.toLocaleString()})`}
      >
        <span className="text-[12px] leading-none font-black tracking-tight">{percentage}%</span>
      </motion.div>
      <span className="text-[7px] font-black text-blue-600 uppercase tracking-tighter group-hover:text-blue-700 transition-colors">
        {t('orders.costs')}
      </span>
    </div>
  );
};

interface ProgressStatusIconProps {
  isAr: boolean;
  progress: number;
  variant?: 'default' | 'liquid';
}

export const ProgressStatusIcon: React.FC<ProgressStatusIconProps> = ({ 
  isAr, 
  progress,
  variant = 'default'
}) => {
  const { t } = useTranslation();
  const normalizedProgress = Math.max(0, Math.min(100, progress));
  
  // Color coding based on progress percentage
  let bgColor = 'bg-gray-100';
  let textColor = 'text-gray-500';
  let borderColor = 'border-gray-200';
  let liquidColor = '#9ca3af';
  let liquidTextColor = '#6b7280';
  
  if (normalizedProgress === 0) {
    bgColor = 'bg-gray-50';
    textColor = 'text-gray-300';
    borderColor = 'border-gray-200';
  } else if (normalizedProgress < 30) {
    bgColor = 'bg-red-50';
    textColor = 'text-red-500';
    borderColor = 'border-red-200';
    liquidColor = 'var(--zanoun-danger)';
    liquidTextColor = 'var(--zanoun-danger)';
  } else if (normalizedProgress < 70) {
    bgColor = 'bg-orange-50';
    textColor = 'text-orange-500';
    borderColor = 'border-orange-200';
    liquidColor = '#f97316';
    liquidTextColor = '#ea580c';
  } else if (normalizedProgress < 100) {
    bgColor = 'bg-blue-50';
    textColor = 'text-blue-500';
    borderColor = 'border-blue-200';
    liquidColor = '#702638';
    liquidTextColor = '#702638';
  } else {
    bgColor = 'bg-emerald-500';
    textColor = 'text-white';
    borderColor = 'border-emerald-600';
    liquidColor = 'var(--zanoun-success-solid)';
    liquidTextColor = '#14532D';
  }

  return (
    <div className="flex flex-col items-center gap-1 group">
      <motion.div 
        whileHover={{ scale: 1.1 }}
        className={`relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border shadow-lg transition-all duration-300 ${
          variant === 'liquid'
            ? `bg-white ${borderColor}`
            : `${bgColor} ${textColor} ${borderColor}`
        }`}
        title={`${t('orders.progressLabel')}: ${variant === 'liquid' ? normalizedProgress : progress}%`}
      >
        {variant === 'liquid' && normalizedProgress > 0 && (
          <motion.div
            className="absolute inset-x-0 bottom-0"
            initial={false}
            animate={{ height: `${normalizedProgress}%` }}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
            style={{ backgroundColor: liquidColor, opacity: 0.24 }}
          >
            <motion.div
              className="absolute -top-1 left-[-20%] h-2 w-[140%] rounded-[50%]"
              animate={{ x: ['-5%', '0%', '-5%'] }}
              transition={{ duration: 2.4, ease: 'easeInOut', repeat: Infinity }}
              style={{ backgroundColor: liquidColor, opacity: 0.9 }}
            />
          </motion.div>
        )}
        <span
          className="relative z-10 text-[12px] leading-none font-black tracking-tight"
          style={variant === 'liquid' ? { color: liquidTextColor } : undefined}
        >
          {variant === 'liquid' ? normalizedProgress : progress}%
        </span>
      </motion.div>
      <span className="text-[7px] font-black text-gray-500 uppercase tracking-tighter group-hover:text-gray-700 transition-colors">
        {t('orders.progressLabel')}
      </span>
    </div>
  );
};

interface OrderItemsStatusProps {
  items: PurchaseRequestItem[];
  isAr: boolean;
  size?: number;
  displayMode?: 'icons' | 'text';
}

export const OrderItemsStatus: React.FC<OrderItemsStatusProps> = ({ 
  items, 
  isAr,
  size = 12,
  displayMode = 'icons'
}) => {
  const { t } = useTranslation();
  
  return (
    <div className={`${displayMode === 'text' ? 'flex w-full flex-col items-stretch gap-0 p-0' : 'grid grid-cols-5 gap-1 justify-items-center p-1 w-full items-center'}`}>
      {items.map((item, idx) => {
        const legacyItemName = 'name' in item && typeof item.name === 'string' ? item.name : '';
        const itemName = item.itemName || legacyItemName || '-';
        const isPriced = (item.totalCost || 0) > 0;
        const isReceived = item.isReceived;
        const issuedQuantity = Math.min(item.quantity, Math.max(0, Number(item.issuedQuantity) || 0));
        const isIssued = Boolean(item.isIssued || (item.quantity > 0 && issuedQuantity >= item.quantity));
        const isPartiallyIssued = issuedQuantity > 0 && !isIssued;
        const status = item.status;
        const availableQuantity = Math.max(0, Number(item.availableQty) || 0);
        const isAvailable = isReceived || status === 'available' || status === 'partial' || availableQuantity > 0 || isPartiallyIssued;
        const isReceivedStatus = isIssued;
        const statusLabel = isIssued
          ? (isAr ? 'مستلم' : 'Received')
          : isAvailable
            ? (isAr ? 'متوفر' : 'Available')
            : (isAr ? 'غير متوفر' : 'Unavailable');

        const colorClass = isReceivedStatus
          ? getStatusColorClass('completed')
          : isAvailable
            ? getStatusColorClass('pending')
            : getStatusColorClass('unavailable');

        if (displayMode === 'text') {
          return (
            <div
              key={`order-item-text-${item.id ?? idx}-${(item.itemName || '').toString().replace(/\s+/g, '-').toLowerCase()}`}
              dir={isAr ? 'rtl' : 'ltr'}
              className={`flex w-full items-center gap-1 px-1 py-0.5 text-[9px] font-bold leading-tight ${colorClass}`}
              title={`${itemName} (${item.quantity} ${item.unit}): ${statusLabel}`}
            >
              <span className="w-8 shrink-0 text-center tabular-nums">
                {Number(item.quantity || 0).toLocaleString(isAr ? 'ar-EG' : 'en-US')}
              </span>
              <span className="min-w-0 flex-1 break-words text-right">{itemName}</span>
              <span className="w-14 shrink-0 text-center whitespace-nowrap">({statusLabel})</span>
            </div>
          );
        }

        return (
          <motion.div 
            key={`order-item-${item.id ?? idx}-${(item.itemName || '').toString().replace(/\s+/g, '-').toLowerCase()}`}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: idx * 0.05 }}
            className={`w-5 h-5 rounded-md border-2 ${colorClass} flex items-center justify-center text-[9px] font-black shadow-sm transition-all duration-300 hover:scale-125 cursor-help relative group`}
            title={`${itemName} (${item.quantity} ${item.unit}): ${
              isIssued ? t('orders.issued') :
              isPartiallyIssued ? `${t('orders.partial')} ${issuedQuantity}/${item.quantity}` :
              isReceived ? t('orders.status_received') : 
              status === 'available' ? t('orders.available') : 
              status === 'partial' ? t('orders.partial') : 
              status === 'not_available' ? t('orders.not_available') : 
              isPriced ? t('orders.priced') : t('orders.status_pending')
            }`}
          >
            {item.quantity > 1 ? (
              <span className="drop-shadow-sm">{item.quantity}</span>
            ) : (
              <div className="w-1 h-1 rounded-full bg-white/40" />
            )}
            
            <div className={`absolute bottom-full mb-2 ${isAr ? 'right-1/2 translate-x-1/2' : 'left-1/2 -translate-x-1/2'} px-2 py-1 bg-gray-900 text-white text-[8px] rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-50 transition-opacity`}>
              {item.itemName} - {
                isIssued ? t('orders.issued') :
                isPartiallyIssued ? `${t('orders.partial')} ${issuedQuantity}/${item.quantity}` :
                isReceived ? t('orders.status_received') : 
                status === 'available' ? t('orders.available') : 
                status === 'partial' ? t('orders.partial') : 
                status === 'not_available' ? t('orders.not_available') : 
                isPriced ? t('orders.priced') : t('orders.status_pending')
              }
            </div>
          </motion.div>
        );
      })}
    </div>
  );
};

interface DaysLeftIndicatorProps {
  deadline: string;
  isAr: boolean;
  calculateDaysLeft: (deadline: string) => number;
}

export const DaysLeftIndicator: React.FC<DaysLeftIndicatorProps> = ({ 
  deadline, 
  isAr, 
  calculateDaysLeft 
}) => {
  const { t } = useTranslation();
  const daysLeft = calculateDaysLeft(deadline);
  const colorClass = getStatusColorClass(
    Number.isFinite(daysLeft) ? (daysLeft <= 0 ? 'overdue' : daysLeft === 1 ? 'pending' : 'completed') : null
  );
  return (
    <div className={`w-[80px] px-2 py-0.5 rounded-lg border text-[9px] font-bold flex items-center justify-center transition-all ${colorClass}`}>
      <span className="flex items-center gap-1">
        {daysLeft < 0 ? (
          <span className="font-black">{t('orders.overdue')}</span>
        ) : (
          <>
            <span className="font-black text-[10px]">{Number(daysLeft).toLocaleString('en-US')}</span>
            <span>{t('orders.daysLeft')}</span>
          </>
        )}
      </span>
    </div>
  );
};

interface OrderProductionSummaryProps {
  order: OperationOrder;
  isAr: boolean;
  formatOperationTime: (totalMinutes: number) => string;
  getSectionDisplayName: (name: string) => string;
}

export const OrderProductionSummary: React.FC<OrderProductionSummaryProps> = ({ 
  order, 
  isAr, 
  formatOperationTime,
  getSectionDisplayName
}) => {
  const { t } = useTranslation();
  const sectionTimings: Record<string, { start: number, end: number, workMinutes: number }> = {};
  let globalStart = Infinity;
  let globalEnd = 0;

  order.items.forEach(item => {
    item.sections.forEach(sect => {
      if (!sectionTimings[sect]) {
        sectionTimings[sect] = { start: Infinity, end: 0, workMinutes: 0 };
      }
      
      const start = item.actualStartTimestampPerSection?.[sect];
      const end = item.actualEndTimestampPerSection?.[sect];
      const minutes = item.workMinutesPerSection?.[sect] || 0;

      if (start && start < sectionTimings[sect].start) sectionTimings[sect].start = start;
      if (end && end > sectionTimings[sect].end) sectionTimings[sect].end = end;
      sectionTimings[sect].workMinutes += minutes;

      if (start && start < globalStart) globalStart = start;
      if (end && end > globalEnd) globalEnd = end;
    });
  });

  const activeSectionTimings = Object.entries(sectionTimings).filter(([_, data]) => data.start !== Infinity);
  if (activeSectionTimings.length === 0) return null;

  const formatDate = (ts: number) => ts && ts !== Infinity && ts > 0 
    ? new Date(ts).toLocaleString(isAr ? 'ar-EG' : 'en-US', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) 
    : '-';

  return (
    <div className="mt-3 p-4 neu-inset rounded-[30px] bg-blue-50/20 border border-blue-100/50 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 border-b border-blue-100 pb-4">
         <div className="flex flex-col gap-1">
            <span className="text-[8px] font-black text-gray-400 uppercase px-1 flex items-center gap-1"><Play size={10} className="text-emerald-500" /> {t('orders.start')}</span>
            <span className="text-[10px] font-black text-gray-700 bg-white/60 p-2 rounded-xl shadow-sm border border-white">
              {formatDate(globalStart)}
            </span>
         </div>
         <div className="flex flex-col gap-1">
            <span className="text-[8px] font-black text-gray-400 uppercase px-1 flex items-center gap-1"><Flag size={10} className="text-blue-500" /> {t('orders.complete')}</span>
            <span className="text-[10px] font-black text-gray-700 bg-white/60 p-2 rounded-xl shadow-sm border border-white">
              {formatDate(globalEnd)}
            </span>
         </div>
         <div className="flex flex-col gap-1">
            <span className="text-[8px] font-black text-gray-400 uppercase px-1 flex items-center gap-1"><Truck size={10} className="text-purple-500" /> {t('orders.deliveryDate')}</span>
            <span className="text-[10px] font-black text-purple-700 bg-purple-50/50 p-2 rounded-xl shadow-sm border border-purple-100">
              {formatDate(order.deliveryTimestamp || 0)}
            </span>
         </div>
         <div className="flex flex-col gap-1">
            <span className="text-[8px] font-black text-gray-400 uppercase px-1 flex items-center gap-1"><FileText size={10} className="text-orange-500" /> {t('orders.invoiceNumber')}</span>
            <span className="text-[10px] font-black text-orange-700 bg-orange-50/50 p-2 rounded-xl shadow-sm border border-orange-100">
              {order.invoiceNumber || '-'}
            </span>
         </div>
      </div>

      <div className="flex items-center gap-2 text-blue-600 font-black text-[10px] uppercase tracking-tight border-b border-blue-100 pb-1.5">
        <FileBarChart size={14} />
        {t('orders.monitoring')}
      </div>
      
      <div className="space-y-2">
        {activeSectionTimings.map(([sect, data], idx) => (
          <div key={`section-${order.id}-${sect}-${idx}`} className="grid grid-cols-4 gap-2 items-center p-2 bg-white/40 rounded-xl border border-white shadow-sm">
            <div className="col-span-1">
              <span className="text-[8px] font-black text-gray-400 uppercase block leading-none mb-0.5">{t('orders.dept')}</span>
              <span className="text-[10px] font-black text-blue-600 truncate block px-2 py-1 rounded-lg bg-blue-50 border border-blue-100 text-center">{getSectionDisplayName(sect)}</span>
            </div>
            <div className="col-span-1">
              <span className="text-[8px] font-black text-gray-400 uppercase block leading-none mb-0.5">{t('orders.start')}</span>
              <span className="text-[9px] font-black text-gray-700 tabular-nums">
                {formatDate(data.start)}
              </span>
            </div>
            <div className="col-span-1">
              <span className="text-[8px] font-black text-gray-400 uppercase block leading-none mb-0.5">{t('orders.end')}</span>
              <span className="text-[9px] font-black text-gray-700 tabular-nums">
                {data.end > 0 ? formatDate(data.end) : '-'}
              </span>
            </div>
            <div className="col-span-1 text-right">
              <span className="text-[8px] font-black text-emerald-500 uppercase block leading-none mb-0.5">{t('orders.dur')}</span>
              <span className="text-[10px] font-black text-emerald-600 tabular-nums">
                {formatOperationTime(data.workMinutes)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface LiveCountdownProps {
  item: OperationOrderItem;
  section: string;
}

export const LiveElapsedTimer: React.FC<{ item: OperationOrderItem; section: string }> = ({ item, section }) => {
  const now = useTimer();
  let accumulated = item.workMinutesPerSection?.[section] || 0;
  if (item.statusPerSection?.[section] === 'running') {
    const lastStart = item.lastStartTimestampPerSection?.[section] || now;
    accumulated += (now - lastStart) / (1000 * 60);
  }
  const h = Math.floor(accumulated / 60);
  const m = Math.floor(accumulated % 60);
  const s = Math.floor((accumulated * 60) % 60);
  return <span className="tabular-nums font-black">{h.toString().padStart(2, '0')}:{m.toString().padStart(2, '0')}:{s.toString().padStart(2, '0')}</span>;
};

export const LiveCountdown: React.FC<LiveCountdownProps> = ({ item, section }) => {
  const now = useTimer();
  const suggested = item.suggestedMinutesPerSection?.[section] || 0;
  if (suggested === 0) return null;
  let accumulated = item.workMinutesPerSection?.[section] || 0;
  if (item.statusPerSection?.[section] === 'running') {
    const lastStart = item.lastStartTimestampPerSection?.[section] || now;
    accumulated += (now - lastStart) / (1000 * 60);
  }
  const remainingMinutes = suggested - accumulated;
  const isOver = remainingMinutes <= 0;
  const absRemaining = Math.abs(remainingMinutes);
  const h = Math.floor(absRemaining / 60);
  const m = Math.floor(absRemaining % 60);
  const s = Math.floor((absRemaining * 60) % 60);
  const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return (
    <div className={`flex items-center gap-1 px-1.5 py-0.5 rounded-lg border shadow-inner transition-all ${
      isOver ? 'bg-red-50 text-red-600 border-red-200 animate-pulse' : 
      remainingMinutes < 10 ? 'bg-orange-50 text-orange-600 border-orange-200' : 'bg-emerald-50 text-emerald-600 border-emerald-100'
    }`}>
      <Hourglass size={10} className={isOver ? 'animate-spin' : ''} />
      <span className="text-[9px] font-black tabular-nums">{isOver ? `+ ${timeStr}` : timeStr}</span>
    </div>
  );
};
