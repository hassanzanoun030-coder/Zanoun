
import React, { useMemo, useEffect, useState, useDeferredValue, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  DollarSign, 
  BarChart3,
  CalendarRange,
  Activity,
  RotateCcw,
  Zap,
  Clock,
  CheckCircle,
  Truck,
  UserCheck,
  ShoppingBag,
  Package,
  PackageCheck,
  X,
  Cpu,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Grid2X2,
  Grid3X3,
  List,
  Table,
  Square,
  TrendingUp,
  Users2,
  Plus
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Legend,
  Cell
} from 'recharts';
import { useApp, useAppData, useAppFilters} from '../AppContext';
import StatCard from '../components/StatCard';
import { OrderModals } from '../components/orders/OrderModals';
import { OperationOrder } from '../types';
import { getEmployeeWorkPeriodState } from '../src/utils/employeeUtils';
import { getStatusColorClass } from '../utils/statusColors';

interface SalesProps {
  isSubPage?: boolean;
  initialTab?: 'monitoring' | 'internal' | 'dashboard';
}

const Sales: React.FC<SalesProps> = ({ isSubPage, initialTab = 'monitoring' }) => {
  const { t } = useTranslation();
  const { setSubHeaderContent, setSubHeaderActions, setPageTitleContent, setIsHeaderHidden, settings, updateSettings, refreshOperationOrders, refreshQuotations, refreshPurchaseRequests, refreshMaintenanceRequests, refreshPurchaseOrders, refreshAttendance, refreshEmployees, refreshSections, refreshClients, refreshProducts, refreshSalesReps, fetchOperationOrdersPaginated, setDateRange, setSortBy, setSortOrder, isAr, getSectionDisplayName, setOrderToEditId, setMainTab, setPurchaseRequestToViewId, setReturnToTabOnClose } = useApp();
  const { operationOrders, quotations, salesReps, sections, employees, attendance, purchaseRequests, maintenanceRequests, purchaseOrders } = useAppData();
  const { dateRange, searchTerm, clientFilter, repFilter, statusFilter, sortBy, sortOrder } = useAppFilters();

  const [activeTab, setActiveTab] = useState<'monitoring' | 'internal' | 'dashboard'>(initialTab);
  const [selectedRep, setSelectedRep] = useState<string | null>(null);
  const [repOrdersData, setRepOrdersData] = useState<any[]>([]);
  const [repOrdersTotal, setRepOrdersTotal] = useState(0);
  const [repOrdersPage, setRepOrdersPage] = useState(1);
  const [isRepOrdersLoading, setIsRepOrdersLoading] = useState(false);
  const repOrdersLimit = 10;

  const calculateDaysLeft = useCallback((deadline: string) => {
    if (!deadline) return 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dead = new Date(deadline);
    if (isNaN(dead.getTime())) return 0;
    dead.setHours(0, 0, 0, 0);
    const diffTime = dead.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }, []);

  useEffect(() => {
    if (selectedRep) {
      const fetchRepOrders = async () => {
        setIsRepOrdersLoading(true);
        try {
          const result = await fetchOperationOrdersPaginated(repOrdersPage, repOrdersLimit, {
            repFilter: selectedRep,
            searchTerm,
            dateRange,
            statusFilter,
            sortBy,
            sortOrder
          });
          setRepOrdersData(result.data || []);
          setRepOrdersTotal(result.total || 0);
          setIsRepOrdersLoading(false);
        } catch (err) {
          console.error('Failed to fetch rep orders:', err);
          setIsRepOrdersLoading(false);
        }
      };

      fetchRepOrders();
    } else {
      setRepOrdersData([]);
      setRepOrdersTotal(0);
      setRepOrdersPage(1);
    }
  }, [selectedRep, repOrdersPage, searchTerm, dateRange, statusFilter, sortBy, sortOrder, fetchOperationOrdersPaginated]);

  const handleRepSelect = (repName: string) => {
    setSelectedRep(repName);
    setRepOrdersPage(1);
  };
  const [showReceiptDetails, setShowReceiptDetails] = useState<string | null>(null);
  const [showStatusDetails, setShowStatusDetails] = useState<string | null>(null);
  const [showOrderStatusDetails, setShowOrderStatusDetails] = useState<OperationOrder | null>(null);
  const formatDateTime = useCallback((ts?: number) => {
    if (!ts) return '-';
    const d = new Date(ts);
    return d.toLocaleString(isAr ? 'ar-EG' : 'en-US', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }, [isAr]);

  const getFullReceiptDate = (order: any) => {
    const dates = order.items
      .map((i: any) => i.receiptDate)
      .filter(Boolean) as string[];
    if (dates.length === 0) return null;
    return dates.sort().reverse()[0];
  };

  const getSectionCompletionDates = (order: any) => {
    const sectionDates: Record<string, number> = {};
    order.items.forEach((item: any) => {
      if (item.actualEndTimestampPerSection) {
        Object.entries(item.actualEndTimestampPerSection).forEach(([sectionId, timestamp]) => {
          if (!sectionDates[sectionId] || (timestamp as number) > sectionDates[sectionId]) {
            sectionDates[sectionId] = timestamp as number;
          }
        });
      }
    });
    return sectionDates;
  };

  const getFullCompletionDate = (order: any) => {
    if (order.endDate) return order.endDate;
    const sectionDates = Object.values(getSectionCompletionDates(order));
    if (sectionDates.length === 0) return null;
    const maxTimestamp = Math.max(...(sectionDates as number[]));
    return new Date(maxTimestamp).toLocaleDateString(isAr ? 'ar-EG' : 'en-US');
  };

  const getStatusBadge = (status: string) => {
    const label = isAr ? (
      status === 'pending' ? 'قيد الانتظار' :
      status === 'in_progress' ? 'قيد التنفيذ' :
      status === 'completed' ? 'مكتمل' :
      status === 'delivered' ? 'تم التسليم' :
      status === 'delayed' ? 'متأخر' :
      status
    ) : (
      status === 'pending' ? 'Pending' :
      status === 'in_progress' ? 'In Progress' :
      status === 'completed' ? 'Completed' :
      status === 'delivered' ? 'Delivered' :
      status === 'delayed' ? 'Delayed' :
      status.replace('_', ' ')
    );

    const classes = getStatusColorClass(status);

    return (
      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${classes}`}>
        {label}
      </span>
    );
  };

  const getOrderTypeLabel = (type?: string) => {
    if (type === 'sample') return isAr ? 'عينة' : 'Sample';
    return isAr ? 'طلب' : 'Order';
  };

  const getOrderValueLabel = (order: OperationOrder) => {
    const value = getOrderValue(order);
    return value ? `${value.toLocaleString()} ${settings.currency}` : '-';
  };

  const getOrderValue = useCallback((order: OperationOrder) => {
    if (!order) return 0;
    if (order.quotationTotal != null) return order.quotationTotal;
    if (order.totalPrice != null) return order.totalPrice;
    const items = order.items || [];
    const sum = items.reduce((acc: number, item: any) => {
      const qty = item.quantity ?? 1;
      const itemTotal = (item.net ?? item.totalCost ?? (item.price ? item.price * qty : (item.unitPrice ? item.unitPrice * qty : 0))) || 0;
      return acc + itemTotal;
    }, 0);
    return sum;
  }, []);

  const getOrderSectionsLabel = (order: OperationOrder) => {
    const sectionsList = Array.from(new Set(order.items.flatMap(item => item.sections || [])));
    return sectionsList.length ? sectionsList.join(', ') : '-';
  };

  const dashboardViewMode = settings.dashboardViewMode || 'standard';

  const [isRefreshing, setIsRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        refreshOperationOrders(),
        refreshQuotations(),
        refreshPurchaseRequests(),
        refreshMaintenanceRequests(),
        refreshPurchaseOrders(),
        refreshAttendance(),
        refreshEmployees(),
        refreshSections(),
        refreshClients(),
        refreshProducts(),
        refreshSalesReps()
      ]);
    } catch (error) {
      console.error('Refresh error:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [
    refreshOperationOrders, 
    refreshQuotations, 
    refreshPurchaseRequests, 
    refreshMaintenanceRequests, 
    refreshPurchaseOrders, 
    refreshAttendance, 
    refreshEmployees, 
    refreshSections, 
    refreshClients, 
    refreshProducts, 
    refreshSalesReps
  ]);

  useEffect(() => {
    if (isSubPage) return;

    setSubHeaderContent(
      <div className="flex items-center justify-between gap-4 flex-1 w-full overflow-x-auto no-scrollbar py-1">
        <div className="flex items-center gap-4">
          <div className="fc-page-tabs flex items-center gap-1 bg-white/40 p-1 rounded-2xl neu-inset shrink-0">
            <button 
              onClick={() => setActiveTab('monitoring')} 
              className={`relative overflow-hidden px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'monitoring' ? 'bg-white text-blue-600 shadow-sm' : 'neu-button text-gray-400 hover:text-blue-600'
              }`}
              style={{ fontFamily: settings.menuFont, minHeight: 'var(--list-item-height)' }}
            >
              {activeTab === 'monitoring' && (
                <motion.div
                  layoutId="sales-subheader-tab"
                  className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-3.5 bg-blue-500 rounded-full`}
                />
              )}
              <BarChart3 size={12} className={activeTab === 'monitoring' ? (isAr ? 'mr-1' : 'ml-1') : ''} />
              {t('factorySectionsMonitoringDashboard')}
            </button>
            <button 
              onClick={() => setActiveTab('internal')} 
              className={`relative overflow-hidden px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'internal' ? 'bg-white text-emerald-600 shadow-sm' : 'neu-button text-gray-400 hover:text-emerald-600'
              }`}
              style={{ fontFamily: settings.menuFont, minHeight: 'var(--list-item-height)' }}
            >
              {activeTab === 'internal' && (
                <motion.div
                  layoutId="sales-subheader-tab"
                  className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-3.5 bg-emerald-500 rounded-full`}
                />
              )}
              <DollarSign size={12} className={activeTab === 'internal' ? (isAr ? 'mr-1' : 'ml-1') : ''} />
              {t('internalSales')}
            </button>
            <button 
              onClick={() => setActiveTab('dashboard')} 
              className={`relative overflow-hidden px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'dashboard' ? 'bg-white text-purple-600 shadow-sm' : 'neu-button text-gray-400 hover:text-purple-600'
              }`}
              style={{ fontFamily: settings.menuFont, minHeight: 'var(--list-item-height)' }}
            >
              {activeTab === 'dashboard' && (
                <motion.div
                  layoutId="sales-subheader-tab"
                  className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-3.5 bg-purple-500 rounded-full`}
                />
              )}
              <TrendingUp size={12} className={activeTab === 'dashboard' ? (isAr ? 'mr-1' : 'ml-1') : ''} />
              {t('salesDashboard')}
            </button>
          </div>
        </div>

      </div>
    );

    return () => setSubHeaderContent(null);
  }, [isSubPage, activeTab, isAr, t, settings.menuFont, isRefreshing, handleRefresh, setSubHeaderContent]);

  useEffect(() => {
    if (isSubPage) {
      setSubHeaderActions(undefined);
      return;
    }

    setSubHeaderActions({
      sortFilter: {
        options: [
          { value: 'registration', label: isAr ? 'تاريخ التسجيل' : 'Registration date' },
          { value: 'deadline', label: isAr ? 'موعد الاستحقاق' : 'Due date' },
          { value: 'total', label: isAr ? 'الإجمالي' : 'Total' },
          { value: 'client', label: isAr ? 'العميل' : 'Client' },
          { value: 'status', label: isAr ? 'الحالة' : 'Status' },
          { value: 'progress', label: isAr ? 'نسبة الإنجاز' : 'Progress' }
        ],
        value: sortBy === 'registration' || sortBy === 'deadline' || sortBy === 'total' || sortBy === 'client' || sortBy === 'status' || sortBy === 'progress' ? sortBy : 'registration',
        order: sortOrder,
        onValueChange: (value: string) => {
          if (value === 'registration' || value === 'deadline' || value === 'total' || value === 'client' || value === 'status' || value === 'progress') {
            setSortBy(value);
          }
        },
        onOrderChange: setSortOrder
      }
    });
  }, [isSubPage, isAr, sortBy, sortOrder, setSortBy, setSortOrder, setSubHeaderActions]);

  useEffect(() => {
    if (!isSubPage && sortBy !== 'registration' && sortBy !== 'deadline' && sortBy !== 'total' && sortBy !== 'client' && sortBy !== 'status' && sortBy !== 'progress') setSortBy('registration');
  }, [isSubPage, sortBy, setSortBy]);

  useEffect(() => () => setSubHeaderActions(undefined), [setSubHeaderActions]);

  useEffect(() => {
    if (activeTab === 'internal' && selectedRep) {
      setPageTitleContent(
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setSelectedRep(null)}
            className="p-2 neu-button rounded-xl text-gray-500 hover:text-blue-500 transition-colors"
          >
            <ChevronLeft size={20} className={isAr ? 'rotate-180' : ''} />
          </button>
          <div className="flex flex-col">
            <h1 className="text-xl font-black text-gray-700">
              {t('internalSales')} - {selectedRep}
            </h1>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              {isAr ? 'عرض وتحليل طلبيات المندوب' : 'View and analyze representative orders'}
            </p>
          </div>
        </div>
      );
    } else {
      setPageTitleContent(
        <div className="flex flex-col">
          <h1 className="text-xl font-black text-gray-700">
            {activeTab === 'monitoring' ? t('factorySectionsMonitoringDashboard') : 
             activeTab === 'internal' ? t('internalSales') : 
             t('salesDashboard')}
          </h1>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
            {isAr ? 'إدارة وتحليل المبيعات والإنتاج' : 'Manage and analyze sales and production'}
          </p>
        </div>
      );
    }
    return () => setPageTitleContent(null);
  }, [setPageTitleContent, selectedRep, activeTab, isAr, t]);

  const isWithinRange = (dateStr: string | number) => {
    if (!dateRange.from && !dateRange.to) return true;
    if (!dateStr) return false;
    const text = typeof dateStr === 'string' ? dateStr.trim() : '';
    const isoMatch = text.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    const localDateMatch = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    const parsed = typeof dateStr === 'number'
      ? new Date(dateStr)
      : isoMatch
        ? new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))
        : localDateMatch
          ? new Date(Number(localDateMatch[3]), Number(localDateMatch[1]) - 1, Number(localDateMatch[2]))
          : new Date(text);
    if (Number.isNaN(parsed.getTime())) return false;
    const date = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    const from = dateRange.from;
    const to = dateRange.to;
    
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  };

  const deferredOperationOrders = useDeferredValue(operationOrders);
  const deferredAttendance = useDeferredValue(attendance);
  const deferredPurchaseRequests = useDeferredValue(purchaseRequests);
  const deferredMaintenanceRequests = useDeferredValue(maintenanceRequests);
  const deferredPurchaseOrders = useDeferredValue(purchaseOrders);

  const filteredOperationOrders = useMemo(() => {
    let filtered = deferredOperationOrders.filter(o => isWithinRange(o.registrationTimestamp || o.registrationDate));
    
    // Apply Status Filter
    if (statusFilter !== 'all') {
      if (statusFilter === 'running') {
        filtered = filtered.filter(order => 
          order.items.some(item => 
            Object.values(item.statusPerSection || {}).includes('running')
          )
        );
      } else if (statusFilter === 'active') {
        filtered = filtered.filter(o => o.status === 'in_progress' || o.status === 'delayed');
      } else if (statusFilter === 'delayed') {
        filtered = filtered.filter(o => {
          if (o.status === 'delayed') return true;
          if (o.status === 'completed' || o.status === 'delivered') return false;
          return o.deadline ? calculateDaysLeft(o.deadline) < 0 : false;
        });
      } else {
        filtered = filtered.filter(o => o.status === statusFilter);
      }
    }

    // Apply Search Filter
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      filtered = filtered.filter(o => 
        o.clientName?.toLowerCase().includes(lowerSearch) ||
        o.id.toLowerCase().includes(lowerSearch) ||
        o.representative?.toLowerCase().includes(lowerSearch)
      );
    }

    // Apply Client Filter
    if (clientFilter) {
      filtered = filtered.filter(o => o.clientName === clientFilter);
    }

    // Apply Rep Filter
    if (repFilter) {
      filtered = filtered.filter(o => o.representative === repFilter);
    }

    // Apply Sorting
    return [...filtered].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'date' || sortBy === 'registration') {
        comparison = new Date(a.registrationDate).getTime() - new Date(b.registrationDate).getTime();
      } else if (sortBy === 'deadline') {
        comparison = new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      } else if (sortBy === 'total') {
        comparison = ((a as any).totalPrice || 0) - ((b as any).totalPrice || 0);
      } else if (sortBy === 'client') {
        comparison = (a.clientName || '').localeCompare(b.clientName || '');
      } else if (sortBy === 'status') {
        comparison = (a.status || '').localeCompare(b.status || '');
      } else if (sortBy === 'progress') {
        const getProgress = (order: any) => {
          const totalItems = order.items.length;
          if (totalItems === 0) return 0;
          const completedItems = order.items.filter((i: any) => i.status === 'completed').length;
          return (completedItems / totalItems) * 100;
        };
        comparison = getProgress(a) - getProgress(b);
      }
      
      if (sortOrder === 'desc') return -comparison;
      if (sortOrder === 'asc') return comparison;
      return 0;
    });
  }, [deferredOperationOrders, dateRange, statusFilter, searchTerm, clientFilter, repFilter, sortBy, sortOrder]);

  const filteredAttendance = useMemo(() => 
    deferredAttendance.filter(a => isWithinRange(a.date)),
    [deferredAttendance, dateRange]
  );

  const filteredPurchaseRequests = useMemo(() => 
    deferredPurchaseRequests.filter(p => isWithinRange(p.date)),
    [deferredPurchaseRequests, dateRange]
  );

  const filteredMaintenanceRequests = useMemo(() => 
    deferredMaintenanceRequests.filter(m => isWithinRange(m.date)),
    [deferredMaintenanceRequests, dateRange]
  );

  const filteredPurchaseOrders = useMemo(() => 
    deferredPurchaseOrders.filter(po => isWithinRange(po.date)),
    [deferredPurchaseOrders, dateRange]
  );

  const sectionStats = useMemo(() => {
    const active = new Set<string>();
    const waiting = new Set<string>();
    
    filteredOperationOrders.forEach(order => {
      order.items.forEach(item => {
        item.sections.forEach(secName => {
          const status = item.statusPerSection?.[secName] || 'pending';
          if (status === 'running') {
            active.add(secName);
          } else if (status === 'pending') {
            waiting.add(secName);
          }
        });
      });
    });

    const activeList = Array.from(active);
    const waitingList = Array.from(waiting).filter(s => !active.has(s));
    const stoppedList = (sections || []).filter(s => s && s.name).map(s => s.name).filter(name => !active.has(name) && !waiting.has(name));

    return { 
      activeCount: activeList.length, 
      activeList,
      waitingCount: waitingList.length, 
      waitingList,
      stoppedCount: stoppedList.length,
      stoppedList
    };
  }, [filteredOperationOrders, sections]);

  const attendanceData = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const activeEmployeeIds = new Set(
      employees.filter(employee => getEmployeeWorkPeriodState(employee).isActive).map(employee => employee.id)
    );
    const targetAttendance = ((dateRange.from || dateRange.to) ? filteredAttendance : attendance.filter(a => a.date === today))
      .filter(record => activeEmployeeIds.has(record.employeeId));
    const present = targetAttendance.filter(a => a.status === 'present').length;
    const absent = targetAttendance.filter(a => a.status === 'absent').length;
    const total = activeEmployeeIds.size;
    const notRecorded = Math.max(0, total - (present + absent));

    return [
      { name: t('present'), value: present, color: 'var(--zanoun-success-solid)' },
      { name: t('absent'), value: absent, color: 'var(--zanoun-danger)' },
      { name: t('not_recorded'), value: notRecorded, color: '#9ca3af' }
    ];
  }, [filteredAttendance, attendance, employees, t, dateRange]);

  // Section Efficiency Data
  const sectionEfficiencyData = useMemo(() => {
    return (sections || []).filter(s => s && s.name).map(s => {
      let totalActual = 0;
      let totalSuggested = 0;

      filteredOperationOrders.forEach(order => {
        order.items.forEach(item => {
          if (item.sections && item.sections.includes(s.name)) {
            totalActual += (item.workMinutesPerSection?.[s.name] || 0);
            totalSuggested += (item.suggestedMinutesPerSection?.[s.name] || 0);
          }
        });
      });

      const efficiency = totalActual > 0 ? (totalSuggested / totalActual) * 100 : 100;
      return {
        name: isAr ? s.nameAr || s.name : s.nameEn || s.name,
        actual: Math.round(totalActual),
        suggested: Math.round(totalSuggested),
        efficiency: Math.min(Math.round(efficiency), 150), // Cap at 150%
        color: efficiency >= 90 ? 'var(--zanoun-success-solid)' : efficiency >= 70 ? '#f59e0b' : 'var(--zanoun-danger)'
      };
    });
  }, [filteredOperationOrders, sections, isAr]);

  const efficiencyChartData = useMemo(() => {
    return sectionEfficiencyData.map(d => ({
      name: d.name,
      value: d.efficiency,
      color: d.color
    }));
  }, [sectionEfficiencyData]);

  const dashboardOrders = useMemo(() => {
    let orders = deferredOperationOrders.filter(o => isWithinRange(o.registrationDate));

    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      orders = orders.filter(o => 
        o.clientName?.toLowerCase().includes(lowerSearch) ||
        o.id.toLowerCase().includes(lowerSearch) ||
        o.representative?.toLowerCase().includes(lowerSearch)
      );
    }

    if (clientFilter) {
      orders = orders.filter(o => o.clientName === clientFilter);
    }

    if (repFilter) {
      orders = orders.filter(o => o.representative === repFilter);
    }

    return orders;
  }, [deferredOperationOrders, dateRange, searchTerm, clientFilter, repFilter]);

  const inProgressOrders = dashboardOrders.filter(o => o.status === 'in_progress');
  const inProgressOrdersValue = useMemo(() => inProgressOrders.reduce((acc, o) => acc + getOrderValue(o), 0), [inProgressOrders, getOrderValue]);

  const delayedOrders = dashboardOrders.filter(o => {
    if (o.status === 'delayed') return true;
    if (o.status === 'completed' || o.status === 'delivered') return false;
    return o.deadline ? calculateDaysLeft(o.deadline) < 0 : false;
  });
  const delayedOrdersValue = useMemo(() => delayedOrders.reduce((acc, o) => acc + getOrderValue(o), 0), [delayedOrders, getOrderValue]);

  const pendingOrders = dashboardOrders.filter(o => o.status === 'pending');
  const pendingOrdersValue = useMemo(() => pendingOrders.reduce((acc, o) => acc + getOrderValue(o), 0), [pendingOrders, getOrderValue]);

  const completedOrders = dashboardOrders.filter(o => o.status === 'completed');
  const completedOrdersValue = useMemo(() => completedOrders.reduce((acc, o) => acc + getOrderValue(o), 0), [completedOrders, getOrderValue]);

  const deliveredOrders = dashboardOrders.filter(o => o.status === 'delivered');
  const deliveredOrdersValue = useMemo(() => deliveredOrders.reduce((acc, o) => acc + getOrderValue(o), 0), [deliveredOrders, getOrderValue]);

  /** Chart + card order: in progress → pending → delayed → completed → delivered */
  const ordersChartData = [
    { name: t('dashboard.dashboard_running_orders'), value: inProgressOrders.length, color: '#3478B8' },
    { name: t('dashboard.dashboard_pending_orders'), value: pendingOrders.length, color: '#f39c12' },
    { name: t('dashboard.dashboard_delayed_orders'), value: delayedOrders.length, color: 'var(--zanoun-danger)' },
    { name: t('dashboard.dashboard_completed_orders'), value: completedOrders.length, color: 'var(--zanoun-success-solid)' },
    { name: t('dashboard.dashboard_delivered_orders'), value: deliveredOrders.length, color: 'var(--zanoun-success-solid)' }
  ];

  const sectionChartData = [
    { name: t('active'), value: sectionStats.activeCount, color: '#3498db' },
    { name: t('waiting'), value: sectionStats.waitingCount, color: '#f39c12' },
    { name: t('stopped'), value: sectionStats.stoppedCount, color: '#e74c3c' }
  ];

  const purchaseRequestsValue = useMemo(() => purchaseRequests.reduce((acc, p) => acc + (p.items.reduce((sum, item) => sum + (item.totalCost || 0), 0)), 0), [purchaseRequests]);
  const pendingPurchases = filteredPurchaseRequests.filter(p => p.status === 'pending' || p.status === 'sent');
  const pendingPurchasesValue = useMemo(() => pendingPurchases.reduce((acc, p) => acc + (p.items.reduce((sum, item) => sum + (item.totalCost || 0), 0)), 0), [pendingPurchases]);
  
  const receivedPurchases = filteredPurchaseRequests.filter(p => p.status === 'received');
  const receivedPurchasesValue = useMemo(() => receivedPurchases.reduce((acc, p) => acc + (p.items.reduce((sum, item) => sum + (item.totalCost || 0), 0)), 0), [receivedPurchases]);

  const purchaseChartData = [
    { name: t('orders.status_pending'), value: pendingPurchases.length, color: '#f39c12' },
    { name: t('orders.status_received'), value: receivedPurchases.length, color: '#9b59b6' }
  ];

  const pendingMaintenance = filteredMaintenanceRequests.filter(m => m.status === 'pending');
  const rejectedMaintenance = filteredMaintenanceRequests.filter(m => m.status === 'rejected');
  const fixedMaintenance = filteredMaintenanceRequests.filter(m => m.status === 'fixed');
  const maintenanceChartData = [
    { name: t('orders.status_pending'), value: pendingMaintenance.length, color: '#f39c12' },
    { name: t('orders.status_rejected'), value: rejectedMaintenance.length, color: '#e74c3c' },
    { name: t('orders.status_fixed'), value: fixedMaintenance.length, color: '#2ecc71' }
  ];

  const getPurchaseItemsValue = (items: Array<{ quantity: number; unitPrice?: number; tax?: number; totalCost?: number }>) =>
    items.reduce((sum, item) => sum + (item.totalCost || (item.quantity * (item.unitPrice || 0)) + (item.tax || 0)), 0);
  const getPurchaseOrderValue = (order: typeof purchaseOrders[number]) => {
    const executedRequest = purchaseRequests.find(request => request.purchaseOrderId === order.id);
    return getPurchaseItemsValue(executedRequest?.items || order.items);
  };
  const purchaseOrdersValue = useMemo(() => filteredPurchaseOrders.reduce((acc, order) => acc + getPurchaseOrderValue(order), 0), [filteredPurchaseOrders, purchaseRequests]);
  const issuanceOrders = filteredPurchaseOrders.filter(po => po.isExecuted);
  const issuanceOrdersValue = useMemo(() => issuanceOrders.reduce((acc, order) => acc + getPurchaseOrderValue(order), 0), [issuanceOrders, purchaseRequests]);

  const commitmentOrders = filteredPurchaseOrders.filter(po => !po.isExecuted);
  const commitmentOrdersValue = useMemo(() => commitmentOrders.reduce((acc, order) => acc + getPurchaseOrderValue(order), 0), [commitmentOrders, purchaseRequests]);

  const purchaseOrderChartData = [
    { name: t('dashboard.dashboard_issuance_requests'), value: issuanceOrders.length, color: 'var(--zanoun-success-solid)' },
    { name: t('dashboard.dashboard_commitment'), value: commitmentOrders.length, color: '#f39c12' }
  ];

  // Machine Stats
  const machineStats = useMemo(() => {
    let total = 0;
    let working = 0;
    let maintenance = 0;
    let stopped = 0;

    (sections || []).forEach(section => {
      if (!section) return;
      if (section.machines) {
        section.machines.forEach(machine => {
          total++;
          if (machine.status === 'working') working++;
          else if (machine.status === 'maintenance') maintenance++;
          else if (machine.status === 'not_working') stopped++;
        });
      }
    });

    return { total, working, maintenance, stopped };
  }, [sections]);

  const machineChartData = [
    { name: t('dashboard.dashboard_working_now'), value: machineStats.working, color: 'var(--zanoun-success-solid)' },
    { name: t('dashboard.dashboard_stopped_now'), value: machineStats.stopped, color: '#e74c3c' },
    { name: t('dashboard.dashboard_in_maintenance'), value: machineStats.maintenance, color: '#f39c12' }
  ];

  const getGridClass = () => {
    const base = `w-full gap-4`;
    
    switch (dashboardViewMode) {
      case 'compact': return `grid dashboard-stat-card-grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 ${base}`;
      case 'list': return `flex flex-col gap-3 w-full`;
      case 'table': return `flex flex-col gap-2 w-full`;
      case 'icon': return `grid dashboard-stat-card-grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-3 w-full`;
      case 'harmony': return `grid dashboard-stat-card-grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 ${base}`;
      default: return `grid dashboard-stat-card-grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 ${base}`;
    }
  };

  // Representative Orders Data
  const representativeData = useMemo(() => {
    const reps: Record<string, {
      pending: number;
      in_progress: number;
      completed: number;
      delayed: number;
      delivered: number;
      total: number;
      pendingValue: number;
      in_progressValue: number;
      completedValue: number;
      delayedValue: number;
      deliveredValue: number;
      totalValue: number;
    }> = {};    
    // Initialize with all available sales reps
    salesReps.forEach(rep => {
      if (!rep.stopDate) {
        reps[rep.name] = {
          pending: 0,
          in_progress: 0,
          completed: 0,
          delayed: 0,
          delivered: 0,
          total: 0,
          pendingValue: 0,
          in_progressValue: 0,
          completedValue: 0,
          delayedValue: 0,
          deliveredValue: 0,
          totalValue: 0
        };
      }
    });

    dashboardOrders.forEach(order => {
      const rep = (order.representative as string) || t('unknown');
      if (!reps[rep]) {
        reps[rep] = {
          pending: 0,
          in_progress: 0,
          completed: 0,
          delayed: 0,
          delivered: 0,
          total: 0,
          pendingValue: 0,
          in_progressValue: 0,
          completedValue: 0,
          delayedValue: 0,
          deliveredValue: 0,
          totalValue: 0
        };
      }
      
      const status = order.status as keyof typeof reps[string];
      
      // Get price from order using helper
      const value = getOrderValue(order);
      
      if (reps[rep][status] !== undefined) {
        reps[rep][status] = (reps[rep][status] as number) + 1;
        const valueKey = `${status}Value` as keyof typeof reps[string];
        if (reps[rep][valueKey] !== undefined) {
          reps[rep][valueKey] = (reps[rep][valueKey] as number) + value;
        }
      }
      reps[rep].total++;
      reps[rep].totalValue += value;
    });

    return Object.entries(reps).map(([name, stats]) => ({
      name,
      ...stats
    })).sort((a, b) => b.total - a.total);
  }, [filteredOperationOrders, getOrderValue, t]);

  const selectedRepOrders = useMemo(() => {
    if (!selectedRep) return [];
    return filteredOperationOrders.filter(o => (o.representative || t('unknown')) === selectedRep);
  }, [filteredOperationOrders, selectedRep, t]);

  const activeEmployeeCount = useMemo(() => employees.filter(employee => getEmployeeWorkPeriodState(employee).isActive).length, [employees]);

  const attendancePercentage = useMemo(() => {
    const present = attendanceData[0].value;
    const total = activeEmployeeCount;
    return total > 0 ? Math.round((present / total) * 100) : 0;
  }, [attendanceData, activeEmployeeCount]);

  const renderMonitoringDashboard = useMemo(() => {
    return (
      <div className="space-y-8 px-4 md:px-6 pb-8">
        {/* First row: five operation-order status cards only (no total-count card) */}
        <div className="space-y-6">
          <div className={getGridClass()}>
            <StatCard 
              icon={Zap} 
              label={t('dashboard.dashboard_running_orders')} 
              value={inProgressOrders.length} 
              secondaryValue={`${inProgressOrdersValue.toLocaleString()} ${settings.currency}`}
              color="blue" 
              isPulse 
              chartData={ordersChartData}
              items={inProgressOrders.map(o => `${o.clientName} (#${o.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={Clock} 
              label={t('dashboard.dashboard_pending_orders')} 
              value={pendingOrders.length} 
              secondaryValue={`${pendingOrdersValue.toLocaleString()} ${settings.currency}`}
              color="orange" 
              chartData={ordersChartData}
              items={pendingOrders.map(o => `${o.clientName} (#${o.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={X} 
              label={t('dashboard.dashboard_delayed_orders')} 
              value={delayedOrders.length} 
              secondaryValue={`${delayedOrdersValue.toLocaleString()} ${settings.currency}`} 
              secondaryLabel={t('dashboard.dashboard_delayed_orders_detail')}
              color="red" 
              chartData={ordersChartData}
              items={delayedOrders.map(o => `${o.clientName} (#${o.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={CheckCircle} 
              label={t('dashboard.dashboard_completed_orders')} 
              value={completedOrders.length} 
              secondaryValue={`${completedOrdersValue.toLocaleString()} ${settings.currency}`}
              color="emerald" 
              chartData={ordersChartData}
              items={completedOrders.map(o => `${o.clientName} (#${o.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={Truck} 
              label={t('dashboard.dashboard_delivered_orders')} 
              value={deliveredOrders.length} 
              secondaryValue={`${deliveredOrdersValue.toLocaleString()} ${settings.currency}`}
              color="purple" 
              chartData={ordersChartData}
              items={deliveredOrders.map(o => `${o.clientName} (#${o.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
          </div>

          <div className={getGridClass()}>
            <StatCard 
              icon={ShoppingBag} 
              label={isAr ? 'إجمالي طلبات التوريد' : 'Total Supply Requests'} 
              value={filteredPurchaseRequests.length} 
              secondaryValue={`${filteredPurchaseRequests.reduce((acc, p) => acc + (p.items.reduce((sum, item) => sum + (item.totalCost || 0), 0)), 0).toLocaleString()} ${settings.currency}`}
              color="blue" 
              chartData={purchaseChartData}
              items={filteredPurchaseRequests.map(p => `${p.clientName || ''} (#${p.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={Clock} 
              label={isAr ? 'طلبات توريد منتظرة' : 'Pending Supply Requests'} 
              value={pendingPurchases.length} 
              secondaryValue={`${pendingPurchasesValue.toLocaleString()} ${settings.currency}`}
              color="orange" 
              chartData={purchaseChartData}
              items={pendingPurchases.map(p => `${p.clientName || ''} (#${p.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={CheckCircle} 
              label={isAr ? 'طلبات توريد منفذة' : 'Completed Supply Requests'} 
              value={receivedPurchases.length} 
              secondaryValue={`${receivedPurchasesValue.toLocaleString()} ${settings.currency}`}
              color="emerald" 
              chartData={purchaseChartData}
              items={receivedPurchases.map(p => `${p.clientName || ''} (#${p.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
          </div>

          <div className={getGridClass()}>
            <StatCard 
              icon={ShoppingBag} 
              label={t('dashboard.dashboard_purchase_orders')} 
              value={purchaseOrders.length} 
              secondaryValue={`${purchaseOrdersValue.toLocaleString()} ${settings.currency}`}
              color="blue" 
              chartData={purchaseOrderChartData}
              items={purchaseOrders.map(po => `${po.clientName || ''} (#${po.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={Clock} 
              label={t('dashboard.dashboard_commitment')} 
              value={commitmentOrders.length} 
              secondaryValue={`${commitmentOrdersValue.toLocaleString()} ${settings.currency}`}
              color="orange" 
              chartData={purchaseOrderChartData}
              items={commitmentOrders.map(po => `${po.clientName || ''} (#${po.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={PackageCheck} 
              label={t('dashboard.dashboard_issuance_requests')} 
              value={issuanceOrders.length} 
              secondaryValue={`${issuanceOrdersValue.toLocaleString()} ${settings.currency}`}
              color="emerald" 
              chartData={purchaseOrderChartData}
              items={issuanceOrders.map(po => `${po.clientName || ''} (#${po.id.slice(-4)})`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
          </div>

          <div className={getGridClass()}>
            <StatCard icon={Activity} label={t('dashboard.dashboard_active_departments')} value={sectionStats.activeCount} color="blue" items={sectionStats.activeList} chartData={sectionChartData} viewMode={dashboardViewMode} isAr={isAr} t={t} />
            <StatCard icon={Clock} label={t('dashboard.dashboard_waiting_departments')} value={sectionStats.waitingCount} color="orange" items={sectionStats.waitingList} chartData={sectionChartData} viewMode={dashboardViewMode} isAr={isAr} t={t} />
            <StatCard icon={Zap} label={t('dashboard.dashboard_stopped_departments')} value={sectionStats.stoppedCount} color="red" items={sectionStats.stoppedList} chartData={sectionChartData} viewMode={dashboardViewMode} isAr={isAr} t={t} />
            <StatCard icon={UserCheck} label={t('dashboard.dashboard_attendance_analysis')} value={`${attendanceData[0].value} / ${activeEmployeeCount}`} secondaryValue={`${attendancePercentage}% ${isAr ? 'حضور' : 'Attendance'}`} color="emerald" chartData={attendanceData} items={[`${t('present')}: ${attendanceData[0].value}`, `${t('absent')}: ${attendanceData[1].value}`, `${t('not_recorded')}: ${attendanceData[2].value}`]} viewMode={dashboardViewMode} isAr={isAr} t={t} />
          </div>

          <div className={getGridClass()}>
            <StatCard 
              icon={Clock} 
              label={t('dashboard.dashboard_pending_maintenance')} 
              value={pendingMaintenance.length} 
              color="orange" 
              chartData={maintenanceChartData}
              items={pendingMaintenance.map(m => `${m.department} - ${m.machineName}`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={X} 
              label={t('dashboard.dashboard_rejected_maintenance')} 
              value={rejectedMaintenance.length} 
              color="red" 
              chartData={maintenanceChartData}
              items={rejectedMaintenance.map(m => `${m.department} - ${m.machineName}`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={CheckCircle} 
              label={t('dashboard.dashboard_fixed_maintenance')} 
              value={fixedMaintenance.length} 
              color="emerald" 
              chartData={maintenanceChartData}
              items={fixedMaintenance.map(m => `${m.department} - ${m.machineName}`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
          </div>

          <div className={getGridClass()}>
            <StatCard 
              icon={Cpu} 
              label={t('dashboard.dashboard_machines')} 
              value={machineStats.total} 
              secondaryValue={`${Math.round((machineStats.working / (machineStats.total || 1)) * 100)}% ${isAr ? 'تعمل' : 'Working'}`}
              color="blue" 
              chartData={machineChartData}
              items={[
                `${t('dashboard.dashboard_total_machines')}: ${machineStats.total}`,
                `${t('dashboard.dashboard_working_now')}: ${machineStats.working}`,
                `${t('dashboard.dashboard_stopped_now')}: ${machineStats.stopped}`,
                `${t('dashboard.dashboard_in_maintenance')}: ${machineStats.maintenance}`
              ]}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
            <StatCard 
              icon={TrendingUp} 
              label={isAr ? 'كفاءة الأقسام' : 'Section Efficiency'} 
              value={`${Math.round(sectionEfficiencyData.reduce((acc, curr) => acc + curr.efficiency, 0) / (sectionEfficiencyData.length || 1))}%`} 
              color="emerald" 
              chartData={efficiencyChartData}
              items={sectionEfficiencyData.map(d => `${d.name}: ${d.efficiency}%`)}
              viewMode={dashboardViewMode}
              isAr={isAr}
              t={t}
            />
          </div>
        </div>
      </div>
    );
  }, [inProgressOrders, delayedOrders, pendingOrders, completedOrders, deliveredOrders, inProgressOrdersValue, delayedOrdersValue, pendingOrdersValue, completedOrdersValue, deliveredOrdersValue, sectionStats, attendanceData, employees.length, filteredPurchaseRequests, pendingPurchases, receivedPurchases, filteredPurchaseOrders, purchaseRequests, purchaseOrders, issuanceOrders, commitmentOrders, pendingMaintenance, rejectedMaintenance, fixedMaintenance, dashboardViewMode, isAr, t, ordersChartData, sectionChartData, purchaseChartData, purchaseOrderChartData, maintenanceChartData, machineStats, sectionEfficiencyData, efficiencyChartData, filteredMaintenanceRequests, settings.currency]);

  return (
    <div className="space-y-6 p-1">
      <AnimatePresence mode="wait">
        {activeTab === 'internal' ? (
          <motion.div 
            key="internal"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-6"
          >
            {!selectedRep ? (
              <div className="neu-flat p-8 rounded-[48px] border border-white/10">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-3 text-text-main font-black">
                    <div className="p-2 neu-inset rounded-xl text-purple-500"><BarChart3 size={20} /></div>
                    <span>{t('dashboard.representativeOrdersChart')}</span>
                  </div>
                </div>
                <div className="h-[400px]">
                  <ResponsiveContainer width="100%" height={400}>
                    <BarChart 
                      data={representativeData} 
                      margin={{ bottom: 20 }}
                      onClick={(data) => {
                        if (data && data.activeLabel) {
                          setSelectedRep(String(data.activeLabel));
                        }
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#d1d5db" opacity={0.2} />
                      <XAxis 
                        dataKey="name" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{fill: 'var(--text-muted)', fontSize: 11, fontWeight: '700'}} 
                      />
                      <YAxis axisLine={false} tickLine={false} tick={{fill: 'var(--text-dim)', fontSize: 11}} />
                      <Tooltip 
                        cursor={{ fill: 'rgba(0,0,0,0.05)' }}
                        contentStyle={{ borderRadius: '24px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)', padding: '12px 20px' }} 
                      />
                      <Legend verticalAlign="top" height={40} iconType="circle" wrapperStyle={{ fontSize: '11px', fontWeight: 'bold', paddingBottom: '20px' }} />
                      <Bar name={t('orders.status_pending')} dataKey="pending" stackId="a" fill="#D97706" radius={[0, 0, 0, 0]} barSize={40} />
                      <Bar name={t('orders.status_in_progress')} dataKey="in_progress" stackId="a" fill="#3478B8" radius={[0, 0, 0, 0]} />
                      <Bar name={t('orders.status_delayed')} dataKey="delayed" stackId="a" fill="var(--zanoun-danger)" radius={[0, 0, 0, 0]} />
                      <Bar name={t('orders.status_completed')} dataKey="completed" stackId="a" fill="var(--zanoun-success-solid)" radius={[0, 0, 0, 0]} />
                      <Bar name={t('orders.status_delivered')} dataKey="delivered" stackId="a" fill="var(--zanoun-success-solid)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Representatives Table */}
                <div className="mt-8 overflow-hidden rounded-3xl border border-gray-100">
                  <table className="w-full text-start border-collapse">
                    <thead>
                      <tr className="bg-gray-50/80 border-b border-gray-100">
                        <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-start">{t('representative')}</th>
                        <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_pending')}</th>
                        <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_in_progress')}</th>
                        <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_delayed')}</th>
                        <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_completed')}</th>
                        <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_delivered')}</th>
                        <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('total')}</th>
                        <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('totalValue')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {representativeData.map((rep: any, idx: number) => (
                        <tr 
                          key={`${rep.name}-${idx}`} 
                          onClick={() => handleRepSelect(rep.name)}
                          className={`hover:bg-blue-50/50 transition-colors cursor-pointer group ${selectedRep === rep.name ? 'bg-blue-50/80' : ''}`}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-xl transition-transform group-hover:scale-110 ${selectedRep === rep.name ? 'neu-inset text-blue-600 bg-white' : 'neu-button text-gray-400'}`}>
                                <UserCheck size={16} />
                              </div>
                              <span className={`text-xs font-black ${selectedRep === rep.name ? 'text-blue-600' : 'text-gray-700'}`}>{rep.name}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <div className="text-xs font-bold text-orange-600">{rep.pending}</div>
                            <div className="text-[9px] font-black text-gray-400">{rep.pendingValue.toLocaleString()}</div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <div className="text-xs font-bold text-emerald-600">{rep.in_progress}</div>
                            <div className="text-[9px] font-black text-gray-400">{rep.in_progressValue.toLocaleString()}</div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <div className="text-xs font-bold text-orange-600">{rep.delayed}</div>
                            <div className="text-[9px] font-black text-gray-400">{rep.delayedValue.toLocaleString()}</div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <div className="text-xs font-bold text-emerald-600">{rep.completed}</div>
                            <div className="text-[9px] font-black text-gray-400">{rep.completedValue.toLocaleString()}</div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <div className="text-xs font-bold text-emerald-600">{rep.delivered}</div>
                            <div className="text-[9px] font-black text-gray-400">{rep.deliveredValue.toLocaleString()}</div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <div className="text-xs font-black text-gray-800">{rep.total}</div>
                            <div className="text-[9px] font-black text-blue-600">{rep.totalValue.toLocaleString()}</div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <div className="text-xs font-black text-emerald-600">{(rep.totalValue).toLocaleString()} {settings.currency}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, x: isAr ? -20 : 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="neu-flat p-8 rounded-[48px] border border-white/10"
              >
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-3 text-text-main font-black">
                    <div className="p-2 neu-inset rounded-xl text-emerald-500"><ShoppingBag size={20} /></div>
                    <span>{t('orderDetails')} - {selectedRep}</span>
                  </div>
                  <button 
                    onClick={() => setSelectedRep(null)}
                    className="p-2 neu-button rounded-xl text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="overflow-x-auto no-scrollbar">
                  <table className="w-full text-start border-collapse min-w-[1000px]">
                    <thead>
                      <tr className="bg-gray-50/80 border-b border-gray-100">
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-start">{t('operationOrderNumber')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-start">{t('quotationNumber')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-start">{t('customers')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-start">{isAr ? 'النوع' : 'Type'}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-start">{t('representative')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-center">{t('status')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-center">{t('progress')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-center">{t('date')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-center">{t('deadline')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-center">{t('deliveryDate')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-center">{t('totalValue')}</th>
                        <th className="px-4 py-4 text-[9px] font-black text-gray-400 uppercase tracking-widest text-center">{t('invoiceNumber')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {isRepOrdersLoading ? (
                        <tr>
                          <td colSpan={12} className="px-4 py-8 text-center text-gray-400 text-xs italic">
                            {t('loading')}
                          </td>
                        </tr>
                      ) : repOrdersData.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="px-4 py-8 text-center text-gray-400 text-xs italic">
                            {t('noResults')}
                          </td>
                        </tr>
                      ) : (
                        repOrdersData.map((order) => (
                          <tr key={`sales-order-${order.id}`} className="hover:bg-gray-50/50 transition-colors">
                            <td className="px-4 py-4 text-[10px] font-black text-blue-600">#{order.id.slice(-6)}</td>
                            <td className="px-4 py-4 text-[10px] font-bold text-gray-600">{order.quotationId}</td>
                            <td className="px-4 py-4 text-[10px] font-black text-gray-800">{order.clientName}</td>
                            <td className="px-4 py-4 text-[10px] font-black text-gray-700">{getOrderTypeLabel(order.orderType)}</td>
                            <td className="px-4 py-4 text-[10px] font-bold text-gray-500">
                              <button 
                                onClick={() => {
                                  setOrderToEditId(order.id);
                                  setMainTab('orders');
                                }}
                                className="hover:text-blue-600 hover:underline transition-colors text-start"
                              >
                                {order.representative}
                              </button>
                            </td>
                            <td className="px-4 py-4 text-center relative">
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShowOrderStatusDetails(order);
                                }}
                                className="focus:outline-none"
                              >
                                {getStatusBadge(order.status)}
                              </button>
                            </td>
                            <td className="px-4 py-4 text-center">
                              <div className="flex items-center gap-2 justify-center">
                                <div className="w-full h-2 neu-inset rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full ${order.progress >= 100 ? 'bg-emerald-500' : 'bg-blue-500'}`} style={{ width: `${order.progress || 0}%` }} />
                                </div>
                                <span className="text-[9px] font-black text-gray-500">{Math.round(order.progress || 0)}%</span>
                              </div>
                            </td>
                            <td className="px-4 py-4 text-center text-[10px] font-bold text-gray-500">{order.registrationDate}</td>
                            <td className="px-4 py-4 text-center text-[10px] font-bold text-gray-500">{order.deadline || '-'}</td>
                            <td className="px-4 py-4 text-center text-[10px] font-bold text-gray-500 relative">
                              <div className="flex flex-col gap-1 items-center">
                                {order.deliveryDate ? (
                                  <button 
                                    onClick={() => {
                                      const req = purchaseRequests.find(pr => pr.orderId === order.id);
                                      if (req) {
                                        setMainTab('purchases');
                                        setPurchaseRequestToViewId(req.id);
                                      }
                                    }}
                                    className="text-blue-500 hover:underline font-black"
                                  >
                                    {order.deliveryDate}
                                  </button>
                                ) : '-'}
                                {getFullReceiptDate(order) && (
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setShowReceiptDetails(showReceiptDetails === order.id ? null : order.id);
                                    }}
                                    className="text-emerald-600 hover:underline font-black"
                                  >
                                    {getFullReceiptDate(order)}
                                  </button>
                                )}
                              </div>
                              <AnimatePresence>
                                {showReceiptDetails === order.id && (
                                  <>
                                    <div className="fixed inset-0 z-[90]" onClick={() => setShowReceiptDetails(null)} />
                                    <motion.div 
                                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                      animate={{ opacity: 1, y: 0, scale: 1 }}
                                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                      className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-[100] bg-white p-4 rounded-2xl shadow-2xl border border-gray-100 min-w-[200px]"
                                      onClick={e => e.stopPropagation()}
                                    >
                                      <div className="flex items-center justify-between mb-3 pb-2 border-b border-gray-50">
                                        <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('receiptDetails')}</span>
                                        <button onClick={() => setShowReceiptDetails(null)} className="text-gray-400 hover:text-red-500"><X size={12} /></button>
                                      </div>
                                      <div className="space-y-2 max-h-[200px] overflow-y-auto no-scrollbar">
                                        {order.items.filter(i => (i as any).receiptDate).map((item: any, idx) => (
                                          <div key={item.id || `item-${idx}`} className="flex justify-between items-center gap-4 text-[9px]">
                                            <span className="font-bold text-gray-600 text-start">{item.itemName}</span>
                                            <span className="font-black text-emerald-600 whitespace-nowrap">{item.receiptDate}</span>
                                          </div>
                                        ))}
                                        {order.items.filter(i => (i as any).receiptDate).length === 0 && (
                                          <div className="text-center text-gray-400 py-2">{t('no_receipts')}</div>
                                        )}
                                      </div>
                                    </motion.div>
                                  </>
                                )}
                              </AnimatePresence>
                            </td>
                            <td className="px-4 py-4 text-center text-[10px] font-bold text-gray-700">{getOrderValueLabel(order)}</td>
                            <td className="px-4 py-4 text-center text-[10px] font-bold text-gray-500">{order.invoiceNumber || '-'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                {repOrdersTotal > repOrdersLimit && (
                  <div className="mt-6 flex items-center justify-between border-t border-gray-100 pt-6">
                    <div className="text-[10px] font-bold text-gray-400">
                      {isAr ? 'عرض' : 'Showing'} {((repOrdersPage - 1) * repOrdersLimit) + 1} - {Math.min(repOrdersPage * repOrdersLimit, repOrdersTotal)} {isAr ? 'من' : 'of'} {repOrdersTotal}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setRepOrdersPage(p => Math.max(1, p - 1))}
                        disabled={repOrdersPage === 1 || isRepOrdersLoading}
                        className="p-2 neu-button rounded-xl text-gray-400 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronRight size={16} className={isAr ? "" : "rotate-180"} />
                      </button>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: Math.min(5, Math.ceil(repOrdersTotal / repOrdersLimit)) }, (_, i) => {
                          const pageNum = i + 1;
                          return (
                            <button
                              key={`page-${pageNum}`}
                              onClick={() => setRepOrdersPage(pageNum)}
                              className={`w-8 h-8 rounded-xl text-[10px] font-black transition-all ${
                                repOrdersPage === pageNum ? 'neu-inset text-blue-600 bg-white' : 'neu-button text-gray-400'
                              }`}
                            >
                              {pageNum}
                            </button>
                          );
                        })}
                      </div>
                      <button
                        onClick={() => setRepOrdersPage(p => Math.min(Math.ceil(repOrdersTotal / repOrdersLimit), p + 1))}
                        disabled={repOrdersPage >= Math.ceil(repOrdersTotal / repOrdersLimit) || isRepOrdersLoading}
                        className="p-2 neu-button rounded-xl text-gray-400 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronRight size={16} className={isAr ? "rotate-180" : ""} />
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </motion.div>
        ) : activeTab === 'dashboard' ? (
          <>
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6"
          >
            {representativeData.map((rep, idx) => (
              <motion.div
                key={`${rep.name}-${idx}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
                className="bg-white/60 backdrop-blur-md rounded-[2.5rem] p-6 neu-inset border border-white/50 space-y-6"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/10 flex items-center justify-center text-purple-600 shadow-inner">
                    <UserCheck size={24} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-gray-800 uppercase tracking-wider">{rep.name}</h3>
                    <p className="text-[10px] font-bold text-gray-400">{isAr ? 'أداء المبيعات' : 'Sales Performance'}</p>
                  </div>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height={256}>
                    <BarChart data={[
                      { name: t('orders.status_pending'), value: rep.pending, color: '#D97706' },
                      { name: t('orders.status_in_progress'), value: rep.in_progress, color: '#3478B8' },
                      { name: t('orders.status_delayed'), value: rep.delayed, color: 'var(--zanoun-danger)' },
                      { name: t('orders.status_completed'), value: rep.completed, color: 'var(--zanoun-success-solid)' },
                      { name: t('orders.status_delivered'), value: rep.delivered, color: 'var(--zanoun-success-solid)' }
                    ]} margin={{ top: 20, right: 0, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.05)" />
                      <XAxis 
                        dataKey="name" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 9, fontWeight: 900, fill: '#786A6A' }}
                      />
                      <YAxis 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 9, fontWeight: 900, fill: '#786A6A' }}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'rgba(255, 255, 255, 0.9)', 
                          borderRadius: '16px', 
                          border: 'none', 
                          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
                          fontSize: '10px',
                          fontWeight: 'bold'
                        }}
                        cursor={{ fill: 'rgba(0,0,0,0.02)' }}
                      />
                      <Bar dataKey="value" radius={[8, 8, 0, 0]} barSize={32}>
                        {[
                          { color: '#D97706' },
                          { color: '#3478B8' },
                          { color: 'var(--zanoun-danger)' },
                          { color: 'var(--zanoun-success-solid)' },
                          { color: 'var(--zanoun-success-solid)' }
                        ].map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {[
                    { name: t('orders.status_pending'), value: rep.pending, totalValue: rep.pendingValue, color: '#D97706' },
                    { name: t('orders.status_in_progress'), value: rep.in_progress, totalValue: rep.in_progressValue, color: '#3478B8' },
                    { name: t('orders.status_delayed'), value: rep.delayed, totalValue: rep.delayedValue, color: 'var(--zanoun-danger)' },
                    { name: t('orders.status_completed'), value: rep.completed, totalValue: rep.completedValue, color: 'var(--zanoun-success-solid)' },
                    { name: t('orders.status_delivered'), value: rep.delivered, totalValue: rep.deliveredValue, color: 'var(--zanoun-success-solid)' },
                    { name: isAr ? 'الإجمالي' : 'Total', value: rep.total, totalValue: rep.totalValue, color: '#702638' }
                  ].map((item) => (
                    <div key={item.name} className="p-2.5 rounded-xl bg-white/40 border border-white/50 flex items-center justify-between gap-2">
                      <div className="flex flex-col">
                        <p className="text-[7px] font-black text-gray-400 uppercase tracking-widest">{item.name}</p>
                        <p className="text-[11px] font-black text-gray-800">
                          {item.value} {isAr ? 'طلب' : 'Orders'}
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="text-[10px] font-black text-emerald-600">
                          {item.totalValue.toLocaleString()} {settings.currency}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            ))}
          </motion.div>
          <div className="neu-flat rounded-[40px] overflow-hidden border border-gray-100 bg-white/70">
            <div className="overflow-x-auto no-scrollbar">
              <table className="w-full min-w-[1024px] text-start border-collapse">
                <thead className="bg-gray-50 sticky top-0 z-20">
                  <tr>
                    <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-start">{t('representative')}</th>
                    <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_pending')}</th>
                    <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_in_progress')}</th>
                    <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_delayed')}</th>
                    <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_completed')}</th>
                    <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('orders.status_delivered')}</th>
                    <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('total')}</th>
                    <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{t('totalValue')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {representativeData.map((rep, idx) => (
                    <tr key={`summary-row-${rep.name}-${idx}`} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-4 text-[10px] font-black text-gray-700">{rep.name}</td>
                      <td className="px-4 py-4 text-center text-[10px] font-black text-orange-600">{rep.pending}</td>
                      <td className="px-4 py-4 text-center text-[10px] font-black text-emerald-600">{rep.in_progress}</td>
                      <td className="px-4 py-4 text-center text-[10px] font-black text-orange-600">{rep.delayed}</td>
                      <td className="px-4 py-4 text-center text-[10px] font-black text-emerald-600">{rep.completed}</td>
                      <td className="px-4 py-4 text-center text-[10px] font-black text-emerald-600">{rep.delivered}</td>
                      <td className="px-4 py-4 text-center text-[10px] font-black text-gray-700">{rep.total}</td>
                      <td className="px-4 py-4 text-center text-[10px] font-black text-emerald-600">{rep.totalValue.toLocaleString()} {settings.currency}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          </>
        ) : (
          <motion.div 
            key="monitoring"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            {renderMonitoringDashboard}
          </motion.div>
        )}
      </AnimatePresence>

      <OrderModals 
        isAr={isAr}
        showOrderStatusDetails={showOrderStatusDetails}
        setShowOrderStatusDetails={setShowOrderStatusDetails}
        formatDateTime={formatDateTime}
        getSectionDisplayName={getSectionDisplayName}
      />
    </div>
  );
};

export default Sales;
