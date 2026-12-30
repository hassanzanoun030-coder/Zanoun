
import React, { useEffect, useState, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import { useApp, useAppData, useAppFilters, useAppChrome} from '../AppContext';
import { useClickOutside } from '../hooks/useClickOutside';
import { DateFilterButtons } from '../components/common/DateFilterButtons';
import { 
  TrendingUp, 
  ClipboardList, 
  CheckCircle, 
  Clock, 
  ShoppingBag, 
  Activity, 
  Truck, 
  Package, 
  PackageCheck, 
  Calendar, 
  CalendarRange,
  Filter,
  X,
  DollarSign,
  PieChart as PieChartIcon,
  BarChart3,
  Zap,
  Calculator,
  LayoutGrid,
  Grid2X2,
  Grid3X3,
  List,
  Table,
  Square,
  UserCheck,
  Maximize,
  ChevronDown,
  ChevronUp,
  Wrench,
  Grid,
  Maximize2,
  CalendarClock,
  Users2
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
  AreaChart, 
  Area,
  PieChart,
  Pie,
  Cell,
  Legend,
  LabelList
} from 'recharts';
import { html2canvasWithFix } from '../services/canvasUtils';
import { useTranslation } from 'react-i18next';
import { getEmployeeWorkPeriodState } from '../src/utils/employeeUtils';

const SalesLazy = lazy(() => import('./Sales'));

const Dashboard: React.FC = () => {
  const { t } = useTranslation();
  const { settings, addError, setActiveTab, setEmployeesSubTab, isAr, updateSettings, refreshQuotations, refreshOperationOrders, refreshPurchaseRequests, refreshMaintenanceRequests, refreshPurchaseOrders, refreshAttendance, refreshEmployees, refreshSections, refreshClients, refreshProducts, refreshSalesReps, setDateRange, setShowDateFilter, setSubHeaderContent, setSubHeaderActions, setPageTitleContent, setSortBy, setSortOrder } = useApp();
  const { products, clients, operationOrders, sections, purchaseRequests, maintenanceRequests, costSheets, employees, attendance, purchaseOrders, salesReps, quotations } = useAppData();
  const { dateRange, showDateFilter, searchTerm, clientFilter, repFilter, statusFilter, sortBy, sortOrder } = useAppFilters();
  const { appErrors } = useAppChrome();
  const dashboardRef = useRef<HTMLDivElement>(null);
  const [activeDashboardTab, setActiveDashboardTab] = useState<'analytics' | 'sales' | 'sales_dashboard'>('analytics');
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

  const setDashboardViewMode = useCallback((mode: string) => {
    updateSettings({ dashboardViewMode: mode as any });
  }, [updateSettings]);

  const handleExportPDF = useCallback(async () => {
    if (!dashboardRef.current) return;
    
    try {
      const canvas = await html2canvasWithFix(dashboardRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#f4f1ec'
      });
      
      const imgData = canvas.toDataURL('image/png');
      const margin = 20; // Approx 5mm in pixels
      const { default: jsPDF } = await import('jspdf');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'px',
        format: [canvas.width + margin * 2, canvas.height + margin * 2]
      });
      
      pdf.addImage(imgData, 'PNG', margin, margin, canvas.width, canvas.height);
      pdf.save(`${activeDashboardTab === 'analytics' ? 'dashboard' : 'sales'}-${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error('Error exporting PDF:', error);
    }
  }, [activeDashboardTab]);

  const isWithinRange = useCallback((dateStr: string | number) => {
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
  }, [dateRange]);

  const filteredOrders = useMemo(() => {
    let filtered = operationOrders.filter(o => isWithinRange(o.registrationTimestamp || o.registrationDate));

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
  }, [operationOrders, isWithinRange, statusFilter, searchTerm, clientFilter, repFilter, sortBy, sortOrder]);

  const filteredPurchases = useMemo(() => purchaseRequests.filter(p => isWithinRange(p.date)), [purchaseRequests, isWithinRange]);
  const filteredQuotations = useMemo(() => quotations.filter(q => isWithinRange(q.date)), [quotations, isWithinRange]);

  const salesDashboardData = useMemo(() => {
    return (salesReps || []).map(rep => {
      const repQuotations = (filteredQuotations || []).filter(q => q.representative === rep.name);
      const repOrders = (filteredOrders || []).filter(o => o.representative === rep.name);

      const quotationsTotal = repQuotations.reduce((sum, q) => sum + (q.total || 0), 0);
      
      const inProgressOrders = repOrders.filter(o => o.status !== 'completed' && o.status !== 'delivered');
      const inProgressTotal = inProgressOrders.reduce((sum, o) => {
        const q = quotations.find(q => q.id === o.quotationId);
        return sum + (q?.total || 0);
      }, 0);

      const completedOrders = repOrders.filter(o => o.status === 'completed');
      const completedTotal = completedOrders.reduce((sum, o) => {
        const q = quotations.find(q => q.id === o.quotationId);
        return sum + (q?.total || 0);
      }, 0);

      const deliveredOrders = repOrders.filter(o => o.status === 'delivered');
      const deliveredTotal = deliveredOrders.reduce((sum, o) => {
        const q = quotations.find(q => q.id === o.quotationId);
        return sum + (q?.total || 0);
      }, 0);

      return {
        name: rep.name,
        data: [
          { name: isAr ? 'عروض الاسعار' : 'Quotations', value: quotationsTotal, color: '#702638' },
          { name: isAr ? 'قيد التشغيل' : 'In Progress', value: inProgressTotal, color: '#f59e0b' },
          { name: isAr ? 'منتهية' : 'Completed', value: completedTotal, color: 'var(--zanoun-success-solid)' },
          { name: isAr ? 'تم تسليمها' : 'Delivered', value: deliveredTotal, color: '#6366f1' }
        ]
      };
    });
  }, [salesReps, filteredQuotations, filteredOrders, quotations, isAr]);

  const subHeaderActions = useMemo(() => ({
    onExportPDF: handleExportPDF,
    onExportExcel: () => { /* Excel Export logic */ },
    sortFilter: {
      options: [
        { value: 'registration', label: isAr ? 'تاريخ التسجيل' : 'Registration date' },
        { value: 'deadline', label: isAr ? 'موعد التسليم' : 'Delivery date' },
        { value: 'total', label: isAr ? 'الإجمالي' : 'Total' },
        { value: 'client', label: isAr ? 'العميل' : 'Client' },
        { value: 'status', label: isAr ? 'الحالة' : 'Status' },
        { value: 'progress', label: isAr ? 'نسبة الإنجاز' : 'Progress' }
      ],
      value: sortBy === 'registration' || sortBy === 'deadline' || sortBy === 'total' || sortBy === 'client' || sortBy === 'status' || sortBy === 'progress' ? sortBy : 'registration',
      order: sortOrder,
      onValueChange: (value: string) => {
        if (value === 'registration' || value === 'deadline' || value === 'total' || value === 'client' || value === 'status' || value === 'progress') setSortBy(value);
      },
      onOrderChange: setSortOrder
    }
  }), [handleExportPDF, isAr, sortBy, sortOrder, setSortBy, setSortOrder]);

  useEffect(() => {
    if (sortBy !== 'registration' && sortBy !== 'deadline' && sortBy !== 'total' && sortBy !== 'client' && sortBy !== 'status' && sortBy !== 'progress') setSortBy('registration');
  }, [sortBy, setSortBy]);

  const subHeaderContent = useMemo(() => (
    <div className="flex flex-nowrap items-center justify-between gap-4 flex-1 overflow-hidden">
      {/* Tab Switcher */}
      <div className="fc-page-tabs flex items-center gap-1 bg-white/40 p-1 rounded-2xl neu-inset shrink-0">
        <button 
          onClick={() => setActiveDashboardTab('analytics')}
          className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 relative overflow-hidden ${activeDashboardTab === 'analytics' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-blue-600'}`}
        >
          {activeDashboardTab === 'analytics' && (
            <motion.div 
              layoutId="dashboard-tab-indicator"
              className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-3.5 bg-blue-500 rounded-full`}
            />
          )}
          <Activity size={12} className={activeDashboardTab === 'analytics' ? (isAr ? 'mr-1' : 'ml-1') : ''} />
          {t('factorySectionsMonitoringDashboard')}
        </button>
        <button 
          onClick={() => setActiveDashboardTab('sales')}
          className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 relative overflow-hidden ${activeDashboardTab === 'sales' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-400 hover:text-emerald-600'}`}
        >
          {activeDashboardTab === 'sales' && (
            <motion.div 
              layoutId="dashboard-tab-indicator"
              className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-3.5 bg-blue-500 rounded-full`}
            />
          )}
          <DollarSign size={12} className={activeDashboardTab === 'sales' ? (isAr ? 'mr-1' : 'ml-1') : ''} />
          {t('internalSales')}
        </button>
        <button 
          onClick={() => setActiveDashboardTab('sales_dashboard')}
          className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 relative overflow-hidden ${activeDashboardTab === 'sales_dashboard' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-400 hover:text-purple-600'}`}
        >
          {activeDashboardTab === 'sales_dashboard' && (
            <motion.div 
              layoutId="dashboard-tab-indicator"
              className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-3.5 bg-blue-500 rounded-full`}
            />
          )}
          <TrendingUp size={12} className={activeDashboardTab === 'sales_dashboard' ? (isAr ? 'mr-1' : 'ml-1') : ''} />
          {t('salesDashboard')}
        </button>
      </div>

      {/* Date Filter - For all Dashboard tabs */}
      <div className="flex items-center gap-2">
        <DateFilterButtons
          onDateChange={setDateRange}
          currentRange={dateRange}
          isAr={isAr}
          followUpMode
        />
      </div>
    </div>
  ), [t, isAr, activeDashboardTab, showDateFilter, dateRange, setDateRange, setShowDateFilter, handleRefresh, isRefreshing]);

  useEffect(() => {
    setSubHeaderContent(subHeaderContent);
    return () => setSubHeaderContent(null);
  }, [subHeaderContent, setSubHeaderContent]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActions);
    return () => setSubHeaderActions(undefined);
  }, [subHeaderActions, setSubHeaderActions]);

  useEffect(() => {
    // Stock warning logic could go here if needed, but removing the placeholder
  }, [t, addError, appErrors.length]);

  // Section Stats (Active, Waiting, Stopped)
  const sectionStats = useMemo(() => {
    const active = new Set<string>();
    const waiting = new Set<string>();
    
    filteredOrders.forEach(order => {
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
  }, [filteredOrders, sections]);

  // Top Clients Data
  const topClientsData = useMemo(() => {
    const clientCounts: Record<string, number> = {};
    filteredOrders.forEach(o => {
      clientCounts[o.clientName] = (clientCounts[o.clientName] || 0) + 1;
    });

    return Object.entries(clientCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredOrders]);

  // Attendance Data
  const attendanceData = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const activeEmployeeIds = new Set(
      employees
        .filter(employee => getEmployeeWorkPeriodState(employee).isActive)
        .map(employee => employee.id)
    );
    const filteredAttendance = attendance.filter(a => isWithinRange(a.date));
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
  }, [attendance, employees, t, isWithinRange, dateRange]);

  // Section Efficiency Data
  const sectionEfficiencyData = useMemo(() => {
    return (sections || []).filter(s => s && s.name).map(s => {
      let totalActual = 0;
      let totalSuggested = 0;

      filteredOrders.forEach(order => {
        order.items.forEach(item => {
          if (item.sections && item.sections.includes(s.name)) {
            totalActual += (item.workMinutesPerSection?.[s.name] || 0);
            totalSuggested += (item.suggestedMinutesPerSection?.[s.name] || 0);
          }
        });
      });

      const efficiency = totalSuggested > 0 ? (totalSuggested / totalActual) * 100 : 100;
      return {
        name: s.name,
        actual: Math.round(totalActual),
        suggested: Math.round(totalSuggested),
        efficiency: Math.min(Math.round(efficiency), 150) // Cap at 150%
      };
    });
  }, [filteredOrders, sections]);

  // Operation Orders Stats
  const orderStats = useMemo(() => ({
    activeOrders: filteredOrders.filter(o => o.status === 'in_progress' || o.status === 'delayed'),
    runningOrders: filteredOrders.filter(order =>
      order.items.some(item =>
        Object.values(item.statusPerSection || {}).includes('running')
      )
    ),
    pendingOrders: filteredOrders.filter(o => o.status === 'pending'),
    completedOrders: filteredOrders.filter(o => o.status === 'completed'),
    deliveredOrders: filteredOrders.filter(o => o.status === 'delivered')
  }), [filteredOrders]);
  const { activeOrders, runningOrders, pendingOrders, completedOrders, deliveredOrders } = orderStats;

  // Purchase Requests Stats
  const totalPurchases = filteredPurchases;
  const purchaseStats = useMemo(() => ({
    pendingPurchases: filteredPurchases.filter(p => p.status === 'pending' || p.status === 'sent'),
    receivedPurchases: filteredPurchases.filter(p => p.status === 'received')
  }), [filteredPurchases]);
  const { pendingPurchases, receivedPurchases } = purchaseStats;

  // Maintenance Requests Stats
  const maintenanceStats = useMemo(() => {
    const filteredMaintenance = maintenanceRequests.filter(m => isWithinRange(m.date));
    return {
      filteredMaintenance,
      pendingMaintenance: filteredMaintenance.filter(m => m.status === 'pending'),
      rejectedMaintenance: filteredMaintenance.filter(m => m.status === 'rejected'),
      fixedMaintenance: filteredMaintenance.filter(m => m.status === 'fixed')
    };
  }, [maintenanceRequests, isWithinRange]);
  const { filteredMaintenance, pendingMaintenance, rejectedMaintenance, fixedMaintenance } = maintenanceStats;







  return (
    <div className="space-y-8 overflow-visible">
      {activeDashboardTab === 'analytics' ? (
        <motion.div 
          key="analytics"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          ref={dashboardRef} 
          className="space-y-8 print:p-8 origin-top transition-transform duration-300 ease-out"
        >
          <Suspense fallback={<div className="flex items-center justify-center h-96"><div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div></div>}>
            <SalesLazy isSubPage initialTab="monitoring" />
          </Suspense>
        </motion.div>
      ) : activeDashboardTab === 'sales' ? (
        <motion.div
          key="sales"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          ref={dashboardRef}
          className="origin-top transition-transform duration-300 ease-out"
        >
          <Suspense fallback={<div className="flex items-center justify-center h-96"><div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div></div>}>
            <SalesLazy isSubPage initialTab="internal" />
          </Suspense>
        </motion.div>
      ) : (
        <motion.div
          key="sales_dashboard"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="origin-top transition-transform duration-300 ease-out"
        >
          <Suspense fallback={<div className="flex items-center justify-center h-96"><div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div></div>}>
            <SalesLazy isSubPage initialTab="dashboard" />
          </Suspense>
        </motion.div>
      )}

      {/* Date Filter Modal removed and replaced with dropdown in subHeaderContent */}
    </div>
  );
};

export default Dashboard;
