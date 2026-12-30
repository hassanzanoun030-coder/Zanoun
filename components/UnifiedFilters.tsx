
import React, { useRef, useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData, useAppFilters} from '../AppContext';
import { useClickOutside } from '../hooks/useClickOutside';
import { uniqueByKey } from '../utils/arrayUtils';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, 
  Users2, 
  UserCheck, 
  CalendarRange, 
  ArrowUpDown, 
  SortAsc, 
  SortDesc, 
  RotateCcw,
  Calendar,
  CalendarClock,
  CheckCircle2,
  X,
  LayoutList,
  LayoutGrid,
  Play,
  Clock,
  Truck,
  Activity,
  DollarSign,
  Grid3X3,
  Grid2X2,
  StretchHorizontal,
  ClipboardList,
  Image as ImageIcon
} from 'lucide-react';
import { OrderFilterStatus } from '../types';
import ExpandableSearch from './common/ExpandableSearch';
import DisplayFilterSelect from './common/DisplayFilterSelect';

interface UnifiedFiltersProps {
  viewMode?: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'harmony' | 'sheet';
  setViewMode?: (mode: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'harmony' | 'sheet') => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export const UnifiedFilters: React.FC<UnifiedFiltersProps> = ({ 
  viewMode, 
  setViewMode, 
}) => {
  const { t } = useTranslation();
  const { settings, isAr, setSearchTerm, setClientFilter, setRepFilter, setStatusFilter, setDateRange, setSortBy, setSortOrder, sectionFilter, setSectionFilter, getSectionDisplayName } = useApp();
  const { sections, clients, salesReps, operationOrders } = useAppData();
  const { searchTerm, clientFilter, repFilter, statusFilter, dateRange, sortBy, sortOrder } = useAppFilters();

  const [showSortMenu, setShowSortMenu] = useState(false);
  const [showDateMenu, setShowDateMenu] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const sortButtonRef = useRef<HTMLButtonElement>(null);
  const dateButtonRef = useRef<HTMLButtonElement>(null);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);

  // حالة محلية للبحث لضمان استجابة فورية للحقل دون التأثير على الأداء العام
  const [localSearch, setLocalSearch] = useState(searchTerm);
  const [isSearching, setIsSearching] = useState(false);

  // مزامنة الحالة المحلية في حال تم مسح البحث من مكان آخر
  useEffect(() => {
    setLocalSearch(searchTerm);
  }, [searchTerm]);

  // تطبيق تقنية Debounce: تحديث حالة البحث العالمية بعد 500ms من التوقف عن الكتابة
  useEffect(() => {
    const needsSearch = localSearch !== searchTerm;
    if (needsSearch) {
      setIsSearching(true);
    }

    const timer = setTimeout(() => {
      if (needsSearch) setSearchTerm(localSearch);
      setIsSearching(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [localSearch, setSearchTerm, searchTerm]);

  const sortMenuRef = useRef<HTMLDivElement>(null);
  const dateMenuRef = useRef<HTMLDivElement>(null);

  useClickOutside(sortMenuRef, () => setShowSortMenu(false));
  useClickOutside(dateMenuRef, () => setShowDateMenu(false));

  const positionMenu = (button: HTMLButtonElement | null, width: number) => {
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const left = isAr
      ? Math.max(12, rect.right - width)
      : Math.min(window.innerWidth - width - 12, rect.left);
    setMenuPosition({ top: Math.min(rect.bottom + 8, window.innerHeight - 320), left });
  };

  const filterCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: operationOrders.length,
      running: 0,
      active: 0,
      pending: 0,
      completed: 0,
      delivered: 0
    };

    operationOrders.forEach(order => {
      const statuses = order.items.flatMap(i => Object.values(i.statusPerSection || {}));
      if (statuses.includes('running')) counts.running++;
      if (order.status !== 'completed' && order.status !== 'delivered') counts.active++;
      
      const hasStartedAny = statuses.some(s => s !== 'pending' && s !== 'waiting_purchases');
      if (order.status === 'pending' || (!hasStartedAny && order.status !== 'completed' && order.status !== 'delivered')) counts.pending++;
      
      if (order.status === 'completed') counts.completed++;
      if (order.status === 'delivered') counts.delivered++;
    });

    return counts;
  }, [operationOrders]);

  const statusButtons = [
    { id: 'delivered', label: t('orders.status_delivered'), icon: <Truck size={16} /> },
    { id: 'completed', label: t('orders.status_completed'), icon: <CheckCircle2 size={16} /> },
    { id: 'pending', label: t('orders.status_pending'), icon: <Clock size={16} /> },
    { id: 'running', label: t('orders.running'), icon: <Play size={16} /> },
    { id: 'active', label: t('orders.active'), icon: <Activity size={16} /> },
    { id: 'all', label: t('orders.all'), icon: <LayoutList size={16} /> },
  ];

  const viewModes = [
    { id: 'standard', icon: LayoutGrid, label: t('orders.view_standard') },
    { id: 'compact', icon: Grid2X2, label: t('orders.view_compact') },
    { id: 'list', icon: LayoutList, label: t('orders.view_list') },
    { id: 'table', icon: StretchHorizontal, label: t('orders.view_table') },
    { id: 'icon', icon: ImageIcon, label: t('orders.view_icon') },
    { id: 'harmony', icon: Grid3X3, label: t('orders.view_harmony') },
    { id: 'sheet', icon: ClipboardList, label: t('orders.view_sheet') }
  ] as const;

  return (
    <div className={`flex flex-wrap items-center gap-2 md:gap-3 w-full ${isAr ? 'flex-row-reverse' : 'flex-row'}`}>
      <DisplayFilterSelect
        value={statusFilter}
        onChange={(value) => setStatusFilter(value as OrderFilterStatus)}
        ariaLabel={isAr ? 'فلتر حالة أوامر التشغيل' : 'Operation order status filter'}
        isAr={isAr}
        options={statusButtons.map((button) => ({
          value: button.id,
          label: button.label,
          icon: button.icon,
          count: filterCounts[button.id] || 0
        }))}
      />

      <div className={`flex items-center gap-2 ${isAr ? 'mr-auto' : 'ml-auto'}`}>
        {/* Sort Menu */}
        <div className="relative" ref={sortMenuRef}>
          <button 
            ref={sortButtonRef}
            onClick={() => { positionMenu(sortButtonRef.current, 240); setShowSortMenu(!showSortMenu); setShowDateMenu(false); }}
            className={`neu-button p-2 rounded-xl transition-all flex items-center justify-center ${sortBy !== 'registration' || sortOrder ? 'neu-inset text-blue-600' : 'text-gray-400'}`}
            title={t('orders.sortBy')}
          >
            <ArrowUpDown size={18} />
          </button>

          <AnimatePresence>
            {showSortMenu && createPortal(
              <motion.div 
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                ref={sortMenuRef}
                style={{ position: 'fixed', top: menuPosition.top, left: menuPosition.left, zIndex: 2147483647, width: 240 }}
                className="p-4 neu-flat rounded-2xl bg-white/95 backdrop-blur-md border border-white/20 shadow-2xl"
              >
                <div className="flex flex-col gap-4">
                  <div className="space-y-2">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('orders.sortBy')}</span>
                    <div className="flex flex-col gap-1">
                      <button 
                        onClick={() => { setSortBy('registration'); setShowSortMenu(false); }}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${sortBy === 'registration' ? 'bg-blue-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50'}`}
                      >
                        <div className="flex items-center gap-2">
                          <CalendarClock size={14} />
                          {t('orders.registrationDate')}
                        </div>
                        {sortBy === 'registration' && <CheckCircle2 size={12} />}
                      </button>
                      <button 
                        onClick={() => { setSortBy('deadline'); setShowSortMenu(false); }}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${sortBy === 'deadline' ? 'bg-blue-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50'}`}
                      >
                        <div className="flex items-center gap-2">
                          <Calendar size={14} />
                          {t('orders.deadline')}
                        </div>
                        {sortBy === 'deadline' && <CheckCircle2 size={12} />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-gray-100 pt-3">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('orders.order')}</span>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => { setSortOrder('asc'); setShowSortMenu(false); }}
                        className={`flex-1 flex flex-col items-center gap-1 p-2 rounded-xl transition-all ${sortOrder === 'asc' ? 'bg-blue-50 text-blue-600' : 'text-gray-400 hover:bg-gray-50'}`}
                      >
                        <SortAsc size={16} />
                        <span className="text-[8px] font-black uppercase">{t('orders.asc')}</span>
                      </button>
                      <button 
                        onClick={() => { setSortOrder('desc'); setShowSortMenu(false); }}
                        className={`flex-1 flex flex-col items-center gap-1 p-2 rounded-xl transition-all ${sortOrder === 'desc' ? 'bg-blue-50 text-blue-600' : 'text-gray-400 hover:bg-gray-50'}`}
                      >
                        <SortDesc size={16} />
                        <span className="text-[8px] font-black uppercase">{t('orders.desc')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>,
              document.body
            )}
          </AnimatePresence>
        </div>

        {/* Filter Menu */}
        <div className="relative" ref={dateMenuRef}>
          <button 
            ref={dateButtonRef}
            onClick={() => { positionMenu(dateButtonRef.current, 300); setShowDateMenu(!showDateMenu); setShowSortMenu(false); }}
            className={`neu-button p-2 rounded-xl transition-all flex items-center justify-center ${(clientFilter || repFilter || dateRange.from) ? 'neu-inset text-emerald-600' : 'text-gray-400'}`}
            title={t('orders.filters')}
          >
            <CalendarRange size={18} />
          </button>

          <AnimatePresence>
            {showDateMenu && createPortal(
              <motion.div 
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                ref={dateMenuRef}
                style={{ position: 'fixed', top: menuPosition.top, left: menuPosition.left, zIndex: 2147483647, width: 300 }}
                className="p-4 neu-flat rounded-2xl bg-white/95 backdrop-blur-md border border-white/20 shadow-2xl"
              >
                <div className="flex flex-col gap-4">
                  <div className="space-y-2">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('orders.client')}</span>
                    <select 
                      value={clientFilter || ''} 
                      onChange={(e) => setClientFilter(e.target.value || null)}
                      className="w-full p-2 rounded-xl bg-white border border-gray-200 text-xs font-bold outline-none focus:border-blue-500 transition-all"
                    >
                      <option value="">{t('orders.allClients')}</option>
                      {uniqueByKey(clients, c => c.name).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('orders.representative')}</span>
                    <select 
                      value={repFilter || ''} 
                      onChange={(e) => setRepFilter(e.target.value || null)}
                      className="w-full p-2 rounded-xl bg-white border border-gray-200 text-xs font-bold outline-none focus:border-blue-500 transition-all"
                    >
                      <option value="">{t('orders.allReps')}</option>
                      {uniqueByKey(salesReps, r => r.name).map(r => <option key={r.id} value={r.name}>{r.name}</option>)}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('orders.dateRange')}</span>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <span className="text-[8px] font-black text-gray-400 uppercase px-1">{t('orders.from')}</span>
                        <input 
                          type="date" 
                          value={dateRange.from || ''} 
                          onChange={(e) => setDateRange({ ...dateRange, from: e.target.value || null })}
                          className="w-full p-1.5 rounded-lg bg-white border border-gray-200 text-[10px] font-bold outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[8px] font-black text-gray-400 uppercase px-1">{t('orders.to')}</span>
                        <input 
                          type="date" 
                          value={dateRange.to || ''} 
                          onChange={(e) => setDateRange({ ...dateRange, to: e.target.value || null })}
                          className="w-full p-1.5 rounded-lg bg-white border border-gray-200 text-[10px] font-bold outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <button 
                    onClick={() => {
                      setClientFilter(null);
                      setRepFilter(null);
                      setDateRange({ from: null, to: null });
                    }}
                    className="w-full py-2 flex items-center justify-center gap-2 text-red-500 hover:bg-red-50 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest"
                  >
                    <RotateCcw size={14} />
                    {t('orders.clearFilters')}
                  </button>
                </div>
              </motion.div>,
              document.body
            )}
          </AnimatePresence>
        </div>

        {/* View Mode Toggle */}
        {viewMode && setViewMode && (
          <div className="flex p-1 neu-inset rounded-2xl gap-1">
            {viewModes.map(mode => (
              <button
                key={mode.id}
                onClick={() => setViewMode(mode.id)}
                className={`p-1.5 rounded-lg transition-all flex items-center justify-center ${viewMode === mode.id ? 'neu-button text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
                title={mode.label}
              >
                <mode.icon size={16} />
              </button>
            ))}
          </div>
        )}

      </div>
      </div>
      <ExpandableSearch value={localSearch} onChange={(v) => { setLocalSearch(v); if (!v) setSearchTerm(''); }} placeholder={t('orders.searchPlaceholder')} />
    </div>
  );
};
