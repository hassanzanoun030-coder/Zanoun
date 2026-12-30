
import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useApp, useAppData } from '../AppContext';
import ManagerEmailToggle from '../components/ManagerEmailToggle';
import Portal from '../components/common/Portal';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import DisplayFilterSelect from '../components/common/DisplayFilterSelect';
import { 
  LayoutList,
  Play,
  Search, 
  DollarSign, 
  Package, 
  Calculator, 
  ArrowUpRight,
  FileText,
  Mail,
  X,
  Plus,
  Trash2,
  Clock,
  Briefcase,
  Settings,
  Layers,
  Users,
  Timer,
  BarChart3,
  TrendingUp,
  PieChart as PieChartIcon,
  Eye,
  CheckCircle2,
  LayoutGrid,
  List,
  Table as TableIcon,
  Grid,
  Square,
  AlertCircle,
  RefreshCw,
  FileBarChart,
  BellOff,
  RotateCcw
} from 'lucide-react';
import { OperationOrder, CostSheet, PurchaseRequest, Employee, AttendanceRecord, Product } from '../types';
import { PrintView } from '../components/PrintViews';
import { dbService } from '../dbService';
import { soundService } from '../soundService';
import { pdfService } from '../services/pdfService';
import { reportingService } from '../services/reportingService';
import Invoices from './Invoices';
import InvoicesSettingsModal from '../components/reports/InvoicesSettingsModal';
import { toast } from 'sonner';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie,
  Legend
} from 'recharts';

import { calculateOrderAnalysis } from '../services/costService';
import { useTableToolbar } from '../components/common/TableToolbar';

const Costs: React.FC = () => {
  const { settings, updateSettings, refreshCostSheets, isAr, setSubHeaderContent, setSubHeaderActions, setPageTitleContent, setPreviewData, setActiveTab, setHasUnseenCosts, costsActiveTab, setCostsActiveTab, emitDataUpdated, resendCostReportEmail, setSettingsInitialTab, setShowManagersModal, setManagerSelectionCallback, saveCostSheet, user } = useApp();
  const { operationOrders, purchaseRequests, products, materialPrices, costSheets, employees, attendance, quotations, sections } = useAppData();
  const { t } = useTranslation();

  const getAnalysis = (order: OperationOrder, sheet?: CostSheet) => {
    return calculateOrderAnalysis(
      order,
      purchaseRequests,
      operationOrders,
      products,
      materialPrices,
      employees,
      costSheets,
      sections,
      sheet,
      settings
    );
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchExpandedLocal, setIsSearchExpandedLocal] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'in_progress' | 'completed'>('all');
  const [selectedOrder, setSelectedOrder] = useState<OperationOrder | null>(null);
  const [selectedStaffRowId, setSelectedStaffRowId] = useState<string | null>(null);
  const { setIsFullScreenView } = useApp();

  const quotationInvoiceTotal = useMemo(() => {
    if (!selectedOrder) return 0;
    if (selectedOrder.quotationTotal != null) return selectedOrder.quotationTotal;
    const q = quotations.find(
      (qt) => qt.id === selectedOrder.quotationId || qt.quotationNumber === selectedOrder.quotationId
    );
    return Number(q?.total ?? selectedOrder.totalPrice ?? 0);
  }, [quotations, selectedOrder]);

  useEffect(() => {
    if (costsActiveTab === 'invoices') {
      setIsFullScreenView(true);
    } else {
      setIsFullScreenView(false);
    }
    return () => setIsFullScreenView(false);
  }, [costsActiveTab, setIsFullScreenView]);

  const [showInvoicesSettings, setShowInvoicesSettings] = useState(false);
  const [manualAdjustment, setManualAdjustment] = useState({ label: '', amount: 0 });

  useEffect(() => {
    if (costsActiveTab === 'invoices') {
      setCostsActiveTab('costs');
    }
  }, [costsActiveTab, setCostsActiveTab]);
  const [showAccountantSettings, setShowAccountantSettings] = useState(false);
  const [accountantData, setAccountantData] = useState({
    name: settings.costAccountantName || '',
    phone: settings.costAccountantPhone || '',
    email: settings.costAccountantEmail || '',
    notifyOnCompletion: settings.notifyCostAccountantOnOrderCompletion || false,
    emailAutomationEnabled: settings.emailAutomationEnabled || false
  });

  const handleSaveAccountantSettings = () => {
    updateSettings({
      costAccountantName: accountantData.name,
      costAccountantPhone: accountantData.phone,
      costAccountantEmail: accountantData.email,
      notifyCostAccountantOnOrderCompletion: accountantData.notifyOnCompletion,
      emailAutomationEnabled: accountantData.emailAutomationEnabled
    });
    setShowAccountantSettings(false);
    soundService.playSuccess();
  };

  const viewMode = 'table' as const;

  const filterCounts = useMemo(() => {
    return {
      all: operationOrders.length,
      pending: operationOrders.filter(o => o.status === 'pending').length,
      in_progress: operationOrders.filter(o => o.status === 'in_progress').length,
      completed: operationOrders.filter(o => o.status === 'completed').length
    };
  }, [operationOrders]);

  const subHeaderContent = useMemo(() => {
    if (costsActiveTab === 'invoices') return null;
    return (
      <div className="flex flex-wrap items-center justify-end gap-4 flex-1">
        {/* Search (moved to start) */}
        <ExpandableSearch value={searchTerm} onChange={setSearchTerm} placeholder={t('search')} />
        <DisplayFilterSelect
          value={statusFilter}
          onChange={(value) => { setStatusFilter(value as any); soundService.playActive(); }}
          ariaLabel={isAr ? 'فلتر حالة التكاليف' : 'Cost status filter'}
          isAr={isAr}
          options={[
            { value: 'all', label: isAr ? 'الكل' : 'All', icon: <LayoutList size={14} />, count: filterCounts.all },
            { value: 'pending', label: isAr ? 'انتظار' : 'Pending', icon: <Clock size={14} />, count: filterCounts.pending },
            { value: 'in_progress', label: isAr ? 'قيد التشغيل' : 'In Progress', icon: <Play size={14} />, count: filterCounts.in_progress },
            { value: 'completed', label: isAr ? 'تم الانتهاء' : 'Completed', icon: <CheckCircle2 size={14} />, count: filterCounts.completed }
          ]}
        />

        {/* duplicate search removed - use the search at the start of the filter bar */}
      </div>
    );
  }, [isAr, searchTerm, viewMode, t, statusFilter, filterCounts, costsActiveTab]);

  useEffect(() => {
    setSubHeaderContent(subHeaderContent);
    return () => setSubHeaderContent(null);
  }, [subHeaderContent, setSubHeaderContent]);



  const pageTitle = useMemo(() => (
    <div className="flex items-center gap-4">
      <div className="flex items-center gap-2">
        <DollarSign size={24} className="text-blue-600" />
        <h1 className="text-xl font-black text-gray-800">
          {costsActiveTab === 'invoices' ? (
            <span className="text-purple-600">
              {isAr ? 'تقرير الطلبيات الشامل' : 'Comprehensive Orders Report'}
            </span>
          ) : (
            t('costs.title')
          )}
        </h1>
      </div>
      
      <div className="fc-page-tabs ml-4 rtl:ml-0 rtl:mr-4">
        {[
          { id: 'costs', icon: DollarSign, label: isAr ? 'تحليل التكاليف' : 'Costs Analysis', color: 'blue' }
        ].map((tab) => (
          <button 
            key={tab.id}
            onClick={() => { setCostsActiveTab(tab.id as any); soundService.playActive(); }} 
            aria-selected={costsActiveTab === tab.id}
            className={`px-4 py-1.5 rounded-lg font-black text-[9px] transition-all flex items-center gap-2 relative overflow-hidden ${costsActiveTab === tab.id ? 'bg-white shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
            style={{ color: costsActiveTab === tab.id ? `var(--${tab.color}-600)` : undefined }}
          >
            {costsActiveTab === tab.id && (
              <motion.div 
                layoutId="costs-tab-indicator"
                className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-3.5 bg-blue-500 rounded-full`}
              />
            )}
            <tab.icon size={12} className={costsActiveTab === tab.id ? (isAr ? 'mr-1' : 'ml-1') : ''} />
            {tab.label}
          </button>
        ))}
      </div>
      {costsActiveTab === 'invoices' && (
        <div className="flex items-center gap-2">
          <ManagerEmailToggle size={18} />
          <button 
            onClick={() => setShowInvoicesSettings(true)}
            className="p-2 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-xl transition-all neu-flat"
            title={isAr ? "إعدادات الإشعارات" : "Notification Settings"}
          >
            <Settings size={18} />
          </button>
        </div>
      )}
    </div>
  ), [costsActiveTab, t, isAr]);

  useEffect(() => {
    setPageTitleContent(pageTitle);
    return () => setPageTitleContent(null);
  }, [pageTitle, setPageTitleContent]);

  const globalAnalytics = useMemo(() => {
    const orderData = operationOrders.map(order => {
      const analysis = getAnalysis(order);
      return {
        id: order.id,
        client: order.clientName,
        revenue: analysis.saleValue,
        cost: analysis.totalCost,
        profit: analysis.profit,
        margin: analysis.margin,
        date: order.registrationDate
      };
    });

    const totalRevenue = orderData.reduce((sum, d) => sum + d.revenue, 0);
    const totalCost = orderData.reduce((sum, d) => sum + d.cost, 0);
    const totalProfit = totalRevenue - totalCost;

    return {
      orderData,
      totalRevenue,
      totalCost,
      totalProfit,
      avgMargin: orderData.length > 0 ? orderData.reduce((sum, d) => sum + d.margin, 0) / orderData.length : 0
    };
  }, [operationOrders, purchaseRequests, products, materialPrices, employees, costSheets]);

  const getStatusInfo = (status: OperationOrder['status']) => {
    switch (status) {
      case 'pending': return { label: isAr ? 'انتظار' : 'Pending', color: 'text-amber-500', bg: 'bg-amber-50', border: 'border-amber-100' };
      case 'in_progress': return { label: isAr ? 'قيد التشغيل' : 'In Progress', color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' };
      case 'completed': return { label: isAr ? 'تم الانتهاء' : 'Completed', color: 'text-emerald-500', bg: 'bg-emerald-50', border: 'border-emerald-100' };
      case 'delivered': return { label: isAr ? 'تم التسليم' : 'Delivered', color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' };
      case 'delayed': return { label: isAr ? 'متأخر' : 'Delayed', color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-200' };
      default: return { label: status, color: 'text-gray-500', bg: 'bg-gray-50', border: 'border-gray-100' };
    }
  };

  const filteredOrders = operationOrders
    .filter(o => 
      (o.clientName.toLowerCase().includes(searchTerm.toLowerCase()) || o.id.includes(searchTerm)) &&
      (statusFilter === 'all' || o.status === statusFilter)
    )
    .slice()
    .sort((a, b) => {
      const ta = new Date(a.registrationDate).getTime();
      const tb = new Date(b.registrationDate).getTime();
      return tb - ta; // newest first
    });

  const costsTableRef = React.useRef<HTMLDivElement>(null);
  const costsToolbar = useTableToolbar({
    storageKey: 'costs',
    total: filteredOrders.length,
    tableRef: viewMode === 'table' ? costsTableRef : undefined,
    enabled: !selectedOrder && costsActiveTab !== 'invoices',
    resetKey: `${viewMode}-${searchTerm}-${statusFilter}`
  });
  const pagedOrders = costsToolbar.slice(filteredOrders);

  const activeCostSheet = useMemo(() => {
    if (!selectedOrder) return null;
    const existing = costSheets.find(s => s.orderId === selectedOrder.id);
    if (existing) return existing;
    
    return {
      orderId: selectedOrder.id,
      laborHourlyRate: 50,
      overheadFixed: 100,
      manualAdjustments: [],
      notes: ''
    } as CostSheet;
  }, [selectedOrder, costSheets]);

  const analysis = useMemo(() => {
    if (!selectedOrder || !activeCostSheet) return null;
    return getAnalysis(selectedOrder, activeCostSheet);
  }, [selectedOrder, activeCostSheet, purchaseRequests, products, employees]);

  const operationAuditRows = useMemo(() => {
    if (!selectedOrder) return [];

    const sectionByReference = new Map<string, typeof sections[number]>();
    sections.forEach(section => {
      sectionByReference.set(section.id, section);
      sectionByReference.set(section.name, section);
    });

    const formatAuditDate = (timestamp?: number) => timestamp
      ? new Intl.DateTimeFormat(isAr ? 'ar-EG' : 'en-US', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(timestamp))
      : '-';

    return selectedOrder.items.flatMap(item => Array.from(new Set(item.sections || [])).map(sectionReference => {
      const section = sectionByReference.get(sectionReference);
      const sectionKey = section?.id || sectionReference;
      const technicianIds = item.technicianIdsPerSection?.[sectionReference]
        || item.technicianIdsPerSection?.[section?.name || '']
        || [];
      const assignedTechnicians = technicianIds
        .map(id => employees.find(employee => employee.id === id)?.name)
        .filter((name): name is string => Boolean(name));
      const assignmentMap = item.machineAssignmentsPerSection?.[sectionReference]
        || item.machineAssignmentsPerSection?.[section?.name || '']
        || {};
      const machineNames = Object.keys(assignmentMap).map(machineId =>
        section?.machines?.find(machine => machine.id === machineId || machine.name === machineId)?.name || machineId
      );
      const completionLog = item.completionLogPerSection?.[sectionReference]
        || item.completionLogPerSection?.[section?.name || '']
        || [];
      const latestCompletion = completionLog[completionLog.length - 1];
      const workMinutes = item.workMinutesPerSection?.[sectionReference]
        ?? item.workMinutesPerSection?.[section?.name || '']
        ?? 0;

      return {
        id: `${item.id}-${sectionKey}`,
        productName: item.itemName,
        sectionName: section?.name || sectionReference,
        sectionReference,
        sectionKey: section?.name || sectionReference,
        technicianIds,
        technicians: assignedTechnicians,
        workers: assignedTechnicians.length || (section?.workersCount || 0),
        machines: Array.from(new Set(machineNames)),
        minutes: workMinutes,
        status: item.statusPerSection?.[sectionReference] || item.statusPerSection?.[section?.name || ''] || 'pending',
        startedAt: formatAuditDate(item.actualStartTimestampPerSection?.[sectionReference] || item.actualStartTimestampPerSection?.[section?.name || '']),
        endedAt: formatAuditDate(item.actualEndTimestampPerSection?.[sectionReference] || item.actualEndTimestampPerSection?.[section?.name || '']),
        completedAt: latestCompletion ? formatAuditDate(latestCompletion.timestamp) : '-',
        completedBy: latestCompletion?.completedBy || '-'
      };
    }));
  }, [selectedOrder, sections, employees, isAr]);

  const selectedStaffRow = useMemo(() => {
    if (!selectedStaffRowId) return null;
    return operationAuditRows.find(row => row.id === selectedStaffRowId) || null;
  }, [operationAuditRows, selectedStaffRowId]);

  const selectedStaffDetails = useMemo(() => {
    if (!selectedStaffRow) return [];
    const formatDuration = (minutes: number) => {
      const totalMinutes = Math.max(0, Math.round(minutes));
      const hours = Math.floor(totalMinutes / 60);
      const remainingMinutes = totalMinutes % 60;
      return isAr ? `${hours} س ${remainingMinutes} د` : `${hours}h ${remainingMinutes}m`;
    };
    const now = Date.now();
    const isRunning = selectedStaffRow.status === 'running';

    return selectedStaffRow.technicianIds.map(employeeId => {
      const employee = employees.find(candidate => candidate.id === employeeId);
      const entries = selectedOrder?.items
        .map(item => item.technicianWorkPerSection?.[selectedStaffRow.sectionKey]?.[employeeId]
          || item.technicianWorkPerSection?.[selectedStaffRow.sectionReference]?.[employeeId])
        .filter(Boolean) || [];
      const savedMinutes = entries.reduce((total, entry) => total + Number(entry?.workMinutes || 0), 0);
      const liveMinutes = isRunning
        ? entries.reduce((total, entry) => total + (entry?.lastStartTimestamp ? (now - entry.lastStartTimestamp) / 60000 : 0), 0)
        : 0;
      const totalMinutes = savedMinutes + liveMinutes;

      return {
        employee,
        employeeId,
        totalMinutes,
        duration: formatDuration(totalMinutes)
      };
    });
  }, [selectedStaffRow, selectedOrder, employees, isAr]);

  const handleSaveSheet = async (updatedSheet: CostSheet) => {
    const isNew = !costSheets.some(s => s.orderId === updatedSheet.orderId);
    const finalSheet = { ...updatedSheet, isNew: isNew || updatedSheet.isNew };
    await saveCostSheet(finalSheet);
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
  };

  const addAdjustment = () => {
    if (!activeCostSheet || !manualAdjustment.label) return;
    const updated: CostSheet = {
      ...activeCostSheet,
      manualAdjustments: [ ...(activeCostSheet.manualAdjustments || []), { label: manualAdjustment.label, amount: manualAdjustment.amount } ]
    };
    handleSaveSheet(updated);
    setManualAdjustment({ label: '', amount: 0 });
  };

  const removeAdjustment = (index: number) => {
    if (!activeCostSheet) return;
    const updated: CostSheet = {
      ...activeCostSheet,
      manualAdjustments: (activeCostSheet.manualAdjustments || []).filter((_, i) => i !== index)
    };
    handleSaveSheet(updated);
  };

  const getSentStatusInfo = (isSent: boolean | undefined, emailStatus?: string) => {
    if (emailStatus === 'failed') {
      return {
        label: isAr ? 'فشل الإرسال' : 'Failed',
        color: 'text-red-600',
        bg: 'bg-red-50',
        border: 'border-red-100',
        icon: <AlertCircle size={12} />
      };
    }
    if (isSent || emailStatus === 'sent') {
      return {
        label: isAr ? 'تم الإرسال' : 'Sent',
        color: 'text-emerald-600',
        bg: 'bg-emerald-50',
        border: 'border-emerald-100',
        icon: <CheckCircle2 size={12} />
      };
    }
    return {
      label: isAr ? 'لم يرسل' : 'Not Sent',
      color: 'text-gray-400',
      bg: 'bg-gray-50',
      border: 'border-gray-100',
      icon: <Clock size={12} />
    };
  };

  const renderOrders = () => {
    if (viewMode === 'table') {
      return (
        <div ref={costsTableRef} className="border-none rounded-none overflow-hidden bg-transparent shadow-none costs-fullwidth">
          <table className="w-full border-collapse text-right" dir={isAr ? 'rtl' : 'ltr'}>
            <thead>
              <tr className="text-[10px] font-black text-white uppercase tracking-wider sticky top-0 z-40 shadow-md" style={{ backgroundColor: 'var(--accent)' }}>
                <th className="border-none px-2 py-1.5 w-32">{isAr ? 'رقم الطلب' : 'Order ID'}</th>
                <th className="border-none px-2 py-1.5 w-32">{isAr ? 'رقم أمر التشغيل' : 'Order #'}</th>
                <th className="border-none px-2 py-1.5 w-32">{isAr ? 'رقم عرض السعر' : 'Quotation #'}</th>
                <th className="border-none px-2 py-1.5 min-w-[200px]">{isAr ? 'العميل' : 'Client'}</th>
                <th className="border-none px-2 py-1.5 min-w-[150px]">{isAr ? 'المندوب' : 'Representative'}</th>
                <th className="border-none px-2 py-1.5 w-40">{isAr ? 'التاريخ' : 'Date'}</th>
                <th className="border-none px-2 py-1.5 w-40">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="border-none px-2 py-1.5 w-48">{isAr ? 'حالة الإرسال' : 'Sent Status'}</th>
                <th className="border-none px-2 py-1.5 w-32">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {pagedOrders.map((order, idx) => {
                const sheet = costSheets.find(s => s.orderId === order.id);
                const isNew = sheet?.isNew;
                const status = getStatusInfo(order.status);
                
                return (
                  <tr 
                    key={order.id} 
                    onClick={async () => {
                      setSelectedOrder(order);
                      if (sheet && sheet.isNew) {
                        const updated = { ...sheet, isNew: false };
                        await saveCostSheet(updated);
                      }
                    }}
                    className={`${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'} hover:bg-blue-50/20 transition-colors cursor-pointer group border-b border-gray-200`}
                  >
                    <td className="border-none px-2 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-blue-600">#{order.id}</span>
                        {isNew && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
                      </div>
                    </td>
                    <td className="border-none px-2 py-1.5">
                      <span className="text-xs font-black text-gray-700">{order.orderNumber || '-'}</span>
                    </td>
                    <td className="border-none px-2 py-1.5">
                      <span className="text-xs font-black text-gray-700">{order.quotationId || '-'}</span>
                    </td>
                    <td className="border-none px-2 py-1.5">
                      <span className="text-sm font-black text-gray-700 group-hover:text-blue-600 transition-colors">{order.clientName}</span>
                    </td>
                    <td className="border-none px-2 py-1.5">
                      <span className="text-xs font-bold text-gray-600">{order.representative}</span>
                    </td>
                    <td className="border-none px-2 py-1.5">
                      <span className="text-[10px] font-bold text-gray-400">{order.registrationDate}</span>
                    </td>
                    <td className="border-none px-2 py-1.5">
                      <span className={`text-[9px] font-black px-2 py-0.5 rounded border ${status.bg} ${status.color} ${status.border} shadow-sm`}>
                        {status.label}
                      </span>
                    </td>
                    <td className="border-none px-2 py-1.5">
                      {(() => {
                        const sentInfo = getSentStatusInfo(order.isSent, order.emailStatus);
                        return (
                          <div className="flex items-center gap-2">
                            <span className={`text-[9px] font-black px-2 py-0.5 rounded border ${sentInfo.bg} ${sentInfo.color} ${sentInfo.border} shadow-sm flex items-center gap-1 w-fit`}>
                              {sentInfo.icon}
                              {sentInfo.label}
                            </span>
                            {order.emailStatus === 'failed' && (
                              <button
                                onClick={(e) => { e.stopPropagation(); resendCostReportEmail(order); }}
                                className="p-1.5 neu-button rounded-lg text-amber-600 hover:scale-110 transition-transform"
                                title={isAr ? 'إعادة الإرسال' : 'Resend'}
                              >
                                <RefreshCw size={10} />
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="border-none px-2 py-1.5">
                      <button 
                        onClick={(e) => { e.stopPropagation(); handlePrintReport(order); }}
                        className="p-1 text-blue-500 hover:text-blue-700 transition-colors"
                        title={isAr ? 'معاينة تحليل التكاليف' : 'Preview cost analysis'}
                        aria-label={isAr ? 'معاينة تحليل التكاليف' : 'Preview cost analysis'}
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    const gridClasses = {
      standard: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8",
      compact: "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6",
      list: "grid grid-cols-1 gap-4",
      icon: "grid grid-cols-3 md:grid-cols-5 lg:grid-cols-8 gap-4"
    };

    return (
      <div className={gridClasses[viewMode as keyof typeof gridClasses]}>
        {pagedOrders.map(order => {
          const sheet = costSheets.find(s => s.orderId === order.id);
          const isNew = sheet?.isNew;
          const status = getStatusInfo(order.status);
          
          if (viewMode === 'icon') {
            return (
              <motion.div
                key={`cost-order-${order.id}`}
                whileHover={{ scale: 1.05 }}
                onClick={async () => {
                  setSelectedOrder(order);
                  if (sheet && sheet.isNew) {
                    const updated = { ...sheet, isNew: false };
                    await saveCostSheet(updated);
                  }
                }}
                className="neu-flat p-4 rounded-2xl cursor-pointer flex flex-col items-center gap-2 border border-white/40 relative"
              >
                {isNew && <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500" />}
                <div className="w-10 h-10 neu-button rounded-xl flex items-center justify-center text-blue-500">
                  <Briefcase size={20} />
                </div>
                <span className="text-[9px] font-black text-gray-700 text-center line-clamp-1">{order.clientName}</span>
                <span className="text-[8px] font-bold text-blue-500">#{order.id}</span>
              </motion.div>
            );
          }

          if (viewMode === 'list') {
            return (
              <motion.div
                key={`cost-order-${order.id}`}
                whileHover={{ x: isAr ? -5 : 5 }}
                onClick={async () => {
                  setSelectedOrder(order);
                  if (sheet && sheet.isNew) {
                    const updated = { ...sheet, isNew: false };
                    await saveCostSheet(updated);
                  }
                }}
                className="neu-flat p-4 rounded-2xl cursor-pointer flex items-center justify-between border border-white/40 relative group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 neu-button rounded-xl flex items-center justify-center text-blue-500">
                    <Briefcase size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-gray-700 group-hover:text-blue-600 transition-colors">{order.clientName}</h3>
                      <span className="text-[10px] font-bold text-gray-400">({order.representative})</span>
                      <span className={`px-2 py-0.5 rounded-lg text-[8px] font-black uppercase ${
                        order.orderType === 'sample' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-600'
                      }`}>
                        {isAr ? (order.orderType === 'sample' ? 'عينة' : 'طلبية') : (order.orderType || 'order')}
                      </span>
                      {isNew && <span className="text-[8px] font-black text-emerald-500 uppercase">{isAr ? 'جديد' : 'NEW'}</span>}
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-[9px] font-black text-blue-500">#{order.id}</span>
                      <span className="text-[9px] font-bold text-gray-400 flex items-center gap-1">
                        <Clock size={10} /> {order.registrationDate}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className={`text-[8px] font-black px-2 py-0.5 rounded border ${status.bg} ${status.color} ${status.border}`}>
                    {status.label}
                  </span>
                  <button 
                    onClick={(e) => { e.stopPropagation(); handlePrintReport(order); }}
                    className="p-2 neu-button rounded-lg text-blue-500 hover:scale-110 transition-transform"
                  >
                    <Eye size={12} />
                  </button>
                </div>
              </motion.div>
            );
          }

          const isCompact = viewMode === 'compact';

          return (
            <motion.div 
              key={`cost-order-${order.id}`} 
              whileHover={{ y: -5 }} 
              onClick={async () => {
                setSelectedOrder(order);
                if (sheet && sheet.isNew) {
                  const updated = { ...sheet, isNew: false };
                  await saveCostSheet(updated);
                }
              }} 
              className={`neu-flat ${isCompact ? 'p-5 rounded-[30px]' : 'p-8 rounded-[40px]'} cursor-pointer group border border-white/40 relative overflow-hidden`}
            >
              {isNew && (
                <div className={`absolute top-0 right-0 bg-emerald-500 text-white font-black px-3 py-1 rounded-bl-xl shadow-lg z-10 animate-pulse ${isCompact ? 'text-[7px]' : 'text-[8px]'}`}>
                  {isAr ? 'جديد' : 'NEW'}
                </div>
              )}
              <div className="flex justify-between items-start mb-4">
                <div className={`${isCompact ? 'w-10 h-10' : 'w-12 h-12'} neu-button rounded-xl flex items-center justify-center text-blue-500`}>
                  <Briefcase size={isCompact ? 20 : 24} />
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="flex gap-2">
                    <button 
                      onClick={(e) => { e.stopPropagation(); handlePrintReport(order); }}
                      className="p-2 neu-button rounded-lg text-blue-500 hover:scale-110 transition-transform"
                      title={isAr ? 'معاينة' : 'Preview'}
                    >
                      <Eye size={isCompact ? 12 : 14} />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); resendCostReportEmail(order); }}
                      className={`p-2 neu-button rounded-lg hover:scale-110 transition-transform ${order.emailStatus === 'failed' ? 'text-red-500' : 'text-emerald-500'}`}
                      title={isAr ? 'إرسال بالبريد' : 'Send via Email'}
                    >
                      {order.emailStatus === 'failed' ? <RefreshCw size={isCompact ? 12 : 14} /> : <Mail size={isCompact ? 12 : 14} />}
                    </button>
                    <span className={`font-black text-blue-600 bg-blue-50 px-2 py-1 rounded shadow-inner ${isCompact ? 'text-[8px]' : 'text-[10px]'}`}>#{order.id}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className={`px-2 py-0.5 rounded-lg font-black uppercase ${
                      order.orderType === 'sample' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-600'
                    } ${isCompact ? 'text-[7px]' : 'text-[8px]'}`}>
                      {isAr ? (order.orderType === 'sample' ? 'عينة' : 'طلبية') : (order.orderType || 'order')}
                    </span>
                    <span className={`${isCompact ? 'text-[8px]' : 'text-[9px]'} font-black px-2 py-0.5 rounded border ${status.bg} ${status.color} ${status.border} shadow-sm`}>
                      {status.label}
                    </span>
                  </div>
                </div>
              </div>
              <h3 className={`${isCompact ? 'text-base' : 'text-xl'} font-black text-gray-700 group-hover:text-blue-600 transition-colors line-clamp-1`}>{order.clientName}</h3>
              <div className="flex items-center gap-2 mt-1">
                <Users size={12} className="text-gray-400" />
                <span className="text-[10px] font-bold text-gray-500">{order.representative}</span>
              </div>
              <div className="mt-4 flex items-center gap-2 text-gray-400 font-bold">
                 <Clock size={isCompact ? 10 : 12} />
                 <span className={isCompact ? 'text-[8px]' : 'text-[10px]'}>{order.registrationDate}</span>
              </div>
            </motion.div>
          );
        })}
      </div>
    );
  };

  const manualAdjustmentTotal = useMemo(() => {
    return activeCostSheet?.manualAdjustments.reduce((total, adj) => total + (adj.amount || 0), 0) ?? 0;
  }, [activeCostSheet?.manualAdjustments]);

  const handlePrintReport = useCallback(async (orderToPrint?: OperationOrder) => {
    const targetOrder = orderToPrint || selectedOrder;
    if (!targetOrder) return;

    const sheet = costSheets.find(s => s.orderId === targetOrder.id) || {
      orderId: targetOrder.id,
      laborHourlyRate: 50,
      overheadFixed: 100,
      manualAdjustments: [],
      notes: ''
    };

    const orderAnalysis = getAnalysis(targetOrder, sheet as CostSheet);

    setPreviewData({
      title: isAr ? `تقرير التكاليف: ${targetOrder.clientName}` : `Cost Report: ${targetOrder.clientName}`,
      type: 'cost',
      data: { ...sheet, ...orderAnalysis, clientName: targetOrder.clientName, productName: targetOrder.items[0]?.itemName },
      previousTab: 'costs'
    });
  }, [selectedOrder, costSheets, getAnalysis, isAr, setPreviewData, setActiveTab]);

  const handleExportToPDF = useCallback(async () => {
    if (!selectedOrder) return;
    await reportingService.exportToPDF('printable-cost', `Actual_CostSheet_${selectedOrder.id}.pdf`, user?.username);
    soundService.playActive();
  }, [selectedOrder, user?.username]);

  const handleExportToExcel = useCallback(async () => {
    if (!selectedOrder || !analysis) return;

    const CategoryKey = isAr ? 'الفئة' : 'Category';
    const DescriptionKey = isAr ? 'الوصف' : 'Description';
    const AmountKey = isAr ? 'المبلغ' : 'Amount';
    const QtyKey = isAr ? 'الكمية' : 'Qty';
    const UnitCostKey = isAr ? 'سعر الوحدة' : 'Unit Cost';
    const TaxKey = isAr ? 'الضريبة' : 'Tax';
    const TotalKey = isAr ? 'الإجمالي' : 'Total';
    const StatusKey = isAr ? 'الحالة' : 'Status';
    const MinutesKey = isAr ? 'الدقائق' : 'Minutes';
    const WorkersKey = isAr ? 'الفنيون' : 'Workers';
    const DeptCostKey = isAr ? 'تكلفة القسم' : 'Dept Cost';
    const TechCostKey = isAr ? 'تكلفة الفني' : 'Tech Cost';
    const TotalCostKey = isAr ? 'التكلفة الكلية' : 'Total Cost';

    const baseRow = {
      [CategoryKey]: '',
      [DescriptionKey]: '',
      [AmountKey]: '',
      [QtyKey]: '',
      [UnitCostKey]: '',
      [TaxKey]: '',
      [TotalKey]: '',
      [StatusKey]: '',
      [MinutesKey]: '',
      [WorkersKey]: '',
      [DeptCostKey]: '',
      [TechCostKey]: '',
      [TotalCostKey]: ''
    };

    const summaryRows = [
      {
        ...baseRow,
        [CategoryKey]: isAr ? 'الخام' : 'Material Cost',
        [DescriptionKey]: isAr ? 'تكلفة المواد الفعلية' : 'Actual material cost',
        [AmountKey]: analysis.materialCost.toFixed(1)
      },
      {
        ...baseRow,
        [CategoryKey]: isAr ? 'العمل' : 'Labor Cost',
        [DescriptionKey]: isAr ? 'تكلفة العمل الفعلية' : 'Actual labor cost',
        [AmountKey]: analysis.laborCost.toFixed(1)
      },
      {
        ...baseRow,
        [CategoryKey]: isAr ? 'الأقسام' : 'Dept Cost',
        [DescriptionKey]: isAr ? 'تكلفة أقسام التشغيل' : 'Department operating cost',
        [AmountKey]: analysis.totalDeptCost.toFixed(1)
      },
      {
        ...baseRow,
        [CategoryKey]: isAr ? 'الإدارة' : 'Overhead',
        [DescriptionKey]: isAr ? 'الرسوم الثابتة' : 'Fixed overhead cost',
        [AmountKey]: analysis.overheadFixed.toFixed(1)
      },
      {
        ...baseRow,
        [CategoryKey]: isAr ? 'التعديلات' : 'Adjustments',
        [DescriptionKey]: isAr ? 'التعديلات اليدوية المضافة' : 'Manual adjustments total',
        [AmountKey]: manualAdjustmentTotal.toFixed(1)
      },
      {
        ...baseRow,
        [CategoryKey]: isAr ? 'الإجمالي' : 'Total Cost',
        [DescriptionKey]: isAr ? 'الإجمالي النهائي' : 'Final actual cost',
        [AmountKey]: analysis.totalCost.toFixed(1)
      }
    ];

    const materialRows = analysis.materialItems.map(item => ({
      ...baseRow,
      [CategoryKey]: isAr ? 'المواد' : 'Materials',
      [DescriptionKey]: item.name,
      [QtyKey]: item.qty,
      [UnitCostKey]: item.cost.toFixed(1),
      [TaxKey]: item.tax.toFixed(1),
      [TotalKey]: item.total.toFixed(1),
      [StatusKey]: item.isActual ? (isAr ? 'فعلية' : 'Actual') : (isAr ? 'مقترحة' : 'Suggested')
    }));

    const laborRows = analysis.laborInsights.map(insight => ({
      ...baseRow,
      [CategoryKey]: isAr ? 'العمل' : 'Labor',
      [DescriptionKey]: insight.section,
      [MinutesKey]: insight.minutes,
      [WorkersKey]: insight.workers,
      [DeptCostKey]: insight.deptCost.toFixed(1),
      [TechCostKey]: insight.techCost.toFixed(1),
      [TotalCostKey]: insight.calcCost.toFixed(1)
    }));

    const rows = [
      ...summaryRows,
      ...materialRows,
      ...laborRows
    ];

    await reportingService.exportGenericToExcel(
      rows,
      isAr ? 'تحليل التكلفة' : 'Cost Analysis',
      `Cost_Analysis_${selectedOrder.id}.xlsx`,
      settings.companyName,
      [18, 32, 12, 12, 12, 12, 15, 15, 15, 15, 15, 15, 15],
      isAr,
      user?.username
    );
  }, [selectedOrder, analysis, isAr, manualAdjustmentTotal, settings.companyName, user?.username, activeCostSheet]);

  const subHeaderActions = useMemo(() => ({
    onExportExcel: handleExportToExcel,
    onExportPDF: handleExportToPDF
  }), [handleExportToExcel, handleExportToPDF]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActions);
    return () => setSubHeaderActions(undefined);
  }, [subHeaderActions, setSubHeaderActions]);

  return (
    <>
      {/* Cost Accountant Settings Modal */}
      <InvoicesSettingsModal 
        isOpen={showInvoicesSettings}
        onClose={() => setShowInvoicesSettings(false)}
      />

      <AnimatePresence>
        {showAccountantSettings && (
          <div className="fixed inset-0 z-[100] flex items-start justify-center p-4 bg-black/40 backdrop-blur-sm overflow-y-auto pt-10">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -20 }}
              className="bg-white rounded-[40px] shadow-2xl w-full max-w-md overflow-hidden neu-flat mb-10"
            >
              <div className="p-8 border-b border-gray-100 flex items-center justify-between bg-blue-50/30">
                <div className="flex items-center gap-4">
                  <div className="p-3 rounded-2xl bg-blue-500 text-white shadow-lg shadow-blue-200">
                    <Settings size={24} />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-gray-800 leading-none mb-1">
                      {isAr ? 'إعدادات محاسب التكاليف' : 'Cost Accountant Settings'}
                    </h2>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                      {isAr ? 'بيانات التواصل التلقائي' : 'Automated Contact Details'}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowAccountantSettings(false)}
                  className="p-2 rounded-2xl hover:bg-white text-gray-400 hover:text-red-500 transition-all neu-button"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-8 space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">
                    {isAr ? 'اسم محاسب التكاليف' : 'Cost Accountant Name'}
                  </label>
                  <div className="relative group">
                    <div className={`absolute inset-y-0 ${isAr ? 'right-0 pr-4' : 'left-0 pl-4'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors`}>
                      <Users size={18} />
                    </div>
                    <input
                      type="text"
                      value={accountantData.name}
                      onChange={(e) => setAccountantData(prev => ({ ...prev, name: e.target.value }))}
                      className={`w-full p-4 ${isAr ? 'pr-12' : 'pl-12'} rounded-2xl bg-gray-50 border-none focus:ring-2 focus:ring-blue-500/20 text-sm font-bold text-gray-700 neu-inset transition-all`}
                      placeholder={isAr ? 'أدخل الاسم...' : 'Enter name...'}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">
                    {isAr ? 'رقم الجوال' : 'Phone Number'}
                  </label>
                  <div className="relative group">
                    <div className={`absolute inset-y-0 ${isAr ? 'right-0 pr-4' : 'left-0 pl-4'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors`}>
                      <Briefcase size={18} />
                    </div>
                    <input
                      type="text"
                      value={accountantData.phone}
                      onChange={(e) => setAccountantData(prev => ({ ...prev, phone: e.target.value }))}
                      className={`w-full p-4 ${isAr ? 'pr-12' : 'pl-12'} rounded-2xl bg-gray-50 border-none focus:ring-2 focus:ring-blue-500/20 text-sm font-bold text-gray-700 neu-inset transition-all`}
                      placeholder={isAr ? '010...' : '010...'}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">
                    {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                  </label>
                  <div className={`relative group`}>
                    <div className={`absolute inset-y-0 ${isAr ? 'right-0 pr-4' : 'left-0 pl-4'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors`}>
                      <Mail size={18} />
                    </div>
                    <input
                      type="email"
                      value={accountantData.email}
                      onChange={(e) => setAccountantData(prev => ({ ...prev, email: e.target.value }))}
                      className={`w-full p-4 ${isAr ? 'pr-12' : 'pl-12'} rounded-2xl bg-gray-50 border-none focus:ring-2 focus:ring-blue-500/20 text-sm font-bold text-gray-700 neu-inset transition-all`}
                      placeholder="zanounsystems@gmail.com"
                    />
                  </div>
                </div>

                <div className="pt-4 space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-2xl bg-blue-50/50 border border-blue-100/50">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${accountantData.emailAutomationEnabled ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-400'}`}>
                        <Mail size={14} />
                      </div>
                      <div>
                        <p className="text-xs font-black text-gray-700">{isAr ? 'تفعيل الأتمتة البريدية' : 'Enable Email Automation'}</p>
                        <p className="text-[9px] text-gray-400 font-bold">{isAr ? 'تفعيل إرسال الرسائل التلقائية' : 'Enable automated email sending'}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setAccountantData(prev => ({ ...prev, emailAutomationEnabled: !prev.emailAutomationEnabled }))}
                      className={`w-10 h-5 rounded-full transition-all relative ${accountantData.emailAutomationEnabled ? 'bg-blue-500' : 'bg-gray-300'}`}
                    >
                      <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${isAr ? (accountantData.emailAutomationEnabled ? 'left-1' : 'right-1') : (accountantData.emailAutomationEnabled ? 'right-1' : 'left-1')}`} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-2xl bg-emerald-50/50 border border-emerald-100/50">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg transition-all ${accountantData.notifyOnCompletion ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-200' : 'bg-gray-100 text-gray-400 border border-gray-200'}`}>
                        {accountantData.notifyOnCompletion ? (
                          <CheckCircle2 size={14} />
                        ) : (
                          <BellOff size={14} />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-black text-gray-700">{isAr ? 'إشعار عند الاكتمال' : 'Notify on Completion'}</p>
                        <p className="text-[9px] text-gray-400 font-bold">{isAr ? 'إرسال إيميل عند اكتمال أمر التشغيل' : 'Send email when an order is completed'}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setAccountantData(prev => ({ ...prev, notifyOnCompletion: !prev.notifyOnCompletion }))}
                      className={`w-10 h-5 rounded-full transition-all relative ${accountantData.notifyOnCompletion ? 'bg-emerald-500' : 'bg-gray-300'}`}
                    >
                      <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${isAr ? (accountantData.notifyOnCompletion ? 'left-1' : 'right-1') : (accountantData.notifyOnCompletion ? 'right-1' : 'left-1')}`} />
                    </button>
                  </div>
                </div>

                <button
                  onClick={handleSaveAccountantSettings}
                  className="w-full p-4 rounded-2xl bg-blue-600 text-white font-black shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
                >
                  <FileText size={20} />
                  {isAr ? 'حفظ الإعدادات' : 'Save Settings'}
                </button>
              </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <Portal>
        <AnimatePresence>
          {selectedStaffRow && (
            <div
              className="fixed inset-0 z-[2147483647] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              onClick={() => setSelectedStaffRowId(null)}
            >
              <motion.div
                initial={{ opacity: 0, y: -20, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20, scale: 0.98 }}
                onClick={event => event.stopPropagation()}
                dir={isAr ? 'rtl' : 'ltr'}
                className="my-auto max-h-[calc(100vh-2rem)] w-full max-w-5xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
              >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-100 bg-blue-50/70 px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-2xl bg-blue-600 p-3 text-white shadow-lg shadow-blue-200"><Users size={22} /></div>
                  <div>
                    <h2 className="text-lg font-black text-slate-800">{isAr ? 'تفاصيل الفنيين والعمال' : 'Technicians and Workers Details'}</h2>
                    <p className="text-xs font-bold text-slate-500">{selectedStaffRow.productName} • {selectedStaffRow.sectionName}</p>
                  </div>
                </div>
                <button type="button" onClick={() => setSelectedStaffRowId(null)} className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-white hover:text-red-500" title={isAr ? 'إغلاق' : 'Close'}>
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-px bg-slate-100 md:grid-cols-4">
                {[
                  [isAr ? 'القسم' : 'Section', selectedStaffRow.sectionName],
                  [isAr ? 'بداية التشغيل' : 'Started', selectedStaffRow.startedAt],
                  [isAr ? 'نهاية التشغيل' : 'Ended', selectedStaffRow.endedAt],
                  [isAr ? 'عدد العاملين' : 'Staff count', selectedStaffDetails.length]
                ].map(([label, value]) => (
                  <div key={label} className="bg-white px-4 py-3">
                    <p className="text-[9px] font-black uppercase text-slate-400">{label}</p>
                    <p className="mt-1 truncate text-xs font-black text-slate-700">{value}</p>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto p-4">
                <table className="min-w-[760px] w-full border-collapse text-xs">
                  <thead className="bg-[var(--accent)] text-white">
                    <tr>
                      {[isAr ? 'الاسم' : 'Name', isAr ? 'الرقم الوظيفي' : 'Employee No.', isAr ? 'المهنة' : 'Position', isAr ? 'الجوال' : 'Phone', isAr ? 'بدء العمل' : 'Work started', isAr ? 'نهاية العمل' : 'Work ended', isAr ? 'إجمالي التشغيل' : 'Total operating time'].map(header => (
                        <th key={header} className="px-3 py-3 text-right text-[10px] font-black whitespace-nowrap">{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {selectedStaffDetails.map((staff, index) => (
                      <tr key={staff.employeeId} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                        <td className="px-3 py-3 font-black text-slate-800">{staff.employee?.name || staff.employeeId}</td>
                        <td className="px-3 py-3 text-slate-600">{staff.employee?.employeeNumber || '-'}</td>
                        <td className="px-3 py-3 text-slate-600">{staff.employee?.position || (isAr ? 'فني/عامل' : 'Technician/Worker')}</td>
                        <td className="px-3 py-3 text-slate-600">{staff.employee?.phone || '-'}</td>
                        <td className="px-3 py-3 whitespace-nowrap text-slate-500">{selectedStaffRow.startedAt}</td>
                        <td className="px-3 py-3 whitespace-nowrap text-slate-500">{selectedStaffRow.endedAt}</td>
                        <td className="px-3 py-3 whitespace-nowrap font-black text-emerald-700">{staff.duration}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {selectedStaffDetails.length === 0 && (
                  <div className="py-10 text-center font-bold text-slate-400">{isAr ? 'لا توجد بيانات فنيين مسجلين لهذا التشغيل' : 'No assigned staff data for this operation'}</div>
                )}
              </div>
            </motion.div>
          </div>
        )}
        </AnimatePresence>
      </Portal>

      <AnimatePresence mode="wait">
        {costsActiveTab === 'invoices' ? (
          <motion.div
            key="invoices"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="w-full px-4"
          >
            <div className="w-full min-h-[500px]">
              <Invoices isInternal />
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="costs"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="space-y-10 pb-20"
            dir={isAr ? 'rtl' : 'ltr'}
          >
            {!selectedOrder ? (
              renderOrders()
            ) : analysis && (
        <motion.div id="printable-cost" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4 pb-12 w-full max-w-full actual-costs-fullwidth">
          <div className="flex flex-wrap items-stretch gap-3 p-3 rounded-[30px] bg-slate-950/5 shadow-sm">
             <div className="flex-1 min-w-[160px] p-3 rounded-2xl bg-red-50/80 border-l-4 border-red-400">
                <p className="text-[9px] font-black text-red-500 uppercase mb-1">{t('totalActualCost')}</p>
                <p className="text-lg font-black text-red-600 tabular-nums">{analysis.totalCost.toFixed(1)}</p>
             </div>
             <div className="flex-1 min-w-[160px] p-3 rounded-2xl bg-indigo-50/80 border-l-4 border-indigo-400">
                <p className="text-[9px] font-black text-indigo-500 uppercase mb-1">{isAr ? 'إجمالي الفاتورة' : t('totalInvoice')}</p>
                <p className="text-lg font-black text-indigo-600 tabular-nums">{quotationInvoiceTotal.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</p>
             </div>
             <div className="flex-1 min-w-[160px] p-3 rounded-2xl bg-blue-50/80 border-l-4 border-blue-400">
                <p className="text-[9px] font-black text-blue-500 uppercase mb-1">{t('materialInvoice')}</p>
                <p className="text-lg font-black text-blue-600 tabular-nums">{analysis.materialCost.toFixed(1)}</p>
             </div>
             <div className="flex-1 min-w-[160px] p-3 rounded-2xl bg-emerald-50/80 border-l-4 border-emerald-400">
                <p className="text-[9px] font-black text-emerald-500 uppercase mb-1">{t('laborCosts')}</p>
                <p className="text-lg font-black text-emerald-600 tabular-nums">{analysis.laborCost.toFixed(1)}</p>
             </div>
             <div className="flex-1 min-w-[160px] p-3 rounded-2xl bg-purple-50/80 border-l-4 border-purple-400">
                <p className="text-[9px] font-black text-purple-500 uppercase mb-1">{isAr ? 'تكلفة الاقسام' : 'Dept Costs'}</p>
                <p className="text-lg font-black text-purple-600 tabular-nums">{analysis.totalDeptCost.toFixed(1)}</p>
             </div>
             {analysis.hasSample && (
               <div className="flex-1 min-w-[160px] p-3 rounded-2xl bg-orange-50/80 border-l-4 border-orange-400">
                  <p className="text-[9px] font-black text-orange-500 uppercase mb-1">{isAr ? 'تكاليف العينة' : 'Sample Costs'}</p>
                  <p className="text-lg font-black text-orange-600 tabular-nums">{analysis.totalSampleCost.toFixed(1)}</p>
               </div>
             )}
          </div>

          <div className="rounded-none border border-blue-100 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-blue-100 bg-blue-50/60">
              <div className="flex items-center gap-3">
                <FileBarChart className="text-blue-600" size={20} />
                <div>
                  <h3 className="text-base font-black text-gray-800">{isAr ? 'سجل بيانات وتشغيل الطلبية' : 'Order and Production Record'}</h3>
                  <p className="text-[10px] font-bold text-gray-400">{isAr ? 'مرجع موحد للمنتجات والأقسام والفنيين والتوقيتات' : 'A unified reference for products, sections, technicians, and timestamps'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-blue-600 px-3 py-1 text-[10px] font-black text-white">
                  {operationAuditRows.length} {isAr ? 'سجل تشغيل' : 'operation records'}
                </span>
                <button onClick={() => resendCostReportEmail(selectedOrder)} className={`neu-button p-2 rounded-xl transition-all ${selectedOrder.emailStatus === 'failed' ? 'text-red-500' : 'text-emerald-500'}`} title={isAr ? 'إرسال بالبريد' : 'Send via Email'}>
                  {selectedOrder.emailStatus === 'failed' ? <RefreshCw size={16} /> : <Mail size={16} />}
                </button>
                <button onClick={() => setSelectedOrder(null)} className="neu-button p-2 rounded-xl text-gray-500 hover:text-red-500 transition-colors" title={isAr ? 'إغلاق التحليل' : 'Close analysis'}>
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-px bg-slate-100 md:grid-cols-6">
              {[
                [isAr ? 'العميل' : 'Client', selectedOrder.clientName],
                [isAr ? 'مرجع الطلب' : 'Order reference', `#${selectedOrder.orderNumber || selectedOrder.id}`],
                [isAr ? 'تاريخ التسجيل' : 'Registered', selectedOrder.registrationDate || '-'],
                [isAr ? 'موعد التسليم' : 'Deadline', selectedOrder.deadline || '-'],
                [isAr ? 'المسؤول' : 'Representative', selectedOrder.representative || '-'],
                [isAr ? 'الحالة' : 'Status', getStatusInfo(selectedOrder.status).label]
              ].map(([label, value]) => (
                <div key={label} className="bg-white px-4 py-3">
                  <p className="text-[9px] font-black uppercase text-slate-400">{label}</p>
                  <p className="mt-1 truncate text-xs font-black text-slate-700">{value}</p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-[1100px] w-full border-collapse text-xs">
                <thead className="bg-[var(--accent)] text-white">
                  <tr>
                    {[isAr ? 'المنتج' : 'Product', isAr ? 'القسم' : 'Section', isAr ? 'الفنيون / العمال' : 'Technicians / Workers', isAr ? 'الماكينات' : 'Machines', isAr ? 'الدقائق' : 'Minutes', isAr ? 'الحالة' : 'Status', isAr ? 'البدء' : 'Started', isAr ? 'الانتهاء' : 'Ended', isAr ? 'آخر إتمام' : 'Last completion'].map(header => (
                      <th key={header} className="px-3 py-2 text-right text-[10px] font-black whitespace-nowrap">{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {operationAuditRows.map((row, index) => {
                    const statusLabels: Record<string, string> = {
                      pending: isAr ? 'انتظار' : 'Pending',
                      running: isAr ? 'قيد التنفيذ' : 'Running',
                      paused: isAr ? 'متوقف' : 'Paused',
                      waiting_purchases: isAr ? 'انتظار المشتريات' : 'Waiting purchases',
                      completed: isAr ? 'مكتمل' : 'Completed'
                    };
                    return (
                      <tr key={row.id} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                        <td className="px-3 py-2 font-black text-slate-700">{row.productName}</td>
                        <td className="px-3 py-2 font-black text-blue-700">{row.sectionName}</td>
                        <td className="px-3 py-2 text-slate-600">
                          <div className="font-bold">{row.technicians.length ? row.technicians.join('، ') : (isAr ? 'غير محدد' : 'Not assigned')}</div>
                          <button
                            type="button"
                            onClick={() => row.technicianIds.length > 0 && setSelectedStaffRowId(row.id)}
                            disabled={row.technicianIds.length === 0}
                            className="mt-1 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black text-blue-700 transition-colors hover:bg-blue-100 disabled:cursor-default disabled:text-slate-400"
                            title={isAr ? 'عرض تفاصيل الفنيين والعمال' : 'View staff operating details'}
                          >
                            <Users size={12} />
                            {row.workers} {isAr ? 'عامل/فني' : 'worker(s)'}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-slate-600">{row.machines.length ? row.machines.join('، ') : '-'}</td>
                        <td className="px-3 py-2 text-right font-black tabular-nums text-emerald-700">{Math.round(row.minutes)}</td>
                        <td className="px-3 py-2 font-black text-slate-600">{statusLabels[row.status] || row.status}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-500">{row.startedAt}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-500">{row.endedAt}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-500">
                          <div>{row.completedAt}</div>
                          {row.completedBy !== '-' && <div className="text-[10px] font-bold text-blue-600">{row.completedBy}</div>}
                        </td>
                      </tr>
                    );
                  })}
                  {operationAuditRows.length === 0 && (
                    <tr><td colSpan={9} className="px-4 py-8 text-center font-bold text-slate-400">{isAr ? 'لا توجد بيانات تشغيل مسجلة لهذه الطلبية' : 'No operation activity has been recorded for this order'}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-none bg-white shadow-sm">
            <div className="px-8 py-6 border-b border-slate-200 bg-slate-50 text-center">
              <div className="mx-auto max-w-2xl">
                <h3 className="text-xl font-black text-gray-700">{isAr ? 'تفاصيل تحليل التكاليف' : 'Cost Analysis Details'}</h3>
                <p className="text-[11px] text-gray-500 uppercase tracking-widest mt-1">{isAr ? 'جدول مفصل لعرض التكاليف الفعلية' : 'Detailed actual cost breakdown'}</p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full border-collapse text-sm">
                <thead className="bg-[var(--accent)] text-white">
                  <tr>
                    <th className="px-4 py-3 text-left font-black uppercase tracking-wider">{isAr ? 'الفئة' : 'Category'}</th>
                    <th className="px-4 py-3 text-left font-black uppercase tracking-wider">{isAr ? 'الوصف' : 'Description'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'المبلغ' : 'Amount'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {[
                    { label: isAr ? 'الخام' : 'Material Cost', description: isAr ? 'تكلفة المواد الفعلية' : 'Actual material cost', value: analysis.materialCost },
                    { label: isAr ? 'العمل' : 'Labor Cost', description: isAr ? 'تكلفة العمل الفعلية' : 'Actual labor cost', value: analysis.laborCost },
                    { label: isAr ? 'الأقسام' : 'Dept Cost', description: isAr ? 'تكلفة أقسام التشغيل' : 'Department operating cost', value: analysis.totalDeptCost },
                    { label: isAr ? 'الإدارة' : 'Overhead', description: isAr ? 'الرسوم الثابتة' : 'Fixed overhead cost', value: analysis.overheadFixed },
                    { label: isAr ? 'التعديلات' : 'Adjustments', description: isAr ? 'التعديلات اليدوية المضافة' : 'Manual adjustments total', value: manualAdjustmentTotal },
                    { label: isAr ? 'الإجمالي' : 'Total Cost', description: isAr ? 'الإجمالي النهائي' : 'Final actual cost', value: analysis.totalCost }
                  ].map((row, idx) => (
                    <tr key={row.label} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                      <td className="px-4 py-3 font-black text-gray-700">{row.label}</td>
                      <td className="px-4 py-3 text-gray-500">{row.description}</td>
                      <td className="px-4 py-3 text-right font-black text-gray-700 tabular-nums">{row.value.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 overflow-x-auto">
              <h4 className="text-lg font-black text-gray-700 mb-4 text-center">{isAr ? 'تفاصيل المواد' : 'Material Breakdown'}</h4>
              <table className="min-w-full border-collapse text-sm">
                <thead className="bg-[var(--accent)] text-white">
                  <tr>
                    <th className="px-4 py-3 text-left font-black uppercase tracking-wider">{isAr ? 'المادة' : 'Material'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'الكمية' : 'Qty'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'سعر الوحدة' : 'Unit Cost'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'الضريبة' : 'Tax'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'الإجمالي' : 'Total'}</th>
                    <th className="px-4 py-3 text-left font-black uppercase tracking-wider">{isAr ? 'الحالة' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {analysis.materialItems.map((item, idx) => (
                    <tr key={`${item.name}-${idx}`} className={`${idx % 2 === 0 ? 'bg-slate-50' : 'bg-white'}`}>
                      <td className="px-4 py-3 font-black text-gray-700">{item.name}</td>
                      <td className="px-4 py-3 text-right text-gray-500 tabular-nums">{item.qty}</td>
                      <td className="px-4 py-3 text-right text-gray-500 tabular-nums">{item.cost.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right text-gray-500 tabular-nums">{item.tax.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right font-black text-blue-600 tabular-nums">{item.total.toFixed(1)}</td>
                      <td className="px-4 py-3 font-black text-xs uppercase text-gray-500">{item.isActual ? (isAr ? 'فعلية' : 'Actual') : (isAr ? 'مقترحة' : 'Suggested')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 overflow-x-auto">
              <h4 className="text-lg font-black text-gray-700 mb-4 text-center">{isAr ? 'تفاصيل العمل' : 'Labor Breakdown'}</h4>
              <table className="min-w-full border-collapse text-sm">
                <thead className="bg-[var(--accent)] text-white">
                  <tr>
                    <th className="px-4 py-3 text-left font-black uppercase tracking-wider">{isAr ? 'القسم' : 'Section'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'الدقائق' : 'Minutes'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'الفنيون' : 'Workers'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'تكلفة القسم' : 'Dept Cost'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'تكلفة الفني' : 'Tech Cost'}</th>
                    <th className="px-4 py-3 text-right font-black uppercase tracking-wider">{isAr ? 'الإجمالي' : 'Total Cost'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {analysis.laborInsights.map((insight, idx) => (
                    <tr key={`${insight.sectionId}-${idx}`} className={`${idx % 2 === 0 ? 'bg-slate-50' : 'bg-white'}`}>
                      <td className="px-4 py-3 font-black text-gray-700">{insight.section}</td>
                      <td className="px-4 py-3 text-right text-gray-500 tabular-nums">{insight.minutes}</td>
                      <td className="px-4 py-3 text-right text-gray-500 tabular-nums">{insight.workers}</td>
                      <td className="px-4 py-3 text-right text-gray-500 tabular-nums">{insight.deptCost.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right text-gray-500 tabular-nums">{insight.techCost.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right font-black text-emerald-700 tabular-nums">{insight.calcCost.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-4">
            {/* Split Card: Materials & Labor */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Right Section (in RTL): Raw Materials */}
                <div className="overflow-hidden rounded-none border border-slate-200 bg-white shadow-sm lg:pl-0 rtl:lg:pr-0">
                     <div className="flex items-center justify-between bg-[var(--accent)] px-4 py-3 !text-white">
                    <div className="flex items-center gap-3">
                       <Package size={20} className="!text-white" />
                       <h3 className="!text-white text-base font-black">{t('rawMaterials')}</h3>
                    </div>
                    <div className="text-[10px] font-black text-[var(--accent)] bg-white px-3 py-1 rounded-full uppercase tracking-wider">
                      {analysis.materialItems.length} {isAr ? 'صنف' : 'Items'}
                    </div>
                  </div>
                  
                  <div className="max-h-[650px] overflow-y-auto custom-scrollbar">
                    {analysis.materialItems.map((item, idx) => (
                      <div key={`material-${item.name}-${idx}`} className={`flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 transition-all group hover:bg-blue-50/30 ${item.isActual ? 'bg-white' : 'bg-slate-50 opacity-60 italic'}`}>
                        <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${item.isActual ? 'bg-blue-50 text-blue-500' : 'bg-slate-100 text-gray-400'}`}>
                              <Calculator size={16} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-black text-gray-700">{item.name}</p>
                              {item.isFromSample && (
                                <span className="px-1.5 py-0.5 rounded-md text-[8px] font-black uppercase bg-orange-100 text-orange-600 border border-orange-200">
                                  {isAr ? 'عينة' : 'Sample'}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 mt-0.5">
                              <span className="text-[9px] font-bold text-gray-400 uppercase">{t('quantity')}: {item.qty}</span>
                              <span className="text-[9px] font-bold text-gray-400 uppercase">{t('inventory_price')}: {item.cost.toFixed(1)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-6">
                          <div className="text-right hidden sm:block">
                             <p className="text-[8px] font-black text-gray-400 uppercase mb-0.5">{t('inventory_tax')}</p>
                             <p className="text-xs font-black text-orange-500 tabular-nums">{item.tax.toFixed(1)}</p>
                          </div>
                          <div className="text-right min-w-[90px]">
                             <p className="text-[9px] font-black text-gray-400 uppercase mb-0.5">{item.isActual ? t('dashboard_actual') : t('dashboard_suggested')}</p>
                             <p className={`text-base font-black tabular-nums ${item.isActual ? 'text-blue-600' : 'text-gray-500'}`}>{item.total.toFixed(1)}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                    {analysis.materialItems.length === 0 && (
                      <div className="p-10 text-center text-gray-400 font-bold italic text-sm">{isAr ? 'لا توجد خامات مسجلة' : 'No material data'}</div>
                    )}
                  </div>
                </div>

                {/* Left Section (in RTL): Labor Costs */}
                <div className="overflow-hidden rounded-none border border-slate-200 bg-white shadow-sm lg:pr-0 rtl:lg:pl-0">
                     <div className="flex items-center justify-between bg-[var(--accent)] px-4 py-3 !text-white">
                    <div className="flex items-center gap-3">
                       <Users size={20} className="!text-white" />
                       <h3 className="!text-white text-base font-black">{t('operationalLaborCost')}</h3>
                    </div>
                    <div className="text-[10px] font-black text-[var(--accent)] bg-white px-3 py-1 rounded-full uppercase tracking-wider">
                      {analysis.laborInsights.length} {isAr ? 'قسم' : 'Sections'}
                    </div>
                  </div>

                  <div className="max-h-[650px] overflow-y-auto custom-scrollbar">
                    {analysis.laborInsights.map((insight, idx) => (
                      <div key={`labor-${insight.sectionId ?? 'sec'}-${idx}`} className="border-b border-slate-100 bg-white px-4 py-3 flex flex-col gap-3 group hover:bg-blue-50/30 transition-all">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600 shadow-sm">
                              <Timer size={18} />
                            </div>
                            <div>
                              <p className="text-sm font-black text-gray-700">{insight.section}</p>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-4">
                            {activeCostSheet?.sectionOverrides?.[insight.sectionId] && (
                              <button
                                onClick={() => {
                                  const newOverrides = { ...(activeCostSheet?.sectionOverrides || {}) };
                                  delete newOverrides[insight.sectionId];
                                  handleSaveSheet({ ...activeCostSheet!, sectionOverrides: newOverrides });
                                  toast.success(isAr ? 'تمت استعادة التكلفة التلقائية' : 'Automatic cost restored');
                                }}
                                className="p-2 neu-button rounded-xl text-orange-500 hover:text-orange-600 transition-all"
                                title={isAr ? 'استعادة التكلفة التلقائية' : 'Restore automatic cost'}
                              >
                                <RotateCcw size={16} />
                              </button>
                            )}
                            <div className="flex items-center gap-6">
                              <div className="text-right hidden sm:block">
                                <p className="text-[8px] font-black text-blue-400 uppercase mb-0.5">{isAr ? 'تكلفة القسم' : 'Dept'}</p>
                                <p className="text-xs font-black text-gray-600 tabular-nums">{insight.deptCost.toFixed(1)}</p>
                              </div>
                              <div className="text-right hidden sm:block">
                                <p className="text-[8px] font-black text-emerald-400 uppercase mb-0.5">{isAr ? 'تكلفة الفني' : 'Tech'}</p>
                                <p className="text-xs font-black text-gray-600 tabular-nums">{insight.techCost.toFixed(1)}</p>
                              </div>
                              <div className="text-right min-w-[100px] bg-slate-50 p-2 rounded-lg">
                                <p className="text-[9px] font-black text-gray-400 uppercase mb-0.5">{t('totalCost')}</p>
                                <p className="text-base font-black text-emerald-600 tabular-nums">{insight.calcCost.toFixed(1)}</p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Editable Fields */}
                        <div className="grid grid-cols-2 gap-4 pt-2 border-t border-emerald-100/50">
                          <div className="space-y-1">
                            <label className="text-[9px] font-black text-gray-400 uppercase">{t('workMinutes')}</label>
                            <input 
                              type="number" 
                              className={`w-full p-2 neu-inset rounded-xl text-xs font-black text-emerald-700 outline-none border-none ${selectedOrder.status !== 'completed' && selectedOrder.status !== 'delivered' ? 'opacity-50 cursor-not-allowed' : ''}`}
                              value={insight.minutes}
                              disabled={selectedOrder.status !== 'completed' && selectedOrder.status !== 'delivered'}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                const newOverrides = { ...(activeCostSheet?.sectionOverrides || {}) };
                                newOverrides[insight.sectionId] = { ...(newOverrides[insight.sectionId] || {}), minutes: val };
                                handleSaveSheet({ ...activeCostSheet!, sectionOverrides: newOverrides });
                              }}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-black text-gray-400 uppercase">{t('techniciansCount')}</label>
                            <input 
                              type="number" 
                              className={`w-full p-2 neu-inset rounded-xl text-xs font-black text-emerald-700 outline-none border-none ${selectedOrder.status !== 'completed' && selectedOrder.status !== 'delivered' ? 'opacity-50 cursor-not-allowed' : ''}`}
                              value={insight.workers}
                              disabled={selectedOrder.status !== 'completed' && selectedOrder.status !== 'delivered'}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                const newOverrides = { ...(activeCostSheet?.sectionOverrides || {}) };
                                const currentOverride = newOverrides[insight.sectionId] || {};
                                
                                // If increasing workers, initialize addedWorkersSalaries if needed
                                const originalWorkers = employees.filter(emp => emp.sectionId === insight.sectionId).length;
                                let addedSalaries = [...(currentOverride.addedWorkersSalaries || [])];
                                if (val > originalWorkers) {
                                  const needed = val - originalWorkers;
                                  while (addedSalaries.length < needed) addedSalaries.push(3000); // default salary
                                  if (addedSalaries.length > needed) addedSalaries = addedSalaries.slice(0, needed);
                                } else {
                                  addedSalaries = [];
                                }

                                newOverrides[insight.sectionId] = { ...currentOverride, workers: val, addedWorkersSalaries: addedSalaries };
                                handleSaveSheet({ ...activeCostSheet!, sectionOverrides: newOverrides });
                              }}
                            />
                          </div>
                        </div>

                        {/* Added Workers Salaries */}
                        {(() => {
                          const originalWorkers = employees.filter(emp => emp.sectionId === insight.sectionId).length;
                          if (insight.workers > originalWorkers) {
                            const addedCount = insight.workers - originalWorkers;
                            const addedSalaries = activeCostSheet?.sectionOverrides?.[insight.sectionId]?.addedWorkersSalaries || [];
                            return (
                              <div className="space-y-2 pt-2 border-t border-emerald-100/30">
                                <p className="text-[9px] font-black text-emerald-600 uppercase">{isAr ? 'رواتب الفنيين الإضافيين' : 'Added Technicians Salaries'}</p>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                  {Array.from({ length: addedCount }).map((_, idx) => (
                                    <div key={`${insight.sectionId}-added-${idx}`} className="space-y-1">
                                      <label className="text-[8px] font-bold text-gray-400">{isAr ? `فني ${idx + 1}` : `Tech ${idx + 1}`}</label>
                                      <input 
                                        type="number"
                                        className="w-full p-1.5 neu-inset rounded-lg text-[10px] font-black text-blue-600 outline-none border-none"
                                        value={addedSalaries[idx] || 0}
                                        onChange={(e) => {
                                          const val = Number(e.target.value);
                                          const newOverrides = { ...(activeCostSheet?.sectionOverrides || {}) };
                                          const currentOverride = newOverrides[insight.sectionId] || {};
                                          const newSalaries = [...(currentOverride.addedWorkersSalaries || [])];
                                          newSalaries[idx] = val;
                                          newOverrides[insight.sectionId] = { ...currentOverride, addedWorkersSalaries: newSalaries };
                                          handleSaveSheet({ ...activeCostSheet!, sectionOverrides: newOverrides });
                                        }}
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Overtime Costs Card */}
              {(analysis.overtimeLaborCost > 0 || analysis.overtimeDeptCost > 0) && (
                <div className="neu-flat p-8 rounded-[40px] border border-white/40 bg-orange-50/10">
                  <div className="flex items-center justify-between border-b border-orange-100 pb-4 mb-6">
                    <div className="flex items-center gap-3">
                      <Clock className="text-orange-500" size={22} />
                      <h3 className="text-xl font-black text-gray-700">{t('overtimeCosts')}</h3>
                    </div>
                    <div className="text-[10px] font-black text-orange-500 bg-orange-100 px-3 py-1 rounded-full uppercase tracking-wider">
                      {isAr ? 'خارج أوقات الدوام' : 'Outside Regular Hours'}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="p-6 rounded-3xl bg-white/40 border border-orange-100/50 space-y-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-black text-gray-600">{t('overtimeLaborCost')}</p>
                        <p className="text-xl font-black text-orange-600 tabular-nums">{analysis.overtimeLaborCost.toFixed(1)}</p>
                      </div>
                      <p className="text-[10px] text-gray-400 font-bold leading-relaxed">
                        {isAr 
                          ? 'تكلفة الفنيين العاملين خارج أوقات الدوام الرسمي أو في أيام العطلات.' 
                          : 'Cost of technicians working outside official hours or on holidays.'}
                      </p>
                    </div>

                    <div className="p-6 rounded-3xl bg-white/40 border border-orange-100/50 space-y-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-black text-gray-600">{t('overtimeDeptCost')}</p>
                        <p className="text-xl font-black text-orange-600 tabular-nums">{analysis.overtimeDeptCost.toFixed(1)}</p>
                      </div>
                      <p className="text-[10px] text-gray-400 font-bold leading-relaxed">
                        {isAr 
                          ? 'تكلفة تشغيل الأقسام والماكينات خارج أوقات الدوام الرسمي.' 
                          : 'Cost of operating departments and machines outside official hours.'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 space-y-3 max-h-[420px] overflow-y-auto custom-scrollbar pr-2">
                    {analysis.laborInsights.filter(i => i.effectiveOtMins > 0).map((insight, idx) => (
                      <div key={`ot-insight-${insight.sectionId ?? 'sec'}-${idx}`} className="flex items-center justify-between p-4 rounded-2xl bg-orange-50/30 border-r-4 border-orange-400">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center text-orange-600">
                            <Timer size={16} />
                          </div>
                          <div>
                            <p className="text-xs font-black text-gray-700">{insight.section}</p>
                            <p className="text-[9px] text-gray-400 font-bold">{insight.effectiveOtMins.toFixed(0)} {t('workMinutes')}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-black text-orange-600 tabular-nums">{(insight.otTechCost + insight.otDeptCost).toFixed(1)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Overhead & Adjustments Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Overhead Section */}
              <div className="overflow-hidden rounded-none border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-3 bg-[var(--accent)] px-4 py-3 !text-white">
                  <Settings size={18} className="!text-white" />
                  <h3 className="!text-white text-base font-black">{t('overhead')}</h3>
                </div>
                <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-4 py-3">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{t('fixedManagementFee')}</label>
                  <input 
                    type="number" 
                    readOnly
                    className="w-28 p-2 neu-inset rounded-lg outline-none font-black text-blue-700 tabular-nums border-none text-right bg-gray-100/80 cursor-not-allowed" 
                    value={analysis?.overheadFixed ?? activeCostSheet?.overheadFixed ?? 0} 
                  />
                </div>
              </div>

              {/* Manual Adjustments Section */}
              <div className="overflow-hidden rounded-none border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-3 bg-[var(--accent)] px-4 py-3 !text-white">
                  <Layers size={18} className="!text-white" />
                  <h3 className="!text-white text-base font-black">{t('manualAdjustments')}</h3>
                </div>
                <div>
                  {activeCostSheet?.manualAdjustments.map((adj, i) => (
                    <div key={`adj-${adj.label}-${i}`} className="flex justify-between items-center border-b border-slate-100 px-4 py-2.5">
                      <span className="text-[11px] font-bold text-gray-600">{adj.label}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-black text-purple-600 tabular-nums">{adj.amount}</span>
                        <button onClick={() => removeAdjustment(i)} className="text-red-400 hover:scale-110 transition-transform"><Trash2 size={14} /></button>
                      </div>
                    </div>
                  ))}
                  <div className="flex gap-2 bg-slate-50 px-4 py-3">
                    <input className="flex-1 p-2 neu-inset rounded-lg text-[10px] outline-none font-bold border-none" placeholder={`${t('label')}...`} value={manualAdjustment.label || ''} onChange={e => setManualAdjustment({...manualAdjustment, label: e.target.value})} />
                    <input type="number" className="w-16 p-2 neu-inset rounded-lg text-[10px] outline-none font-black border-none" placeholder="0" value={manualAdjustment.amount || 0} onChange={e => setManualAdjustment({...manualAdjustment, amount: Number(e.target.value)})} />
                    <button onClick={addAdjustment} className="neu-button p-2 rounded-lg text-emerald-500 active:scale-90"><Plus size={16} /></button>
                  </div>
                </div>
              </div>
            </div>

          <div className="flex justify-center gap-8 print:hidden">
          </div>
          </motion.div>
        )}
      </motion.div>
    )}
  </AnimatePresence>
</>
);
};

export default Costs;
