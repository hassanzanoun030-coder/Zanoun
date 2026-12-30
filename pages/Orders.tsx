import React, { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue, ReactNode } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData, useAppFilters} from '../AppContext';
import { useClickOutside } from '../hooks/useClickOutside';
import { 
  OperationOrder, 
  OperationOrderItem, 
  DeliveryNote,
  PurchaseRequest, 
  PurchaseRequestItem,
  PurchaseOrder,
  PurchaseOrderItem,
  Product,
  Employee, 
  AttendanceRecord,
  SectionItemStatus,
  MachineAssignment,
  OrderFilterStatus
} from '../types';
import { soundService } from '../soundService';
import { dbService } from '../dbService';
import { pdfService } from '../services/pdfService';
import { reportService } from '../services/reportService';
import { closeTechnicianWorkSession } from '../services/technicianWorkUtils';
import { calculateOrderAnalysis } from '../services/costService';
import { generateId, isTimeInRange } from '../utils';
import { getStatusColorClass } from '../utils/statusColors';
import { sortNewestFirst } from '../src/utils/sortNewestFirst';
import { getOperationOrderCompletionTimestamp } from '../src/utils/operationOrderCompletion';
import EmailModal from '../components/EmailModal';
import { OrderForm } from '../components/orders/OrderForm';
import { SectionTasksView } from '../components/orders/SectionTasksView';
import { OrderList } from '../components/orders/OrderList';
import { PrintView, PrintPageLayout } from '../components/PrintViews';
import { OrderModals } from '../components/orders/OrderModals';
import { CreateSupplyRequestModal } from '../components/orders/CreateSupplyRequestModal';
import { SupplyRequestDetailsView } from '../components/purchases/SupplyRequestDetailsView';
import { EmployeesDistributionView } from '../components/orders/EmployeesDistributionView';
import EmployeeFormManager from '../components/employees/EmployeeFormManager';
import { useEmployeeManager } from '../hooks/useEmployeeManager';
import { AnimatePresence, motion } from 'framer-motion';
import { SectionView } from '../components/orders/SectionView';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import printJS from 'print-js';
import { canUserPrint } from '../src/utils/actionPermissionService';
import { reportingService } from '../services/reportingService';
import { 
  ClipboardList, 
  Plus, 
  Search,
  ArrowRight, 
  Users, 
  RefreshCw, 
  Filter, 
  Upload,
  LayoutGrid, 
  Grid3X3, 
  LayoutList, 
  Download,
  Activity,
  Calendar,
  CalendarDays,
  CalendarRange,
  X,
  Users2,
  ShoppingCart,
  CheckSquare
  ,
  PackageCheck,
  Clock
} from 'lucide-react';
import { StatusFilterButtons, SectionFilterMenu } from '../components/orders/OrderComponents';
import { OrderFilters } from '../components/orders/OrderFilters';
import { OrderTableColumnControl } from '../components/orders/OrderTableColumnControl';
import {
  DEFAULT_ORDER_TABLE_COLUMN_VISIBILITY,
  OrderTableColumnVisibility
} from '../components/orders/orderTableColumns';
import { DateRangeFilter } from '../components/common/DateRangeFilter';
import { toast } from 'sonner';
import DeliveryNoteView from '../components/invoices/DeliveryNoteView';
import DeliveryRecordsPage from '../components/invoices/DeliveryRecordsPage';

import { formatOperationOrderValidationIssues, operationOrderSchema, sanitizeOperationOrderItems } from '../src/lib/schemas';
import { getPurchaseRequestsForOperationOrder, isPurchaseRequestItemProcessed } from '../src/lib/orderSupplyRequests';
import { getFinishedQuantityAcrossSections, syncDeliveredQuantityToSections } from '../src/lib/operationOrderProgress';

const Orders: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings, activeTab, setActiveTab, sectionFilter, setSectionFilter, orderFilter, setOrderFilter, showWorkersModal, setShowWorkersModal, refreshSections, refreshOperationOrders, refreshPurchaseRequests, refreshCostSheets, refreshEmployees, refreshAttendance, refreshClients, refreshPurchaseOrders, refreshQuotations, fetchOperationOrdersPaginated, emitDataUpdated, user: currentUser, setPurchasePrefill, setPurchaseSearchTerm, setPurchaseRequestToViewId, addNotification, setReturnToTabOnClose, returnToTabOnClose, previewData, setPreviewData, setIsAlarmActive, saveFinishedProduct, refreshProducts, refreshSalesReps, setHasUnseenPurchases, setHasUnseenPurchasing, sendDelayRequest, setPageTitleContent, setSubHeaderContent, setSubHeaderActions, activeLocks, lockRecord, unlockRecord, emitNewOrder, saveOperationOrder, saveOperationOrders, savePurchaseRequest, savePurchaseOrder, saveQuotation, issueInvoice, saveUser, saveSection, saveEmployee, saveAttendance, deleteOperationOrder, confirm, prompt, stopSectionOrders, setSearchTerm, setStatusFilter, setDateRange, setSortBy, setSortOrder, orderToEditId, setOrderToEditId, setIsWaitingForOvertimeSelection, setEmployeesSubTab, addError, sendAutomatedEmail, sendManualOrderUpdateEmail, isAr, getSectionDisplayName, soundService, setIsTitleBarHidden, setIsHeaderHidden, setIsFiltersBarHidden, setRightPageTitleContent } = useApp();
  const { sections, operationOrders, purchaseRequests, costSheets, employees, attendance, clients, purchaseOrders, quotations, products, finishedProducts, salesReps, materialPrices } = useAppData();
  const { searchTerm, statusFilter, dateRange, sortBy, sortOrder, clientFilter, repFilter } = useAppFilters();
  
  const isHolidayDate = useCallback((dateKey: string | null) => {
    if (!dateKey) return false;
    
    // Parse dateKey directly without timezone conversion
    const parts = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!parts) return false;
    
    const year = parseInt(parts[1], 10);
    const month = parseInt(parts[2], 10);
    const day = parseInt(parts[3], 10);
    
    // Check weekly holidays using local date
    const date = new Date(year, month - 1, day);
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    if (Array.isArray(settings.weeklyHolidays) && settings.weeklyHolidays.includes(dayName)) return true;

    // Check annual holidays by direct string comparison
    if (Array.isArray(settings.annualHolidays) && settings.annualHolidays.some((h: any) => h?.date === dateKey)) return true;

    return false;
  }, [settings.weeklyHolidays, settings.annualHolidays]);

  const getHolidayLabel = useCallback((dateKey: string | null) => {
    if (!dateKey) return '';
    
    // Parse dateKey directly without timezone conversion
    const parts = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!parts) return '';
    
    const year = parseInt(parts[1], 10);
    const month = parseInt(parts[2], 10);
    const day = parseInt(parts[3], 10);

    // Check annual holidays by direct string comparison
    const annualHoliday = Array.isArray(settings.annualHolidays)
      ? settings.annualHolidays.find((h: any) => h?.date === dateKey)
      : undefined;
    if (annualHoliday) {
      return annualHoliday.name || (isAr ? 'إجازة سنوية' : 'Annual holiday');
    }

    // Check weekly holidays using local date
    const date = new Date(year, month - 1, day);
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    if (Array.isArray(settings.weeklyHolidays) && settings.weeklyHolidays.includes(dayName)) {
      return isAr ? 'إجازة أسبوعية' : 'Weekly holiday';
    }

    return '';
  }, [isAr, settings.annualHolidays, settings.weeklyHolidays]);

  const orderTemplateInputRef = useRef<HTMLInputElement | null>(null);

  const [showPurchaseDetailsModal, setShowPurchaseDetailsModal] = useState(false);
  const [showCreateSupplyModal, setShowCreateSupplyModal] = useState<OperationOrder | null>(null);
  const [selectedOrderForPurchases, setSelectedOrderForPurchases] = useState<OperationOrder | null>(null);
  const [showSectionTasksModal, setShowSectionTasksModal] = useState<string | null>(null);
  const [selectedSectionForTasks, setSelectedSectionForTasks] = useState<string | null>(null);
  const [showOrderStatusDetails, setShowOrderStatusDetails] = useState<OperationOrder | null>(null);
  const [showCostDetailsOrder, setShowCostDetailsOrder] = useState<OperationOrder | null>(null);
  const [showDeliveryNoteOrder, setShowDeliveryNoteOrder] = useState<OperationOrder | null>(null);
  const [showDelayRequestModal, setShowDelayRequestModal] = useState<OperationOrder | null>(null);
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [receiveData, setReceiveData] = useState({
    requestId: '',
    orderId: '',
    itemId: '',
    itemName: '',
    quantity: 0,
    unit: '',
    unitPrice: 0,
    tax: settings.defaultTax,
    invoiceNumber: '',
    supplierName: ''
  });
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showSupplierSuggestions, setShowSupplierSuggestions] = useState(false);
  const [showSectionDateFilter, setShowSectionDateFilter] = useState(false);
  const [delayReason, setDelayReason] = useState('');
  const [delayDuration, setDelayDuration] = useState('');
  const [isSubmittingDelay, setIsSubmittingDelay] = useState(false);

  const dateFilterRef = useRef<HTMLDivElement>(null);
  const sectionDateFilterRef = useRef<HTMLDivElement>(null);

  useClickOutside(dateFilterRef, () => {
    if (showDateFilterLocal) setShowDateFilterLocal(false);
  });

  useClickOutside(sectionDateFilterRef, () => {
    if (showSectionDateFilter) setShowSectionDateFilter(false);
  });

  const orderViewMode = settings.orderViewMode || 'table';

  const setOrderViewMode = useCallback((mode: string) => {
    updateSettings({ orderViewMode: mode as any });
  }, [updateSettings]);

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

  const [isRefreshing, setIsRefreshing] = useState(false);
  const isRefreshingRef = useRef(false);
  const refreshQueuedRef = useRef(false);

  const handleRefresh = useCallback(async (silent = false) => {
    if (isRefreshingRef.current) {
      refreshQueuedRef.current = true;
      return;
    }
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    try {
      const refreshPromise = Promise.all([
        refreshOperationOrders(),
        refreshPurchaseRequests(),
        refreshPurchaseOrders(),
        refreshQuotations(),
        refreshProducts(),
        refreshClients(),
        refreshEmployees(),
        refreshAttendance(),
        refreshSections(),
        refreshSalesReps(),
        refreshCostSheets()
      ]);

      if (silent) {
        await refreshPromise;
      } else {
        soundService.playActive();
        await toast.promise(refreshPromise, {
          loading: t('orders.refreshing'),
          success: t('orders.refreshed'),
          error: t('orders.refreshError')
        });
      }
    } catch (error) {
      if (silent) {
        console.error('Operation orders refresh failed:', error);
        toast.error(t('orders.refreshError'));
      }
    } finally {
      isRefreshingRef.current = false;
      setIsRefreshing(false);
      if (refreshQueuedRef.current) {
        refreshQueuedRef.current = false;
        window.setTimeout(() => { void handleRefresh(true); }, 0);
      }
    }
  }, [
    refreshOperationOrders,
    refreshPurchaseRequests,
    refreshPurchaseOrders,
    refreshQuotations,
    refreshProducts,
    refreshClients,
    refreshEmployees,
    refreshAttendance,
    refreshSections,
    refreshSalesReps,
    refreshCostSheets,
    t
  ]);

  useEffect(() => {
    if (activeTab !== 'orders') return;

    const timeoutId = window.setTimeout(() => {
      void handleRefresh(true);
    }, 250);

    return () => window.clearTimeout(timeoutId);
  }, [activeTab, handleRefresh]);

  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [view, _setView] = useState<'list' | 'add' | 'edit' | 'distribution' | 'supply-request' | 'rep-details' | 'section-tasks' | 'view-supply-request' | 'calendar' | 'delivery-note' | 'delivery-records'>('list');
  const [selectedOrderForDelivery, setSelectedOrderForDelivery] = useState<OperationOrder | null>(null);
  const [selectedOrderForNotes, setSelectedOrderForNotes] = useState<OperationOrder | null>(null);
  const [deliveryNoteReturnView, setDeliveryNoteReturnView] = useState<'list' | 'add' | 'edit' | 'distribution' | 'supply-request' | 'rep-details' | 'section-tasks' | 'view-supply-request' | 'calendar'>('list');
  const setView = useCallback((newView: 'list' | 'add' | 'edit' | 'distribution' | 'supply-request' | 'rep-details' | 'section-tasks' | 'view-supply-request' | 'calendar' | 'delivery-note' | 'delivery-records') => {
    if (view === 'edit' && newView !== 'edit' && editingOrderId) {
      unlockRecord(editingOrderId);
      setEditingOrderId(null);
    }
    if (view === 'calendar' && newView === 'list') {
      setDateRange({ from: '', to: '' });
    }
    _setView(newView);
  }, [view, editingOrderId, unlockRecord, setDateRange]);

  useEffect(() => {
    if (view === 'list' && sectionFilter && !orderFilter) {
      setStatusFilter('active');
    }
  }, [view, sectionFilter, orderFilter, setStatusFilter]);

  const [calendarShape, setCalendarShape] = useState<'month' | 'agenda'>('month');
  const [calendarDateMode, setCalendarDateMode] = useState<'registration' | 'scheduled_delivery' | 'actual_delivery'>('registration');
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [localDateMode, setLocalDateMode] = useState<'registration' | 'scheduled_delivery' | 'actual_delivery'>('registration');

  // Debug: Log state changes
  useEffect(() => {
    console.log('Calendar date mode changed to:', calendarDateMode);
  }, [calendarDateMode]);

  // Handle calendar date mode change
  const handleCalendarDateModeChange = useCallback((mode: 'registration' | 'scheduled_delivery' | 'actual_delivery') => {
    console.log('Changing calendar date mode to:', mode);
    setCalendarDateMode(mode);
    setLocalDateMode(mode);
  }, []);

  useEffect(() => {
    if (view === 'calendar' && localDateMode !== calendarDateMode) {
      setCalendarDateMode(localDateMode);
    }
  }, [view, localDateMode, calendarDateMode]);

  useEffect(() => {
    if (view === 'calendar' && calendarDateMode !== localDateMode) {
      setLocalDateMode(calendarDateMode);
    }
  }, [view, calendarDateMode, localDateMode]);

  useEffect(() => {
    if (view === 'view-supply-request' || view === 'supply-request') {
      setIsTitleBarHidden(true);
      setIsHeaderHidden(true);
      setIsFiltersBarHidden(true);
    } else {
      setIsTitleBarHidden(false);
      setIsHeaderHidden(false);
      setIsFiltersBarHidden(false);
    }
    
    // Cleanup on unmount
    return () => {
      setIsTitleBarHidden(false);
      setIsHeaderHidden(false);
      setIsFiltersBarHidden(false);
    };
  }, [view, setIsTitleBarHidden, setIsHeaderHidden, setIsFiltersBarHidden]);

  // Synchronize calendar month with date range filter
  useEffect(() => {
    if (view === 'calendar') {
      const startOfMonth = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), 1);
      const endOfMonth = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 0);

      const formatLocalDate = (value: Date) => {
        const year = value.getFullYear();
        const month = String(value.getMonth() + 1).padStart(2, '0');
        const day = String(value.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      const fromDate = formatLocalDate(startOfMonth);
      const toDate = formatLocalDate(endOfMonth);

      if (dateRange.from !== fromDate || dateRange.to !== toDate) {
        setDateRange({ from: fromDate, to: toDate });
      }
    }
  }, [view, calendarCursor, dateRange.from, dateRange.to, setDateRange]);

  const [showDateFilterLocal, setShowDateFilterLocal] = useState(false);
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersLimit, setOrdersLimit] = useState(25);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [ordersPages, setOrdersPages] = useState(1);
  const [ordersData, setOrdersData] = useState<OperationOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [orderTableColumnVisibility, setOrderTableColumnVisibility] = useState<OrderTableColumnVisibility>(
    DEFAULT_ORDER_TABLE_COLUMN_VISIBILITY
  );

  useEffect(() => {
    if (view === 'list') {
      setOrdersPage(1);
      setOrdersData([]);
    }
  }, [view]);
  const [formViewMode, setFormViewMode] = useState<'modern' | 'excel'>('excel');
  const [selectedPurchaseRequest, setSelectedPurchaseRequest] = useState<PurchaseRequest | null>(null);
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!selectedPurchaseRequest?.id) return;
    const updatedRequest = purchaseRequests.find(pr => pr.id === selectedPurchaseRequest.id);
    if (updatedRequest && updatedRequest !== selectedPurchaseRequest) {
      setSelectedPurchaseRequest(updatedRequest);
    }
  }, [purchaseRequests, selectedPurchaseRequest]);

  useEffect(() => {
    setOrdersPage(1);
    setOrdersData([]);
  }, [deferredSearchTerm, statusFilter, dateRange, clientFilter, repFilter, sortBy, sortOrder, localDateMode]);

  useEffect(() => {
    let ignore = false;
    const fetchPage = async () => {
      setOrdersLoading(true);
      setOrdersError(null);

      const sortByCompletionDate = statusFilter === 'completed' && (!sortBy || sortBy === 'registration');
      const sortField = sortByCompletionDate
        ? 'completionDate'
        : sortBy === 'registration' ? 'registrationDate' : sortBy === 'deadline' ? 'deadline' : sortBy === 'orderNumber' ? 'orderNumber' : undefined;
      const effectiveSortOrder = sortByCompletionDate || (sortField === 'registrationDate' && !sortOrder) ? (sortOrder || 'desc') : sortOrder;
      const filters: any = {
        searchTerm: deferredSearchTerm,
        orderFilter: statusFilter && statusFilter !== 'all' ? statusFilter : undefined,
        clientFilter: clientFilter && clientFilter !== 'all' ? clientFilter : undefined,
        repFilter: repFilter && repFilter !== 'all' ? repFilter : undefined,
        dateRange: dateRange?.from && dateRange?.to ? dateRange : undefined,
        dateMode: localDateMode,
        sortBy: sortField,
        sortOrder: sortField ? effectiveSortOrder : undefined
      };

      try {
        const result = await fetchOperationOrdersPaginated(ordersPage, ordersLimit, filters);
        if (ignore) return;
        setOrdersData(result.data || []);
        setOrdersTotal(result.total);
        setOrdersPages(result.pages);
      } catch (error) {
        if (ignore) return;
        console.error('Failed to fetch orders page:', error);
        setOrdersError(typeof error === 'string' ? error : 'Failed to load orders');
      } finally {
        if (!ignore) setOrdersLoading(false);
      }
    };

    fetchPage();
    return () => { ignore = true; };
  }, [view, ordersPage, ordersLimit, deferredSearchTerm, statusFilter, clientFilter, repFilter, dateRange, localDateMode, sortBy, sortOrder, operationOrders.length, fetchOperationOrdersPaginated]);

  const [showEmployeeForm, setShowEmployeeForm] = useState(false);
  const [exportOrdersPDF, setExportOrdersPDF] = useState(false);
  const [ordersExportPageRanges, setOrdersExportPageRanges] = useState<Array<{ start: number; end: number }> | null>(null);
  
  const { 
    editingEmp, 
    setEditingEmp, 
    handleSaveEmployee: originalHandleSaveEmployee 
  } = useEmployeeManager();

  const handleSaveEmployeeFromOrders = async (e: React.FormEvent) => {
    await originalHandleSaveEmployee(e);
    setShowEmployeeForm(false);
    setEditingEmp(null);
    
    // Automatically mark as present for today if added from orders
    const newEmp = employees[employees.length - 1]; // This might not be the best way, but let's try
    // Actually, refreshEmployees updates the list.
    // I should probably just refresh everything.
    await refreshAttendance();
    if (emitDataUpdated) {
      emitDataUpdated('employees');
      emitDataUpdated('attendance');
    }
  };
  const [showInvoiceModal, setShowInvoiceModal] = useState<OperationOrder | null>(null);
  const [invoiceNumberInput, setInvoiceNumberInput] = useState('');
  const [isInvoiceProcessing, setIsInvoiceProcessing] = useState(false);
  const invoiceActionInProgressRef = useRef(false);
  const [invoiceIssued, setInvoiceIssued] = useState(false);
  const [editingDeliveryTs, setEditingDeliveryTs] = useState<{orderId: string, timestamp: number} | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState<string | null>(null);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [isManualUpdateMode, setIsManualUpdateMode] = useState(false);
  const [manualUpdateRecipient, setManualUpdateRecipient] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [emailTargetRequest, setEmailTargetRequest] = useState<PurchaseRequest | null>(null);
  const [emailTargetOrder, setEmailTargetOrder] = useState<OperationOrder | null>(null);
  const [showEmailSelection, setShowEmailSelection] = useState(false);
  const [emailSelectionType, setEmailSelectionType] = useState<'registered' | 'new'>('registered');
  const [customEmail, setCustomEmail] = useState('');
  const [showTimeModal, setShowTimeModal] = useState<{orderId: string, itemId: string, sectionName: string} | null>(null);
  const [suggestedHours, setSuggestedHours] = useState<number>(0);
  const [suggestedMinutes, setSuggestedMinutes] = useState<number>(0);

  const alertedOrdersRef = useRef<Set<string>>(new Set());
  const [globalSections, setGlobalSections] = useState<string[]>([]);
  const [formErrors, setFormErrors] = useState<Record<string, boolean>>({});
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const clientMenuRef = useRef<HTMLDivElement>(null);
  const repMenuRef = useRef<HTMLDivElement>(null);
  const [showClientMenu, setShowClientMenu] = useState(false);
  const [showRepMenu, setShowRepMenu] = useState(false);
  const [selectedCalendarOrderId, setSelectedCalendarOrderId] = useState<string | null>(null);
  const [scrollToPendingOrderId, setScrollToPendingOrderId] = useState<string | null>(null);

  useClickOutside(clientMenuRef, () => {
    if (showClientMenu) setShowClientMenu(false);
  });

  useClickOutside(repMenuRef, () => {
    if (showRepMenu) setShowRepMenu(false);
  });

  const handleCalendarOrderClick = useCallback((orderId: string) => {
    setSelectedCalendarOrderId(orderId);
    setScrollToPendingOrderId(orderId);
    setView('list');
  }, [setView]);

  // Scroll to and highlight the selected order when it's ready
  useEffect(() => {
    if (scrollToPendingOrderId && view === 'list') {
      const tryScroll = () => {
        const orderElement = document.getElementById(`order-row-${scrollToPendingOrderId}`);
        if (orderElement) {
          orderElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          orderElement.classList.add('flash-highlight');
          setScrollToPendingOrderId(null);
        } else {
          // Retry if element not found yet
          setTimeout(tryScroll, 50);
        }
      };
      
      tryScroll();
    }
  }, [scrollToPendingOrderId, view]);

  const getInitialOrderForm = useCallback(() => {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
    
    return {
      orderNumber: '',
      quotationId: '',
      quotationTotal: 1,
      clientName: '',
      registrationDate: `${dateStr} ${timeStr}`,
      deadline: dateStr,
      representative: currentUser?.username || '',
      sectionTasks: {},
      items: [{
        id: generateId(),
        itemName: '',
        quantity: 1,
        unit: 'حبة',
        unitPrice: 0,
        autoAddToProducts: true,
        technicalSpecs: '',
        sections: []
      }]
    };
  }, [currentUser, isAr]);

  const [orderForm, setOrderForm] = useState<Partial<OperationOrder>>(getInitialOrderForm());

  useEffect(() => {
    return () => {
      if (editingOrderId) {
        unlockRecord(editingOrderId);
      }
    };
  }, [editingOrderId, unlockRecord]);

  const handleAddNewOrder = useCallback(async () => {
    const nextNum = await dbService.getNextOperationOrderNumber();
    setOrderForm({
      ...getInitialOrderForm(),
      orderNumber: nextNum
    });
    setGlobalSections([]);
    setEditingOrderId(null);
    setView('add');
    soundService.playActive();
  }, [getInitialOrderForm]);

  const currentSection = (sections || []).find(s => s && s.name === sectionFilter);

  const activeWorkersInCurrentSection = useMemo(() => {
    if (!sectionFilter) return [];
    const today = new Date().toISOString().split('T')[0];
    const todayAttendance = attendance.filter(a => a.date === today && a.status === 'present');
    return todayAttendance.filter(a => a.assignedSectionId === sectionFilter);
  }, [attendance, sectionFilter]);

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

  const getOrderDateKey = useCallback((order: OperationOrder, mode: 'registration' | 'scheduled_delivery' | 'actual_delivery') => {
    const dateToLocalISO = (date: Date): string => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    const parseDateKey = (value?: string | number | null) => {
      if (value === undefined || value === null) return null;
      if (typeof value === 'number') {
        const date = new Date(value);
        return isNaN(date.getTime()) ? null : dateToLocalISO(date);
      }
      const text = String(value).trim();

      // ISO-like prefix YYYY-MM-DD
      const isoMatch = text.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
      if (isoMatch) return `${isoMatch[1]}-${String(isoMatch[2]).padStart(2, '0')}-${String(isoMatch[3]).padStart(2, '0')}`;

      // Handle the app's displayed US-style dates (M/D/YYYY) and unambiguous D/M/YYYY values.
      const altMatch = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
      if (altMatch) {
        const first = Number(altMatch[1]);
        const second = Number(altMatch[2]);
        const month = first > 12 ? second : first;
        const day = first > 12 ? first : second;
        if (month < 1 || month > 12 || day < 1 || day > 31) return null;
        return `${altMatch[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }

      // Try Date parse for other formats
      const date = new Date(text);
      return isNaN(date.getTime()) ? null : dateToLocalISO(date);
    };

    if (mode === 'scheduled_delivery') {
      // Scheduled delivery date: from deadline field
      return parseDateKey(order.deadline);
    } else if (mode === 'actual_delivery') {
      // Actual delivery date: from deliveryDate field (set when status is 'delivered')
      return parseDateKey(order.deliveryDate) || parseDateKey(order.deliveryTimestamp);
    }

    // registration mode
    return parseDateKey(order.registrationTimestamp ?? order.registrationDate);
  }, []);

  const getStatusDateKey = useCallback((order: OperationOrder, status: string) => {
    if (!order || !order.statusHistory || order.statusHistory.length === 0) return null;

    const dateToLocalISO = (date: Date): string => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    // Find the last statusHistory entry that matches the requested status
    const hist = (order.statusHistory || []).slice().reverse();
    const match = hist.find(h => h && String(h.status) === String(status));
    if (!match) return null;
    const ts = (match as any).ts;
    if (!ts) return null;
    const d = new Date(ts);
    if (isNaN(d.getTime())) return null;
    return dateToLocalISO(d);
  }, []);

  const executePrint = (id: string) => {
    if (!canUserPrint()) return;

    printJS({
      printable: id,
      type: 'html',
      targetStyles: ['*'],
      style: `
        @media print {
          body { margin: 0; padding: 0; }
          #${id} { display: block !important; width: 100% !important; }
        }
      `
    });
  };

  useEffect(() => {
    if (!showEmailModal) {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      return;
    }

    const generatePreview = async () => {
      // Give it a moment to render the hidden PrintView
      await new Promise(resolve => setTimeout(resolve, 300));
      
      const elementId = emailTargetRequest ? 'printable-request' : 'printable-order';
      const el = document.getElementById(elementId);
      
      if (el) {
        try {
          const blob = await pdfService.generateFromElement(el, '', false, currentUser?.username);
          const url = URL.createObjectURL(blob);
          setPreviewUrl(url);
        } catch (error) {
          console.error('Error generating PDF preview:', error);
        }
      }
    };

    generatePreview();
  }, [showEmailModal, emailTargetOrder, emailTargetRequest]);

  const proceedToEmailModal = useCallback(() => {
    if (emailSelectionType === 'new' && !customEmail) {
      toast.error(isAr ? 'يرجى إدخال البريد الإلكتروني' : 'Please enter email address');
      return;
    }
    setShowEmailSelection(false);
    setShowEmailModal(true);
  }, [emailSelectionType, customEmail, isAr]);

  const handleSendManualUpdate = useCallback(async (order: OperationOrder) => {
    const rep = salesReps.find(r => r.name === order.representative);
    const repEmail = rep?.email || '';
    
    const customEmail = await prompt({
      title: t('orders.sendUpdate'),
      message: t('orders.enterRecipientEmailPrompt'),
      placeholder: repEmail || 'zanounsystems@gmail.com',
      required: false
    });

    if (customEmail === null) return;

    let targetEmail = customEmail.trim();
    if (!targetEmail) {
      if (!repEmail) {
        toast.error(t('orders.noRepEmail'));
        return;
      }
      targetEmail = repEmail;
    }

    setEmailTargetOrder(order);
    setManualUpdateRecipient(targetEmail);
    setIsManualUpdateMode(true);
    setShowEmailModal(true);
  }, [salesReps, prompt, t]);

  const handlePrintRequest = useCallback(async (req: PurchaseRequest) => {
    setEmailTargetRequest(req);
    soundService.playActive();
    
    setPreviewData({
      title: t('orders.supplyRequest') + " #" + req.id,
      type: 'request',
      data: req,
      previousTab: 'orders'
    });
  }, [isAr, setPreviewData, setActiveTab, t]);

  const handlePrintOrderDetails = useCallback(async (order: OperationOrder) => {
    setEmailTargetOrder(order);
    soundService.playActive();
    
    setPreviewData({
      title: t('orders.orderDetails') + " #" + (order.quotationId || order.id),
      type: 'order',
      data: order,
      previousTab: 'orders'
    });
  }, [isAr, setPreviewData, t]);
  const getOrderData = useCallback((order: OperationOrder) => {
    const relatedRequests = purchaseRequests.filter(r => r.orderId === order.id || r.quotationId === order.quotationId);
    const relatedPurchaseOrders = purchaseOrders.filter(po => po.orderId === order.id || relatedRequests.some(r => r.id === po.requestId));
    const relatedCostSheet = costSheets.find(cs => cs.orderId === order.id);
    const relatedQuotation = quotations.find(q => q.id === order.quotationId || q.quotationNumber === order.quotationId);

    return {
      order,
      requests: relatedRequests,
      purchaseOrders: relatedPurchaseOrders,
      costSheet: relatedCostSheet,
      quotation: relatedQuotation
    };
  }, [purchaseRequests, purchaseOrders, costSheets, quotations]);

  const getAnalysis = useCallback((order: OperationOrder) => {
    return calculateOrderAnalysis(
      order,
      purchaseRequests,
      operationOrders,
      products,
      materialPrices,
      employees,
      costSheets,
      sections
    );
  }, [purchaseRequests, operationOrders, products, materialPrices, employees, costSheets, sections]);

  const getFullOrderReportSections = useCallback((order: OperationOrder, data: any) => {
    const sections: any[] = [];

    // 1. Quotation (عرض السعر)
    if (data.quotation) {
      sections.push({
        title: isAr ? 'عرض السعر' : 'Quotation',
        type: 'quotation',
        data: data.quotation
      });
    }

    // 2. Operation Order (امر التشغيل)
    const relatedOrders = operationOrders.filter(o => 
      o.quotationId === order.quotationId || 
      o.id === order.id || 
      (o.mergedIntoId && o.mergedIntoId === order.id)
    ).sort((a, b) => (a.orderType === 'sample' ? -1 : 1));

    relatedOrders.forEach(o => {
      sections.push({
        title: isAr ? 'امر التشغيل' : 'Operation Order',
        type: 'order',
        data: o
      });
    });

    // 3. Supply Request (طلب التوريد)
    data.requests.forEach((req: PurchaseRequest) => {
      sections.push({
        title: isAr ? 'طلب التوريد' : 'Supply Request',
        type: 'request',
        data: req
      });
    });

    // 4. Purchase Order (طلب الشراء)
    data.purchaseOrders.forEach((po: PurchaseOrder) => {
      sections.push({
        title: isAr ? 'طلب الشراء' : 'Purchase Order',
        type: 'purchase-order',
        data: po
      });
    });

    // 5. Actual Cost Analysis (ملف تحليل التكاليف الفعلية)
    if (data.costSheet) {
      const analysis = getAnalysis(order);
      sections.push({
        title: isAr ? 'ملف تحليل التكاليف الفعلية' : 'Actual Cost Analysis',
        type: 'cost',
        data: {
          ...data.costSheet,
          ...analysis,
          productName: order.items[0]?.itemName || '',
          clientName: order.clientName,
          date: order.registrationDate
        }
      });
    }

    // 6. Invoice (الفاتورة)
    if (data.quotation && order.invoiceNumber) {
      sections.push({
        title: isAr ? 'الفاتورة' : 'Invoice',
        type: 'quotation',
        data: { ...data.quotation, invoiceNumber: order.invoiceNumber }
      });
    }

    return sections;
  }, [isAr, operationOrders, getAnalysis]);

  const handleFullOrderReport = useCallback(async (order: OperationOrder) => {
    soundService.playActive();
    const data = getOrderData(order);
    const sections = getFullOrderReportSections(order, data);
    
    setPreviewData({
      title: isAr ? 'التقرير الشامل للطلبية' : 'Full Order Report',
      type: 'full-order-report',
      data: { sections },
      previousTab: 'orders'
    });
  }, [isAr, getOrderData, getFullOrderReportSections, setPreviewData, setActiveTab]);

  const confirmSendEmail = useCallback(async (recipient: string, subject: string, body: string) => {
    if (isManualUpdateMode && emailTargetOrder) {
      setIsSendingEmail(emailTargetOrder.id);
      soundService.playActive();
      setShowEmailModal(false);
      const toastId = toast.loading(isAr ? 'جاري إرسال التحديث...' : 'Sending update...');
      
      try {
        const result = await sendManualOrderUpdateEmail(emailTargetOrder, recipient, body);
        if (result.success) {
          toast.success(isAr ? 'تم إرسال التحديث بنجاح' : 'Update sent successfully', { id: toastId });
          soundService.playSuccess();
        } else {
          toast.error(isAr ? 'فشل إرسال التحديث' : 'Failed to send update', { id: toastId });
          soundService.playError();
        }
      } catch (error) {
        toast.error(isAr ? 'حدث خطأ أثناء الإرسال' : 'Error sending update', { id: toastId });
        soundService.playError();
      } finally {
        setIsSendingEmail(null);
        setIsManualUpdateMode(false);
        setManualUpdateRecipient('');
      }
      return;
    }

    const target = emailTargetRequest || emailTargetOrder;
    const elementId = emailTargetRequest ? 'printable-request' : 'printable-order';
    const el = document.getElementById(elementId);
    
    if (!target || !el) return;
    
    setIsSendingEmail(target.id);
    soundService.playActive();
    setShowEmailModal(false); // Close modal immediately

    // Show initial toast
    const toastId = toast.loading(isAr ? 'جاري تحضير وإرسال البريد الإلكتروني...' : 'Preparing and sending email...');

    // Perform the rest in the background
    (async () => {
      try {
        // Generate PDF blob
        const pdfBlob = await pdfService.generateFromElement(el, '', true, currentUser?.username);
        
        // Convert blob to base64 for sending
        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve) => {
          reader.onloadend = () => {
            const base64data = reader.result as string;
            resolve(base64data.split(',')[1]); // Remove data:application/pdf;base64,
          };
        });
        reader.readAsDataURL(pdfBlob);
        const base64Content = await base64Promise;

        const attachmentName = emailTargetRequest
          ? `Purchase_Request_${emailTargetRequest.id}.pdf`
          : `Order_${emailTargetOrder?.id}.pdf`;

        // Send email
        const result = await sendAutomatedEmail({
          to: recipient,
          subject: subject,
          html: `<div dir="rtl" style="font-family: Arial, sans-serif;">${body.replace(/\n/g, '<br/>')}</div>`,
          attachments: [{
            filename: attachmentName,
            content: base64Content,
            encoding: 'base64'
          }],
          category: emailTargetRequest ? 'purchase_request' : 'operation_order'
        });

        if (result && result.success) {
          if (emailTargetRequest) {
            const updatedRequest: PurchaseRequest = {
              ...emailTargetRequest,
              status: 'sent'
            };
            await savePurchaseRequest(updatedRequest);
            await refreshPurchaseRequests();
            emitDataUpdated('purchaseRequests');
          }
          
          addNotification({
            title: { ar: 'تم الإرسال', en: 'Email Sent' },
            message: { 
              ar: `تم إرسال البريد الإلكتروني إلى ${recipient} بنجاح`, 
              en: `Email sent to ${recipient} successfully` 
            },
            type: 'success'
          });
          soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
          toast.success(isAr ? 'تم إرسال البريد الإلكتروني بنجاح' : 'Email sent successfully', { id: toastId });
        } else {
          toast.error(t('orders.emailSentError'), { id: toastId });
        }
      } catch (error) {
        console.error('Error sending email:', error);
        toast.error(t('orders.emailSentError'), { id: toastId });
      } finally {
        setIsSendingEmail(null);
        setEmailTargetRequest(null);
        setEmailTargetOrder(null);
      }
    })();
  }, [emailTargetRequest, emailTargetOrder, isAr, sendAutomatedEmail, addNotification, settings.notificationSound, settings.customNotificationSound, savePurchaseRequest, refreshPurchaseRequests, t]);

  const processEmailSending = useCallback(async (
    target: OperationOrder | PurchaseRequest,
    type: 'order' | 'request'
  ) => {
    if (type === 'order') {
      setEmailTargetOrder(target as OperationOrder);
      setEmailTargetRequest(null);
    } else {
      setEmailTargetRequest(target as PurchaseRequest);
      setEmailTargetOrder(null);
    }

    const clientName = target.clientName;
    const client = clients.find(c => c && c.name === clientName);
    const clientEmail = client?.email || '';

    const choice = await confirm({
      title: isAr ? 'إرسال بالبريد الإلكتروني' : 'Send by Email',
      message: isAr 
        ? `هل تريد الإرسال إلى البريد المسجل (${clientEmail || 'غير مسجل'})؟` 
        : `Do you want to send to the registered email (${clientEmail || 'Not registered'})?`,
      confirmText: isAr ? 'البريد المسجل' : 'Registered Email',
      cancelText: isAr ? 'بريد آخر' : 'Other Email',
      type: 'info'
    });

    let recipient = '';
    if (choice) {
      if (!clientEmail) {
        toast.error(isAr ? 'البريد الإلكتروني غير مسجل لهذا العميل' : 'Email is not registered for this client');
        return;
      }
      recipient = clientEmail;
    } else {
      const otherEmail = await prompt({
        title: isAr ? 'إرسال إلى بريد آخر' : 'Send to Another Email',
        message: isAr ? 'يرجى إدخال البريد الإلكتروني المستلم:' : 'Please enter recipient email:',
        placeholder: 'example@mail.com',
        required: true
      });
      if (!otherEmail) return;
      recipient = otherEmail;
    }

    // Wait for state update and hidden element rendering
    setTimeout(() => {
      const subject = type === 'request'
        ? (t('orders.materialsSupplyRequest') + " #" + target.id)
        : (t('orders.orderDetails') + " #" + ((target as OperationOrder).quotationId || target.id));
      
      const body = isAr 
        ? `مرفق طيه تفاصيل ${type === 'request' ? 'طلب توريد خامات' : 'أمر تشغيل'} رقم ${target.id}.\n\nتحياتنا،\n${settings.companyName || 'Zanoun'}`
        : `Please find attached the details for ${type === 'request' ? 'Materials Supply Request' : 'Work Order'} #${target.id}.\n\nBest regards,\n${settings.companyName || 'Zanoun'}`;

      confirmSendEmail(recipient, subject, body);
    }, 300);
  }, [clients, isAr, confirm, prompt, t, settings, confirmSendEmail]);

  const handleEmailOrder = useCallback((order: OperationOrder) => {
    processEmailSending(order, 'order');
  }, [processEmailSending]);

  const handleEmailRequest = useCallback((req: PurchaseRequest) => {
    processEmailSending(req, 'request');
  }, [processEmailSending]);

  useEffect(() => {
    operationOrders.forEach(order => {
      if (order.status !== 'completed' && order.status !== 'delivered') {
        const daysLeft = calculateDaysLeft(order.deadline);
        if (daysLeft === 1 && !alertedOrdersRef.current.has(order.id)) {
          alertedOrdersRef.current.add(order.id);
          soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
          addNotification({
            title: { ar: t('orders.deadlineTomorrow', { lng: 'ar' }), en: t('orders.deadlineTomorrow', { lng: 'en' }) },
            message: { 
              ar: t('orders.deadlineTomorrowMessage', { order: order.quotationId ? `#${order.quotationId}` : `#${order.id}`, client: order.clientName, lng: 'ar' }), 
              en: t('orders.deadlineTomorrowMessage', { order: order.quotationId ? `#${order.quotationId}` : `#${order.id}`, client: order.clientName, lng: 'en' }) 
            },
            type: 'warning',
            link: 'orders'
          });
        }
      }
    });
  }, [operationOrders, addNotification, settings.notificationSound, settings.customNotificationSound]);

  const operationOrdersRef = useRef(operationOrders);
  useEffect(() => {
    operationOrdersRef.current = operationOrders;
  }, [operationOrders]);

  useEffect(() => {
    if (!sectionFilter) return;

    const interval = setInterval(async () => {
      const now = Date.now();
      const latestOrders = operationOrdersRef.current;
      const updatedOrdersToSave: OperationOrder[] = [];

      for (const order of latestOrders) {
        if (order.status === 'completed' || order.status === 'delivered') continue;
        
        let orderChanged = false;
        const updatedItems = order.items.map(item => {
          let newItem = { ...item };
          const status = item.statusPerSection?.[sectionFilter] || 'pending';

          if (status === 'running') {
            const lastStart = item.lastStartTimestampPerSection?.[sectionFilter] || now;
            const elapsedMinutes = (now - lastStart) / (1000 * 60);
            
            if (elapsedMinutes >= 0.1) {
               orderChanged = true;
               const currentAcc = item.workMinutesPerSection?.[sectionFilter] || 0;
               const newAcc = currentAcc + elapsedMinutes;
               newItem.workMinutesPerSection = { ...item.workMinutesPerSection, [sectionFilter]: newAcc };
               newItem.lastStartTimestampPerSection = { ...item.lastStartTimestampPerSection, [sectionFilter]: now };

               const limit = item.suggestedMinutesPerSection?.[sectionFilter];
               if (limit && newAcc >= limit && !item.notifiedExceededPerSection?.[sectionFilter]) {
                  setIsAlarmActive(true);
                  soundService.startAlarm();
                  addNotification({
                    title: { ar: t('orders.timerFinished', { lng: 'ar' }), en: t('orders.timerFinished', { lng: 'en' }) },
                    message: { 
                    ar: t('orders.timerFinishedMessage', { item: item.itemName, order: order.quotationId ? `#${order.quotationId}` : `#${order.id}`, section: getSectionDisplayName(sectionFilter, 'ar'), lng: 'ar' }), 
                    en: t('orders.timerFinishedMessage', { item: item.itemName, order: order.quotationId ? `#${order.quotationId}` : `#${order.id}`, section: getSectionDisplayName(sectionFilter, 'en'), lng: 'en' }) 
                    },
                    type: 'error',
                    link: 'pos'
                  });
                  newItem.notifiedExceededPerSection = { ...item.notifiedExceededPerSection, [sectionFilter]: true };
               }
            }
          }

          if (status === 'paused') {
            const pauseTime = item.lastPauseTimestampPerSection?.[sectionFilter];
            if (pauseTime) {
              const pausedDuration = (now - pauseTime) / (1000 * 60);
              if (pausedDuration >= 60 && !item.notifiedPausedTooLongPerSection?.[sectionFilter]) {
                soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
                addNotification({
                  title: { ar: t('orders.longPauseAlert', { lng: 'ar' }), en: t('orders.longPauseAlert', { lng: 'en' }) },
                  message: { 
                    ar: t('orders.longPauseMessage', { item: item.itemName, section: getSectionDisplayName(sectionFilter, 'ar'), lng: 'ar' }), 
                    en: t('orders.longPauseMessage', { item: item.itemName, section: getSectionDisplayName(sectionFilter, 'en'), lng: 'en' }) 
                  },
                  type: 'error',
                  link: 'pos'
                });
                newItem.notifiedPausedTooLongPerSection = { ...item.notifiedPausedTooLongPerSection, [sectionFilter]: true };
                orderChanged = true;
              }
            }
          }

          return newItem;
        });

        if (orderChanged) {
          updatedOrdersToSave.push({ ...order, items: updatedItems });
        }
      }

      if (updatedOrdersToSave.length > 0) {
        await saveOperationOrders(updatedOrdersToSave);
      }
    }, 10000); 

    return () => clearInterval(interval);
  }, [sectionFilter, addNotification, setIsAlarmActive, t, settings.notificationSound, settings.customNotificationSound]);

  const toggleOrderExpansion = useCallback((orderId: string) => {
    setExpandedOrders(prev => ({ ...prev, [orderId]: !prev[orderId] }));
    soundService.playActive();
  }, []);

  const handleAssignWorker = useCallback(async (empId: string) => {
    if (!sectionFilter) return;
    try {
      const today = new Date().toISOString().split('T')[0];
      const todayRecords = [...attendance];
      const recordIdx = todayRecords.findIndex(r => r.employeeId === empId && r.date === today);

      if (recordIdx > -1) {
        const record = { ...todayRecords[recordIdx] };
        const oldSection = record.assignedSectionId;

        if (oldSection === sectionFilter) {
          // Case 1: Unassigning from current section
          const workersInSection = todayRecords.filter(r => r.date === today && r.assignedSectionId === sectionFilter);
          
          if (workersInSection.length === 1) {
            const activeOrdersInThisSection = operationOrders.filter(order => 
              order.items.some(item => (item.statusPerSection || {})[sectionFilter] === 'running')
            );

            if (activeOrdersInThisSection.length > 0) {
              const confirmed = await confirm({
                title: t('orders.transferWarning'),
                message: t('orders.transferMessage'),
                type: 'warning'
              });

              if (!confirmed) return;

              // Stop orders in this section
              await stopSectionOrders(sectionFilter);
            }
          }
          record.assignedSectionId = undefined;
        } else {
          // Case 2: Assigning to current section (possibly moving from another section)
          if (oldSection) {
            const workersInOldSection = todayRecords.filter(r => r.date === today && r.assignedSectionId === oldSection);
            
            if (workersInOldSection.length === 1) {
              const activeOrdersInOldSection = operationOrders.filter(order => 
                order.items.some(item => (item.statusPerSection || {})[oldSection] === 'running')
              );

              if (activeOrdersInOldSection.length > 0) {
                const confirmed = await confirm({
                  title: t('orders.transferWarning'),
                  message: t('orders.transferMessage'),
                  type: 'warning'
                });

                if (!confirmed) return;

                // Stop orders in the old section
                await stopSectionOrders(oldSection);
              }
            }
          }
          record.assignedSectionId = sectionFilter;
        }
        
        todayRecords[recordIdx] = record;
        await saveAttendance(todayRecords);
        
        if (currentSection) {
          const count = todayRecords.filter(r => r.date === today && r.assignedSectionId === sectionFilter).length;
          await saveSection({ ...currentSection, workersCount: count });
        }
        
        soundService.playActive();
      }
    } catch (error: any) {
      addError(
        `فشل تعيين الموظف: ${error.message || 'خطأ غير معروف'}`,
        `Failed to assign employee: ${error.message || 'Unknown error'}`
      );
    }
  }, [sectionFilter, currentSection, attendance, operationOrders, confirm, stopSectionOrders, saveAttendance, saveSection, addError, t]);

  const sortOrders = useCallback((orders: OperationOrder[]) => {
    if (statusFilter === 'completed' && (!sortBy || sortBy === 'registration')) {
      const direction = sortOrder === 'asc' ? 1 : -1;
      return [...orders].sort((a, b) => {
        const completedAtA = getOperationOrderCompletionTimestamp(a);
        const completedAtB = getOperationOrderCompletionTimestamp(b);
        if (completedAtA === null && completedAtB === null) return 0;
        if (completedAtA === null) return 1;
        if (completedAtB === null) return -1;
        return (completedAtA - completedAtB) * direction;
      });
    }

    if (!sortBy || !sortOrder) return sortNewestFirst(orders);

    return [...orders].sort((a, b) => {
      if (sortBy === 'registration') {
        const dateA = a.registrationTimestamp || new Date(a.registrationDate).getTime();
        const dateB = b.registrationTimestamp || new Date(b.registrationDate).getTime();
        return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
      }

      if (sortBy === 'deadline') {
        const dateA = new Date(a.deadline).getTime();
        const dateB = new Date(b.deadline).getTime();
        return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
      }

      if (sortBy === 'orderNumber') {
        const na = Number(a.orderNumber ?? a.id ?? 0) || 0;
        const nb = Number(b.orderNumber ?? b.id ?? 0) || 0;
        return sortOrder === 'asc' ? na - nb : nb - na;
      }

      return 0;
    });
  }, [sortBy, sortOrder, statusFilter]);

  const normalizedOrderSearchTerm = deferredSearchTerm.toLowerCase();
  const matchesOrderSearch = (order: OperationOrder) => {
    if (!deferredSearchTerm) return true;
    return (order.clientName || '').toLowerCase().includes(normalizedOrderSearchTerm)
      || (order.id || '').includes(deferredSearchTerm)
      || (order.representative || '').toLowerCase().includes(normalizedOrderSearchTerm)
      || (order.quotationId || '').includes(deferredSearchTerm)
      || (order.items || []).some(item =>
        String(item.itemName || '').toLowerCase().includes(normalizedOrderSearchTerm)
      );
  };

  const filteredOrders = useMemo(() => {
    let result = operationOrders.filter(o => {
      // Exclude merged orders
      if (o.mergedIntoId) return false;

      const matchesSearch = matchesOrderSearch(o);
      
      // Determine which date key to use for date filtering.
      // If the user filtered by a specific status (statusFilter !== 'all') and
      // there's a statusHistory entry for that status, use that date for comparison.
      const statusDateKey = statusFilter && statusFilter !== 'all' ? getStatusDateKey(o, statusFilter) : null;
      const orderDateKey = statusDateKey || getOrderDateKey(o, localDateMode);
      const matchesDate = orderDateKey ? (
        (!dateRange.from || orderDateKey >= dateRange.from) && 
        (!dateRange.to || orderDateKey <= dateRange.to)
      ) : false;

      if (localDateMode === 'scheduled_delivery' && o.status === 'delivered') return false;

      const matchesClient = !clientFilter || o.clientName === clientFilter;
      const matchesRep = !repFilter || o.representative === repFilter;

      if (!matchesSearch || !matchesDate || !matchesClient || !matchesRep) return false;

      if (statusFilter === 'all') return true;
      if (statusFilter === 'running') return (o.items || []).some(i => Object.values(i.statusPerSection || {}).includes('running'));
      if (statusFilter === 'active') return o.status !== 'completed' && o.status !== 'delivered';
      if (statusFilter === 'pending') {
        // Exclude orders that have any 'running' status
        const hasRunning = (o.items || []).some(i => 
          Object.values(i.statusPerSection || {}).some(s => s === 'running')
        );
        if (hasRunning) return false;
        
        // Show only orders with 'pending' status
        return (o.items || []).some(i => 
          Object.values(i.statusPerSection || {}).some(s => s === 'pending')
        ) || o.status === 'pending';
      }
      return o.status === statusFilter;
    });

    return sortOrders(result);
  }, [operationOrders, deferredSearchTerm, normalizedOrderSearchTerm, statusFilter, dateRange, sortOrders, clientFilter, repFilter, localDateMode]);

  useEffect(() => {
    if (ordersLoading || ordersData.length === 0) return;

    const firstOrderIndex = (ordersPage - 1) * ordersLimit;
    const nextPage = filteredOrders.slice(firstOrderIndex, firstOrderIndex + ordersLimit);
    const pageChanged = ordersData.length !== nextPage.length ||
      ordersData.some((order, index) => order !== nextPage[index]);
    const nextPageCount = Math.max(1, Math.ceil(filteredOrders.length / ordersLimit));

    if (ordersPage > nextPageCount) {
      setOrdersPage(nextPageCount);
      return;
    }

    if (pageChanged) setOrdersData(nextPage);
    if (ordersTotal === filteredOrders.length && ordersPages === nextPageCount && !pageChanged) return;
    setOrdersTotal(filteredOrders.length);
    setOrdersPages(nextPageCount);
  }, [filteredOrders, ordersData, ordersLoading, ordersPage, ordersLimit, ordersTotal, ordersPages]);

  const filteredSectionOrders = useMemo(() => {
    if (!sectionFilter) return [];

    let result = operationOrders.filter(o => {
      // Exclude merged orders
      if (o.mergedIntoId) return false;

      if (orderFilter && o.id !== orderFilter) return false;

      const matchesSearch = matchesOrderSearch(o);
      
      const statusDateKey = statusFilter && statusFilter !== 'all' ? getStatusDateKey(o, statusFilter) : null;
      const orderDateKey = statusDateKey || getOrderDateKey(o, localDateMode);
      const matchesDate = orderDateKey ? (
        (!dateRange.from || orderDateKey >= dateRange.from) && 
        (!dateRange.to || orderDateKey <= dateRange.to)
      ) : false;

      if (localDateMode === 'scheduled_delivery' && o.status === 'delivered') return false;

      const matchesClient = !clientFilter || o.clientName === clientFilter;
      const matchesRep = !repFilter || o.representative === repFilter;

      if (!matchesSearch || !matchesDate || !matchesClient || !matchesRep) return false;

      const sectionItems = (o.items || []).filter(i => (i.sections || []).includes(sectionFilter));
      if (sectionItems.length === 0) return false;

      if (statusFilter === 'all') return true;
      if (statusFilter === 'running') return sectionItems.some(i => i.statusPerSection?.[sectionFilter] === 'running');
      if (statusFilter === 'pending') {
        // Exclude orders with 'running' status
        const hasRunning = sectionItems.some(i => i.statusPerSection?.[sectionFilter] === 'running');
        if (hasRunning) return false;
        // Show only orders with 'pending' status in this section
        return sectionItems.some(i => (i.statusPerSection?.[sectionFilter] || 'pending') === 'pending');
      }
      if (statusFilter === 'active') return o.status !== 'delivered' && sectionItems.some(i => (i.statusPerSection?.[sectionFilter] || 'pending') !== 'completed');
      if (statusFilter === 'completed') return o.status !== 'delivered' && sectionItems.every(i => i.statusPerSection?.[sectionFilter] === 'completed');
      if (statusFilter === 'delivered') return o.status === 'delivered';
      return o.status === statusFilter;
    });

    return sortOrders(result);
  }, [operationOrders, deferredSearchTerm, normalizedOrderSearchTerm, sectionFilter, orderFilter, statusFilter, dateRange, sortOrders, clientFilter, repFilter, localDateMode]);

  useEffect(() => {
    if (view !== 'list' || !sectionFilter || !orderFilter) return;
    const selectedOrder = operationOrders.find(order => order.id === orderFilter);
    if (!selectedOrder?.items.some(item => item.sections?.includes(sectionFilter))) {
      setOrderFilter(null);
    }
  }, [view, sectionFilter, orderFilter, operationOrders, setOrderFilter]);

  const filterCounts = useMemo(() => {
    const counts = { all: 0, running: 0, active: 0, pending: 0, completed: 0, delivered: 0 };
    
    operationOrders.forEach(o => {
      const matchesSearch = matchesOrderSearch(o);
      
      const statusDateKey = statusFilter && statusFilter !== 'all' ? getStatusDateKey(o, statusFilter) : null;
      const orderDateKey = statusDateKey || getOrderDateKey(o, localDateMode);
      const matchesDate = orderDateKey ? (
        (!dateRange.from || orderDateKey >= dateRange.from) && 
        (!dateRange.to || orderDateKey <= dateRange.to)
      ) : false;

      if (localDateMode === 'scheduled_delivery' && o.status === 'delivered') return;

      const matchesClient = !clientFilter || o.clientName === clientFilter;
      const matchesRep = !repFilter || o.representative === repFilter;

      if (o.mergedIntoId) return;
      if (!matchesSearch || !matchesDate || !matchesClient || !matchesRep) return;

      counts.all++;
      if ((o.items || []).some(i => Object.values(i.statusPerSection || {}).includes('running'))) counts.running++;
      if (o.status !== 'completed' && o.status !== 'delivered') counts.active++;
      
      const hasStartedAny = (o.items || []).some(i => 
        Object.values(i.statusPerSection || {}).some(s => s !== 'pending' && s !== 'waiting_purchases')
      );
      if (o.status === 'pending' || (!hasStartedAny && o.status !== 'completed' && o.status !== 'delivered')) counts.pending++;
      
      if (o.status === 'completed') counts.completed++;
      if (o.status === 'delivered') counts.delivered++;
    });
    
    return counts;
  }, [operationOrders, deferredSearchTerm, normalizedOrderSearchTerm, dateRange, clientFilter, repFilter, statusFilter, localDateMode]);

  const sectionFilterCounts = useMemo(() => {
    const counts = { all: 0, running: 0, active: 0, pending: 0, completed: 0, delivered: 0 };
    if (!sectionFilter) return counts;

    operationOrders.forEach(o => {
      const matchesSearch = matchesOrderSearch(o);
      
      const orderDateKey = getOrderDateKey(o, localDateMode);
      const matchesDate = orderDateKey ? (
        (!dateRange.from || orderDateKey >= dateRange.from) && 
        (!dateRange.to || orderDateKey <= dateRange.to)
      ) : false;

      if (localDateMode === 'scheduled_delivery' && o.status === 'delivered') return;

      const matchesClient = !clientFilter || o.clientName === clientFilter;
      const matchesRep = !repFilter || o.representative === repFilter;

      if (o.mergedIntoId) return;
      if (!matchesSearch || !matchesDate || !matchesClient || !matchesRep) return;

      const sectionItems = (o.items || []).filter(i => (i.sections || []).includes(sectionFilter));
      if (sectionItems.length === 0) return;

      counts.all++;
      if (sectionItems.some(i => i.statusPerSection?.[sectionFilter] === 'running')) counts.running++;
      if (o.status !== 'delivered' && sectionItems.some(i => (i.statusPerSection?.[sectionFilter] || 'pending') !== 'completed')) counts.active++;
      if (sectionItems.some(i => (i.statusPerSection?.[sectionFilter] || 'pending') === 'pending')) counts.pending++;
      if (o.status !== 'delivered' && sectionItems.every(i => i.statusPerSection?.[sectionFilter] === 'completed')) counts.completed++;
      if (o.status === 'delivered') counts.delivered++;
    });
    
    return counts;
  }, [operationOrders, deferredSearchTerm, normalizedOrderSearchTerm, sectionFilter, dateRange, clientFilter, repFilter, localDateMode]);

  const getStatusColor = useCallback((status: OperationOrder['status']) => {
    return getStatusColorClass(status);
  }, []);

  const getStatusLabel = useCallback((status: OperationOrder['status']) => {
    return t(`orders.status_${status}`);
  }, [t]);

  const getAutomaticOrderStatus = useCallback((items: OperationOrder['items']): OperationOrder['status'] => {
    const sectionStatuses = items.flatMap(item =>
      (item.sections || []).map(section => item.statusPerSection?.[section] || 'pending')
    );
    if (sectionStatuses.length > 0 && sectionStatuses.every(status => status === 'completed')) return 'completed';
    if (sectionStatuses.some(status => status !== 'pending')) return 'in_progress';
    return 'pending';
  }, []);

  const getEffectiveOrderStatus = useCallback((order: OperationOrder): OperationOrder['status'] => {
    if (order.manualStatusOverride) return order.status;

    // Check if all items/sections haven't started yet (all in pending status)
    const allItemsPending = order.items?.every(item => 
      item.sections?.every(sect => (item.statusPerSection?.[sect] || 'pending') === 'pending')
    );
    
    // If all sections are still pending, return 'pending' status regardless of stored status
    if (allItemsPending && order.items && order.items.length > 0) {
      return 'pending';
    }
    
    return order.status;
  }, []);

  const handleManualOrderStatusChange = useCallback(async (
    order: OperationOrder,
    status: OperationOrder['status']
  ) => {
    const updatedOrder: OperationOrder = {
      ...order,
      status,
      manualStatusOverride: true,
      statusHistory: [
        ...(order.statusHistory || []),
        { status, ts: Date.now(), by: currentUser?.username }
      ]
    };
    try {
      await saveOperationOrder(updatedOrder);
    } catch (error) {
      console.error('Could not manually change operation order status:', error);
      toast.error(isAr ? 'تعذر تغيير حالة أمر التشغيل' : 'Could not change operation order status');
    }
  }, [currentUser?.username, isAr, saveOperationOrder]);
  
  const handlePrintOrder = useCallback((order: OperationOrder) => {
    handlePrintOrderDetails(order);
  }, [handlePrintOrderDetails]);

  const handleDeleteOrder = useCallback(async (id: string) => {
    try {
      const orderToDelete = operationOrders.find(o => o.id === id);
      // Allow deletion ONLY if quotationId is "0" or empty/null
      if (orderToDelete?.quotationId && orderToDelete.quotationId !== '0') {
        toast.error(isAr ? 'لا يمكن حذف أمر تشغيل مرتبط بعرض سعر' : 'Cannot delete a work order linked to a quotation');
        return;
      }

      const confirmed = await confirm({
        title: t('orders.deleteOrder'),
        message: isAr 
          ? 'سيتم حذف أمر التشغيل وجميع طلبات المشتريات والتوريد المرتبطة به. هل تريد المتابعة؟'
          : 'This will delete the operation order and all related purchase requests and supply requests. Do you want to continue?',
        type: 'danger'
      });
      
      if (confirmed) {
        const pageOrderIndex = ordersData.findIndex(order => order.id === id);
        if (pageOrderIndex >= 0) {
          setOrdersData(currentOrders => currentOrders.filter(order => order.id !== id));
          const nextTotal = Math.max(0, ordersTotal - 1);
          const nextPages = Math.max(1, Math.ceil(nextTotal / ordersLimit));
          setOrdersTotal(nextTotal);
          setOrdersPages(nextPages);
        }

        try {
          await deleteOperationOrder(id);
        } catch (error) {
          if (pageOrderIndex >= 0) {
            setOrdersData(currentOrders => {
              if (currentOrders.some(order => order.id === id)) return currentOrders;
              const restoredOrders = [...currentOrders];
              const originalOrder = ordersData[pageOrderIndex];
              if (originalOrder) restoredOrders.splice(Math.min(pageOrderIndex, restoredOrders.length), 0, originalOrder);
              return restoredOrders;
            });
            const restoredTotal = ordersTotal + 1;
            const restoredPages = Math.max(1, Math.ceil(restoredTotal / ordersLimit));
            setOrdersTotal(restoredTotal);
            setOrdersPages(restoredPages);
          }
          throw error;
        }

        const remainingPages = Math.max(1, Math.ceil(Math.max(0, ordersTotal - 1) / ordersLimit));
        if (pageOrderIndex >= 0 && ordersPage > remainingPages) setOrdersPage(remainingPages);

        await Promise.all([
          refreshPurchaseRequests(),
          refreshPurchaseOrders()
        ]);
        soundService.playActive();
        
      }
    } catch (error: any) {
      addError(
        `فشل حذف أمر التشغيل: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete operation order: ${error.message || 'Unknown error'}`
      );
    }
  }, [isAr, deleteOperationOrder, refreshPurchaseRequests, refreshPurchaseOrders, confirm, addError, t, operationOrders, ordersData, ordersTotal, ordersLimit, ordersPage]);

  const handleGoBackToSections = useCallback(() => {
    if (returnToTabOnClose === 'pos') {
      setSectionFilter(null);
      setOrderFilter(null);
      setActiveTab('pos');
      setReturnToTabOnClose(null);
    } else {
      setSectionFilter(null);
      setOrderFilter(null);
    }
    soundService.playClose();
  }, [returnToTabOnClose, setSectionFilter, setOrderFilter, setActiveTab, setReturnToTabOnClose]);

  const productsByNormalizedName = useMemo(() => {
    const byName = new Map<string, Product>();
    for (const product of products || []) {
      const name = product?.name?.toLowerCase();
      if (name && !byName.has(name)) byName.set(name, product);
    }
    return byName;
  }, [products]);

  const getOrderPurchaseStatus = useCallback((orderId: string) => {
    const order = operationOrders.find(item => item.id === orderId);
    const relatedPurchases = order
      ? getPurchaseRequestsForOperationOrder(order, purchaseRequests || [], purchaseOrders || [])
      : (purchaseRequests || []).filter(request => request.orderId === orderId);
    if (relatedPurchases.length === 0) return { status: 'none', items: [], totalCost: 0 };
    const allReceived = relatedPurchases.every(pr => pr.status === 'received');
    const allItems: PurchaseRequestItem[] = [];
    let totalCost = 0;
    relatedPurchases.forEach(pr => {
      const purchaseItems = pr.items || [];
      const itemsWithLiveStatus = purchaseItems.map(item => {
        const quantity = Math.max(0, Number(item.quantity) || 0);
        const issuedQuantity = Math.min(quantity, Math.max(0, Number(item.issuedQuantity) || 0));
        const isProductionIssue = pr.department !== (isAr ? 'المشتريات الخارجية' : 'External Purchasing');
        const isIssued = Boolean(item.isIssued || (quantity > 0 && issuedQuantity >= quantity) || (isProductionIssue && item.isReceived && !item.receivedAt && item.issuedAt));
        const remainingQuantity = isIssued ? 0 : Math.max(0, quantity - issuedQuantity);
        const product = productsByNormalizedName.get(item.itemName.toLowerCase());
        let status: PurchaseRequestItem['status'] = 'not_available';
        if (remainingQuantity === 0 || (product && product.stock >= remainingQuantity)) status = 'available';
        else if (product && product.stock > 0) status = 'partial';
        return { ...item, requestId: pr.id, status, isIssued };
      });
      allItems.push(...itemsWithLiveStatus);
      totalCost += purchaseItems.reduce((sum, item) => sum + (item.totalCost || 0), 0);
    });
    return { status: allReceived ? 'all_received' : 'pending', items: allItems, totalCost };
  }, [operationOrders, purchaseRequests, purchaseOrders, productsByNormalizedName, isAr]);

  const getOrderProductionStages = useCallback((order: OperationOrder) => {
    const stages: Record<string, { total: number, done: number, currentStatus: SectionItemStatus }> = {};
    const items = order.items || [];
    items.forEach(item => {
      const sections = item.sections || [];
      sections.forEach(sect => {
        if (!stages[sect]) stages[sect] = { total: 0, done: 0, currentStatus: 'pending' };
        stages[sect].total++;
        const itemStatus = item.statusPerSection?.[sect] || 'pending';
        if (itemStatus === 'completed') stages[sect].done++;
        if (itemStatus === 'running') stages[sect].currentStatus = 'running';
        else if (itemStatus === 'paused' && stages[sect].currentStatus !== 'running') stages[sect].currentStatus = 'paused';
        else if (itemStatus === 'completed' && stages[sect].done === stages[sect].total) stages[sect].currentStatus = 'completed';
      });
    });
    return stages;
  }, []);

  const getExportSource = useCallback(() => {
    const source = sectionFilter ? filteredSectionOrders : filteredOrders;
    return sortOrders(source);
  }, [sectionFilter, filteredOrders, filteredSectionOrders, sortOrders]);

  const handleExportExcel = useCallback((order?: Partial<OperationOrder>) => {
    const getCompletionPercent = (o: Partial<OperationOrder>) => {
      let totalStages = 0;
      let progress = 0;
      (o.items || []).forEach(item => {
        const sections = item.sections || [];
        totalStages += sections.length;
        sections.forEach(section => {
          const status = item.statusPerSection?.[section];
          if (status === 'completed') {
            progress += 1;
            return;
          }

          const producedQuantity = item.producedQuantityPerSection?.[section];
          const requiredQuantity = Number(item.quantity);
          if (typeof producedQuantity === 'number' && producedQuantity > 0 && requiredQuantity > 0) {
            progress += Math.min(1, Math.max(0, producedQuantity / requiredQuantity));
          } else if (status === 'running' || status === 'paused') {
            progress += 0.5;
          }
        });
      });
      return totalStages > 0 ? Math.round((progress / totalStages) * 100) : 0;
    };

    const getCompletionStatusLabel = (percent: number) => {
      if (percent >= 100) return isAr ? 'مكتمل' : 'Completed';
      if (percent > 0) return isAr ? 'قيد التنفيذ' : 'In Progress';
      return isAr ? 'قيد الانتظار' : 'Pending';
    };

    if (order && order.items) {
      reportingService.exportOrderItemsToExcel(order, t, isAr, settings.companyName, currentUser?.username);
    } else {
      const visibleOrders = getExportSource();
      const exportOrders = visibleOrders.map((o) => ({
        ...o,
        _exportStatus: getEffectiveOrderStatus(o),
        _exportPurchaseInfo: getOrderPurchaseStatus(o.id),
        _exportStagesSummary: Object.entries(getOrderProductionStages(o)).map(([sect, stat]) => {
          const percent = stat.total > 0 ? Math.round((stat.done / stat.total) * 100) : 0;
          return `${getSectionDisplayName(sect)} (${percent}%)`;
        }).join(', '),
        _exportCompletionPercent: getCompletionPercent(o),
        _exportCompletionStatus: getCompletionStatusLabel(getCompletionPercent(o)),
        _exportCost: getAnalysis(o).totalCost
      }));
      reportingService.exportOperationOrdersToExcel(exportOrders, t, isAr, settings.companyName, currentUser?.username);
    }
  }, [filteredOrders, filteredSectionOrders, getExportSource, getOrderPurchaseStatus, getOrderProductionStages, getSectionDisplayName, getAnalysis, getEffectiveOrderStatus, ordersData, sortOrders, t, isAr, settings.companyName, currentUser?.username]);

  const exportOperationOrderTemplate = useCallback(async () => {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(isAr ? 'قالب امر التشغيل' : 'Operation Order Template');
    const companyName = settings.companyName || (isAr ? 'اسم الشركة' : 'Your Company');
    const templateTitle = isAr ? 'قالب استيراد أمر التشغيل' : 'Operation Order Import Template';
    const instructionText = isAr
      ? 'املأ الأعمدة المطلوبة حسب النموذج. الصف الأول/الثاني فقط للتنسيق التعريفي، ويجب أن تبدأ البيانات الفعلية من الصف التالي.'
      : 'Fill in the required columns according to the sample. The first rows are branding/instructions only, and actual data should begin below them.';

    const headers = [
      'orderNumber',
      'quotationId',
      'clientName',
      'representative',
      'registrationDate',
      'deadline',
      'status',
      'itemName',
      'quantity',
      'unit',
      'unitPrice',
      'technicalSpecs',
      'sections'
    ];

    const sampleRow = [
      '',
      '',
      '',
      currentUser?.username || '',
      new Date().toISOString().slice(0, 10),
      new Date().toISOString().slice(0, 10),
      'pending',
      'منتج مثال',
      1,
      'حبة',
      0,
      'مواصفات المنتج',
      'قسم 1'
    ];

    worksheet.mergeCells('A1:M1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = `${companyName}\n${templateTitle}`;
    titleCell.font = { bold: true, size: 18, color: { argb: 'FFFFFFFF' } } as any;
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF203764' } } as any;
    titleCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true } as any;
    titleCell.border = {
      top: { style: 'thin', color: { argb: 'FF203764' } },
      left: { style: 'thin', color: { argb: 'FF203764' } },
      right: { style: 'thin', color: { argb: 'FF203764' } },
      bottom: { style: 'thin', color: { argb: 'FF203764' } }
    } as any;
    worksheet.getRow(1).height = 28;

    worksheet.mergeCells('A2:M2');
    const subtitleCell = worksheet.getCell('A2');
    subtitleCell.value = instructionText;
    subtitleCell.font = { italic: true, size: 10, color: { argb: 'FF2F3B52' } } as any;
    subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFEFEF' } } as any;
    subtitleCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true } as any;
    subtitleCell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    } as any;
    worksheet.getRow(2).height = 22;

    const headerRow = worksheet.addRow(headers);
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 } as any;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF203764' } } as any;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true } as any;
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFB0B0B0' } },
        left: { style: 'thin', color: { argb: 'FFB0B0B0' } },
        right: { style: 'thin', color: { argb: 'FFB0B0B0' } },
        bottom: { style: 'thin', color: { argb: 'FFB0B0B0' } }
      } as any;
    });

    const sampleDataRow = worksheet.addRow(sampleRow);
    sampleDataRow.eachCell((cell, colNumber) => {
      const fillColor = colNumber % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF';
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillColor } } as any;
      cell.font = { color: { argb: 'FF1F2937' }, size: 10 } as any;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true } as any;
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } }
      } as any;
    });

    worksheet.columns = [
      { width: 18 }, { width: 18 }, { width: 20 }, { width: 20 }, { width: 22 }, { width: 18 },
      { width: 16 }, { width: 26 }, { width: 12 }, { width: 12 }, { width: 16 }, { width: 30 }, { width: 18 }
    ];

    worksheet.views = [{ state: 'frozen', ySplit: 3 }];
    worksheet.autoFilter = { from: 'A4', to: 'M4' };

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Operation_Order_Template_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    soundService.playSuccess();
    toast.success(isAr ? 'تم تصدير قالب Excel بنجاح' : 'Excel template exported successfully');
  }, [currentUser?.username, isAr, settings.companyName, soundService]);

  const importOperationOrderTemplate = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const { default: ExcelJS } = await import('exceljs');
      const buffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer);
      const worksheet = workbook.worksheets[0];
      const rows = worksheet.getRows(1, worksheet.rowCount) || [];

      if (!rows.length) {
        throw new Error('No rows found');
      }

      const headerRowIndex = rows.findIndex((row) => {
        const rowValues = Array.isArray((row as any).values) ? (row as any).values : [];
        const values = rowValues.slice(1).map((value: any) => String(value ?? '').trim().toLowerCase());
        return values.some((value: string) => ['ordernumber', 'quotationid', 'clientname', 'itemname', 'quantity', 'unit', 'sections'].includes(value));
      });

      if (headerRowIndex === -1) {
        throw new Error('Template headers not found');
      }

      const headerRow = rows[headerRowIndex];
      const headerValues = Array.isArray((headerRow as any).values) ? (headerRow as any).values : [];
      const headers = headerValues.slice(1).map((value: any) => String(value ?? '').trim().toLowerCase());
      const getCellValue = (row: any, key: string) => {
        const index = headers.indexOf(key.toLowerCase());
        if (index === -1) return '';
        const raw = row.getCell(index + 1).value;
        return raw === null || raw === undefined ? '' : String(raw).trim();
      };

      const dataRows = rows.slice(headerRowIndex + 1).filter((row) => {
        const rowValues = Array.isArray((row as any).values) ? (row as any).values : [];
        const hasAnyValue = rowValues.some((value: any) => value !== null && value !== undefined && String(value).trim() !== '');
        return hasAnyValue;
      });

      const importedItems: OperationOrderItem[] = dataRows.map((row) => {
        const itemName = getCellValue(row, 'itemName');
        const quantity = Number(getCellValue(row, 'quantity') || 1);
        const unit = getCellValue(row, 'unit');
        const unitPrice = Number(getCellValue(row, 'unitPrice') || 0);
        const technicalSpecs = getCellValue(row, 'technicalSpecs');
        const sections = getCellValue(row, 'sections')
          .split(/[\n,;|]/)
          .map(section => section.trim())
          .filter(Boolean);

        return {
          id: generateId(),
          itemName,
          quantity: Number.isFinite(quantity) ? quantity : 1,
          unit: unit || 'حبة',
          unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
          technicalSpecs,
          sections,
          statusPerSection: sections.reduce((acc, section) => {
            acc[section] = 'pending';
            return acc;
          }, {} as Record<string, SectionItemStatus>)
        };
      }).filter(item => item.itemName);

      const firstDataRow = dataRows[0] || headerRow;
      const importedForm = {
        orderNumber: getCellValue(firstDataRow, 'orderNumber') || '',
        quotationId: getCellValue(firstDataRow, 'quotationId') || '',
        clientName: getCellValue(firstDataRow, 'clientName') || '',
        representative: getCellValue(firstDataRow, 'representative') || currentUser?.username || '',
        registrationDate: getCellValue(firstDataRow, 'registrationDate') || new Date().toISOString().slice(0, 10),
        deadline: getCellValue(firstDataRow, 'deadline') || new Date().toISOString().slice(0, 10),
        status: (getCellValue(firstDataRow, 'status') || 'pending') as OperationOrder['status'],
        items: importedItems.length ? importedItems : [{
          id: generateId(),
          itemName: '',
          quantity: 1,
          unit: 'حبة',
          unitPrice: 0,
          technicalSpecs: '',
          sections: []
        }]
      };

      const importedSections = Array.from(new Set(importedItems.flatMap(item => item.sections)));
      if (importedSections.length) {
        setGlobalSections(importedSections);
      }

      setOrderForm(prev => ({
        ...prev,
        ...importedForm,
        items: importedForm.items,
        sectionTasks: prev.sectionTasks || {}
      }));

      setView('add');
      soundService.playSuccess();
      toast.success(isAr ? 'تم استيراد بيانات امر التشغيل بنجاح' : 'Operation order data imported successfully');
    } catch (error) {
      console.error('Import operation order template failed:', error);
      toast.error(isAr ? 'تعذر استيراد القالب. تأكد من تنسيقه الصحيح.' : 'Unable to import template. Please check the file format.');
      soundService.playError();
    } finally {
      event.target.value = '';
    }
  }, [currentUser?.username, isAr, setGlobalSections, setOrderForm, setView, soundService]);

  const handleExportPDF = useCallback(async () => {
    // Determine which content to export based on current view
    if (view === 'edit' && orderForm.id) {
      // Set the target for the hidden printable element
      setEmailTargetOrder(orderForm as any);
      
      // Give React a moment to render the hidden element
      setTimeout(async () => {
        const el = document.getElementById('printable-order-container');
        if (el) {
          try {
            await pdfService.generateFromElement(el, `Order_${orderForm.quotationId || orderForm.id}.pdf`, false, currentUser?.username);
            soundService.playSuccess();
          } catch (error) {
            console.error('Failed to generate PDF:', error);
            soundService.playError?.();
          }
        } else {
          console.error('Printable order container not found for PDF export.');
          soundService.playError?.();
        }
      }, 150);
    } else if (view === 'rep-details' && orderForm.id) {
      // For representative details, we can also use the order print view
      setEmailTargetOrder(orderForm as any);
      setTimeout(async () => {
        const el = document.getElementById('printable-order-container');
        if (el) {
          try {
            await pdfService.generateFromElement(el, `Order_Details_${orderForm.representative || orderForm.id}.pdf`, false, currentUser?.username);
            soundService.playSuccess();
          } catch (error) {
            console.error('Failed to generate PDF:', error);
            soundService.playError?.();
          }
        } else {
          console.error('Printable order container not found for PDF export.');
          soundService.playError?.();
        }
      }, 150);
    } else {
      // Default: export the filtered orders list to PDF using a hidden printable container
      setOrdersExportPageRanges(null);
      setExportOrdersPDF(true);
    }
  }, [view, orderForm, soundService]);

  const presentInThisSection = useMemo(() => {
    if (!sectionFilter) return 0;
    const today = new Date().toISOString().split('T')[0];
    return employees.filter(emp => {
      const record = attendance.find(a => a.employeeId === emp.id && a.date === today);
      return record && record.status === 'present' && record.assignedSectionId === sectionFilter;
    }).length;
  }, [employees, attendance, sectionFilter]);

  const isSectionRuntimeAllowed = useCallback((employeeId?: string) => {
    if (!sectionFilter) return false;
    const currentDate = new Date();
    const today = currentDate.toISOString().split('T')[0];
    const currentTime = currentDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const section = sections.find(item => item.id === sectionFilter || item.name === sectionFilter);
    const sectionIds = new Set([sectionFilter, section?.id, section?.name].filter((value): value is string => Boolean(value)));
    const withinRegularShift = isTimeInRange(
      currentTime,
      settings.globalShiftStart || '08:00',
      settings.globalShiftEnd || '17:00'
    ) && !(
      settings.globalBreakStart &&
      settings.globalBreakEnd &&
      isTimeInRange(currentTime, settings.globalBreakStart, settings.globalBreakEnd)
    );

    return attendance.some(record => {
      if (record.date !== today || record.status !== 'present' || (employeeId && record.employeeId !== employeeId)) return false;
      if (withinRegularShift) return sectionIds.has(record.assignedSectionId || '');
      const overtimeSection = record.overtimeSectionId || record.assignedSectionId;
      if (!sectionIds.has(overtimeSection || '') || !record.overtimeStartTime) return false;
      return record.overtimeEndTime
        ? isTimeInRange(currentTime, record.overtimeStartTime, record.overtimeEndTime)
        : Boolean(settings.overtimeSession?.isActive);
    });
  }, [sectionFilter, sections, settings.globalShiftStart, settings.globalShiftEnd, settings.globalBreakStart, settings.globalBreakEnd, settings.overtimeSession?.isActive, attendance]);

    // When exportOrdersPDF is set, render the hidden element and generate PDF
    useEffect(() => {
      if (!exportOrdersPDF) return;

      const timer = setTimeout(async () => {
        try {
          const container = document.getElementById('orders-export-container');
          const measurePage = container?.querySelector<HTMLElement>('.orders-export-measure-page');
          const table = measurePage?.querySelector<HTMLTableElement>('.orders-export-table');
          const rows = table?.tBodies.item(0) ? Array.from(table.tBodies[0].rows) : [];
          const header = measurePage?.querySelector<HTMLElement>('.print-header-container');
          const footer = measurePage?.querySelector<HTMLElement>('.print-footer-container');
          const tableHeader = table?.tHead;
          const tableWrapper = table?.parentElement;

          if (!measurePage || !table || !header || !footer || !tableWrapper || !tableHeader) {
            throw new Error('Orders export pagination elements are not available');
          }

          const pageWidth = measurePage.getBoundingClientRect().width;
          const pageHeight = pageWidth * (210 / 297);
          const pageStyle = window.getComputedStyle(measurePage);
          const wrapperStyle = window.getComputedStyle(tableWrapper);
          const cssPixels = (value: string) => Number.parseFloat(value) || 0;
          const reservedHeight =
            cssPixels(pageStyle.paddingTop) +
            cssPixels(pageStyle.paddingBottom) +
            header.getBoundingClientRect().height +
            footer.getBoundingClientRect().height +
            tableHeader.getBoundingClientRect().height +
            cssPixels(wrapperStyle.paddingTop) +
            cssPixels(wrapperStyle.paddingBottom) +
            cssPixels(wrapperStyle.marginTop) +
            cssPixels(wrapperStyle.marginBottom) +
            20;
          const availableHeight = pageHeight - reservedHeight;

          if (!Number.isFinite(availableHeight) || availableHeight <= 0) {
            throw new Error('Orders export has no printable table area');
          }

          const pageRanges: Array<{ start: number; end: number }> = [];
          let start = 0;
          let usedHeight = 0;
          rows.forEach((row, index) => {
            const rowHeight = row.getBoundingClientRect().height;
            if (index > start && usedHeight + rowHeight > availableHeight) {
              pageRanges.push({ start, end: index });
              start = index;
              usedHeight = 0;
            }
            usedHeight += rowHeight;
          });
          if (rows.length > 0) pageRanges.push({ start, end: rows.length });
          if (pageRanges.length === 0) pageRanges.push({ start: 0, end: 0 });

          setOrdersExportPageRanges(pageRanges);
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

          const title = isAr ? `تصدير أوامر التشغيل - ${new Date().toLocaleDateString()}` : `Operation Orders Export - ${new Date().toLocaleDateString()}`;
          await reportingService.exportToPDF('orders-export-container', title, currentUser?.username);
          soundService.playSuccess();
          toast.success(t('common.success'));
        } catch (err) {
          console.error('Export orders PDF failed', err);
          toast.error(t('common.error'));
        } finally {
          setOrdersExportPageRanges(null);
          setExportOrdersPDF(false);
        }
      }, 250);

      return () => clearTimeout(timer);
    }, [exportOrdersPDF, reportingService, currentUser, isAr, t]);

  const titleContent = useMemo(() => {
    if (view === 'distribution') {
      return null;
    }
    if (sectionFilter && !orderFilter) {
      return (
        <div className={`flex items-start gap-3 py-1 px-4 rounded-2xl transition-all duration-500 ${orderViewMode === 'table' ? 'bg-blue-50/30 border border-blue-100/20 shadow-sm' : ''}`}>
          <button 
            onClick={handleGoBackToSections} 
            className={`neu-button p-2 rounded-xl transition-all mt-0.5 ${orderViewMode === 'table' ? 'text-blue-600 bg-white' : 'text-gray-500 hover:text-blue-500'}`} 
            title={t('orders.back')}
          >
            <ArrowRight size={16} className={isAr ? "rotate-180" : ""} />
          </button>
          
          {(view === 'add' || view === 'edit' || view === 'supply-request' || view === 'rep-details' || view === 'section-tasks') && (
            <div className={`flex items-center gap-3 ${isAr ? 'border-l pl-4' : 'border-r pr-4'} border-white/20`}>
              <div className="w-1 h-4 bg-blue-500 rounded-full" />
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-black text-white leading-none uppercase tracking-tight">
                  {view === 'edit' ? t('orders.editOrder') : 
                   view === 'rep-details' ? (isAr ? `تفاصيل الطلبية - ${orderForm.representative || ''}` : `Order Details - ${orderForm.representative || ''}`) :
                   view === 'supply-request' ? (isAr ? 'طلب توريد جديد' : 'New Supply Request') : 
                   t('orders.newOperationOrder')}
                </h1>
                {view === 'section-tasks' && (
                  <>
                    <ChevronRight size={16} className={`text-gray-300 ${isAr ? 'rotate-180' : ''}`} />
                    <h1 className="text-sm font-black text-emerald-600 leading-none uppercase tracking-tight">
                      {isAr ? `مهام قسم: ${getSectionDisplayName(selectedSectionForTasks || '')}` : `Tasks for: ${getSectionDisplayName(selectedSectionForTasks || '')}`}
                    </h1>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="shrink-0">
            <h1 className="text-sm font-black text-blue-600 leading-none mb-1">
              {isAr ? `${t('orders.section')}: ${getSectionDisplayName(sectionFilter)}` : `Section: ${getSectionDisplayName(sectionFilter)}`}
            </h1>
            <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest">
              {t('orders.manageActiveTasks')}
            </p>
          </div>

        </div>
      );
    } else {
      return (
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4 w-full">
          <div className="flex flex-wrap items-center gap-4">
            <div className="fc-page-tabs flex items-center gap-1">
              <button
                onClick={() => { setView('list'); soundService.playActive(); }}
                className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 relative overflow-hidden ${view === 'list' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
              >
                {view === 'list' && (
                  <motion.div
                    layoutId="order-tab-indicator"
                    className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-4 bg-blue-500 rounded-full`}
                  />
                )}
                <ClipboardList size={14} className={view === 'list' ? (isAr ? 'mr-1.5' : 'ml-1.5') : ''} />
                {t('orders.orderListTitle')}
              </button>
              <button
                type="button"
                onClick={() => { setView('calendar'); soundService.playActive(); }}
                className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 relative overflow-hidden ${view === 'calendar' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
                title={isAr ? 'التقويم' : 'Calendar'}
              >
                {view === 'calendar' && (
                  <motion.div
                    layoutId="order-tab-indicator"
                    className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-4 bg-blue-500 rounded-full`}
                  />
                )}
                <CalendarDays size={14} className={view === 'calendar' ? (isAr ? 'mr-1.5' : 'ml-1.5') : ''} />
                {isAr ? 'التقويم' : 'Calendar'}
              </button>
              <SubHeaderAddButton
                onClick={() => {
                  if (view === 'section-tasks') {
                    setView(editingOrderId ? 'edit' : 'add');
                    soundService.playActive();
                  } else {
                    handleAddNewOrder();
                  }
                }}
                className={`fc-filter-add-button neu-button rounded-xl relative overflow-hidden transition-all ${view === 'add' || view === 'edit' || view === 'section-tasks' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
                title={view === 'edit' ? t('orders.editOrder') : t('orders.newOrder')}
                aria-label={view === 'edit' ? t('orders.editOrder') : t('orders.newOrder')}
              >
                {(view === 'add' || view === 'edit' || view === 'section-tasks') && (
                  <motion.div
                    layoutId="order-tab-indicator"
                    className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-4 bg-blue-500 rounded-full`}
                  />
                )}
                <Plus size={14} />
              </SubHeaderAddButton>

              {view === 'section-tasks' && (
                <div className="flex items-center gap-2 px-4 py-1.5 bg-emerald-50/50 rounded-xl border border-emerald-100/50">
                  <ChevronRight size={14} className={`text-emerald-400 ${isAr ? 'rotate-180' : ''}`} />
                  <span className="text-xs font-black text-emerald-600 whitespace-nowrap">
                    {isAr ? `مهام قسم: ${selectedSectionForTasks}` : `Tasks for: ${selectedSectionForTasks}`}
                  </span>
                </div>
              )}

              {view === 'supply-request' && (
                <button
                  className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 relative overflow-hidden bg-white text-blue-600 shadow-md`}
                >
                  <motion.div
                    layoutId="order-tab-indicator"
                    className={`absolute ${isAr ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 w-1 h-4 bg-blue-500 rounded-full`}
                  />
                  <ShoppingCart size={14} className={isAr ? 'mr-1.5' : 'ml-1.5'} />
                  {isAr ? 'طلب توريد جديد' : 'New Supply Request'}
                </button>
              )}
            </div>
          </div>

          {(view === 'add' || view === 'edit' || view === 'supply-request' || view === 'rep-details') && (
            <div className={`flex items-center gap-3 ${isAr ? 'border-r pr-4' : 'border-l pl-4'} border-white/20`}>
              <div className="w-1 h-4 bg-blue-500 rounded-full" />
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-black text-blue-600 leading-none uppercase tracking-tight">
                  {view === 'edit' ? t('orders.editOrder') : 
                   view === 'rep-details' ? (isAr ? `تفاصيل الطلبية - ${orderForm.representative || ''}` : `Order Details - ${orderForm.representative || ''}`) :
                   view === 'supply-request' ? (isAr ? 'طلب توريد جديد' : 'New Supply Request') : 
                   t('orders.newOperationOrder')}
                </h1>
              </div>
            </div>
          )}
        </div>
      );
    }
  }, [view, sectionFilter, orderFilter, handleGoBackToSections, t, isAr, orderForm.representative, selectedSectionForTasks, handleAddNewOrder, editingOrderId, setView]);

  const pageNavigationContent = useMemo(() => {
    if (view !== 'list') return null;

    return (
      <div dir={isAr ? 'ltr' : 'rtl'} className="flex items-center gap-1 text-[10px] font-black text-slate-600">
        <div className="fc-toolbar-action fc-toolbar-page-size" title={isAr ? 'عدد الصفوف لكل صفحة' : 'Rows per page'}>
          <select
            value={ordersLimit}
            onChange={(e) => {
              const nextLimit = Number(e.target.value);
              setOrdersLimit(nextLimit);
              setOrdersPage(1);
            }}
            aria-label={isAr ? 'عدد الصفوف لكل صفحة' : 'Rows per page'}
          >
            {[10, 25, 50, 100].map(size => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>

        <OrderTableColumnControl
          visibility={orderTableColumnVisibility}
          onChange={setOrderTableColumnVisibility}
        />

        <div className="fc-table-pagination flex items-center">
          <button
            type="button"
            onClick={() => setOrdersPage(Math.max(1, ordersPage - 1))}
            disabled={ordersPage <= 1}
            className="fc-toolbar-action transition-all"
            title={isAr ? 'الصفحة السابقة' : 'Previous page'}
            aria-label={isAr ? 'الصفحة السابقة' : 'Previous page'}
          >
            <ChevronLeft size={14} className={isAr ? 'rotate-180' : ''} />
          </button>

          <span dir={isAr ? 'rtl' : 'ltr'} className="text-[10px] font-black text-slate-700 whitespace-nowrap">
            {isAr ? `${ordersPage} من ${ordersPages}` : `${ordersPage} of ${ordersPages}`}
          </span>

          <button
            type="button"
            onClick={() => setOrdersPage(Math.min(ordersPages || 1, ordersPage + 1))}
            disabled={ordersPage >= (ordersPages || 1)}
            className="fc-toolbar-action transition-all"
            title={isAr ? 'الصفحة التالية' : 'Next page'}
            aria-label={isAr ? 'الصفحة التالية' : 'Next page'}
          >
            <ChevronRight size={14} className={isAr ? 'rotate-180' : ''} />
          </button>
        </div>
      </div>
    );
  }, [view, ordersPage, ordersPages, isAr, ordersLimit, orderTableColumnVisibility, setOrderTableColumnVisibility]);

  React.useEffect(() => {
    if (pageNavigationContent) {
      setRightPageTitleContent(pageNavigationContent);
      return () => setRightPageTitleContent(null);
    }
    setRightPageTitleContent(null);
  }, [pageNavigationContent, setRightPageTitleContent]);

  const filtersContent = useMemo(() => {
    if (view === 'calendar') {
      return (
        <div className="flex items-center gap-3 w-full">
          <div className="ml-auto flex items-center gap-2">
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setCalendarShape('month')}
                aria-pressed={calendarShape === 'month'}
                className={`fc-calendar-filter-control ${calendarShape === 'month' ? 'fc-calendar-filter-control-active' : ''}`}
              >
                {isAr ? 'شهر' : 'Month'}
              </button>
              <button
                type="button"
                onClick={() => setCalendarShape('agenda')}
                aria-pressed={calendarShape === 'agenda'}
                className={`fc-calendar-filter-control ${calendarShape === 'agenda' ? 'fc-calendar-filter-control-active' : ''}`}
              >
                {isAr ? 'قائمة' : 'Agenda'}
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => handleCalendarDateModeChange('registration')}
                aria-pressed={calendarDateMode === 'registration'}
                className={`fc-calendar-filter-control ${calendarDateMode === 'registration' ? 'fc-calendar-filter-control-active' : ''}`}
              >
                {isAr ? 'تاريخ الأمر' : 'Order date'}
              </button>
              <button
                type="button"
                onClick={() => handleCalendarDateModeChange('scheduled_delivery')}
                aria-pressed={calendarDateMode === 'scheduled_delivery'}
                className={`fc-calendar-filter-control ${calendarDateMode === 'scheduled_delivery' ? 'fc-calendar-filter-control-active' : ''}`}
              >
                {isAr ? 'تاريخ التسليم المسجل' : 'Scheduled delivery'}
              </button>
              <button
                type="button"
                onClick={() => handleCalendarDateModeChange('actual_delivery')}
                aria-pressed={calendarDateMode === 'actual_delivery'}
                className={`fc-calendar-filter-control ${calendarDateMode === 'actual_delivery' ? 'fc-calendar-filter-control-active' : ''}`}
              >
                {isAr ? 'تاريخ التسليم الفعلي' : 'Actual delivery'}
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setCalendarCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                className="fc-calendar-filter-control"
              >
                {isAr ? 'السابق' : 'Prev'}
              </button>
              <div className="fc-calendar-filter-period">
                {new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), 1).toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { month: 'long', year: 'numeric' })}
              </div>
              <button
                type="button"
                onClick={() => setCalendarCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                className="fc-calendar-filter-control"
              >
                {isAr ? 'التالي' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      );
    }
    if (view === 'list' || view === 'distribution' || (sectionFilter && !orderFilter)) {
      return (
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 md:gap-3 flex-1 justify-start md:justify-end h-full w-full min-w-0 overflow-x-auto overflow-y-hidden">
          <OrderFilters 
            viewMode={orderViewMode} 
            setViewMode={setOrderViewMode} 
            onRefresh={handleRefresh}
            isRefreshing={isRefreshing}
            dateMode={localDateMode}
            setDateMode={setLocalDateMode}
            hideCalendarDateModeFilter={view === 'list'}
          />

          {sectionFilter && (
            <div className="flex items-center gap-1.5 md:gap-2 filter-item-height shrink-0">
              <div className="flex items-center gap-1 filter-font-custom">
                <div className="w-1 h-1 md:w-1.5 md:h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]" />
                <span className="text-[9px] md:text-xs font-black text-gray-700 tabular-nums">{presentInThisSection}</span>
              </div>
              <button
                type="button"
                data-orders-section-workers-trigger="true"
                onClick={() => setShowWorkersModal(open => !open)}
                className="neu-button rounded-xl text-emerald-600 hover:scale-110 active:scale-95 transition-all w-7 h-7 md:w-8 md:h-8 flex items-center justify-center filter-icon-custom"
                title={t('orders.manageStaff')}
                aria-expanded={showWorkersModal}
                aria-label={t('orders.manageStaff')}
              >
                <Users size={14} />
              </button>
            </div>
          )}

        </div>
      );
    } else if (view === 'add' || view === 'edit') {
      return (
        <div className="flex items-center gap-3 flex-1 justify-end h-full">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportOperationOrderTemplate}
              className="p-1 text-emerald-600 bg-transparent border-0 shadow-none hover:text-emerald-700 hover:scale-110 transition-all"
              title={isAr ? 'تصدير قالب Excel' : 'Export Excel template'}
              aria-label={isAr ? 'تصدير قالب Excel' : 'Export Excel template'}
            >
              <Download size={16} />
            </button>
            <button
              type="button"
              onClick={() => orderTemplateInputRef.current?.click()}
              className="p-1 text-blue-600 bg-transparent border-0 shadow-none hover:text-blue-700 hover:scale-110 transition-all"
              title={isAr ? 'استيراد قالب Excel' : 'Import Excel template'}
              aria-label={isAr ? 'استيراد قالب Excel' : 'Import Excel template'}
            >
              <Upload size={16} />
            </button>
            <input
              ref={orderTemplateInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={importOperationOrderTemplate}
              className="hidden"
            />
          </div>
        </div>
      );
    }
    return null;
  }, [sectionFilter, searchTerm, isAr, showWorkersModal, presentInThisSection, statusFilter, filterCounts, orderViewMode, setOrderViewMode, handleRefresh, isRefreshing, view, isSearchExpanded, dateRange, formViewMode, showSectionDateFilter, calendarShape, calendarDateMode, calendarCursor, setCalendarShape, setCalendarDateMode, setCalendarCursor, setView, handleCalendarDateModeChange, localDateMode, setLocalDateMode, orderTableColumnVisibility]);

  const subHeaderActions = useMemo(() => ({
    onExportExcel: handleExportExcel,
    onExportPDF: handleExportPDF,
    sortFilter: view === 'list' ? {
      options: [
        { value: 'registration', label: statusFilter === 'completed' ? (isAr ? 'تاريخ الإكمال' : 'Completion date') : (isAr ? 'تاريخ التسجيل' : 'Registration date') },
        { value: 'deadline', label: isAr ? 'موعد التسليم' : 'Delivery date' },
        { value: 'orderNumber', label: isAr ? 'رقم التشغيل' : 'Order number' }
      ],
      value: sortBy === 'registration' || sortBy === 'deadline' || sortBy === 'orderNumber' ? sortBy : 'registration',
      order: sortOrder,
      onValueChange: (value: string) => {
        if (value === 'registration' || value === 'deadline' || value === 'orderNumber') setSortBy(value);
      },
      onOrderChange: setSortOrder
    } : undefined
  }), [handleExportExcel, handleExportPDF, view, isAr, statusFilter, sortBy, sortOrder, setSortBy, setSortOrder]);

  useEffect(() => {
    if (view === 'list' && sortBy !== 'registration' && sortBy !== 'deadline' && sortBy !== 'orderNumber') setSortBy('registration');
  }, [view, sortBy, setSortBy]);

  const lastSentTitle = useRef<ReactNode | null>(null);
  const lastSentSubHeader = useRef<ReactNode | null>(null);
  const lastSentActions = useRef<any>(null);

  useEffect(() => () => {
    setPageTitleContent(null);
    setRightPageTitleContent(null);
    setSubHeaderContent(null);
    setSubHeaderActions(undefined);
    lastSentTitle.current = null;
    lastSentSubHeader.current = null;
    lastSentActions.current = null;
    if (view === 'calendar') setDateRange({ from: '', to: '' });
  }, [view, setDateRange, setPageTitleContent, setRightPageTitleContent, setSubHeaderContent, setSubHeaderActions]);

  useEffect(() => {
    if (lastSentTitle.current !== titleContent) {
      setPageTitleContent(titleContent);
      lastSentTitle.current = titleContent;
    }
  }, [titleContent, setPageTitleContent]);

  useEffect(() => {
    if (lastSentSubHeader.current !== filtersContent) {
      setSubHeaderContent(filtersContent);
      lastSentSubHeader.current = filtersContent;
    }
  }, [filtersContent, setSubHeaderContent]);

  useEffect(() => {
    if (lastSentActions.current !== subHeaderActions) {
      setSubHeaderActions(subHeaderActions);
      lastSentActions.current = subHeaderActions;
    }
  }, [subHeaderActions, setSubHeaderActions]);


  const handleActionPurchase = useCallback((order: OperationOrder) => {
    setShowCreateSupplyModal(order);
    soundService.playActive();
  }, []);

  const handleConfirmCreateSupplyRequest = useCallback(async (request: PurchaseRequest) => {
    if (!showCreateSupplyModal) return;

    // Set department and representative
    const finalRequest: PurchaseRequest = {
      ...request,
      department: currentUser?.jobTitle || (sections && sections[0] ? sections[0].name : '') || '',
      representative: showCreateSupplyModal.representative || request.representative || currentUser?.username || '',
      createdAt: Date.now(),
      isNew: true,
      orderType: showCreateSupplyModal.orderType || 'order'
    };

    // Generate numeric ID if needed (following existing logic)
    const baseId = 310101000;
    const numericIds = purchaseRequests
      .map(pr => {
        const id = parseInt(pr.id);
        return id >= baseId ? id : 0;
      })
      .filter(id => id > 0);
    
    const nextId = numericIds.length > 0 ? Math.max(...numericIds) + 1 : baseId;
    finalRequest.id = nextId.toString();

    await savePurchaseRequest(finalRequest);
    emitDataUpdated('purchaseRequests');

    // Update Order Status to in_progress if it was pending
    let updatedOrder = { 
      ...showCreateSupplyModal, 
      status: showCreateSupplyModal.status === 'pending' ? 'in_progress' as const : showCreateSupplyModal.status,
      supplyRequestNumber: finalRequest.id,
      purchaseRequestNumber: '', // Will be updated if PO is created
      isNew: true 
    };
    await saveOperationOrder(updatedOrder);
    emitDataUpdated('operationOrders');

    // Update Quotation with Supply Request Number
    if (updatedOrder.quotationId) {
      const quotation = quotations.find(q => q.quotationNumber === updatedOrder.quotationId);
      if (quotation) {
        const updatedQuotation = {
          ...quotation,
          supplyRequestNumber: finalRequest.id
        };
        await saveQuotation(updatedQuotation);
        emitDataUpdated('quotations');
      }
    }

    if (showCreateSupplyModal.status === 'pending') {
      addNotification({
        title: { ar: 'تحديث حالة الطلب', en: 'Order Status Updated' },
        message: { 
          ar: `تم تحديث حالة أمر التشغيل #${updatedOrder.quotationId || updatedOrder.id} إلى "قيد التنفيذ" تلقائياً`, 
          en: `Order #${updatedOrder.quotationId || updatedOrder.id} status updated to "In Progress" automatically` 
        },
        type: 'info',
        link: 'orders'
      });
    }

    // Auto-create Purchase Order (Only for missing items/quantities)
    const poItems: PurchaseOrderItem[] = [];
    for (const item of finalRequest.items) {
      const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
      const missingQuantity = Math.max(0, item.quantity - (product?.stock || 0));

      if (missingQuantity > 0) {
        poItems.push({
          id: generateId(),
          requestItemId: item.id,
          itemName: item.itemName,
          quantity: missingQuantity,
          specs: item.specs || '',
          status: 'not_available',
          availableQty: 0,
          isIssued: false
        });
      }
    }

    if (poItems.length > 0) {
      const poBaseId = 410101000;
      const poNumericIds = purchaseOrders
        .map(po => parseInt(po.id))
        .filter(id => !isNaN(id) && id >= poBaseId);
      const poNextId = poNumericIds.length > 0 ? Math.max(...poNumericIds) + 1 : poBaseId;
      const poId = poNextId.toString();

      const purchaseOrder: PurchaseOrder = {
        id: poId,
        requestId: finalRequest.id,
        orderId: showCreateSupplyModal.id,
        orderNumber: showCreateSupplyModal.orderNumber,
        clientName: showCreateSupplyModal.clientName,
        representative: finalRequest.representative,
        date: finalRequest.date,
        items: poItems,
        status: 'pending',
        isNew: true,
      };
      await savePurchaseOrder(purchaseOrder);

      // Update Order with Purchase Request Number
      const orderToUpdate = { ...updatedOrder, purchaseRequestNumber: poId };
      await saveOperationOrder(orderToUpdate);
      updatedOrder = orderToUpdate;
    }

    await refreshPurchaseRequests();
    await refreshPurchaseOrders();
    
    addNotification({
      title: { ar: 'تم الإرسال', en: 'Sent' },
      message: { 
        ar: `تم إنشاء طلب توريد #${finalRequest.id} وطلب شراء للأصناف الناقصة`, 
        en: `Supply request #${finalRequest.id} and PO for missing items created` 
      },
      type: 'success'
    });
    
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
    setShowCreateSupplyModal(null);
    setView('list');
  }, [showCreateSupplyModal, currentUser, sections, purchaseRequests, refreshOperationOrders, products, refreshPurchaseRequests, refreshPurchaseOrders, addNotification, settings.notificationSound, settings.customNotificationSound, setView]);

  const handleViewPurchaseDetails = useCallback((order: OperationOrder) => {
    const relatedRequest = purchaseRequests.find(pr => pr.orderId === order.id || pr.quotationId === order.quotationId);
    if (relatedRequest) {
      setSelectedPurchaseRequest(relatedRequest);
      setView('view-supply-request');
    } else {
      toast.info(t('orders.noSupplyRequests'));
    }
    soundService.playActive();
  }, [purchaseRequests, setView, soundService, t]);

  const handleDelayRequest = useCallback((order: OperationOrder) => {
    setShowDelayRequestModal(order);
    setDelayReason(order.delayRequest?.reason || '');
    setDelayDuration(order.delayRequest?.duration || '');
  }, []);

  const openReceiveModalForItem = useCallback((request: PurchaseRequest, itemId: string) => {
    const item = request.items.find(i => i.id === itemId);
    if (!item) return;

    const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
    const receivedQuantity = Math.min(item.quantity, Math.max(0, Number(item.availableQty ?? (item.isReceived ? item.quantity : 0)) || 0));
    const purchaseOrder = purchaseOrders.find(order =>
      order.requestId === request.id && order.items.some(orderItem => orderItem.requestItemId === item.id || orderItem.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase())
    );
    const purchaseOrderItem = purchaseOrder?.items.find(orderItem =>
      orderItem.requestItemId ? orderItem.requestItemId === item.id : orderItem.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase()
    );
    const purchaseOrderRemaining = purchaseOrderItem
      ? Math.max(0, purchaseOrderItem.quantity - (Number(purchaseOrderItem.availableQty) || 0))
      : Number.POSITIVE_INFINITY;
    const receiveQuantity = Math.min(Math.max(0, item.quantity - receivedQuantity), purchaseOrderRemaining);
    if (receiveQuantity <= 0) {
      toast.info(isAr ? 'تم استلام الكمية المطلوبة بالفعل' : 'The requested quantity has already been received');
      return;
    }
    setReceiveData({
      requestId: request.id,
      orderId: purchaseOrder?.id || '',
      itemId: item.id,
      itemName: item.itemName,
      quantity: receiveQuantity,
      unit: item.unit || product?.unit || '',
      unitPrice: product?.cost || item.unitPrice || 0,
      tax: product?.tax || item.tax || settings.defaultTax,
      invoiceNumber: item.invoiceNumber || '',
      supplierName: product?.supplierName || ''
    });
    setShowReceiveModal(true);
  }, [products, purchaseOrders, settings.defaultTax]);

  const handleSupplyRequestIssueItem = useCallback(async (requestId: string, itemId: string) => {
    const request = purchaseRequests.find(r => r.id === requestId);
    if (!request) return;

    const item = request.items.find(i => i.id === itemId);
    if (!item || item.isIssued || (item.isReceived && !item.receivedAt && item.issuedAt)) return;

    const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
    if (!product) {
      toast.error(isAr ? 'المنتج غير موجود في المخزن' : 'Product not found in inventory');
      return;
    }

    const requestedQuantity = Math.max(0, Number(item.quantity) || 0);
    const issuedQuantity = Math.min(requestedQuantity, Math.max(0, Number(item.issuedQuantity) || 0));
    const quantityToIssue = Math.min(
      Math.max(0, requestedQuantity - issuedQuantity),
      Math.max(0, product.stock)
    );
    if (quantityToIssue <= 0) {
      toast.error(isAr ? 'الكمية المتوفرة في المخزن غير كافية' : 'Insufficient stock in inventory');
      return;
    }

    // perform immediate issue (no confirm)
    try {
      const updatedProduct = { ...product, stock: product.stock - quantityToIssue };
      await dbService.saveProduct(updatedProduct, {
        source: 'order',
        reference: request.id,
        notes: isAr ? 'صرف خامات لأمر التشغيل' : 'Materials issued to operation order'
      });
      await refreshProducts();
      emitDataUpdated('products');

      const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
      const updatedRequest: PurchaseRequest = {
        ...request,
        items: request.items.map((i): PurchaseRequestItem => {
          if (i.id !== itemId) return i;
          const nextIssuedQuantity = Math.min(i.quantity, issuedQuantity + quantityToIssue);
          return {
            ...i,
            issuedQuantity: nextIssuedQuantity,
            isIssued: nextIssuedQuantity >= i.quantity,
            issuedAt: now,
            status: (nextIssuedQuantity >= i.quantity ? 'available' : 'partial') as PurchaseRequestItem['status']
          };
        })
      };

      updatedRequest.status = updatedRequest.items.every(requestItem =>
        requestItem.isIssued || (requestItem.issuedQuantity || 0) >= requestItem.quantity ||
        (requestItem.isReceived && !requestItem.receivedAt && requestItem.issuedAt)
      )
        ? 'received'
        : 'pending';

      await savePurchaseRequest(updatedRequest);
      await refreshPurchaseRequests();

      setSelectedPurchaseRequest(updatedRequest);
      toast.success(isAr ? 'تم صرف الصنف للانتاج بنجاح' : 'Item issued to production successfully');
    } catch (err) {
      console.error(err);
      toast.error(isAr ? 'فشل أثناء صرف الصنف' : 'Failed to issue item');
    }
  }, [purchaseRequests, products, refreshProducts, refreshPurchaseRequests, savePurchaseRequest, emitDataUpdated, isAr]);

  const handleDeleteSupplyRequestItem = useCallback(async (requestId: string, itemId: string) => {
    const request = purchaseRequests.find(candidate => candidate.id === requestId);
    const item = request?.items.find(candidate => candidate.id === itemId);
    if (!request || !item) {
      toast.error(isAr ? 'تعذر العثور على الصنف في طلب الصرف' : 'Could not find this item in the supply request');
      return;
    }

    const linkedPurchaseOrders = purchaseOrders.filter(order => order.requestId === request.id);
    if (isPurchaseRequestItemProcessed(item, linkedPurchaseOrders)) {
      toast.error(isAr
        ? 'لا يمكن حذف الصنف بعد شرائه أو استلامه أو صرفه'
        : 'This item cannot be deleted after purchasing, receipt, or issue');
      return;
    }

    const confirmed = await confirm({
      title: isAr ? 'تأكيد حذف الصنف' : 'Confirm item deletion',
      message: isAr
        ? `سيتم حذف "${item.itemName}" من طلب الصرف وأوامر الشراء المرتبطة به. لا يمكن الحذف بعد الشراء أو الاستلام أو الصرف.`
        : `"${item.itemName}" will be removed from this supply request and its linked purchase orders. Items already purchased, received, or issued cannot be deleted.`,
      type: 'danger',
      confirmText: isAr ? 'متابعة' : 'Continue',
      cancelText: isAr ? 'إلغاء' : 'Cancel',
    });
    if (!confirmed) return;

    const password = await prompt({
      title: isAr ? 'تأكيد كلمة المرور' : 'Password required',
      message: isAr ? 'أدخل كلمة مرور الإعدادات لتأكيد حذف الصنف.' : 'Enter the settings password to confirm item deletion.',
      placeholder: isAr ? 'كلمة المرور' : 'Password',
      inputType: 'password',
      required: true,
      type: 'danger',
    });
    if (password === null) return;
    if (password !== settings.settingsPassword) {
      toast.error(isAr ? 'كلمة المرور غير صحيحة' : 'Incorrect password');
      return;
    }

    const saved = await savePurchaseRequest({
      ...request,
      items: request.items.filter(candidate => candidate.id !== itemId),
    });
    if (!saved) {
      toast.error(isAr ? 'تعذر حذف الصنف من طلب الصرف' : 'Could not delete the item from the supply request');
      return;
    }

    toast.success(isAr
      ? 'تم حذف الصنف من طلب الصرف وأوامر الشراء المرتبطة'
      : 'Item removed from the supply request and linked purchase orders');
  }, [purchaseRequests, purchaseOrders, isAr, settings.settingsPassword, confirm, prompt, savePurchaseRequest]);

  const handleReceiveItems = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveData.itemName || receiveData.quantity <= 0 || !receiveData.requestId || !receiveData.itemId) return;

    const request = purchaseRequests.find(r => r.id === receiveData.requestId);
    if (!request) return;

    const item = request.items.find(i => i.id === receiveData.itemId);
    if (!item) return;

    const alreadyReceived = Math.min(item.quantity, Math.max(0, Number(item.availableQty ?? (item.isReceived ? item.quantity : 0)) || 0));
    const remainingQuantity = Math.max(0, item.quantity - alreadyReceived);
    const linkedPurchaseOrder = purchaseOrders.find(order => order.id === receiveData.orderId) || purchaseOrders.find(order =>
      order.requestId === request.id && order.items.some(orderItem => orderItem.requestItemId === item.id || orderItem.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase())
    );
    const linkedPurchaseOrderItem = linkedPurchaseOrder?.items.find(orderItem =>
      orderItem.requestItemId ? orderItem.requestItemId === item.id : orderItem.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase()
    );
    const purchaseOrderRemaining = linkedPurchaseOrderItem
      ? Math.max(0, linkedPurchaseOrderItem.quantity - (Number(linkedPurchaseOrderItem.availableQty) || 0))
      : Number.POSITIVE_INFINITY;
    const maximumReceipt = Math.min(remainingQuantity, purchaseOrderRemaining);
    if (receiveData.quantity > maximumReceipt) {
      toast.error(isAr ? `الكمية المتبقية للاستلام ${maximumReceipt}` : `Only ${maximumReceipt} remains to be received`);
      return;
    }

    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    const product = products.find(p => p.name.toLowerCase() === receiveData.itemName.toLowerCase());

    if (product) {
      const updatedProduct = {
        ...product,
        stock: product.stock + receiveData.quantity,
        cost: receiveData.unitPrice || product.cost,
        isNew: true
      };
      await dbService.saveProduct(updatedProduct, {
        source: 'purchase',
        reference: linkedPurchaseOrder?.orderNumber || linkedPurchaseOrder?.id || request.id,
        unitCost: receiveData.unitPrice || product.cost,
        supplierName: receiveData.supplierName,
        notes: isAr ? 'استلام مشتريات' : 'Purchase receipt'
      });
      emitDataUpdated('products');
    } else {
      const newProduct = {
        id: generateId(),
        name: receiveData.itemName,
        price: (receiveData.unitPrice || 0) * 1.5,
        cost: receiveData.unitPrice || 0,
        tax: receiveData.tax || settings.defaultTax,
        stock: receiveData.quantity,
        unit: receiveData.unit || (isAr ? 'حبة' : 'Unit'),
        category: isAr ? 'خامات' : 'Raw Materials',
        image: 'https://picsum.photos/200/200',
        supplierName: receiveData.supplierName || '',
        isNew: true
      };
      await dbService.saveProduct(newProduct, {
        source: 'purchase',
        reference: linkedPurchaseOrder?.orderNumber || linkedPurchaseOrder?.id || request.id,
        unitCost: receiveData.unitPrice,
        supplierName: receiveData.supplierName,
        notes: isAr ? 'استلام مشتريات لصنف جديد' : 'Purchase receipt of a new item'
      });
      emitDataUpdated('products');
    }

    await refreshProducts();

    if (receiveData.supplierName) {
      const existingSupplier = clients.find(c => c.name.toLowerCase() === receiveData.supplierName.toLowerCase() && c.type === 'supplier');
      if (!existingSupplier) {
        await dbService.saveClient({
          id: generateId(),
          name: receiveData.supplierName,
          type: 'supplier',
          email: '',
          phone: '',
          address: '',
          isNew: true
        });
        emitDataUpdated('clients');
      }
    }

    const updatedItems: PurchaseRequestItem[] = request.items.map(i => {
      if (i.id !== receiveData.itemId) return i;
      const unitPrice = receiveData.unitPrice || i.unitPrice || 0;
      const taxAmount = receiveData.tax || i.tax || 0;
      const totalCost = (unitPrice * i.quantity) + taxAmount;
      const receivedQuantity = Math.min(i.quantity, alreadyReceived + receiveData.quantity);
      return {
        ...i,
        isReceived: receivedQuantity >= i.quantity,
        availableQty: receivedQuantity,
        status: (receivedQuantity >= i.quantity ? 'available' : 'partial') as PurchaseRequestItem['status'],
        receivedAt: now,
        unitPrice,
        tax: taxAmount,
        totalCost,
        invoiceNumber: receiveData.invoiceNumber || i.invoiceNumber
      };
    });

    const updatedRequest: PurchaseRequest = {
      ...request,
      items: updatedItems,
      status: updatedItems.every(i => i.isReceived) ? 'received' : 'pending'
    };

    await savePurchaseRequest(updatedRequest);
    await refreshPurchaseRequests();
    emitDataUpdated('purchaseRequests');

    if (linkedPurchaseOrder) {
      const updatedPurchaseOrderItems = linkedPurchaseOrder.items.map(orderItem => {
        if (orderItem.requestItemId ? orderItem.requestItemId !== item.id : orderItem.itemName.trim().toLowerCase() !== item.itemName.trim().toLowerCase()) return orderItem;
        const availableQty = Math.min(orderItem.quantity, Math.max(0, Number(orderItem.availableQty) || 0) + receiveData.quantity);
        return {
          ...orderItem,
          availableQty,
          status: (availableQty >= orderItem.quantity ? 'available' : 'partial') as PurchaseOrderItem['status'],
          isIssued: availableQty >= orderItem.quantity,
          invoiceNumber: receiveData.invoiceNumber || orderItem.invoiceNumber,
          issuedAt: availableQty >= orderItem.quantity ? now : orderItem.issuedAt
        };
      });
      const updatedPurchaseOrder: PurchaseOrder = {
        ...linkedPurchaseOrder,
        items: updatedPurchaseOrderItems,
        status: updatedPurchaseOrderItems.every(orderItem => orderItem.status === 'available') ? 'completed' : 'pending'
      };
      await savePurchaseOrder(updatedPurchaseOrder);
      await refreshPurchaseOrders();
      emitDataUpdated('purchaseOrders');
    }

    setShowReceiveModal(false);
    setReceiveData({
      requestId: '',
      orderId: '',
      itemId: '',
      itemName: '',
      quantity: 0,
      unit: '',
      unitPrice: 0,
      tax: settings.defaultTax,
      invoiceNumber: '',
      supplierName: ''
    });
    soundService.playActive();
  }, [receiveData, purchaseRequests, products, isAr, settings.defaultTax, clients, purchaseOrders, refreshProducts, refreshPurchaseRequests, refreshPurchaseOrders, savePurchaseRequest, savePurchaseOrder, emitDataUpdated]);

  const submitDelayRequest = async () => {
    if (!showDelayRequestModal || !delayReason || !delayDuration) {
      toast.error(t('orders.enterReasonAndDuration'));
      return;
    }

    setIsSubmittingDelay(true);
    try {
      await sendDelayRequest(showDelayRequestModal.id, delayReason, delayDuration);
      setShowDelayRequestModal(null);
      setDelayReason('');
      setDelayDuration('');
    } catch (error) {
      console.error('Error sending delay request:', error);
      toast.error(t('orders.errorSendingRequest'));
    } finally {
      setIsSubmittingDelay(false);
    }
  };

  const handleToggleReceivedInOrder = useCallback(async (requestId: string, itemId: string) => {
    const request = purchaseRequests.find(r => r.id === requestId);
    if (!request) return;

    const itemToToggle = request.items.find(i => i.id === itemId);
    if (!itemToToggle || itemToToggle.isIssued || (itemToToggle.isReceived && !itemToToggle.receivedAt && itemToToggle.issuedAt)) return;

    const confirmed = await confirm({
      title: t('orders.confirmIssue'),
      message: t('orders.confirmIssueMessage'),
      type: 'warning'
    });

    if (!confirmed) return;

    // Manual Deduction from Inventory
    const product = products.find(p => p && p.name && p.name.toLowerCase() === itemToToggle.itemName.toLowerCase());
    if (!product) {
      toast.error(t('orders.productNotFoundInInventory'));
      return;
    }
    
    const requestedQuantity = Math.max(0, Number(itemToToggle.quantity) || 0);
    const issuedQuantity = Math.min(requestedQuantity, Math.max(0, Number(itemToToggle.issuedQuantity) || 0));
    const quantityToIssue = Math.min(Math.max(0, requestedQuantity - issuedQuantity), Math.max(0, product.stock));
    if (quantityToIssue <= 0) {
      toast.error(t('orders.insufficientStockMessage'));
      return;
    }

    const updatedProduct = { ...product, stock: product.stock - quantityToIssue };
    await dbService.saveProduct(updatedProduct, {
      source: 'order',
      reference: request.id,
      notes: isAr ? 'صرف خامات لأمر التشغيل' : 'Materials issued to operation order'
    });
    await refreshProducts();

    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');

    const updatedItems = request.items.map(item => {
      const isTarget = item.id === itemId;
      const currentProduct = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
      const currentStock = currentProduct ? (currentProduct.id === product.id ? updatedProduct.stock : currentProduct.stock) : 0;
      
      let newStatus: PurchaseRequestItem['status'] = 'not_available';
      if (currentProduct) {
        if (currentStock >= item.quantity) newStatus = 'available';
        else if (currentStock > 0) newStatus = 'partial';
      }

      if (isTarget) {
        const nextIssuedQuantity = Math.min(item.quantity, issuedQuantity + quantityToIssue);
        return { 
          ...item, 
          issuedQuantity: nextIssuedQuantity,
          isIssued: nextIssuedQuantity >= item.quantity,
          issuedAt: now,
          status: (nextIssuedQuantity >= item.quantity ? 'available' : 'partial') as PurchaseRequestItem['status']
        };
      }
      return { ...item, status: newStatus };
    });

    const allReceived = updatedItems.every(i => i.isIssued || (Number(i.issuedQuantity) || 0) >= i.quantity || (i.isReceived && !i.receivedAt && i.issuedAt));
    const updatedRequest: PurchaseRequest = {
      ...request,
      items: updatedItems,
      status: allReceived ? 'received' : 'pending'
    };

    await savePurchaseRequest(updatedRequest);
    soundService.playActive();
  }, [purchaseRequests, isAr, products, refreshProducts, savePurchaseRequest, confirm, t]);

  const handleViewRequestDetails = useCallback((request: PurchaseRequest) => {
    setSelectedPurchaseRequest(request);
    setView('view-supply-request');
    soundService.playActive();
  }, [setView]);

  const handleSectionItemStatusChange = useCallback(async (orderId: string, itemId: string | string[], newStatus: SectionItemStatus, reason?: string): Promise<boolean> => {
    if (!sectionFilter) return false;

    try {
      const order = operationOrders.find(o => o.id === orderId);
      if (!order) return false;
      const itemIds = new Set(Array.isArray(itemId) ? itemId : [itemId]);
      if (newStatus === 'running') {
        const hasEligibleRunningTechnician = order.items.some(item =>
          Object.entries(item.technicianWorkPerSection?.[sectionFilter] || {}).some(([technicianId, entry]) =>
            Boolean(entry.lastStartTimestamp) && isSectionRuntimeAllowed(technicianId)
          )
        );
        if (!isSectionRuntimeAllowed() || !hasEligibleRunningTechnician) {
          toast.error(isAr
            ? 'يجب وجود فني حاضر ومشغّل ضمن وقت الدوام أو الإضافي لتشغيل القسم'
            : 'An attending, running technician and an active shift or overtime session are required');
          return false;
        }
      }

      const now = Date.now();
      let updatedOrder = { ...order };
      updatedOrder.items = updatedOrder.items.map(item => {
        if (itemIds.has(item.id)) {
          const currentStatus = item.statusPerSection?.[sectionFilter] || 'pending';
          const lastStart = item.lastStartTimestampPerSection?.[sectionFilter] || 0;
          let accumulatedMinutes = item.workMinutesPerSection?.[sectionFilter] || 0;

          if (currentStatus === 'running' && lastStart > 0) {
            const elapsedMinutes = (now - lastStart) / (1000 * 60);
            accumulatedMinutes += elapsedMinutes;
          }

          const isPausing = newStatus === 'paused';
          const isResuming = newStatus === 'running';
          const isFinishing = newStatus === 'completed';

          const currentTechnicianWork = item.technicianWorkPerSection?.[sectionFilter] || {};
          const updatedTechnicianWork = { ...currentTechnicianWork };
          if (isPausing || isFinishing) {
            Object.entries(updatedTechnicianWork).forEach(([technicianId, entry]) => {
              if (!entry.lastStartTimestamp) return;
              updatedTechnicianWork[technicianId] = {
                ...closeTechnicianWorkSession(entry, now)
              };
            });
          }

          let newPauseLog = { ...item.pauseLogPerSection };
          if (isPausing) {
            const currentLog = newPauseLog[sectionFilter] || [];
            newPauseLog[sectionFilter] = [...currentLog, { timestamp: now, reason: reason || '' }];
          }

          let actualStart = { ...item.actualStartTimestampPerSection };
          if (isResuming && !actualStart[sectionFilter]) {
            actualStart[sectionFilter] = now;
          }

          let actualEnd = { ...item.actualEndTimestampPerSection };
          if (isFinishing) {
            actualEnd[sectionFilter] = now;
          }

          const isOvertimeActive = settings.overtimeSession.isActive;
          const today = new Date().toISOString().split('T')[0];
          const hasOvertimeAttendance = employees.some(emp => {
            const record = attendance.find(a => a.employeeId === emp.id && a.date === today);
            return record && record.assignedSectionId === sectionFilter && !!record.overtimeStartTime;
          });

          const isOvertime = isResuming && (isOvertimeActive || hasOvertimeAttendance);

          // If pausing or completing, also pause all machines in this section
          let updatedMachineAssignments = { ...item.machineAssignmentsPerSection };
          if (isPausing || isFinishing) {
            const currentAssignments = updatedMachineAssignments[sectionFilter] || {};
            const newAssignments = { ...currentAssignments };
            Object.keys(newAssignments).forEach(mId => {
              if (newAssignments[mId].status === 'running') {
                let machineMinutes = newAssignments[mId].workMinutes || 0;
                if (newAssignments[mId].lastStartTimestamp) {
                  machineMinutes += (now - newAssignments[mId].lastStartTimestamp) / (1000 * 60);
                }
                newAssignments[mId] = {
                  ...newAssignments[mId],
                  status: 'paused',
                  lastStartTimestamp: 0,
                  workMinutes: machineMinutes
                };
              }
            });
            updatedMachineAssignments[sectionFilter] = newAssignments;
          }

          return {
            ...item,
            statusPerSection: { ...item.statusPerSection, [sectionFilter]: newStatus },
            statusUpdatedAtPerSection: { ...item.statusUpdatedAtPerSection, [sectionFilter]: now },
            workMinutesPerSection: { ...item.workMinutesPerSection, [sectionFilter]: accumulatedMinutes },
            lastStartTimestampPerSection: { ...item.lastStartTimestampPerSection, [sectionFilter]: isResuming ? now : 0 },
            lastPauseTimestampPerSection: { ...item.lastPauseTimestampPerSection, [sectionFilter]: isPausing ? now : 0 },
            actualStartTimestampPerSection: actualStart,
            actualEndTimestampPerSection: actualEnd,
            isOvertimePerSection: { ...item.isOvertimePerSection, [sectionFilter]: isOvertime || item.isOvertimePerSection?.[sectionFilter] || false },
            technicianWorkPerSection: { ...item.technicianWorkPerSection, [sectionFilter]: updatedTechnicianWork },
            notifiedPausedTooLongPerSection: { ...item.notifiedPausedTooLongPerSection, [sectionFilter]: isResuming ? false : (item.notifiedPausedTooLongPerSection?.[sectionFilter] || false) },
            pauseLogPerSection: newPauseLog,
            machineAssignmentsPerSection: updatedMachineAssignments
          };
        }
        return item;
      });

      if (newStatus === 'running') {
        if (updatedOrder.status === 'pending' || updatedOrder.status === 'completed') {
          updatedOrder.status = 'in_progress';
        }
      }
      updatedOrder.manualStatusOverride = false;
      updatedOrder.status = getAutomaticOrderStatus(updatedOrder.items);

      if (newStatus === 'completed') {
        // Mark all section tasks as completed
        const sectionTasks = updatedOrder.sectionTasks?.[sectionFilter] || [];
        updatedOrder.completedSectionTasks = {
          ...(updatedOrder.completedSectionTasks || {}),
          [sectionFilter]: sectionTasks.map(t => t.task)
        };

        const allDone = updatedOrder.items.every(item => 
          item.sections.every(sectName => (item.statusPerSection?.[sectName] || 'pending') === 'completed')
        );
        if (allDone) {
          updatedOrder.status = 'completed';
          updatedOrder.progress = 100;
        addNotification({
          commandId: 'order_completed',
          title: { ar: t('orders.orderCompleted', { lng: 'ar' }), en: t('orders.orderCompleted', { lng: 'en' }) },
          message: { 
            ar: t('orders.orderCompletedMessage', { lng: 'ar', order: updatedOrder.quotationId ? `#${updatedOrder.quotationId}` : `#${updatedOrder.id}`, client: updatedOrder.clientName }), 
            en: t('orders.orderCompletedMessage', { lng: 'en', order: updatedOrder.quotationId ? `#${updatedOrder.quotationId}` : `#${updatedOrder.id}`, client: updatedOrder.clientName }) 
          },
          type: 'success',
          link: 'orders'
        });
        }
      }

      await saveOperationOrder(updatedOrder);
      soundService.playActive();
      return true;
    } catch (error: any) {
      addError(
        `فشل تغيير حالة البند: ${error.message || 'خطأ غير معروف'}`,
        `Failed to change item status: ${error.message || 'Unknown error'}`
      );
      return false;
    }
  }, [sectionFilter, operationOrders, settings.notificationSound, addNotification, saveOperationOrder, addError, isSectionRuntimeAllowed, isAr, getAutomaticOrderStatus]);

  const handleMachineStatusChange = useCallback(async (orderId: string, itemId: string, machineId: string, machineName: string, newStatus: SectionItemStatus) => {
    if (!sectionFilter) return;

    try {
      // Check if there are employees in the section before starting a machine
      if (newStatus === 'running' && presentInThisSection === 0) {
        toast.error(t('orders.registerAttendanceBeforeStart'));
        soundService.playError();
        return;
      }

      const order = operationOrders.find(o => o.id === orderId);
      if (!order) return;
      if (newStatus === 'running') {
        const hasEligibleRunningTechnician = order.items.some(item =>
          Object.entries(item.technicianWorkPerSection?.[sectionFilter] || {}).some(([technicianId, entry]) =>
            Boolean(entry.lastStartTimestamp) && isSectionRuntimeAllowed(technicianId)
          )
        );
        if (!isSectionRuntimeAllowed() || !hasEligibleRunningTechnician) {
          toast.error(isAr
            ? 'يجب وجود فني حاضر ومشغّل ضمن وقت الدوام أو الإضافي لتشغيل الماكينة'
            : 'An attending, running technician and an active shift or overtime session are required');
          return;
        }
      }

      const updatedOrder = { ...order };
      const now = Date.now();

      updatedOrder.items = updatedOrder.items.map(item => {
        if (item.id === itemId) {
          const currentAssignments = { ...(item.machineAssignmentsPerSection?.[sectionFilter] || {}) };
          const assignmentKey = currentAssignments[machineId]
            ? machineId
            : currentAssignments[machineName]
              ? machineName
              : machineId;

          const currentMachineAssignment = currentAssignments[assignmentKey] || { status: 'pending', workMinutes: 0, lastStartTimestamp: 0 };
          const previousWorkMinutes = currentMachineAssignment.workMinutes || 0;
          const elapsedSinceLastStart = currentMachineAssignment.status === 'running' && currentMachineAssignment.lastStartTimestamp
            ? (now - currentMachineAssignment.lastStartTimestamp) / (1000 * 60)
            : 0;
          const accumulatedMinutes = previousWorkMinutes + elapsedSinceLastStart;

          const updatedMachineAssignment = {
            ...currentMachineAssignment,
            status: newStatus,
            lastStartTimestamp: newStatus === 'running' ? now : 0,
            workMinutes: accumulatedMinutes
          };

          let newAssignments = {
            ...currentAssignments,
            [assignmentKey]: updatedMachineAssignment,
            [machineId]: updatedMachineAssignment
          };

          if (assignmentKey === machineName && machineName !== machineId) {
            delete newAssignments[machineName];
          }

          console.log('machineAssignmentsPerSection update', {
            orderId,
            itemId,
            machineId,
            sectionFilter,
            currentAssignments,
            currentMachineAssignment,
            newAssignments
          });

          const currentItemStatus = item.statusPerSection?.[sectionFilter] || 'pending';
          let itemStatus = currentItemStatus;
          const itemLastStart = item.lastStartTimestampPerSection?.[sectionFilter] || 0;
          let itemAccumulatedMinutes = item.workMinutesPerSection?.[sectionFilter] || 0;

          if (currentItemStatus === 'running' && itemLastStart > 0 && newStatus !== 'running') {
            itemAccumulatedMinutes += (now - itemLastStart) / (1000 * 60);
          }

          const anyMachineRunning = Object.values(newAssignments as Record<string, MachineAssignment>).some(m => m.status === 'running');
          const shouldPauseSection = newStatus !== 'running' && !anyMachineRunning && currentItemStatus === 'running';
          const technicianWork = { ...item.technicianWorkPerSection?.[sectionFilter] };
          if (shouldPauseSection) {
            Object.entries(technicianWork).forEach(([technicianId, entry]) => {
              if (!entry.lastStartTimestamp) return;
              technicianWork[technicianId] = closeTechnicianWorkSession(entry, now);
            });
          }
          if (newStatus === 'running') {
            itemStatus = 'running';
          } else if (shouldPauseSection) {
            itemStatus = 'paused';
          }

          return {
            ...item,
            machineAssignmentsPerSection: {
              ...item.machineAssignmentsPerSection,
              [sectionFilter]: newAssignments
            },
            statusPerSection: { ...item.statusPerSection, [sectionFilter]: itemStatus },
            ...(itemStatus !== currentItemStatus ? {
              statusUpdatedAtPerSection: { ...item.statusUpdatedAtPerSection, [sectionFilter]: now }
            } : {}),
            workMinutesPerSection: { ...item.workMinutesPerSection, [sectionFilter]: itemAccumulatedMinutes },
            lastStartTimestampPerSection: {
              ...item.lastStartTimestampPerSection,
              [sectionFilter]: newStatus === 'running' ? now : 0
            },
            ...(shouldPauseSection ? {
              lastPauseTimestampPerSection: { ...item.lastPauseTimestampPerSection, [sectionFilter]: now },
              technicianWorkPerSection: { ...item.technicianWorkPerSection, [sectionFilter]: technicianWork }
            } : {}),
            actualStartTimestampPerSection: {
              ...item.actualStartTimestampPerSection,
              [sectionFilter]: newStatus === 'running' ? (item.actualStartTimestampPerSection?.[sectionFilter] || now) : item.actualStartTimestampPerSection?.[sectionFilter]
            },
            notifiedPausedTooLongPerSection: {
              ...item.notifiedPausedTooLongPerSection,
              [sectionFilter]: newStatus === 'running' ? false : (item.notifiedPausedTooLongPerSection?.[sectionFilter] || false)
            }
          };
        }
        return item;
      });

      if (newStatus === 'running') {
        if (updatedOrder.status === 'pending' || updatedOrder.status === 'completed') {
          updatedOrder.status = 'in_progress';
        }
      }
      updatedOrder.manualStatusOverride = false;
      updatedOrder.status = getAutomaticOrderStatus(updatedOrder.items);

      await saveOperationOrder(updatedOrder);
      console.log('Saved machine status change', {
        orderId,
        itemId,
        machineId,
        machineName,
        sectionFilter,
        assignment: updatedOrder.items.find(item => item.id === itemId)?.machineAssignmentsPerSection?.[sectionFilter]
      });
      soundService.playActive();
    } catch (error: any) {
      addError(
        `فشل تغيير حالة الماكينة: ${error.message || 'خطأ غير معروف'}`,
        `Failed to change machine status: ${error.message || 'Unknown error'}`
      );
    }
  }, [sectionFilter, operationOrders, presentInThisSection, isAr, saveOperationOrder, addError, isSectionRuntimeAllowed, getAutomaticOrderStatus]);

  const handleStartItem = useCallback(async (orderId: string, itemId: string) => {
    if (!sectionFilter) return;

    const orderForStart = operationOrders.find(o => o.id === orderId);
    const presentTechnicianIds = employees
      .filter(employee => isSectionRuntimeAllowed(employee.id))
      .map(employee => employee.id);
    const selectedTechnicianIds = new Set(orderForStart?.items.flatMap(item => item.technicianIdsPerSection?.[sectionFilter] || []) || []);
    if (selectedTechnicianIds.size === 0 && presentTechnicianIds.length > 1) {
      toast.info(isAr ? 'يرجى تحديد الفني بالضغط على اسمه أولاً' : 'Please select a technician by clicking their name first');
      soundService.playActive();
      return;
    }
    if (selectedTechnicianIds.size === 0 && presentTechnicianIds.length === 1 && orderForStart) {
      const technicianId = presentTechnicianIds[0];
      const now = Date.now();
      const autoAssignedOrder = {
        ...orderForStart,
        items: orderForStart.items.map(item => ({
          ...item,
          technicianIdsPerSection: { ...item.technicianIdsPerSection, [sectionFilter]: [technicianId] },
          technicianWorkPerSection: {
            ...item.technicianWorkPerSection,
            [sectionFilter]: {
              ...item.technicianWorkPerSection?.[sectionFilter],
              [technicianId]: {
                ...item.technicianWorkPerSection?.[sectionFilter]?.[technicianId],
                workMinutes: item.technicianWorkPerSection?.[sectionFilter]?.[technicianId]?.workMinutes || 0,
                lastStartTimestamp: now
              }
            }
          }
        }))
      };
      await saveOperationOrder(autoAssignedOrder);
    }

    const today = new Date().toISOString().split('T')[0];
    const isOvertimeActive = settings.overtimeSession.isActive;
    
    const hasOvertimeAttendance = employees.some(emp => {
      const record = attendance.find(a => a.employeeId === emp.id && a.date === today);
      return record && record.assignedSectionId === sectionFilter && !!record.overtimeStartTime;
    });

    // Check if the section has any machines registered
    const currentSection = sections.find(s => s.id === sectionFilter);
    const sectionHasMachines = currentSection?.machines && currentSection.machines.length > 0;

    // Helper to check if at least one machine is running for this item in this section
    const checkMachines = () => {
      if (!sectionHasMachines) return true;
      const order = operationOrders.find(o => o.id === orderId);
      const item = order?.items.find(i => i.id === itemId);
      const machines = item?.machineAssignmentsPerSection?.[sectionFilter] || {};
      return Object.values(machines as Record<string, MachineAssignment>).some(m => m.status === 'running');
    };

    // 1. If overtime attendance is registered OR (overtime session is active and people are present)
    if (hasOvertimeAttendance || (isOvertimeActive && presentInThisSection > 0)) {
      if (!checkMachines()) {
        toast.error(t('orders.startAtLeastOneMachine'));
        soundService.playError();
        return;
      }
      await handleSectionItemStatusChange(orderId, itemId, 'running');
      return;
    }

    const now = new Date();
    const currentTimeStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    
    const isTimeInRange = (time: string, start: string, end: string) => {
      const [h, m] = time.split(':').map(Number);
      const [sh, sm] = start.split(':').map(Number);
      const [eh, em] = end.split(':').map(Number);
      const t = h * 60 + m;
      const s = sh * 60 + sm;
      const e = eh * 60 + em;
      return s <= e ? (t >= s && t <= e) : (t >= s || t <= e);
    };

    const isWithinShift = isTimeInRange(currentTimeStr, settings.globalShiftStart, settings.globalShiftEnd);

    if (isWithinShift) {
      if (presentInThisSection === 0) {
        toast.error(t('orders.registerAttendanceBeforeStart'));
        soundService.playError();
        return;
      }

      // Check machine assignment if section has machines
      if (!checkMachines()) {
        toast.error(t('orders.startAtLeastOneMachine'));
        soundService.playError();
        return;
      }

      await handleSectionItemStatusChange(orderId, itemId, 'running');
    } else {
      const confirmed = await confirm({
        title: t('orders.registerOvertimeAttendance'),
        message: isOvertimeActive 
          ? t('orders.registerOvertimeMessageActive')
          : t('orders.registerOvertimeMessageInactive'),
        confirmText: t('orders.registerNow')
      });

      if (confirmed) {
        setIsWaitingForOvertimeSelection(true);
        setEmployeesSubTab('attendance');
        setActiveTab('employees');
      }
    }
  }, [handleSectionItemStatusChange, sectionFilter, presentInThisSection, isAr, settings, employees, attendance, operationOrders, saveOperationOrder, confirm, setIsWaitingForOvertimeSelection, setEmployeesSubTab, setActiveTab, isSectionRuntimeAllowed]);

  const handleTechnicianToggle = useCallback(async (order: OperationOrder, employeeId: string) => {
    if (!sectionFilter) return;
    const now = Date.now();
    const currentlyRunning = order.items.some(item => Boolean(
      item.technicianWorkPerSection?.[sectionFilter]?.[employeeId]?.lastStartTimestamp
    ));
    if (!currentlyRunning && !isSectionRuntimeAllowed(employeeId)) {
      toast.error(isAr ? 'لا يمكن تشغيل الفني خارج وقت دوامه أو الإضافي المعتمد' : 'This technician cannot be started outside their scheduled shift or overtime');
      return;
    }
    let updatedItems = order.items.map(item => {
      const currentEntry = item.technicianWorkPerSection?.[sectionFilter]?.[employeeId] || { workMinutes: 0 };
      const nextEntry = currentlyRunning
        ? closeTechnicianWorkSession(currentEntry, now)
        : { ...currentEntry, workMinutes: currentEntry.workMinutes, lastStartTimestamp: now };
      return {
        ...item,
        technicianIdsPerSection: {
          ...item.technicianIdsPerSection,
          [sectionFilter]: currentlyRunning
            ? (item.technicianIdsPerSection?.[sectionFilter] || []).filter(id => id !== employeeId)
            : Array.from(new Set([...(item.technicianIdsPerSection?.[sectionFilter] || []), employeeId]))
        },
        technicianWorkPerSection: { ...item.technicianWorkPerSection, [sectionFilter]: { ...item.technicianWorkPerSection?.[sectionFilter], [employeeId]: nextEntry } },
        ...(!currentlyRunning ? {
          statusPerSection: { ...item.statusPerSection, [sectionFilter]: 'running' as SectionItemStatus },
          statusUpdatedAtPerSection: { ...item.statusUpdatedAtPerSection, [sectionFilter]: now },
          lastStartTimestampPerSection: { ...item.lastStartTimestampPerSection, [sectionFilter]: item.lastStartTimestampPerSection?.[sectionFilter] || now }
        } : {})
      };
    });

    const hasSelectedTechnician = updatedItems.some(item => (item.technicianIdsPerSection?.[sectionFilter] || []).length > 0);
    if (currentlyRunning && !hasSelectedTechnician) {
      updatedItems = updatedItems.map(item => {
        const sectionStatus = item.statusPerSection?.[sectionFilter] || 'pending';
        const lastStart = item.lastStartTimestampPerSection?.[sectionFilter] || 0;
        let workMinutes = item.workMinutesPerSection?.[sectionFilter] || 0;
        if (sectionStatus === 'running' && lastStart > 0) {
          workMinutes += (now - lastStart) / 60000;
        }

        const assignments = { ...(item.machineAssignmentsPerSection?.[sectionFilter] || {}) };
        Object.entries(assignments).forEach(([machineId, assignment]) => {
          if (assignment.status !== 'running') return;
          const machineMinutes = (assignment.workMinutes || 0) + (assignment.lastStartTimestamp ? (now - assignment.lastStartTimestamp) / 60000 : 0);
          assignments[machineId] = { ...assignment, status: 'paused', lastStartTimestamp: 0, workMinutes: machineMinutes };
        });

        return {
          ...item,
          statusPerSection: { ...item.statusPerSection, [sectionFilter]: sectionStatus === 'completed' ? sectionStatus : 'paused' },
          ...(sectionStatus !== 'completed' ? {
            statusUpdatedAtPerSection: { ...item.statusUpdatedAtPerSection, [sectionFilter]: now }
          } : {}),
          workMinutesPerSection: { ...item.workMinutesPerSection, [sectionFilter]: workMinutes },
          lastStartTimestampPerSection: { ...item.lastStartTimestampPerSection, [sectionFilter]: 0 },
          machineAssignmentsPerSection: { ...item.machineAssignmentsPerSection, [sectionFilter]: assignments }
        };
      });
    }
    const updatedOrder = { ...order, items: updatedItems };
    updatedOrder.manualStatusOverride = false;
    updatedOrder.status = getAutomaticOrderStatus(updatedItems);
    if (!currentlyRunning && (updatedOrder.status === 'pending' || updatedOrder.status === 'completed')) updatedOrder.status = 'in_progress';
    await saveOperationOrder(updatedOrder);
    soundService.playActive();
  }, [sectionFilter, saveOperationOrder, isSectionRuntimeAllowed, isAr, getAutomaticOrderStatus]);

  const handlePauseItem = useCallback(async (orderId: string, itemId: string) => {
    await handleSectionItemStatusChange(orderId, itemId, 'paused');
  }, [handleSectionItemStatusChange]);

  const handleCompleteItem = useCallback((orderId: string, itemId: string) => {
    handleSectionItemStatusChange(orderId, itemId, 'completed');
  }, [handleSectionItemStatusChange]);

  const handleCompleteItems = useCallback((items: { orderId: string; itemId: string }[]) => {
    const itemIdsByOrder = new Map<string, string[]>();
    items.forEach(({ orderId, itemId }) => {
      itemIdsByOrder.set(orderId, [...(itemIdsByOrder.get(orderId) || []), itemId]);
    });

    return Promise.all(Array.from(itemIdsByOrder, ([orderId, itemIds]) =>
      handleSectionItemStatusChange(orderId, itemIds, 'completed')
    )).then(results => results.every(Boolean));
  }, [handleSectionItemStatusChange]);

  const handleSetSuggestedTime = useCallback((orderId: string, itemId: string) => {
    setShowTimeModal({ orderId, itemId, sectionName: sectionFilter || '' });
    soundService.playActive();
  }, [sectionFilter]);

  const handleSaveSuggestedTime = useCallback(async () => {
    if (!showTimeModal || !sectionFilter) return;
    const totalMinutes = (suggestedHours * 60) + suggestedMinutes;
    const order = operationOrders.find(o => o.id === showTimeModal.orderId);
    if (order) {
      const updatedOrder = { ...order };
      updatedOrder.items = updatedOrder.items.map(i => {
        if (i.id === showTimeModal.itemId) {
          return {
            ...i,
            suggestedMinutesPerSection: { ...i.suggestedMinutesPerSection, [sectionFilter]: totalMinutes },
            notifiedExceededPerSection: { ...i.notifiedExceededPerSection, [sectionFilter]: false } 
          };
        }
        return i;
      });
      await saveOperationOrder(updatedOrder);
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
    }
    setShowTimeModal(null);
  }, [showTimeModal, sectionFilter, suggestedHours, suggestedMinutes, operationOrders, refreshOperationOrders, settings.notificationSound]);

  const handleDeliverOrder = useCallback(async (order: OperationOrder) => {
     if (invoiceActionInProgressRef.current) return;
     const quotation = quotations.find(q =>
       q.orderNumber === order.orderNumber ||
       q.id === order.quotationId ||
       q.quotationNumber === order.quotationId
     );
     const existingInvoiceNumber = order.invoiceNumber || quotation?.invoiceNumber || '';
     setInvoiceNumberInput(existingInvoiceNumber);
     setInvoiceIssued(!!existingInvoiceNumber);
     setShowInvoiceModal(order);
     soundService.playActive();
  }, [quotations]);

  const handleOpenDeliveryNote = useCallback((order: OperationOrder) => {
    setDeliveryNoteReturnView(view === 'delivery-note' || view === 'delivery-records' ? 'list' : view);
    setShowDeliveryNoteOrder(order);
    setSelectedOrderForDelivery(order);
    setView('delivery-note');
    soundService.playActive();
  }, [setView, view]);

  const handleOpenDeliveryRecords = useCallback((order: OperationOrder) => {
    setDeliveryNoteReturnView(view === 'delivery-note' || view === 'delivery-records' ? 'list' : view);
    setSelectedOrderForNotes(order);
    setView('delivery-records');
    soundService.playActive();
  }, [setView, view]);

  const handleSaveDeliveryNote = useCallback(async (updatedOrder: OperationOrder, note: DeliveryNote) => {
    try {
      const orderWithNote = {
        ...updatedOrder,
        items: syncDeliveredQuantityToSections(updatedOrder.items),
        deliveryNotes: [...(updatedOrder.deliveryNotes || []), note]
      };
      await saveOperationOrder(orderWithNote);
      toast.success(isAr ? 'تم حفظ سند التسليم بنجاح' : 'Delivery note saved successfully');
      setShowDeliveryNoteOrder(null);
      setSelectedOrderForDelivery(null);
      setView(deliveryNoteReturnView);
    } catch (error) {
      toast.error(isAr ? 'فشل حفظ سند التسليم' : 'Failed to save delivery note');
    }
  }, [saveOperationOrder, isAr, setView, deliveryNoteReturnView]);

  const handleSaveInlineDeliveryNote = useCallback(async (updatedOrder: OperationOrder, note: DeliveryNote) => {
    try {
      await saveOperationOrder({
        ...updatedOrder,
        items: syncDeliveredQuantityToSections(updatedOrder.items),
        deliveryNotes: [...(updatedOrder.deliveryNotes || []), note]
      });
      toast.success(isAr ? 'تم حفظ سند التسليم بنجاح' : 'Delivery note saved successfully');
      return true;
    } catch (error) {
      console.error('Failed to save inline delivery note:', error);
      toast.error(isAr ? 'فشل حفظ سند التسليم' : 'Failed to save delivery note');
      return false;
    }
  }, [saveOperationOrder, isAr]);

  const handleDeliveryNotePageBack = useCallback((nextView: 'list' | 'delivery-note' = 'list') => {
    if (nextView === 'list') {
      setSelectedOrderForDelivery(null);
      setShowDeliveryNoteOrder(null);
      setView(deliveryNoteReturnView);
      return;
    }

    setView('delivery-note');
  }, [deliveryNoteReturnView, setView]);

  const handleIssueInvoiceFromModal = useCallback(async () => {
    if (!showInvoiceModal || invoiceIssued || invoiceActionInProgressRef.current) return;
    invoiceActionInProgressRef.current = true;
    setIsInvoiceProcessing(true);
    try {
      const invNum = await issueInvoice(showInvoiceModal);
      setInvoiceNumberInput(invNum);
      setInvoiceIssued(true);
      toast.success(isAr ? `رقم الفاتورة: ${invNum}` : `Invoice number: ${invNum}`);
    } catch (error) {
      console.error(error);
      toast.error(isAr ? 'فشل إصدار الفاتورة' : 'Failed to issue invoice');
    } finally {
      invoiceActionInProgressRef.current = false;
      setIsInvoiceProcessing(false);
    }
  }, [showInvoiceModal, invoiceIssued, issueInvoice, isAr]);

  const confirmDeliveryWithInvoice = useCallback(async () => {
    if (!showInvoiceModal || invoiceActionInProgressRef.current) return;

    if (showInvoiceModal.orderType !== 'sample') {
      if (!invoiceNumberInput.trim()) {
        toast.error(t('orders.enterInvoiceNumber'));
        return;
      }

      const allInvoices = [
        ...operationOrders.map(o => o.invoiceNumber),
        ...quotations.map(q => q.invoiceNumber)
      ].filter(Boolean);
      
      if (!allInvoices.includes(invoiceNumberInput.trim())) {
        toast.error(isAr ? 'رقم الفاتورة غير موجود في السجلات' : 'Invoice number does not exist in records');
        return;
      }
    }

    invoiceActionInProgressRef.current = true;
    setIsInvoiceProcessing(true);
    try {
      const updated = { 
        ...showInvoiceModal, 
        status: 'delivered' as const, 
        deliveryTimestamp: Date.now(),
        deliveryDate: new Date().toISOString().split('T')[0],
        invoiceNumber: invoiceNumberInput || undefined
      };
      await saveOperationOrder(updated, { skipFinishedProductsSync: true });
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
      setShowInvoiceModal(null);
    } catch (error) {
      console.error('Failed to confirm order delivery:', error);
      toast.error(isAr ? 'تعذر تأكيد التسليم. حاول مرة أخرى.' : 'Could not confirm delivery. Please try again.');
    } finally {
      invoiceActionInProgressRef.current = false;
      setIsInvoiceProcessing(false);
    }
  }, [showInvoiceModal, invoiceNumberInput, isAr, operationOrders, quotations, saveOperationOrder, soundService, settings.notificationSound, settings.customNotificationSound, t]);

  const handleIssueInvoice = useCallback(async (order: OperationOrder) => {
    if (order.invoiceNumber) {
      toast.error(isAr ? 'تم إصدار فاتورة لهذا الأمر بالفعل' : 'An invoice has already been issued for this order');
      return;
    }

    try {
      const invoiceNumber = await issueInvoice(order);
      toast.success(isAr ? `رقم الفاتورة: ${invoiceNumber}` : `Invoice number: ${invoiceNumber}`);
    } catch (error) {
      console.error('Error issuing invoice:', error);
      toast.error(isAr ? 'حدث خطأ أثناء إصدار الفاتورة' : 'Error issuing invoice');
    }
  }, [issueInvoice, isAr]);

  const handleReturnToCompleted = useCallback(async (order: OperationOrder) => {
    const updated = { ...order, status: 'completed' as const, deliveryTimestamp: undefined };
    await saveOperationOrder(updated);
    soundService.playActive();
  }, [refreshOperationOrders]);

  const handleUpdateDeliveryDate = useCallback(async () => {
    if (!editingDeliveryTs) return;
    const order = operationOrders.find(o => o.id === editingDeliveryTs.orderId);
    if (order) {
      const updated = { 
        ...order, 
        deliveryTimestamp: editingDeliveryTs.timestamp,
        deliveryDate: new Date(editingDeliveryTs.timestamp).toISOString().split('T')[0]
      };
      await saveOperationOrder(updated);
      soundService.playActive();
    }
    setEditingDeliveryTs(null);
  }, [editingDeliveryTs, operationOrders, refreshOperationOrders]);

  const handleClientClick = useCallback((order: OperationOrder) => {
    setOrderForm({ ...order, sectionTasks: order.sectionTasks || {} });
    if (order.items.length > 0) {
      setGlobalSections(order.items[0].sections || []);
    }
    setView('rep-details');
  }, [setView]);

  const handleEditOrder = useCallback(async (order: OperationOrder) => {
    const locked = await lockRecord(order.id);
    if (!locked) return;

    setOrderForm({ ...order, sectionTasks: order.sectionTasks || {} });
    if (order.items.length > 0) {
      setGlobalSections(order.items[0].sections || []);
    }
    setEditingOrderId(order.id);
    setView('edit');
  }, [lockRecord]);

  useEffect(() => {
    if (orderToEditId) {
      const order = operationOrders.find(o => o.id === orderToEditId);
      if (order) {
        handleEditOrder(order);
        setOrderToEditId(null); // Clear it after handling
      }
    }
  }, [orderToEditId, operationOrders, handleEditOrder, setOrderToEditId]);

  const handleSaveOrder = useCallback(async (supplyRequestDraft?: PurchaseRequest | null) => {
    if (isSavingOrder) return;

    setIsSavingOrder(true);
    setSaveFeedback(null);

    const sanitizedItems = sanitizeOperationOrderItems((orderForm.items || []).map(item => ({
      ...item,
      sections: globalSections
    })));

    const normalizedOrderForm = {
      ...orderForm,
      quotationId: (orderForm.quotationId || '').trim(),
      quotationTotal: orderForm.quotationTotal != null ? orderForm.quotationTotal : 1,
      items: sanitizedItems
    };

    const validationResult = operationOrderSchema.safeParse({
      ...normalizedOrderForm,
      id: orderForm.id || 'temp-id',
      items: sanitizedItems
    });

    const errors: Record<string, boolean> = {};
    if (!validationResult.success) {
      validationResult.error.issues.forEach(issue => {
        const path = issue.path;
        if (path[0] === 'clientName') errors.clientName = true;
        if (path[0] === 'representative') errors.representative = true;
        if (path[0] === 'registrationDate') errors.registrationDate = true;
        if (path[0] === 'deadline') errors.deadline = true;
        if (path[0] === 'quotationId') errors.quotationId = true;
        if (path[0] === 'items') {
          if (path.length === 1) errors.items = true;
          else if (path.length >= 3) {
            const index = path[1] as number;
            const field = path[2];
            const item = orderForm.items?.[index];
            if (item) {
              if (field === 'itemName') errors[`item_${item.id}_name`] = true;
              if (field === 'quantity') errors[`item_${item.id}_qty`] = true;
            }
          }
        }
      });
    }
    if (globalSections.length === 0) errors.sections = true;
    
    setFormErrors(errors);

    if (Object.keys(errors).length > 0) {
      const issueMessage = validationResult.success
        ? (isAr ? 'يجب اختيار قسم واحد على الأقل' : 'At least one section must be selected')
        : formatOperationOrderValidationIssues(validationResult.error.issues, isAr);
      const friendlyMessage = isAr
        ? `تعذر حفظ الأمر. الموقع: ${issueMessage}`
        : `The order could not be saved. Location: ${issueMessage}`;
      setSaveFeedback({ type: 'error', message: friendlyMessage });
      addError(
        isAr ? `فشل حفظ أمر التشغيل: ${issueMessage}` : `Failed to save operation order: ${issueMessage}`,
        isAr ? `Failed to save operation order: ${issueMessage}` : `Failed to save operation order: ${issueMessage}`
      );
      soundService.playError();
      setIsSavingOrder(false);
      return;
    }
    
    const finalItems = sanitizeOperationOrderItems((orderForm.items as OperationOrderItem[]).map(item => ({
      ...item,
      autoAddToProducts: item.autoAddToProducts !== false,
      sections: globalSections
    })));

    const orderToSave: OperationOrder = {
      id: orderForm.id || (() => {
        const sOrders = operationOrders.filter(o => o.id.startsWith('S-'));
        if (sOrders.length > 0) {
          const numericParts = sOrders.map(o => {
            const match = o.id.match(/S-(\d+)/);
            return match ? parseInt(match[1]) : null;
          }).filter((n): n is number => n !== null);
          const maxId = numericParts.length > 0 ? Math.max(...numericParts) : 101022025;
          return `S-${maxId + 1}`;
        }
        return 'S-101022026';
      })(),
      orderNumber: orderForm.orderNumber || '',
      quotationId: orderForm.quotationId || '',
      clientName: orderForm.clientName!,
      registrationDate: orderForm.registrationDate || new Date().toISOString().split('T')[0],
      registrationTimestamp: orderForm.registrationTimestamp || Date.now(),
      deadline: orderForm.deadline!,
      items: finalItems,
      representative: orderForm.representative!,
      sectionTasks: orderForm.sectionTasks || {},
      orderType: orderForm.orderType || 'order',
      status: orderForm.status || 'pending',
      progress: orderForm.progress || 0,
      quotationTotal: orderForm.quotationTotal,
      isNew: !orderForm.id
    };
    try {
      await saveOperationOrder(orderToSave);
      const imagesByProduct = new Map<string, { itemName: string; images: string[] }>();
      orderToSave.items.forEach(item => {
        if (item.autoAddToProducts === false) return;
        const itemName = item.itemName.trim();
        const images = [item.image, ...(item.images || [])]
          .filter((image): image is string => typeof image === 'string' && image.trim().length > 0)
          .map(image => image.trim());
        if (!itemName || images.length === 0) return;

        const key = itemName.toLocaleLowerCase();
        const entry = imagesByProduct.get(key) || { itemName, images: [] };
        entry.images = Array.from(new Set([...entry.images, ...images]));
        imagesByProduct.set(key, entry);
      });
      const imageUpdates = Array.from(imagesByProduct.values()).map(async ({ itemName, images }) => {
        const matchingProduct = finishedProducts.find(product => product.name.trim().toLocaleLowerCase() === itemName.toLocaleLowerCase());
        if (!matchingProduct) return;

        const allImages = Array.from(new Set([...(matchingProduct.images || []), matchingProduct.image || '', ...images]
          .filter(image => image.trim().length > 0)));
        const currentImages = matchingProduct.images || [];
        if (allImages.length === currentImages.length && allImages.every(image => currentImages.includes(image))) return;
        await saveFinishedProduct({
          ...matchingProduct,
          image: matchingProduct.image || images[0],
          images: allImages
        });
      });
      await Promise.all(imageUpdates);
      setSaveFeedback({
        type: 'success',
        message: isAr ? 'تم حفظ أمر التشغيل بنجاح.' : 'Operation order saved successfully.'
      });

      // Emit real-time update
      emitNewOrder(orderToSave);
    } catch (error: any) {
      const detail = error?.message || 'Unknown error';
      const message = isAr
        ? `تعذر حفظ الأمر أثناء مرحلة الحفظ: ${detail}`
        : `The order could not be saved during the save step: ${detail}`;
      setSaveFeedback({ type: 'error', message });
      addError(
        isAr ? `فشل حفظ أمر التشغيل في مرحلة الحفظ: ${detail}` : `Failed to save operation order during save: ${detail}`,
        isAr ? `Failed to save operation order during save: ${detail}` : `Failed to save operation order during save: ${detail}`
      );
      setIsSavingOrder(false);
      return;
    }

    
    addNotification({
      commandId: 'new_order',
      title: { ar: t('orders.newOperationOrder', { lng: 'ar' }), en: t('orders.newOperationOrder', { lng: 'en' }) },
      message: { 
        ar: t('orders.newOrderCreatedMessage', { lng: 'ar', client: orderToSave.clientName, order: orderToSave.quotationId || orderToSave.id }), 
        en: t('orders.newOrderCreatedMessage', { lng: 'en', client: orderToSave.clientName, order: orderToSave.quotationId || orderToSave.id }) 
      },
      type: 'success',
      link: 'orders'
    });

    // Auto-register customer if not exists
    const customerExists = clients.some(c => c && c.name === orderToSave.clientName && c.type === 'customer');
    if (!customerExists) {
      await dbService.saveClient({
        id: generateId(),
        name: orderToSave.clientName,
        phone: '',
        email: '',
        type: 'customer'
      });
      await refreshClients();
    }

    // Auto-register sales rep if not exists
    const repExists = salesReps.some(r => r && r.name === orderToSave.representative);
    if (!repExists && orderToSave.representative) {
      await dbService.saveSalesRep({
        id: generateId(),
        name: orderToSave.representative,
        phone1: '',
        phone2: '',
        email: ''
      });
      await refreshSalesReps();
      emitDataUpdated('salesReps');
    }

    if (supplyRequestDraft?.items && supplyRequestDraft.items.length > 0) {
      const fallbackItems = (orderToSave.items || [])
        .map((item) => ({
          id: generateId(),
          itemName: item.itemName || '',
          quantity: Number(item.quantity || 0),
          unit: item.unit || '',
          specs: item.technicalSpecs || '',
          isReceived: false,
          unitPrice: 0,
          tax: 0,
          totalCost: 0,
        }))
        .filter((it) => it.itemName);

      const baseRequest: PurchaseRequest = {
        id: generateId(),
        department: currentUser?.jobTitle || (sections && sections[0] ? sections[0].name : '') || '',
        items: (supplyRequestDraft?.items && supplyRequestDraft.items.length > 0 ? supplyRequestDraft.items : fallbackItems)
          .map((item) => ({
            ...item,
            tax: (item.quantity * (item.unitPrice || 0)) * (settings.defaultTax / 100),
            totalCost: (item.quantity * (item.unitPrice || 0)) * (1 + settings.defaultTax / 100),
          })),
        status: 'sent',
        date: supplyRequestDraft?.date || new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'),
        representative: orderToSave.representative || supplyRequestDraft?.representative || currentUser?.username || '',
        orderId: orderToSave.id,
        orderNumber: orderToSave.orderNumber,
        quotationId: orderToSave.quotationId,
        clientName: orderToSave.clientName,
        createdAt: Date.now(),
        isNew: true,
        orderType: orderToSave.orderType || 'order',
      };

      const baseId = 310101000;
      const numericIds = purchaseRequests
        .map((pr) => {
          const id = parseInt(pr.id);
          return id >= baseId ? id : 0;
        })
        .filter((id) => id > 0);
      const nextId = numericIds.length > 0 ? Math.max(...numericIds) + 1 : baseId;
      baseRequest.id = nextId.toString();

      if (baseRequest.items.length > 0) {
        await savePurchaseRequest(baseRequest);
        emitDataUpdated('purchaseRequests');

        let orderWithSupply: OperationOrder = {
          ...orderToSave,
          status: orderToSave.status === 'pending' ? 'in_progress' : orderToSave.status,
          supplyRequestNumber: baseRequest.id,
          isNew: true,
        };
        await saveOperationOrder(orderWithSupply);
        emitDataUpdated('operationOrders');

        const poItems: PurchaseOrderItem[] = [];
        for (const item of baseRequest.items) {
          const product = products.find((p) => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
          let status: 'available' | 'not_available' | 'partial' = 'not_available';
          let availableQty = 0;
          let neededQty = item.quantity;

          if (product) {
            availableQty = product.stock;
            if (product.stock >= item.quantity) {
              status = 'available';
              neededQty = 0;
            } else if (product.stock > 0) {
              status = 'partial';
              neededQty = item.quantity - product.stock;
            }
          }

          if (status !== 'available') {
            poItems.push({
              id: generateId(),
              itemName: item.itemName,
              quantity: neededQty,
              specs: item.specs || '',
              status,
              availableQty,
              isIssued: false,
            });
          }
        }

        if (poItems.length > 0) {
          const poBaseId = 410101000;
          const poNumericIds = purchaseOrders
            .map((po) => parseInt(po.id))
            .filter((id) => !isNaN(id) && id >= poBaseId);
          const poNextId = poNumericIds.length > 0 ? Math.max(...poNumericIds) + 1 : poBaseId;
          const poId = poNextId.toString();

          const purchaseOrder: PurchaseOrder = {
            id: poId,
            requestId: baseRequest.id,
            orderId: orderToSave.id,
            orderNumber: orderToSave.orderNumber,
            clientName: orderToSave.clientName,
            representative: baseRequest.representative,
            date: baseRequest.date,
            items: poItems,
            status: 'pending',
            isNew: true,
          };
          await savePurchaseOrder(purchaseOrder);
          orderWithSupply = { ...orderWithSupply, purchaseRequestNumber: poId };
          await saveOperationOrder(orderWithSupply);
        }

        await refreshPurchaseRequests();
        await refreshPurchaseOrders();
      }
    }

    // Refreshing the list is secondary to persistence. A refresh failure must
    // not make a successfully saved order look like it was never submitted.
    try {
      await refreshOperationOrders();
      if (supplyRequestDraft?.items && supplyRequestDraft.items.length > 0) {
        await refreshPurchaseRequests();
      }
    } catch (refreshError) {
      console.warn('Saved order refresh failed; keeping the saved records.', refreshError);
    }

    if (editingOrderId) {
      unlockRecord(editingOrderId);
    }
    setIsSavingOrder(false);
    _setView('list');
    setEditingOrderId(null);
    setGlobalSections([]);
    setOrderForm(getInitialOrderForm());
  }, [orderForm, globalSections, clients, refreshClients, salesReps, refreshSalesReps, refreshOperationOrders, settings.notificationSound, settings.defaultTax, getInitialOrderForm, addNotification, editingOrderId, unlockRecord, emitDataUpdated, currentUser?.jobTitle, currentUser?.username, sections, purchaseRequests, savePurchaseRequest, setHasUnseenPurchases, products, finishedProducts, saveFinishedProduct, purchaseOrders, savePurchaseOrder, setHasUnseenPurchasing, refreshPurchaseRequests, refreshPurchaseOrders]);

  const addNewItem = useCallback(() => {
    setOrderForm(prev => ({
      ...prev,
      items: [...(prev.items || []), { id: generateId(), itemName: '', quantity: 1, unit: 'حبة', unitPrice: 0, autoAddToProducts: true, technicalSpecs: '', sections: globalSections }]
    }));
  }, [globalSections]);

  const handleExportOrderExcel = useCallback((order: Partial<OperationOrder>) => {
    reportingService.exportOrderItemsToExcel(order, t, isAr, settings.companyName, currentUser?.username);
  }, [t, isAr, settings.companyName, currentUser?.username]);

  const removeItem = useCallback((id: string) => {
    setOrderForm(prev => ({ ...prev, items: (prev.items || []).filter(i => i.id !== id) }));
  }, []);

  const updateItem = useCallback((id: string, field: keyof OperationOrderItem, value: any) => {
    setOrderForm(prev => {
      const currentItems = prev.items || [];
      const nextItems = currentItems.map(i => {
        if (i.id !== id) return i;

        const updatedItem = { ...i, [field]: value };

        if (field === 'quantity' || field === 'unitPrice') {
          const quantity = Number(updatedItem.quantity || 0);
          const unitPrice = Number(updatedItem.unitPrice || 0);
          updatedItem.unitPrice = unitPrice;
          updatedItem.quantity = quantity;
        }

        return updatedItem;
      });

      const hasAnyPrice = nextItems.some(item => Number(item.unitPrice || 0) > 0);
      const autoTotal = hasAnyPrice ? nextItems.reduce((sum, item) => sum + (Number(item.quantity || 0) * Number(item.unitPrice || 0)), 0) : (prev.quotationTotal ?? 1);

      if (field === 'itemName') {
        const lastItem = nextItems[nextItems.length - 1];
        const changedIndex = nextItems.findIndex(i => i.id === id);
        const filledValue = String(value || '').trim();

        if (changedIndex === nextItems.length - 1 && filledValue.length > 0) {
          const needsNewRow = lastItem && String(lastItem.itemName || '').trim().length > 0;
          if (needsNewRow) {
            return {
              ...prev,
              quotationTotal: autoTotal,
              items: [
                ...nextItems,
                { id: generateId(), itemName: '', quantity: 1, unit: 'حبة', unitPrice: 0, autoAddToProducts: true, technicalSpecs: '', sections: globalSections }
              ]
            };
          }
        }
      }

      return { ...prev, quotationTotal: autoTotal, items: nextItems };
    });
  }, [globalSections]);

  const toggleGlobalSection = useCallback((sectionName: string) => {
    setGlobalSections(prev => {
      const isAdding = !prev.includes(sectionName);
      return isAdding 
        ? [...prev, sectionName]
        : prev.filter(s => s !== sectionName);
    });
  }, []);

  const autoFillCurrentDate = useCallback(() => {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
    setOrderForm(prev => ({ ...prev, registrationDate: `${dateStr} ${timeStr}` }));
    soundService.playActive();
  }, [isAr]);

  const calculateActualProgress = useCallback((order: OperationOrder) => {
    let totalStages = 0;
    let progress = 0;
    const items = order.items || [];
    items.forEach(item => {
      const sections = item.sections || [];
      totalStages += sections.length;
      sections.forEach(section => {
        const status = item.statusPerSection?.[section];
        if (status === 'completed') {
          progress += 1;
          return;
        }

        const producedQuantity = item.producedQuantityPerSection?.[section];
        const requiredQuantity = Number(item.quantity);
        if (typeof producedQuantity === 'number' && producedQuantity > 0 && requiredQuantity > 0) {
          progress += Math.min(1, Math.max(0, producedQuantity / requiredQuantity));
        } else if (status === 'running' || status === 'paused') {
          progress += 0.5;
        }
      });
    });
    return totalStages > 0 ? Math.round((progress / totalStages) * 100) : 0;
  }, []);

  const formatOperationTime = useCallback((totalMinutes: number) => {
    const h = Math.floor(totalMinutes / 60);
    const m = Math.round(totalMinutes % 60);
    return t('orders.timeFormat', { h, m });
  }, [t]);

  const calendarData = useMemo(() => {
    // Helper to convert Date to YYYY-MM-DD in local timezone
    const dateToLocalISO = (date: Date): string => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const parseDayKey = (val?: string | number | null) => {
      if (val === undefined || val === null) return null;
      const s = String(val).trim();

      if (!s) return null;

      // Pure numeric -> treat as timestamp (seconds or ms)
      if (/^\d+$/.test(s)) {
        try {
          const n = Number(s);
          // if it's 10-digit, assume seconds
          const ms = n < 1e11 ? n * 1000 : n;
          const d = new Date(ms);
          if (!isNaN(d.getTime())) return dateToLocalISO(d);
        } catch (e) {
          // fall through
        }
      }

      // ISO-like prefix YYYY-MM-DD
      const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
      if (m) return m[1];

      // Common dd/mm/yyyy or dd-mm-yyyy or dd.mm.yyyy (with optional time after)
      const alt = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
      if (alt) {
        const day = alt[1].padStart(2, '0');
        const month = alt[2].padStart(2, '0');
        return `${alt[3]}-${month}-${day}`;
      }

      // Try Date parse for other human-readable formats
      const d = new Date(s);
      if (!isNaN(d.getTime())) {
        const parsed = dateToLocalISO(d);
        // Validate the parsed date is reasonable (not 1970 or far future)
        const year = d.getFullYear();
        if (year >= 1900 && year <= 2100) return parsed;
      }

      // Try to extract any YYYY/MM/DD-like pattern inside the string
      const anyMatch = s.match(/(\d{4})[\/.-](\d{2})[\/.-](\d{2})/);
      if (anyMatch) return `${anyMatch[1]}-${anyMatch[2]}-${anyMatch[3]}`;

      // Last resort: If it's a string that might be a date, try parsing with locale
      try {
        const parsed = new Date(s);
        if (!isNaN(parsed.getTime())) {
          const year = parsed.getFullYear();
          if (year >= 1900 && year <= 2100) return dateToLocalISO(parsed);
        }
      } catch (e) {
        // fall through
      }

      return null;
    };
    const getDay = (o: any) => {
      if (calendarDateMode === 'scheduled_delivery') {
        const parsed = parseDayKey(o.deadline);
        if (parsed) return parsed;
        return null;
      } else if (calendarDateMode === 'actual_delivery') {
        const parsed = parseDayKey(o.deliveryDate);
        if (parsed) return parsed;
        if (o.deliveryTimestamp) {
          return dateToLocalISO(new Date(o.deliveryTimestamp));
        }
        return null;
      }

      // registration mode
      const parsed = parseDayKey(o.registrationDate);
      if (parsed) return parsed;

      if (o.registrationTimestamp) {
        return dateToLocalISO(new Date(o.registrationTimestamp));
      }

      return null;
    };

    const startOfMonth = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), 1);
    const endOfMonth = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 0);
    const monthKey = `${startOfMonth.getFullYear()}-${String(startOfMonth.getMonth() + 1).padStart(2, '0')}`;

    const calendarOrders = calendarDateMode === 'actual_delivery'
      ? operationOrders.filter(order =>
        !order.mergedIntoId
        && order.status === 'delivered'
        && matchesOrderSearch(order)
        && (!clientFilter || order.clientName === clientFilter)
        && (!repFilter || order.representative === repFilter)
      )
      : filteredOrders;

    const rows = calendarOrders
      .map((o) => {
        const day = getDay(o);
const isOrderMode = calendarDateMode === 'registration';
        const displayDate = isOrderMode
          ? o.registrationDate || (o.registrationTimestamp ? new Date(o.registrationTimestamp).toISOString().slice(0, 19).replace('T', ' ') : '')
          : o.deliveryDate || (o.deliveryTimestamp ? new Date(o.deliveryTimestamp).toISOString().slice(0, 10) : '');
        const displayLabel = isOrderMode
          ? (isAr ? 'تاريخ التسجيل' : 'Registration')
          : (isAr ? 'تاريخ التسليم' : 'Delivery');

        return {
          day,
          id: o.id,
          quotationId: o.quotationId || '-',
          orderNumber: o.orderNumber || o.quotationId || o.id,
          clientName: o.clientName || '-',
          representative: o.representative || '-',
          invoiceNumber: o.invoiceNumber || '-',
          displayDate,
          displayLabel,
        };
      })
      .filter((r) => r.day)
      .filter((r) => (calendarShape === 'month' ? (r.day as string).startsWith(monthKey) : true));

    const byDay = new Map<string, typeof rows>();
    for (const r of rows) {
      const k = r.day as string;
      if (!byDay.has(k)) byDay.set(k, []);
      byDay.get(k)!.push(r);
    }
    for (const [k, arr] of byDay) {
      arr.sort((a, b) => (a.orderNumber || '').localeCompare(b.orderNumber || '', undefined, { numeric: true }));
      byDay.set(k, arr);
    }

    const first = startOfMonth;
    const last = endOfMonth;
    const firstDayIndex = new Date(first).getDay();
    const daysInMonth = last.getDate();
    const cells: Array<{ dayNum: number | null; key?: string }> = [];
    const leadingEmpty = (firstDayIndex + 1) % 7; // Start week on Saturday
    for (let i = 0; i < leadingEmpty; i++) cells.push({ dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const year = first.getFullYear();
      const month = String(first.getMonth() + 1).padStart(2, '0');
      const day = String(d).padStart(2, '0');
      cells.push({ dayNum: d, key: `${year}-${month}-${day}` });
    }
    while (cells.length % 7 !== 0) cells.push({ dayNum: null });

    const weekStart = new Date(2024, 0, 6); // Saturday reference
    const headerDays = Array.from({ length: 7 }, (_, idx) => {
      const day = new Date(weekStart);
      day.setDate(weekStart.getDate() + idx);
      const label = day.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { weekday: 'short' });
      const longName = day.toLocaleDateString('en-US', { weekday: 'long' });
      const isWeeklyHoliday = Array.isArray(settings.weeklyHolidays) && settings.weeklyHolidays.includes(longName);
      return { label, longName, isWeeklyHoliday };
    });

    return { startOfMonth, byDay, cells, headerDays };
  }, [filteredOrders, operationOrders, deferredSearchTerm, clientFilter, repFilter, calendarCursor, calendarDateMode, calendarShape, isAr, settings]);

  useEffect(() => {
    if (view === 'calendar') {
      try {
        const sample = Array.from(calendarData.byDay.entries()).slice(0, 10);
        const totalInCalendar = Array.from(calendarData.byDay.values()).reduce((sum, arr) => sum + arr.length, 0);
        const totalFiltered = filteredOrders.length;
        
        // eslint-disable-next-line no-console
        console.debug('Calendar debug - byDay sample:', sample);
        // eslint-disable-next-line no-console
        console.debug('Calendar stats - Total in calendar:', totalInCalendar, '| Total filtered:', totalFiltered);
        
        if (totalInCalendar < totalFiltered) {
          const notShown = filteredOrders.map(o => {
            let day = null;
            if (calendarDateMode === 'registration') {
              const regDate = o.registrationDate;
              const regTimestamp = o.registrationTimestamp;
              day = regDate || (regTimestamp ? new Date(regTimestamp).toISOString().slice(0, 10) : null);
            } else {
              const delDate = o.deliveryDate;
              const delTimestamp = o.deliveryTimestamp;
              day = delDate || (delTimestamp ? new Date(delTimestamp).toISOString().slice(0, 10) : null);
            }
            return {
              id: o.id,
              quotationId: o.quotationId,
              registrationDate: o.registrationDate,
              registrationTimestamp: o.registrationTimestamp,
              deliveryDate: o.deliveryDate,
              deliveryTimestamp: o.deliveryTimestamp,
              parsedDay: day,
              shown: !!day && (calendarShape === 'month' ? (day as string).startsWith(calendarData.startOfMonth.toISOString().slice(0, 7)) : true)
            };
          });
          // eslint-disable-next-line no-console
          console.debug('Calendar all orders with parsing:', notShown);
        }
      } catch (e) {
        // ignore
      }
    }
  }, [view, calendarData, filteredOrders, calendarDateMode, calendarShape]);

  const todayKey = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();
  const calendarColumnStyles = [
    { header: 'border-rose-200 bg-rose-100/80 text-rose-800', column: 'bg-rose-400/15', cell: 'bg-rose-50/65' },
    { header: 'border-amber-200 bg-amber-100/80 text-amber-800', column: 'bg-amber-400/15', cell: 'bg-amber-50/65' },
    { header: 'border-emerald-200 bg-emerald-100/80 text-emerald-800', column: 'bg-emerald-400/15', cell: 'bg-emerald-50/65' },
    { header: 'border-sky-200 bg-sky-100/80 text-sky-800', column: 'bg-sky-400/15', cell: 'bg-sky-50/65' },
    { header: 'border-indigo-200 bg-indigo-100/80 text-indigo-800', column: 'bg-indigo-400/15', cell: 'bg-indigo-50/65' },
    { header: 'border-violet-200 bg-violet-100/80 text-violet-800', column: 'bg-violet-400/15', cell: 'bg-violet-50/65' },
    { header: 'border-cyan-200 bg-cyan-100/80 text-cyan-800', column: 'bg-cyan-400/15', cell: 'bg-cyan-50/65' }
  ];

  return (
    <div className={`orders-page-compact relative h-full min-h-0 flex flex-col ${
      view === 'delivery-note' || view === 'delivery-records'
        ? 'overflow-y-auto overscroll-y-contain custom-scrollbar'
        : ''
    }`}>

      {view === 'distribution' ? (
        <EmployeesDistributionView
          sections={sections}
          employees={employees}
          attendance={attendance}
          operationOrders={operationOrders}
          confirm={confirm}
          isAr={isAr}
          stopSectionOrders={stopSectionOrders}
          refreshAttendance={refreshAttendance}
          refreshSections={refreshSections}
          emitDataUpdated={emitDataUpdated}
          onBack={() => setView('list')}
          onAssignWorker={(sectionName) => {
            setSectionFilter(sectionName);
            setShowWorkersModal(true);
          }}
          searchTerm={searchTerm}
          sectionFilter={sectionFilter}
          getSectionDisplayName={getSectionDisplayName}
        />
      ) : view === 'supply-request' ? (
        <CreateSupplyRequestModal 
          isAr={isAr}
          isOpen={!!showCreateSupplyModal}
          onClose={() => {
            setShowCreateSupplyModal(null);
            setView('list');
          }}
          order={showCreateSupplyModal}
          onSend={handleConfirmCreateSupplyRequest}
          settings={settings}
          materialPrices={materialPrices}
          asPage={true}
        />
      ) : sectionFilter && !orderFilter ? (
        <SectionView 
          isAr={isAr}
          sectionFilter={sectionFilter}
          getSectionDisplayName={getSectionDisplayName}
          handleGoBackToSections={handleGoBackToSections}
          setShowWorkersModal={setShowWorkersModal}
          refreshSections={refreshSections}
          filteredOrders={filteredSectionOrders}
          handleStartItem={handleStartItem}
          handleTechnicianToggle={handleTechnicianToggle}
          handlePauseItem={handlePauseItem}
          handleCompleteItem={handleCompleteItem}
          handleCompleteItems={handleCompleteItems}
          handleMachineStatusChange={handleMachineStatusChange}
          handleSetSuggestedTime={handleSetSuggestedTime}
          formatOperationTime={formatOperationTime}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          filterCounts={sectionFilterCounts}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          orderViewMode={orderViewMode}
          setOrderViewMode={setOrderViewMode}
          sortBy={sortBy}
          setSortBy={(value) => setSortBy(value)}
          sortOrder={sortOrder}
          setSortOrder={setSortOrder}
          dateRange={dateRange}
          setDateRange={setDateRange}
          handlePreviewOrder={handlePrintOrderDetails}
          handleFullOrderReport={handleFullOrderReport}
        />
      ) : view === 'view-supply-request' && selectedPurchaseRequest ? (
        <div className="fixed inset-0 z-[200] bg-[#E6E7EE]">
          <SupplyRequestDetailsView 
            isAr={isAr}
            request={selectedPurchaseRequest}
            onClose={() => {
              setView('list');
              setSelectedPurchaseRequest(null);
            }}
            products={products}
            onSendEmail={handleEmailRequest}
            onIssueItem={(reqId, itemId) => {
              const isProductionIssueRequest = selectedPurchaseRequest.department !== (isAr ? 'المشتريات الخارجية' : 'External Purchasing');
              if (isProductionIssueRequest) {
                handleSupplyRequestIssueItem(reqId, itemId);
                return;
              }
              const req = purchaseRequests.find(r => r.id === reqId);
              if (req) openReceiveModalForItem(req, itemId);
            }}
            onOpenReceiveInPurchases={(reqId, itemId) => {
              const req = purchaseRequests.find(r => r.id === reqId);
              if (req) openReceiveModalForItem(req, itemId);
            }}
            currency={settings.currency}
            defaultTax={settings.defaultTax}
            isProductionIssue={selectedPurchaseRequest.department !== (isAr ? 'المشتريات الخارجية' : 'External Purchasing')}
          />
        </div>
      ) : view === 'delivery-note' && selectedOrderForDelivery ? (
        <DeliveryNoteView
          selectedOrderForDelivery={selectedOrderForDelivery}
          isAr={isAr}
          t={t}
          settings={settings}
          setView={handleDeliveryNotePageBack}
          onSave={handleSaveDeliveryNote}
        />
      ) : view === 'delivery-records' && selectedOrderForNotes ? (
        <DeliveryRecordsPage
          selectedOrderForNotes={selectedOrderForNotes}
          isAr={isAr}
          backLabel={isAr ? 'العودة لأوامر التشغيل' : 'Back to Work Orders'}
          setView={(nextView) => {
            if (nextView === 'list') {
              setSelectedOrderForNotes(null);
              setView(deliveryNoteReturnView);
              return;
            }
            setView(nextView);
          }}
        />
      ) : view === 'calendar' ? (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain custom-scrollbar p-4 pb-16 md:p-6 md:pb-16 space-y-4">
          

          <AnimatePresence mode="wait">
            {
              (() => {
                const calendarKey = `${calendarShape}-${calendarCursor.getFullYear()}-${calendarCursor.getMonth()}-${calendarDateMode}`;
                return (
                  <motion.div
                    key={calendarKey}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22 }}
                  >
                    {calendarShape === 'month' ? (
                      <div className="w-full">
                        <div className="mb-4 grid grid-cols-7 gap-3">
                          {calendarData.headerDays.map((header, index) => (
                            <div
                              key={header.longName}
                              data-calendar-column={index}
                              className={`neu-flat flex min-h-[44px] items-center justify-center rounded-2xl border text-[11px] font-black uppercase tracking-widest transition-colors ${header.isWeeklyHoliday ? 'border-red-200/80 bg-red-50 text-red-700' : calendarColumnStyles[index].header}`}
                            >
                              {header.label}
                            </div>
                          ))}
                        </div>
                        <div className="relative isolate grid auto-rows-fr grid-cols-7 gap-3">
                          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 grid grid-cols-7 gap-3">
                            {calendarColumnStyles.map((style, index) => (
                              <div
                                key={`calendar-column-${index}`}
                                className={`rounded-2xl ${calendarData.headerDays[index]?.isWeeklyHoliday ? 'bg-red-400/15' : style.column}`}
                              />
                            ))}
                          </div>
                          {calendarData.cells.map((c, i) => {
                            const date = c.dayNum ? new Date(calendarData.startOfMonth.getFullYear(), calendarData.startOfMonth.getMonth(), c.dayNum) : null;
                            const dayLabel = date ? date.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { weekday: 'short' }) : '';
                            const dateLabel = date ? date.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { day: 'numeric', month: 'numeric' }) : '';
                            const items = c.key ? calendarData.byDay.get(c.key) || [] : [];
                            const isTodayCell = c.key === todayKey;
                            const isTodayWithDetails = isTodayCell && items.length > 0;
                            const columnIndex = i % 7;
                            const isHolidayColumn = calendarData.headerDays[columnIndex]?.isWeeklyHoliday;
                            const isHolidayCell = c.key ? (isHolidayDate(c.key) || isHolidayColumn) : false;
                            const holidayLabel = c.key ? getHolidayLabel(c.key) : '';
                            const cellClass = c.dayNum
                              ? isTodayWithDetails
                                ? 'border-green-500 bg-green-100/90 ring-2 ring-green-300/80 shadow-lg shadow-green-200/60'
                                : isTodayCell
                                ? 'border-green-300 bg-green-50/90 ring-1 ring-green-200/80'
                                : isHolidayCell
                                ? 'border-red-200/80 bg-red-50/80'
                                : `border-white/80 ${calendarColumnStyles[columnIndex].cell}`
                              : 'border-transparent bg-transparent';
                            const headerClass = isTodayCell
                              ? isTodayWithDetails
                                ? 'border-green-400 bg-green-200 text-green-950'
                                : 'border-green-200/80 bg-green-100/70 text-green-800'
                              : isHolidayCell
                              ? 'border-red-200/70 bg-red-100/60 text-red-700'
                              : 'border-blue-100/80 bg-blue-50/70 text-blue-700';
                            const badgeClass = isTodayCell
                              ? isTodayWithDetails
                                ? 'bg-green-700 text-white'
                                : 'bg-green-600 text-white'
                              : isHolidayCell
                              ? 'bg-red-600 text-white'
                              : 'bg-blue-600 text-white';
                            return (
                              <div
                                key={`c-${i}`}
                                data-calendar-column={columnIndex}
                                className={`${c.dayNum ? 'neu-flat relative z-10 min-h-[150px] rounded-[24px] border transition-transform duration-200 hover:-translate-y-0.5' : 'relative z-10 min-h-[150px] border-transparent'} flex flex-col overflow-hidden ${cellClass}`}
                              >
                                {c.dayNum ? (
                                  <>
                                    <div className={`neu-inset border-b px-3 py-2.5 ${headerClass}`}>
                                      <div className="flex items-center justify-between gap-2 text-[10px] font-black uppercase tracking-widest">
                                        <span>{dayLabel}</span>
                                        <div className="flex items-center gap-2">
                                          <span className="tabular-nums">{dateLabel}</span>
                                          <span className={`rounded-full px-2 py-0.5 text-[9px] shadow-sm ${badgeClass}`}>{items.length}</span>
                                        </div>
                                      </div>
                                    </div>
                                    {holidayLabel ? (
                                      <div className="px-3 pt-2 text-[11px] font-black uppercase tracking-wide text-red-700">
                                        {holidayLabel}
                                      </div>
                                    ) : null}
                                    <div className={`flex-1 space-y-2 overflow-y-auto p-3 custom-scrollbar ${isTodayWithDetails ? 'bg-green-50/90' : ''}`}>
                                      {items.length > 0 ? (
                                        items.map((it) => (
                                          <button
                                            key={it.id}
                                            id={`order-row-${it.id}`}
                                            onClick={() => handleCalendarOrderClick(it.id)}
                                            className={`neu-button w-full rounded-xl border p-2 text-left text-[10px] transition-all hover:-translate-y-px ${
                                              selectedCalendarOrderId === it.id
                                                ? 'border-blue-400 bg-blue-100/80 text-blue-950 ring-1 ring-blue-200'
                                                : isTodayWithDetails
                                                ? 'border-green-300 bg-white text-green-950 hover:border-green-500 hover:bg-green-100'
                                                : 'border-slate-200/80 bg-slate-50/80 text-gray-700 hover:border-blue-300 hover:bg-blue-50'
                                            }`}
                                          >
                                            <div className="font-black truncate">{it.quotationId || it.orderNumber || '-'}</div>
                                            <div className={`truncate text-[10px] ${isTodayWithDetails ? 'text-green-800/80' : 'text-gray-500'}`}>{it.clientName || '-'}</div>
                                          </button>
                                        ))
                                      ) : (
                                        <div className={`neu-inset rounded-xl p-2 text-center text-[10px] font-medium ${isTodayCell ? 'bg-green-100 text-green-800' : 'text-gray-400'}`}>{isAr ? 'لا توجد أوامر' : 'No orders'}</div>
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <div className="h-full" />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="neu-flat rounded-2xl bg-white/55 border border-white/40 overflow-hidden">
                        <table className="w-full border-collapse">
                          <thead>
                            <tr className="bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider">
                              <th className="p-2 border border-blue-700/40 text-center">{isAr ? 'التاريخ' : 'Date'}</th>
                              <th className="p-2 border border-blue-700/40 text-center">{isAr ? 'رقم الأمر' : 'Order'}</th>
                              <th className="p-2 border border-blue-700/40 text-center">{isAr ? 'العميل' : 'Client'}</th>
                              <th className="p-2 border border-blue-700/40 text-center">{isAr ? 'المندوب' : 'Rep'}</th>
                              <th className="p-2 border border-blue-700/40 text-center">{isAr ? 'رقم الفاتورة' : 'Invoice'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Array.from(calendarData.byDay.entries())
                              .sort(([a], [b]) => a.localeCompare(b))
                              .flatMap(([day, items]) =>
                                items.map((it, idx) => {
                                  const isTodayRow = day === todayKey;
                                  return (
                                    <tr 
                                      key={`${day}-${it.id}-${idx}`}
                                      id={`order-row-${it.id}`}
                                      onClick={() => handleCalendarOrderClick(it.id)}
                                      className={`cursor-pointer hover:bg-blue-50/30 transition-all ${
                                        selectedCalendarOrderId === it.id
                                          ? 'bg-blue-200 shadow-md'
                                          : isTodayRow ? 'bg-blue-50' : ''
                                      }`}
                                    >
                                      <td className="p-2 border border-gray-200/70 text-center text-[10px] font-black text-gray-700 tabular-nums">{day}</td>
                                      <td className="p-2 border border-gray-200/70 text-center text-[10px] font-black text-blue-700">{it.orderNumber}</td>
                                      <td className="p-2 border border-gray-200/70 text-center text-[10px] font-bold text-gray-700">{it.clientName}</td>
                                      <td className="p-2 border border-gray-200/70 text-center text-[10px] font-bold text-gray-600">{it.representative}</td>
                                      <td className="p-2 border border-gray-200/70 text-center text-[10px] font-black text-indigo-700">{it.invoiceNumber}</td>
                                    </tr>
                                  );
                                })
                              )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </motion.div>
                );
              })()
            }
          </AnimatePresence>        </div>
      ) : view === 'add' ? (
        <div className="fixed inset-0 z-[300] bg-slate-100 flex items-start justify-center p-1">
          <div className="w-full h-full bg-slate-100 overflow-auto rounded-none shadow-none" style={{maxHeight: '100vh'}}>
            <OrderForm 
              isAr={isAr}
              view={'add'}
              setView={setView}
              orderForm={orderForm}
              setOrderForm={setOrderForm}
              formErrors={formErrors}
              setFormErrors={setFormErrors}
              globalSections={globalSections}
              setGlobalSections={setGlobalSections}
              sections={sections}
              handlePrintOrderDetails={handlePrintOrderDetails}
              handleEmailOrder={handleEmailOrder}
              handleSendManualUpdate={handleSendManualUpdate}
              autoFillCurrentDate={autoFillCurrentDate}
              addNewItem={addNewItem}
              removeItem={removeItem}
              updateItem={updateItem}
              toggleGlobalSection={toggleGlobalSection}
              setShowSectionTasksModal={(sect) => {
                setSelectedSectionForTasks(sect);
                setView('section-tasks');
              }}
              formViewMode={formViewMode}
              setFormViewMode={setFormViewMode}
              handleSaveOrder={handleSaveOrder}
              handleExportOrderExcel={handleExportOrderExcel}
              calculateDaysLeft={calculateDaysLeft}
              permission={currentUser?.permissions.orders}
              isSavingOrder={isSavingOrder}
              getSectionDisplayName={getSectionDisplayName}
              saveFeedback={saveFeedback}
              setSaveFeedback={setSaveFeedback}
            />
          </div>
        </div>
      ) : (view === 'edit' || view === 'rep-details') ? (
        <OrderForm 
          isAr={isAr}
          view={view === 'rep-details' ? 'edit' : view}
          setView={setView}
          orderForm={orderForm}
          setOrderForm={setOrderForm}
          formErrors={formErrors}
          setFormErrors={setFormErrors}
          globalSections={globalSections}
          setGlobalSections={setGlobalSections}
          sections={sections}
          handlePrintOrderDetails={handlePrintOrderDetails}
          handleEmailOrder={handleEmailOrder}
          handleSendManualUpdate={handleSendManualUpdate}
          autoFillCurrentDate={autoFillCurrentDate}
          addNewItem={addNewItem}
          removeItem={removeItem}
          updateItem={updateItem}
          toggleGlobalSection={toggleGlobalSection}
          setShowSectionTasksModal={(sect) => {
            setSelectedSectionForTasks(sect);
            setView('section-tasks');
          }}
          formViewMode={formViewMode}
          setFormViewMode={setFormViewMode}
          handleSaveOrder={handleSaveOrder}
          handleExportOrderExcel={handleExportOrderExcel}
          calculateDaysLeft={calculateDaysLeft}
          permission={view === 'rep-details' ? 'view' : currentUser?.permissions.orders}
          isSavingOrder={isSavingOrder}
          getSectionDisplayName={getSectionDisplayName}
          saveFeedback={saveFeedback}
          setSaveFeedback={setSaveFeedback}
        />
      ) : view === 'section-tasks' ? (
        <SectionTasksView
          isAr={isAr}
          sectionName={selectedSectionForTasks!}
          orderForm={orderForm}
          setOrderForm={setOrderForm}
          onBack={() => setView(editingOrderId ? 'edit' : 'add')}
          getSectionDisplayName={getSectionDisplayName}
        />
      ) : (
        <OrderList 
          isAr={isAr}
          view={view}
          setView={setView}
          handleAddNewOrder={handleAddNewOrder}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          orderViewMode={orderViewMode}
          setOrderViewMode={setOrderViewMode}
          filterCounts={filterCounts}
          columnVisibility={orderTableColumnVisibility}
          filteredOrders={filteredOrders}
          paginatedOrders={ordersLoading || ordersData.length > 0 ? ordersData : undefined}
          totalOrders={ordersTotal}
          totalPages={ordersPages}
          currentPage={ordersPage}
          pageSize={ordersLimit}
          onPageChange={(page) => setOrdersPage(page)}
          isLoading={ordersLoading}
          setShowWorkersModal={setShowWorkersModal}
          refreshSections={refreshSections}
          handleStartItem={handleStartItem}
          handleTechnicianToggle={handleTechnicianToggle}
          handlePauseItem={handlePauseItem}
          handleCompleteItem={handleCompleteItem}
          handleCompleteItems={handleCompleteItems}
          handleMachineStatusChange={handleMachineStatusChange}
          handleSetSuggestedTime={handleSetSuggestedTime}
          handlePreviewSectionOrder={handlePrintOrderDetails}
          handleFullSectionOrderReport={handleFullOrderReport}
          sortBy={sortBy}
          sortOrder={sortOrder}
          expandedOrders={expandedOrders}
          toggleOrderExpansion={toggleOrderExpansion}
          handleEditOrder={handleEditOrder}
          handlePrintOrder={handlePrintOrder}
          handleEmailOrder={handleEmailOrder}
          handleSendManualUpdate={handleSendManualUpdate}
          handlePreviewOrder={handlePrintOrderDetails}
          handleOpenDeliveryNote={handleOpenDeliveryNote}
          handleOpenDeliveryRecords={handleOpenDeliveryRecords}
          onSaveDeliveryNote={handleSaveInlineDeliveryNote}
          handleViewPurchaseDetails={handleViewPurchaseDetails}
          onReceivePurchaseItem={(requestId, itemId) => {
            const request = purchaseRequests.find(req => req.id === requestId);
            if (request) openReceiveModalForItem(request, itemId);
          }}
          onIssuePurchaseItem={handleSupplyRequestIssueItem}
          onDeletePurchaseItem={handleDeleteSupplyRequestItem}
          handleDelayRequest={handleDelayRequest}
          handleIssueInvoice={handleIssueInvoice}
          handleFullOrderReport={handleFullOrderReport}
          formatOperationTime={formatOperationTime}
          products={products}
          getOrderPurchaseStatus={getOrderPurchaseStatus}
          calculateDaysLeft={calculateDaysLeft}
          setSectionFilter={setSectionFilter}
          setOrderFilter={setOrderFilter}
          setReturnToTabOnClose={setReturnToTabOnClose}
          getStatusColor={getStatusColor}
          getStatusLabel={getStatusLabel}
          getEffectiveOrderStatus={getEffectiveOrderStatus}
          getOrderProductionStages={getOrderProductionStages}
          calculateActualProgress={calculateActualProgress}
          formatDateTime={formatDateTime}
          handleDeliverOrder={handleDeliverOrder}
          handleActionPurchase={handleActionPurchase}
          createSupplyRequestOrder={showCreateSupplyModal}
          onCloseSupplyRequest={() => setShowCreateSupplyModal(null)}
          onSendSupplyRequest={handleConfirmCreateSupplyRequest}
          handleReturnToCompleted={handleReturnToCompleted}
          handleDeleteOrder={handleDeleteOrder}
          activeLocks={activeLocks}
          permission={currentUser?.permissions.orders}
          purchasesPermission={currentUser?.permissions.purchases}
          onStatusClick={setShowOrderStatusDetails}
          onStatusChange={handleManualOrderStatusChange}
          onClientClick={handleClientClick}
          getSectionDisplayName={getSectionDisplayName}
          selectedOrderId={selectedCalendarOrderId}
          setSelectedOrderId={setSelectedCalendarOrderId}
        />
      )}

      {/* Modals */}
      <AnimatePresence>
        {/* EmployeesBySectionModal removed as it is now an internal view */}
      </AnimatePresence>

      <OrderModals 
        isAr={isAr}
        showSectionTasksModal={showSectionTasksModal}
        setShowSectionTasksModal={setShowSectionTasksModal}
        showInvoiceModal={showInvoiceModal}
        setShowInvoiceModal={setShowInvoiceModal}
        editingDeliveryTs={editingDeliveryTs}
        setEditingDeliveryTs={setEditingDeliveryTs}
        showWorkersModal={showWorkersModal}
        setShowWorkersModal={setShowWorkersModal}
        showTimeModal={showTimeModal}
        setShowTimeModal={setShowTimeModal}
        showPurchaseDetailsModal={showPurchaseDetailsModal}
        setShowPurchaseDetailsModal={setShowPurchaseDetailsModal}
        orderForm={orderForm}
        setOrderForm={setOrderForm}
        invoiceNumberInput={invoiceNumberInput}
        setInvoiceNumberInput={setInvoiceNumberInput}
        confirmDeliveryWithInvoice={confirmDeliveryWithInvoice}
        onIssueInvoice={handleIssueInvoiceFromModal}
        invoiceIssued={invoiceIssued}
        invoiceProcessing={isInvoiceProcessing}
        handleUpdateDeliveryDate={handleUpdateDeliveryDate}
        sectionFilter={sectionFilter}
        employees={employees}
        attendance={attendance}
        handleAssignWorker={handleAssignWorker}
        suggestedHours={suggestedHours}
        setSuggestedHours={setSuggestedHours}
        suggestedMinutes={suggestedMinutes}
        setSuggestedMinutes={setSuggestedMinutes}
        handleSaveSuggestedTime={handleSaveSuggestedTime}
        selectedOrderForPurchases={selectedOrderForPurchases}
        purchaseRequests={purchaseRequests}
        products={products}
        handleToggleReceivedInOrder={handleToggleReceivedInOrder}
        onViewRequest={handleViewRequestDetails}
        handleEmailRequest={handleEmailRequest}
        showOrderStatusDetails={showOrderStatusDetails}
        setShowOrderStatusDetails={setShowOrderStatusDetails}
        costDetailsOrder={showCostDetailsOrder}
        setCostDetailsOrder={setShowCostDetailsOrder}
        formatDateTime={formatDateTime}
        getSectionDisplayName={getSectionDisplayName}
      />

      {/* Receive Modal (same as Purchases) */}
      {showReceiveModal && (
        <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-[99999] p-4 backdrop-blur-sm overflow-y-auto pt-10">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0, y: -20 }} 
            animate={{ scale: 1, opacity: 1, y: 0 }} 
            className="neu-flat w-full max-w-2xl rounded-3xl p-8 bg-white mb-10 z-[99999]"
          >
            <h2 className="text-2xl font-bold text-gray-700 mb-6 flex items-center gap-3">
              <PackageCheck className="text-emerald-500" />
              {isAr ? 'استلام صنف للمخزن' : 'Receive Item to Inventory'}
            </h2>
            <form onSubmit={handleReceiveItems} className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2 relative md:col-span-2">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'اسم الصنف' : 'Item Name'}</label>
                <input 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={receiveData.itemName || ''} 
                  onChange={e => setReceiveData({...receiveData, itemName: e.target.value})}
                  placeholder={isAr ? "ابحث عن صنف..." : "Search item..."}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                  required
                />
                {showSuggestions && receiveData.itemName && products.filter(p => p && p.name && p.name.toLowerCase().includes(receiveData.itemName.toLowerCase())).length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-2 neu-flat rounded-2xl overflow-hidden z-10 bg-white shadow-xl max-h-48 overflow-y-auto">
                    {products
                      .filter(p => p.name.toLowerCase().includes(receiveData.itemName.toLowerCase()))
                      .slice(0, 5)
                      .map(p => (
                        <button 
                          key={p.id}
                          type="button"
                          onClick={() => setReceiveData({
                            ...receiveData, 
                            itemName: p.name,
                            unit: p.unit || '',
                            unitPrice: p.cost || 0,
                            tax: settings.defaultTax
                          })}
                          className="w-full p-3 text-right hover:bg-emerald-50 font-bold text-gray-600 border-b border-gray-50 last:border-none"
                        >
                          {p.name}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'الكمية المستلمة' : 'Received Quantity'}</label>
                <input 
                  type="number"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-black text-blue-600 text-xl text-center" 
                  value={receiveData.quantity || ''} 
                  onChange={e => setReceiveData({...receiveData, quantity: Number(e.target.value)})}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'الوحدة' : 'Unit'}</label>
                <input 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={receiveData.unit || ''} 
                  onChange={e => setReceiveData({...receiveData, unit: e.target.value})}
                  placeholder={isAr ? "مثال: متر، حبة، كجم" : "e.g. Meter, Piece, Kg"}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'سعر الوحدة' : 'Unit Price'}</label>
                <input 
                  type="number"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={receiveData.unitPrice || ''} 
                  onChange={e => setReceiveData({...receiveData, unitPrice: Number(e.target.value)})}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'رقم الفاتورة' : 'Invoice Number'}</label>
                <input 
                  type="text"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={receiveData.invoiceNumber || ''} 
                  onChange={e => setReceiveData({...receiveData, invoiceNumber: e.target.value})}
                  placeholder={isAr ? "رقم فاتورة المشتريات" : "Purchase Invoice Number"}
                />
              </div>

              <div className="space-y-2 relative">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'اسم المورد (اختياري)' : 'Supplier Name (Optional)'}</label>
                <input 
                  type="text"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  placeholder={isAr ? 'ابحث عن مورد...' : 'Search for supplier...'}
                  value={receiveData.supplierName || ''} 
                  onChange={e => setReceiveData({...receiveData, supplierName: e.target.value})}
                  onFocus={() => setShowSupplierSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSupplierSuggestions(false), 200)}
                />
                {showSupplierSuggestions && receiveData.supplierName && clients.filter(c => c.type === 'supplier' && c.name.toLowerCase().includes(receiveData.supplierName.toLowerCase()) && c.name.toLowerCase() !== receiveData.supplierName.toLowerCase()).length > 0 && (
                  <div className="absolute z-50 w-full mt-2 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden max-h-48 overflow-y-auto">
                    {clients
                      .filter(c => c.type === 'supplier' && c.name.toLowerCase().includes(receiveData.supplierName.toLowerCase()) && c.name.toLowerCase() !== receiveData.supplierName.toLowerCase())
                      .map(s => (
                        <button
                          key={s.id}
                          type="button"
                          className="w-full p-4 text-right hover:bg-gray-50 font-bold text-gray-700 border-b border-gray-50 last:border-none transition-colors"
                          onClick={() => setReceiveData({ ...receiveData, supplierName: s.name })}
                        >
                          {s.name}
                        </button>
                      ))
                    }
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'الضريبة (%)' : 'Tax (%)'}</label>
                <input 
                  type="number"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-400 bg-gray-100/50 cursor-not-allowed" 
                  value={settings.defaultTax} 
                  readOnly
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'الاجمالي' : 'Total'}</label>
                <div className="w-full p-4 neu-inset rounded-2xl bg-gray-50 font-black text-blue-600 text-center text-xl">
                  {(() => {
                    const qty = receiveData.quantity || 0;
                    const price = receiveData.unitPrice || 0;
                    const taxRate = receiveData.tax || settings.defaultTax || 0;
                    const taxAmount = (qty * price) * (taxRate / 100);
                    const total = (qty * price) + taxAmount;
                    return `${total.toFixed(2)} ${settings.currency}`;
                  })()}
                </div>
              </div>

              <div className="flex gap-4 pt-4 md:col-span-2">
                <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-emerald-600 font-black text-lg">
                  {isAr ? 'تأكيد الاستلام' : 'Confirm Receipt'}
                </button>
                <button type="button" onClick={() => setShowReceiveModal(false)} className="flex-1 p-4 neu-button rounded-2xl text-gray-400 font-bold">
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      <div id="orders-export-container" data-pdf-orientation="landscape" style={{ position: 'fixed', left: -10000, top: 0, width: '297mm', display: exportOrdersPDF ? 'flex' : 'none' }} aria-hidden>
        {(ordersExportPageRanges ?? [{ start: 0, end: filteredOrders.length }]).map((pageRange, pageIndex) => {
          const isMeasuring = ordersExportPageRanges === null;
          return (
          <PrintPageLayout
            key={`orders-export-page-${pageIndex}`}
            title={isAr ? 'تصدير أوامر التشغيل' : 'Operation Orders Export'}
            color="blue"
            isAr={isAr}
            isNested={isMeasuring}
            className={isMeasuring ? 'orders-export-measure-page' : 'orders-export-page pdf-page'}
            pageNumber={isMeasuring ? undefined : pageIndex + 1}
            pageCount={isMeasuring ? undefined : ordersExportPageRanges?.length}
            customHeader={
              <div className="orders-export-document-header" dir={isAr ? 'rtl' : 'ltr'}>
                <div>
                  <h1>{isAr ? 'تصدير أوامر التشغيل' : 'Operation Orders Export'}</h1>
                  <p>{settings.companyName || 'Zanoun'}</p>
                </div>
                {settings.logo && <img src={settings.logo} alt={settings.companyName || 'Zanoun'} />}
              </div>
            }
            customFooter={
              <div className="orders-export-document-footer" dir={isAr ? 'rtl' : 'ltr'}>
                <span>{isAr ? 'تم الإنشاء بواسطة:' : 'Generated by:'} {currentUser?.username || 'System'}</span>
                <span>{isAr ? `صفحة ${pageIndex + 1} من ${ordersExportPageRanges?.length ?? 1}` : `Page ${pageIndex + 1} of ${ordersExportPageRanges?.length ?? 1}`}</span>
                <span>{new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US')}</span>
              </div>
            }
          >
            <div className="neu-flat rounded-2xl overflow-hidden mb-8 bg-white text-black" style={{ padding: '8px' }}>
              <table className="orders-export-table w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'} style={{ fontSize: '8px', borderSpacing: 0, width: '100%', tableLayout: 'fixed' }}>
                <colgroup>
                  {[3, 3, 4, 5, 5, 5, 5, 4, 13, 2, 2, 5, 5, 4, 6, 6, 8, 6, 9].map((width, index) => (
                    <col key={`orders-export-column-${index}`} style={{ width: `${width}%` }} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="bg-blue-600 text-white">
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">#</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{t('orders.type')}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{t('orders.status')}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{isAr ? <span>رقم<br/>أمر التشغيل</span> : <span>Order<br/>Number</span>}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{isAr ? <span>رقم<br/>عرض السعر</span> : <span>Quotation<br/>Number</span>}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{isAr ? <span>اسم<br/>المندوب</span> : <span>Representative<br/>Name</span>}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{t('orders.client')}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{t('orders.quantity')}</th>
                    <th className={`p-2 text-[8px] font-black uppercase border border-blue-700 whitespace-pre-line ${isAr ? 'text-right' : 'text-left'}`}>{isAr ? 'الأصناف' : 'Items'}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{isAr ? 'م' : 'M'}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{isAr ? 'ت' : 'T'}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{isAr ? <span>تاريخ<br/>التسجيل</span> : <span>Registration<br/>Date</span>}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{isAr ? <span>تاريخ<br/>التسليم</span> : <span>Deadline<br/>Date</span>}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{isAr ? 'الانجاز' : 'Completion'}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{isAr ? 'التكاليف' : 'Costs'}</th>
                    <th className="p-2 text-[8px] font-black uppercase text-center border border-blue-700 whitespace-nowrap">{t('orders.purchases')}</th>
                    <th className={`p-2 text-[8px] font-black uppercase border border-blue-700 whitespace-pre-line ${isAr ? 'text-right' : 'text-left'}`}>{isAr ? 'اصناف التوريد' : 'Supply Items'}</th>
                    <th className={`p-2 text-[8px] font-black uppercase border border-blue-700 whitespace-pre-line ${isAr ? 'text-right' : 'text-left'}`}>{isAr ? 'التوريد' : 'Supply'}</th>
                    <th className={`p-2 text-[8px] font-black uppercase border border-blue-700 whitespace-pre-line ${isAr ? 'text-right' : 'text-left'}`}>{t('orders.stages')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.slice(pageRange.start, pageRange.end).map((o: any, pageOrderIndex: number) => {
                    const idx = pageRange.start + pageOrderIndex;
                    const items = o.items || [];
                      const purchaseInfo = getOrderPurchaseStatus(o.id || '');
                    const stageEntries = Object.entries(getOrderProductionStages(o));
                    const stageLines = stageEntries.length > 0 ? stageEntries.map(([sect, stat]) => {
                      const percent = stat.total > 0 ? Math.round((stat.done / stat.total) * 100) : 0;
                      return `${getSectionDisplayName(sect)} (${percent}%)`;
                    }).join(' | ') : '-';

                    const itemLines = items.length > 0 ? items.map((it: any, itemIdx: number) => {
                      const completedCount = (it.sections || []).filter((sect: string) => it.statusPerSection?.[sect] === 'completed').length;
                      const totalCount = (it.sections || []).length;
                      const icon = (totalCount > 0 && completedCount === totalCount) ? '☑' : '☐';
                      const itemName = it.itemName || it.name || '-';
                      return `${icon} ${itemName}${it.unit ? ` (${it.unit})` : ''}`;
                    }).join('\n') : '-';

                    const mLines = items.length > 0 ? items.map((it: any) => it.isPurchaseMarked ? '☑' : '☐').join('\n') : '-';
                    const tLines = items.length > 0 ? items.map((it: any) => {
                      const completedCount = (it.sections || []).filter((sect: string) => it.statusPerSection?.[sect] === 'completed').length;
                      const totalCount = (it.sections || []).length;
                      return (totalCount > 0 && completedCount === totalCount) ? '☑' : '☐';
                    }).join('\n') : '-';

                    const recordedPercent = calculateActualProgress(o);

                    const supplyItemsSummary = purchaseInfo.items.length > 0
                      ? purchaseInfo.items.map((item: any) => `${item.quantity ?? '-'} - ${item.itemName || item.name || '-'}`).join('\n')
                      : (isAr ? 'لا توجد' : 'None');

                    const supplyItemsStatusSummary = purchaseInfo.items.length > 0
                      ? purchaseInfo.items.map((item: any) => {
                        return item.isReceived ? (isAr ? 'مستلم' : 'Received')
                          : item.status === 'available' ? (isAr ? 'متوفر' : 'Available')
                          : item.status === 'partial' ? (isAr ? 'جزئي' : 'Partial')
                          : item.status === 'not_available' ? (isAr ? 'غير متوفر' : 'Not Available')
                          : (isAr ? 'قيد الانتظار' : 'Pending');
                      }).join('\n')
                      : (isAr ? 'لا توجد' : 'None');

                    const purchaseSummary = purchaseInfo.status === 'none'
                      ? (isAr ? 'بدون مشتريات' : 'No Purchases')
                      : `${purchaseInfo.items.length} ${isAr ? 'عنصر' : 'items'} - ${purchaseInfo.totalCost?.toLocaleString() || 0}`;

                    const formatDateOnly = (d: any) => {
                      if (!d) return '-';
                      try {
                        if (typeof d === 'string') {
                          if (d.indexOf('T') !== -1) return d.split('T')[0];
                          if (d.indexOf(' ') !== -1) return d.split(' ')[0];
                        }
                        const dt = new Date(d);
                        if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
                      } catch (e) {
                        // fallthrough
                      }
                      return String(d || '-');
                    };

                    const orderCost = typeof o._exportCost === 'number' ? o._exportCost : getAnalysis ? getAnalysis(o).totalCost : undefined;
                    const costPercent = (o.quotationTotal && orderCost != null && o.quotationTotal > 0)
                      ? Math.round((orderCost / o.quotationTotal) * 100)
                      : 0;
                    return (
                      <tr key={`export-order-${o.id}`} className="border-b border-gray-100">
                        <td className="p-2 text-[8px] text-center border border-gray-200">{idx + 1}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">
                          <span className={`order-type-pill rounded-md border text-[8px] font-black uppercase ${o.orderType === 'sample' ? 'bg-orange-100 text-orange-700 border-orange-200' : 'bg-blue-100 text-blue-700 border-blue-200'}`}>
                            <span className="order-type-pill-label">{o.orderType === 'sample' ? t('orders.sample') : (isAr ? 'طلبية' : t('orders.order'))}</span>
                          </span>
                        </td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{(() => {
                          switch (o.status) {
                            case 'pending': return isAr ? 'قيد الانتظار' : 'Pending';
                            case 'in_progress': return isAr ? 'قيد التنفيذ' : 'In Progress';
                            case 'completed': return isAr ? 'مكتمل' : 'Completed';
                            case 'delivered': return isAr ? 'مُسلّم' : 'Delivered';
                            case 'delayed': return isAr ? 'متأخر' : 'Delayed';
                            default: return o.status || '-';
                          }
                        })()}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{o.orderNumber || o.id || '-'}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{o.quotationId || '-'}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{o.representative || '-'}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{o.clientName || '-'}</td>
                        <td className="p-2 text-[8px] text-left border border-gray-200 whitespace-pre-line">{items.length > 0 ? items.map((it: any) => {
                          const completedQty = getFinishedQuantityAcrossSections(it, Number(it.quantity) || 0);
                          const registered = it.quantity ?? '-';
                          return `${registered}${completedQty > 0 ? `///${completedQty}` : ''}`;
                        }).join('\n') : '-'}</td>
                        <td className={`p-2 text-[8px] border border-gray-200 whitespace-pre-line ${isAr ? 'text-right' : 'text-left'}`}>{itemLines}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200 whitespace-pre-line">{mLines}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200 whitespace-pre-line">{tLines}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{formatDateOnly(o.registrationDate || o.createdAt || '-')}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{formatDateOnly(o.deadline || '-')}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{`${recordedPercent}%`}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{orderCost != null ? `${orderCost.toLocaleString()} (${costPercent}%)` : '-'}</td>
                        <td className="p-2 text-[8px] text-center border border-gray-200">{purchaseSummary}</td>
                        <td className={`p-2 text-[8px] border border-gray-200 whitespace-pre-line ${isAr ? 'text-right' : 'text-left'}`}>{supplyItemsSummary}</td>
                        <td className={`p-2 text-[8px] border border-gray-200 whitespace-pre-line ${isAr ? 'text-right' : 'text-left'}`}>{supplyItemsStatusSummary}</td>
                        <td className={`p-2 text-[8px] border border-gray-200 whitespace-pre-line ${isAr ? 'text-right' : 'text-left'}`}>{stageLines || '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </PrintPageLayout>
          );
        })}
      </div>

      {/* Delay Request Modal */}
      <AnimatePresence>
        {showDelayRequestModal && (
          <div className="fixed inset-0 z-[100] flex items-start justify-center p-4 bg-black/40 backdrop-blur-sm overflow-y-auto pt-10">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-md overflow-hidden border border-white/20 mb-10"
            >
              <div className="p-6 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-black text-gray-800 flex items-center gap-2">
                    <Activity className="text-orange-500" size={20} />
                    {t('orders.requestDeliveryDelay')}
                  </h3>
                  <button onClick={() => setShowDelayRequestModal(null)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                    <X size={20} className="text-gray-400" />
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-black text-gray-500 uppercase mb-1 px-1">
                      {t('orders.reason')}
                    </label>
                    <textarea
                      value={delayReason}
                      onChange={(e) => setDelayReason(e.target.value)}
                      placeholder={t('orders.typeReasonHere')}
                      className="w-full p-3 rounded-2xl neu-inset bg-gray-50 text-sm min-h-[100px] focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-500 uppercase mb-1 px-1">
                      {t('orders.requestedDuration')}
                    </label>
                    <input
                      type="text"
                      value={delayDuration}
                      onChange={(e) => setDelayDuration(e.target.value)}
                      placeholder={t('orders.exampleDuration')}
                      className="w-full p-3 rounded-2xl neu-inset bg-gray-50 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setShowDelayRequestModal(null)}
                    className="flex-1 py-3 rounded-2xl font-black text-gray-500 hover:bg-gray-50 transition-colors"
                  >
                    {t('orders.cancel')}
                  </button>
                  <button
                    onClick={submitDelayRequest}
                    disabled={isSubmittingDelay}
                    className="flex-1 py-3 rounded-2xl font-black text-white bg-orange-500 shadow-lg shadow-orange-500/30 hover:bg-orange-600 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isSubmittingDelay ? (
                      <RefreshCw size={18} className="animate-spin" />
                    ) : (
                      <>
                        <ArrowRight size={18} className={isAr ? 'rotate-180' : ''} />
                        {t('orders.sendRequest')}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>



      <AnimatePresence>
        {showEmailSelection && (
          <div className="fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[210] p-4 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.9, opacity: 0 }}
              className="neu-flat w-full max-w-md rounded-3xl p-8 bg-white"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold text-gray-700 flex items-center gap-2">
                  <ShoppingCart className="text-blue-500" />
                  {isAr ? 'إرسال طلب توريد خامات' : 'Send Materials Supply Request'}
                </h3>
                <button onClick={() => setShowEmailSelection(false)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-6">
                <p className="text-gray-500 text-sm font-medium">
                  {isAr ? 'يرجى اختيار وجهة الإرسال:' : 'Please choose the destination:'}
                </p>

                <div className="grid grid-cols-1 gap-4">
                  <button 
                    onClick={() => setEmailSelectionType('registered')}
                    className={`p-4 rounded-2xl border-2 transition-all flex items-center gap-4 ${
                      emailSelectionType === 'registered' ? 'border-blue-500 bg-blue-50' : 'border-transparent bg-gray-50 hover:bg-gray-100'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      emailSelectionType === 'registered' ? 'border-blue-500' : 'border-gray-300'
                    }`}>
                      {emailSelectionType === 'registered' && <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />}
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-gray-700">{isAr ? 'إيميل المدير المسجل' : 'Registered Manager Email'}</div>
                      <div className="text-xs text-gray-400">
                        {settings.purchasingManagerEmail || settings.generalManagerEmail || (isAr ? 'غير مسجل' : 'Not registered')}
                      </div>
                    </div>
                  </button>

                  <button 
                    onClick={() => setEmailSelectionType('new')}
                    className={`p-4 rounded-2xl border-2 transition-all flex items-center gap-4 ${
                      emailSelectionType === 'new' ? 'border-blue-500 bg-blue-50' : 'border-transparent bg-gray-50 hover:bg-gray-100'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      emailSelectionType === 'new' ? 'border-blue-500' : 'border-gray-300'
                    }`}>
                      {emailSelectionType === 'new' && <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />}
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-gray-700">{isAr ? 'إيميل جديد' : 'New Email'}</div>
                      <div className="text-xs text-gray-400">{isAr ? 'إدخال إيميل يدوي' : 'Enter email manually'}</div>
                    </div>
                  </button>
                </div>

                {emailSelectionType === 'new' && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    className="space-y-2"
                  >
                    <label className="text-xs font-bold text-gray-400 px-1">{isAr ? 'البريد الإلكتروني الجديد' : 'New Email Address'}</label>
                    <input 
                      type="email"
                      value={customEmail}
                      onChange={(e) => setCustomEmail(e.target.value)}
                      placeholder="zanounsystems@gmail.com"
                      className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700"
                    />
                  </motion.div>
                )}

                <div className="flex gap-4 pt-4">
                  <button 
                    onClick={proceedToEmailModal}
                    className="flex-1 py-4 bg-blue-500 text-white rounded-2xl font-bold shadow-lg shadow-blue-200 hover:bg-blue-600 transition-all"
                  >
                    {isAr ? 'متابعة' : 'Continue'}
                  </button>
                  <button 
                    onClick={() => setShowEmailSelection(false)}
                    className="flex-1 py-4 bg-gray-100 text-gray-500 rounded-2xl font-bold hover:bg-gray-200 transition-all"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <EmailModal 
        isOpen={showEmailModal}
        onClose={() => {
          setShowEmailModal(false);
          setEmailTargetRequest(null);
          setEmailTargetOrder(null);
          setIsManualUpdateMode(false);
          setManualUpdateRecipient('');
        }}
        onSend={confirmSendEmail}
        initialRecipient={
          isManualUpdateMode 
            ? manualUpdateRecipient 
            : (emailSelectionType === 'new' 
                ? customEmail 
                : (emailTargetRequest 
                    ? (settings.purchasingManagerEmail || settings.generalManagerEmail || clients.find(c => c && c.name === emailTargetRequest.clientName)?.email || '')
                    : (clients.find(c => c && c.name === emailTargetOrder?.clientName)?.email || '')
                  )
              )
        }
        initialBody={isManualUpdateMode ? (isAr ? 'يرجى كتابة رسالتك هنا...' : 'Please write your message here...') : t('emailDefaultBody')}
        subject={
          isManualUpdateMode 
            ? (isAr ? `تحديث أمر التشغيل #${emailTargetOrder?.orderNumber}` : `Order Update #${emailTargetOrder?.orderNumber}`)
            : (emailTargetRequest 
                ? (t('orders.materialsSupplyRequest') + " #" + emailTargetRequest.id)
                : (t('orders.orderDetails') + " #" + (emailTargetOrder?.quotationId || emailTargetOrder?.id))
              )
        }
        attachmentName={isManualUpdateMode ? '' : (emailTargetRequest ? `Purchase_Request_${emailTargetRequest.id}.pdf` : `Order_${emailTargetOrder?.id}.pdf`)}
        previewUrl={isManualUpdateMode ? undefined : previewUrl || undefined}
      />

      {/* Hidden Printable Elements for PDF Generation */}
      <div className="fixed top-[-9999px] left-[-9999px] opacity-0 pointer-events-none">
        {emailTargetOrder && (
          <div id="printable-order-container">
            <PrintView type="order" data={emailTargetOrder} isAr={isAr} />
          </div>
        )}
        {emailTargetRequest && (
          <div id="printable-request-container">
            <PrintView type="request" data={emailTargetRequest} isAr={isAr} />
          </div>
        )}
      </div>
    </div>
  );
};

export default Orders;
