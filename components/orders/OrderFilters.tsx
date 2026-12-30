
import React, { useRef, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp, useAppFilters, useAppData } from '../../AppContext';
import { useClickOutside } from '../../hooks/useClickOutside';
import { 
  Users2, 
  UserCheck, 
  CalendarRange, 
  ArrowUpDown, 
  SortAsc, 
  SortDesc, 
  RotateCcw,
  CalendarClock,
  CheckCircle2,
  LayoutList,
  LayoutGrid,
  Play,
  Clock,
  Truck,
  Activity,
  Hourglass,
  Flag,
  DollarSign,
  Grid3X3,
  Grid2X2,
  StretchHorizontal,
  ClipboardList,
  Image as ImageIcon,
  Filter,
} from 'lucide-react';
import { OrderFilterStatus } from '../../types';
import QuickDateFilter from '../common/QuickDateFilter';
import DisplayFilterSelect from '../common/DisplayFilterSelect';
import ExpandableSearch from '../common/ExpandableSearch';

interface OrderFiltersProps {
  viewMode?: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'harmony' | 'sheet';
  setViewMode?: (mode: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'harmony' | 'sheet') => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  searchTerm?: string;
  setSearchTerm?: (term: string) => void;
  clientFilter?: string | null;
  setClientFilter?: (filter: string | null) => void;
  repFilter?: string | null;
  setRepFilter?: (filter: string | null) => void;
  statusFilter?: OrderFilterStatus;
  setStatusFilter?: (filter: OrderFilterStatus) => void;
  filterCounts?: Record<string, number>;
  dateRange?: { from: string; to: string };
  setDateRange?: (range: { from: string; to: string }) => void;
  dateMode?: 'registration' | 'scheduled_delivery' | 'actual_delivery';
  setDateMode?: (mode: 'registration' | 'scheduled_delivery' | 'actual_delivery') => void;
  sortBy?: 'date' | 'registration' | 'deadline' | 'total' | 'client' | 'status' | 'progress' | 'orderNumber';
  setSortBy?: (by: 'date' | 'registration' | 'deadline' | 'total' | 'client' | 'status' | 'progress' | 'orderNumber') => void;
  sortOrder?: 'asc' | 'desc' | null;
  setSortOrder?: (order: 'asc' | 'desc' | null) => void;
  hideCalendarDateModeFilter?: boolean;
}

export const OrderFilters: React.FC<OrderFiltersProps> = ({ 
  viewMode, 
  setViewMode, 
  searchTerm: propsSearchTerm,
  setSearchTerm: propsSetSearchTerm,
  clientFilter: propsClientFilter,
  setClientFilter: propsSetClientFilter,
  repFilter: propsRepFilter,
  setRepFilter: propsSetRepFilter,
  statusFilter: propsStatusFilter,
  setStatusFilter: propsSetStatusFilter,
  filterCounts: propsFilterCounts,
  dateRange: propsDateRange,
  setDateRange: propsSetDateRange,
  dateMode: propsDateMode,
  setDateMode: propsSetDateMode,
  sortBy: propsSortBy,
  setSortBy: propsSetSortBy,
  sortOrder: propsSortOrder,
  setSortOrder: propsSetSortOrder,
  hideCalendarDateModeFilter = false
}) => {
  const { t } = useTranslation();
  const appContext = useApp();
  const filtersCtx = useAppFilters();
  
  // Use props if provided, otherwise fallback to AppContext
  const searchTerm = propsSearchTerm !== undefined ? propsSearchTerm : filtersCtx.searchTerm;
  const setSearchTerm = propsSetSearchTerm || appContext.setSearchTerm;
  const clientFilter = propsClientFilter !== undefined ? propsClientFilter : filtersCtx.clientFilter;
  const setClientFilter = propsSetClientFilter || appContext.setClientFilter;
  const repFilter = propsRepFilter !== undefined ? propsRepFilter : filtersCtx.repFilter;
  const setRepFilter = propsSetRepFilter || appContext.setRepFilter;
  const statusFilter = propsStatusFilter !== undefined ? propsStatusFilter : filtersCtx.statusFilter;
  const setStatusFilter = propsSetStatusFilter || appContext.setStatusFilter;
  const dateRange = propsDateRange !== undefined ? propsDateRange : filtersCtx.dateRange;
  const setDateRange = propsSetDateRange || appContext.setDateRange;
  const dateMode = propsDateMode !== undefined ? propsDateMode : 'registration';
  const setDateMode = propsSetDateMode;
  const sortBy = propsSortBy !== undefined ? propsSortBy : filtersCtx.sortBy;
  const setSortBy = propsSetSortBy || appContext.setSortBy;
  const sortOrder = propsSortOrder !== undefined ? propsSortOrder : filtersCtx.sortOrder;
  const setSortOrder = propsSetSortOrder || appContext.setSortOrder;

  const { 
    settings,
    isAr,
    sectionFilter, setSectionFilter,
    getSectionDisplayName  } = appContext;  const { sections, clients, salesReps, operationOrders } = useAppData();

  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const advancedFiltersRef = useRef<HTMLDivElement>(null!);

  useClickOutside(advancedFiltersRef, () => setShowAdvancedFilters(false));

  const getOrderDateKey = (order: any) => {
    const parseDateKey = (value?: string | number | null) => {
      if (value === undefined || value === null) return null;
      if (typeof value === 'number') {
        const date = new Date(value);
        return isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
      }
      const text = String(value).trim();
      const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
      if (match) return match[1];
      const date = new Date(text);
      return isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
    };

    if (dateMode === 'scheduled_delivery') {
      return parseDateKey(order.deadline);
    } else if (dateMode === 'actual_delivery') {
      return parseDateKey(order.deliveryTimestamp ?? order.deliveryDate);
    }

    return parseDateKey(order.registrationTimestamp ?? order.registrationDate);
  };

  const filteredOrdersForCounts = useMemo(() => {
    return operationOrders.filter(o => {
      if (o.mergedIntoId) return false;
      
      const matchesSearch = o.clientName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            o.id.includes(searchTerm) || 
                            (o.representative && o.representative.toLowerCase().includes(searchTerm.toLowerCase())) ||
                            (o.quotationId && o.quotationId.includes(searchTerm)) ||
                            o.items.some(i => i.itemName.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const orderDateKey = getOrderDateKey(o);
      const matchesDate = orderDateKey ? (
        (!dateRange.from || orderDateKey >= dateRange.from) &&
        (!dateRange.to || orderDateKey <= dateRange.to)
      ) : false;

      const matchesClient = !clientFilter || o.clientName === clientFilter;
      const matchesRep = !repFilter || o.representative === repFilter;

      return matchesSearch && matchesDate && matchesClient && matchesRep;
    });
  }, [operationOrders, searchTerm, dateRange, clientFilter, repFilter, dateMode]);

  const filterCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: filteredOrdersForCounts.length,
      running: 0,
      in_progress: 0,
      active: 0,
      pending: 0,
      completed: 0,
      delivered: 0
    };

    filteredOrdersForCounts.forEach(order => {
      const statuses = order.items.flatMap(i => Object.values(i.statusPerSection || {}));
      if (statuses.includes('running')) counts.running++;
      if (order.status === 'in_progress') counts.in_progress++;
      if (order.status !== 'completed' && order.status !== 'delivered') counts.active++;
      
      const hasStartedAny = statuses.some(s => s !== 'pending' && s !== 'waiting_purchases');
      if (order.status === 'pending' || (!hasStartedAny && order.status !== 'completed' && order.status !== 'delivered')) counts.pending++;
      
      if (order.status === 'completed') counts.completed++;
      if (order.status === 'delivered') counts.delivered++;
    });

    return counts;
  }, [filteredOrdersForCounts]);
  const displayedFilterCounts = propsFilterCounts || filterCounts;

  const statusButtons = [
    { id: 'all', label: t('orders.all'), icon: <LayoutList size={14} /> },
    { id: 'active', label: t('orders.active'), icon: <Activity size={14} /> },
    { id: 'running', label: t('orders.running'), icon: <Play size={14} /> },
    { id: 'in_progress', label: t('orders.status_in_progress'), icon: <Flag size={14} /> },
    { id: 'pending', label: t('orders.status_pending'), icon: <Hourglass size={14} /> },
    { id: 'completed', label: t('orders.status_completed'), icon: <CheckCircle2 size={14} /> },
    { id: 'delivered', label: t('orders.status_delivered'), icon: <Truck size={14} /> },
  ];

  return (
    <div className={`flex-1 flex items-center gap-2 h-full min-w-0 max-w-full ${isAr ? 'flex-row-reverse' : 'flex-row'} overflow-x-auto overflow-y-visible no-scrollbar`}>
      {/* Status Filter */}
      <DisplayFilterSelect
        value={statusFilter}
        onChange={(value) => setStatusFilter(value as OrderFilterStatus)}
        ariaLabel={isAr ? 'فلتر حالة أوامر التشغيل' : 'Operation order status filter'}
        isAr={isAr}
        options={statusButtons.map((button) => ({
          value: button.id,
          label: button.label,
          icon: button.icon,
          count: displayedFilterCounts[button.id] || 0
        }))}
      />

      {/* Date Mode Filter - Only show when not hiding */}
      {setDateMode && !hideCalendarDateModeFilter && (
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-white/50 border border-gray-200/60 neu-inset shrink-0">
          <button
            type="button"
            onClick={() => setDateMode('registration')}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black transition-all whitespace-nowrap ${dateMode === 'registration' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-blue-600'}`}
            title={isAr ? 'تاريخ التسجيل' : 'Registration date'}
          >
            {isAr ? 'تاريخ التسجيل' : 'Registration'}
          </button>
          <button
            type="button"
            onClick={() => setDateMode('scheduled_delivery')}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black transition-all whitespace-nowrap ${dateMode === 'scheduled_delivery' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-blue-600'}`}
            title={isAr ? 'تاريخ التسليم المسجل' : 'Scheduled delivery'}
          >
            {isAr ? 'التسليم المسجل' : 'Scheduled'}
          </button>
          <button
            type="button"
            onClick={() => setDateMode('actual_delivery')}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black transition-all whitespace-nowrap ${dateMode === 'actual_delivery' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-blue-600'}`}
            title={isAr ? 'تاريخ التسليم الفعلي' : 'Actual delivery'}
          >
            {isAr ? 'التسليم الفعلي' : 'Actual'}
          </button>
        </div>
      )}

      {/* Quick Date Filter */}
      <div className="shrink-0 flex items-center gap-2">
        <QuickDateFilter currentRange={dateRange} onChange={(r) => setDateRange(r)} />
      </div>

      <ExpandableSearch
        value={searchTerm}
        onChange={setSearchTerm}
        placeholder={t('orders.searchPlaceholder')}
      />
    </div>
  );
};
