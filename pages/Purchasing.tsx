
import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useApp, useAppData, useAppFilters} from '../AppContext';
import { motion, AnimatePresence } from 'framer-motion';
import DisplayFilterSelect from '../components/common/DisplayFilterSelect';
import { DateRangeFilter } from '../components/common/DateRangeFilter';
import { useTableToolbar } from '../components/common/TableToolbar';
import { 
  ArrowUpDown,
  ArrowDownToLine,
  Plus, 
  Search, 
  ShoppingBag, 
  Package,
  Calendar,
  CalendarRange,
  ChevronDown,
  Trash2,
  CheckCircle,
  XCircle,
  Clock,
  Send,
  FileSpreadsheet,
  Hash,
  User as UserIcon,
  Filter,
  CheckCircle2,
  AlertCircle,
  Eye,
  Edit3,
  X,
  Save,
  Mail,
  FileText,
  Download,
  Square,
  CheckSquare,
  ClipboardCheck,
  PackageCheck,
  Layers,
  Calculator,
  DollarSign,
  RefreshCw,
  Settings as SettingsIcon,
  Truck,
  ArrowRightLeft,
  BellOff
} from 'lucide-react';
import { useClickOutside } from '../hooks/useClickOutside';
import { PurchaseRequest, PurchaseRequestItem, OperationOrder, Product, PurchaseOrder, PurchaseOrderItem, MaterialPrice } from '../types';
import { dbService } from '../dbService';
import { generateId } from '../utils';
import { soundService } from '../soundService';
import { reportingService } from '../services/reportingService';
import { pdfService } from '../services/pdfService';
import EmailModal from '../components/EmailModal';
import { PrintView } from '../components/PrintViews';
import { SupplyRequestDetailsView } from '../components/purchases/SupplyRequestDetailsView';
import { PurchaseOrderDetailsView } from '../components/purchasing/PurchaseOrderDetailsView';
import { AutocompleteInput } from '../components/orders/OrderInputs';
import { ExcelSheetView } from '../components/ExcelSheetView';
import { toast } from 'sonner';
import { isDateWithinRange } from '../src/utils/dateRange';
import { getPurchaseOrderRepresentative, getPurchaseRequestRepresentative } from '../src/lib/orderSupplyRequests';
import ManagerEmailToggle from '../components/ManagerEmailToggle';
import { getStatusColorClass } from '../utils/statusColors';
const Purchasing: React.FC = () => {
  const { settings, updateSettings, user, setDateRange, refreshPurchaseOrders, refreshProducts, refreshPurchaseRequests, addNotification, isAr, setHasUnseenPurchasing, setHasUnseenPurchases, setPreviewData, setActiveTab, setPurchaseRequestToViewId, setPurchaseReceivePrefill, setReturnToTabOnClose, setPageTitleContent, setSubHeaderContent, setSubHeaderActions, confirm, savePurchaseOrder, savePurchaseRequest, saveOperationOrder, refreshOperationOrders, resendPurchaseOrderEmail, emitDataUpdated, setSettingsInitialTab, setShowManagersModal, setManagerSelectionCallback, setIsTitleBarHidden, setIsFiltersBarHidden } = useApp();
  const { purchaseOrders, products, purchaseRequests, operationOrders, clients, materialPrices } = useAppData();
  const { dateRange } = useAppFilters();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const dateFilterRef = useRef<HTMLDivElement>(null!);
  const [activePurchaseTab, setActivePurchaseTab] = useState<'orders' | 'items'>('orders');
  const [itemsViewFilter, setItemsViewFilter] = useState<'all' | 'waiting' | 'received'>('waiting');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all'|'pending'|'sent'|'finished'>('all');
  const [sortOrder, setSortOrder] = useState<'newest'|'oldest'>('newest');
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<PurchaseRequest | null>(null);

  useClickOutside(dateFilterRef, () => setShowDateDropdown(false));
  const [viewMode, setViewMode] = useState<'standard' | 'sheet'>('standard');

  const orderExcelData = useMemo(() => {
    if (!selectedOrder) return { headers: [], rows: [] };
    
    const headers = isAr 
      ? ['حالة الصنف', 'الكمية', 'الوحدة', 'الصنف', 'تاريخ الاستلام']
      : ['Status', 'Qty', 'Unit', 'Item', 'Received Date'];
      
    const rows = selectedOrder.items.map(item => [
      item.isIssued ? (isAr ? 'تم' : 'Done') : (isAr ? 'منتظر' : 'Wait'),
      item.quantity,
      item.unit || '-',
      item.itemName,
      item.issuedAt || '-'
    ]);
    
    return { headers, rows };
  }, [selectedOrder, isAr]);

  useEffect(() => {
    if (selectedOrder || selectedRequest) {
      setIsTitleBarHidden(true);
      setIsFiltersBarHidden(true);
    } else {
      setIsTitleBarHidden(false);
      setIsFiltersBarHidden(false);
    }
    
    return () => {
      setIsTitleBarHidden(false);
      setIsFiltersBarHidden(false);
    };
  }, [selectedOrder, selectedRequest, setIsTitleBarHidden, setIsFiltersBarHidden]);

  const orderMetadata = useMemo(() => {
    if (!selectedOrder) return [];
    return [
      { label: isAr ? 'رقم أمر التشغيل' : 'Order No.', value: selectedOrder.orderNumber || '-' },
      { label: isAr ? 'العميل' : 'Client', value: selectedOrder.clientName || '-' },
      { label: isAr ? 'التاريخ' : 'Date', value: selectedOrder.date || '-' },
      { label: isAr ? 'الحالة' : 'Status', value: selectedOrder.status || '-' }
    ];
  }, [selectedOrder, isAr]);

  const requestExcelData = useMemo(() => {
    if (!selectedRequest) return { headers: [], rows: [] };
    
    const headers = isAr 
      ? ['حالة الصنف', 'الكمية', 'الوحدة', 'الصنف', 'إجمالي التكلفة', 'تاريخ الاستلام']
      : ['Status', 'Qty', 'Unit', 'Item', 'Total Cost', 'Dispense Date'];
      
    const rows = selectedRequest.items.map(item => [
      item.isReceived ? (isAr ? 'تم' : 'Done') : (isAr ? 'منتظر' : 'Wait'),
      item.quantity,
      item.unit || '-',
      item.itemName,
      (item.totalCost || 0).toFixed(2),
      item.issuedAt || '-'
    ]);
    
    return { headers, rows };
  }, [selectedRequest, isAr]);

  const requestMetadata = useMemo(() => {
    if (!selectedRequest) return [];
    return [
      { label: isAr ? 'رقم أمر التشغيل' : 'Order No.', value: selectedRequest.orderNumber || '-' },
      { label: isAr ? 'رقم عرض السعر' : 'Quotation No.', value: selectedRequest.quotationId || '-' },
      { label: isAr ? 'العميل' : 'Client', value: selectedRequest.clientName || '-' },
      { label: isAr ? 'المندوب' : 'Representative', value: getPurchaseRequestRepresentative(selectedRequest, operationOrders) || '-' },
      { label: isAr ? 'تاريخ الطلب' : 'Request Date', value: selectedRequest.date || '-' },
      { label: isAr ? 'الحالة' : 'Status', value: selectedRequest.status || '-' }
    ];
  }, [selectedRequest, isAr, operationOrders]);
  
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [showManagerSettings, setShowManagerSettings] = useState(false);
  const [managerData, setManagerData] = useState({
    name: settings.purchasingManagerName || '',
    phone: settings.purchasingManagerPhone || '',
    email: settings.purchasingManagerEmail || '',
    notifyOnNewRequest: settings.notifyPurchasingOnNewRequest || false,
    emailAutomationEnabled: settings.emailAutomationEnabled || false
  });

  const itemNameSuggestions = useMemo(() => {
    const names = new Set<string>();
    materialPrices.forEach(mp => {
      if (mp.materialName) names.add(mp.materialName);
    });
    products.forEach(product => {
      if (product.name) names.add(product.name);
    });
    return Array.from(names);
  }, [materialPrices, products]);

  const supplierNameSuggestions = useMemo(() => {
    const names = new Set<string>();
    clients.filter(c => c.type === 'supplier').forEach(supplier => {
      if (supplier.name) names.add(supplier.name);
    });
    return Array.from(names);
  }, [clients]);

  useEffect(() => {
    if (showManagerSettings) {
      setManagerData({
        name: settings.purchasingManagerName || '',
        phone: settings.purchasingManagerPhone || '',
        email: settings.purchasingManagerEmail || '',
        notifyOnNewRequest: settings.notifyPurchasingOnNewRequest || false,
        emailAutomationEnabled: settings.emailAutomationEnabled || false
      });
    }
  }, [showManagerSettings, settings]);

  const handleSaveManagerSettings = () => {
    updateSettings({
      purchasingManagerName: managerData.name,
      purchasingManagerPhone: managerData.phone,
      purchasingManagerEmail: managerData.email,
      notifyPurchasingOnNewRequest: managerData.notifyOnNewRequest,
      emailAutomationEnabled: managerData.emailAutomationEnabled
    });
    setShowManagerSettings(false);
    toast.success(isAr ? 'تم حفظ إعدادات مدير المشتريات' : 'Purchasing manager settings saved');
  };
  const [receiveData, setReceiveData] = useState({ 
    itemName: '', 
    quantity: 0,
    unit: 'حبة',
    unitPrice: 0,
    tax: 0,
    orderId: '',
    itemId: '',
    supplierName: '',
    invoiceNumber: ''
  });

  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showSupplierSuggestions, setShowSupplierSuggestions] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    soundService.playActive();
    await refreshPurchaseOrders();
    await refreshPurchaseRequests();
    await refreshProducts();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter(o => {
      const searchLower = searchTerm.toLowerCase();
      const relatedRequest = purchaseRequests.find(pr => pr.id === o.requestId);
      
      const matchesSearch = o.id.toLowerCase().includes(searchLower) || 
                            (o.clientName && o.clientName.toLowerCase().includes(searchLower)) ||
                            (relatedRequest?.quotationId && relatedRequest.quotationId.toLowerCase().includes(searchLower)) ||
                            (relatedRequest && getPurchaseRequestRepresentative(relatedRequest, operationOrders).toLowerCase().includes(searchLower)) ||
                            o.items.some(i => i.itemName.toLowerCase().includes(searchLower));
      
      let matchesStatus = true;
      if (statusFilter === 'pending') matchesStatus = o.status === 'pending';
      else if (statusFilter === 'sent') matchesStatus = !!o.isSent;
      else if (statusFilter === 'finished') matchesStatus = o.status === 'completed';
      
      const matchesDate = isDateWithinRange(o.date, dateRange);

      return matchesSearch && matchesStatus && matchesDate;
    }).sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });
  }, [purchaseOrders, searchTerm, purchaseRequests, operationOrders, statusFilter, dateRange, sortOrder]);

  const pendingItemRows = useMemo(() => {
    const rows = filteredOrders.flatMap(order => {
      return order.items.map(item => ({ order, item }));
    });

    return rows.filter(({ item }) => {
      if (itemsViewFilter === 'waiting') {
        return !item.isIssued;
      }
      if (itemsViewFilter === 'received') {
        return item.isIssued;
      }
      return true;
    });
  }, [filteredOrders, itemsViewFilter]);

  const pendingItemOrderCounts = useMemo(() => {
    const map = new Map<string, number>();
    pendingItemRows.forEach(({ order }) => {
      map.set(order.id, (map.get(order.id) || 0) + 1);
    });
    return map;
  }, [pendingItemRows]);

  const purchasingTableRef = useRef<HTMLDivElement>(null);
  const purchasingToolbar = useTableToolbar({
    storageKey: activePurchaseTab === 'orders' ? 'purchasing-orders' : 'purchasing-items',
    total: activePurchaseTab === 'orders' ? filteredOrders.length : pendingItemRows.length,
    tableRef: activePurchaseTab === 'orders' ? purchasingTableRef : undefined,
    enabled: !selectedOrder && !selectedRequest,
    resetKey: `${activePurchaseTab}-${searchTerm}-${statusFilter}-${itemsViewFilter}`
  });
  const pagedOrders = useMemo(() => purchasingToolbar.slice(filteredOrders), [purchasingToolbar.slice, filteredOrders]);
  const pagedPendingRows = useMemo(() => purchasingToolbar.slice(pendingItemRows), [purchasingToolbar.slice, pendingItemRows]);

  const handleReceiveFromPending = (order: PurchaseOrder, item: PurchaseOrderItem) => {
    const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
    setReceiveData({
      itemName: item.itemName,
      quantity: Math.max(0, item.quantity - (item.availableQty || 0)),
      unit: item.unit || product?.unit || '',
      unitPrice: product?.cost || 0,
      tax: settings.defaultTax,
      orderId: order.id,
      itemId: item.id,
      supplierName: product?.supplierName || '',
      invoiceNumber: ''
    });
    setShowReceiveModal(true);
  };

  const handleExportExcel = useCallback(() => {
    // If a detail view is open, export its contents
    if (selectedRequest) {
      const headers = requestExcelData.headers;
      const rows = requestExcelData.rows;
      const data = rows.map(r => {
        const obj: Record<string, any> = {};
        headers.forEach((h, i) => { obj[h] = r[i]; });
        return obj;
      });

      reportingService.exportGenericToExcel(
        data,
        isAr ? 'تفاصيل طلب التوريد' : 'Request Details',
        `Request_${selectedRequest.id}_${new Date().toISOString().split('T')[0]}.xlsx`,
        settings.companyName,
        headers.map(() => 18),
        isAr,
        user?.username
      );
      return;
    }

    if (selectedOrder) {
      const headers = orderExcelData.headers;
      const rows = orderExcelData.rows;
      const data = rows.map(r => {
        const obj: Record<string, any> = {};
        headers.forEach((h, i) => { obj[h] = r[i]; });
        return obj;
      });

      reportingService.exportGenericToExcel(
        data,
        isAr ? 'تفاصيل أمر الشراء' : 'Order Details',
        `Order_${selectedOrder.id}_${new Date().toISOString().split('T')[0]}.xlsx`,
        settings.companyName,
        headers.map(() => 18),
        isAr,
        user?.username
      );
      return;
    }
    const formatStatus = (status: string) => isAr
      ? (status === 'completed' ? 'مكتمل' : 'قيد المعالجة')
      : status;

    const formatType = (orderType?: string) => isAr
      ? (orderType === 'sample' ? 'عينة' : 'طلبية')
      : (orderType || 'order');

    const getSentStatusLabel = (order: PurchaseOrder) => {
      if (order.emailStatus === 'sent' || order.isSent) return isAr ? 'تم الإرسال' : 'Sent';
      if (order.emailStatus === 'failed') return isAr ? 'فشل الإرسال' : 'Failed';
      return isAr ? 'لم يرسل' : 'Not Sent';
    };

    let data: any[] = [];
    let mergeRanges: Array<{start:{row:number,col:number},end:{row:number,col:number}}> | undefined;

    if (activePurchaseTab === 'orders') {
      data = filteredOrders.map(o => {
        const relatedRequest = purchaseRequests.find(pr => pr.id === o.requestId);
        return {
          [isAr ? 'رقم طلب المشتريات' : 'Purchase Request ID']: o.id,
          [isAr ? 'رقم أمر التشغيل' : 'Order #']: o.orderNumber || '-',
          [isAr ? 'النوع' : 'Type']: formatType(o.orderType),
          [isAr ? 'رقم عرض السعر' : 'Quotation #']: relatedRequest?.quotationId || '-',
          [isAr ? 'العميل' : 'Client']: o.clientName || '-',
          [isAr ? 'المندوب' : 'Representative']: relatedRequest
            ? getPurchaseRequestRepresentative(relatedRequest, operationOrders) || '-'
            : getPurchaseOrderRepresentative(o, purchaseRequests, operationOrders) || '-',
          [isAr ? 'تاريخ ووقت الطلب' : 'Req. Date & Time']: relatedRequest?.createdAt ? new Date(relatedRequest.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : '-',
          [isAr ? 'تاريخ تسليم الطلبية' : 'Delivery Date']: o.date?.replace('T', ' ') || '-',
          [isAr ? 'حالة الإرسال' : 'Sent Status']: getSentStatusLabel(o),
          [isAr ? 'الحالة' : 'Status']: formatStatus(o.status)
        };
      });
    } else {
      const rows: any[] = [];
      const groups: Array<{id:string,start:number,count:number}> = [];
      const groupIndex = new Map<string, number>();
      pendingItemRows.forEach(({ order, item }, idx) => {
        const relatedRequest = purchaseRequests.find(pr => pr.id === order.requestId);
        rows.push({
          [isAr ? 'رقم طلب المشتريات' : 'Purchase Request ID']: order.id,
          [isAr ? 'رقم أمر التشغيل' : 'Order #']: order.orderNumber || '-',
          [isAr ? 'رقم عرض السعر' : 'Quotation #']: relatedRequest?.quotationId || '-',
          [isAr ? 'تاريخ الطلب' : 'Request Date']: relatedRequest?.createdAt ? new Date(relatedRequest.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : '-',
          [isAr ? 'العميل' : 'Client']: relatedRequest?.clientName || '-',
          [isAr ? 'الحالة' : 'Status']: formatStatus(order.status),
          [isAr ? 'الصنف' : 'Item']: item.itemName,
          [isAr ? 'الكمية' : 'Qty']: item.quantity,
          [isAr ? 'الوحدة' : 'Unit']: item.unit || '-',
          [isAr ? 'المواصفات' : 'Specs']: item.specs || '-'
        });

        if (!groupIndex.has(order.id)) {
          groupIndex.set(order.id, groups.length);
          groups.push({ id: order.id, start: idx, count: 1 });
        } else {
          const g = groups[groupIndex.get(order.id)!];
          g.count += 1;
        }
      });

      data = rows;
      if (groups.length > 0) {
        const headers = data.length > 0 ? Object.keys(data[0]) : [];
        const itemColIndex = headers.findIndex(h => h === (isAr ? 'الصنف' : 'Item')) + 1;
        const dataStartRow = 3;
        const colsToMerge = Math.max(1, itemColIndex - 1);
        mergeRanges = [];
        for (const g of groups) {
          if (g.count <= 1) continue;
          const startRow = dataStartRow + g.start;
          const endRow = startRow + g.count - 1;
          for (let col = 1; col <= colsToMerge; col++) {
            mergeRanges.push({ start: { row: startRow, col }, end: { row: endRow, col } });
          }
        }
      }
    }

    reportingService.exportGenericToExcel(
      data,
      isAr ? 'المشتريات' : 'Purchasing',
      `Purchasing_${new Date().toISOString().split('T')[0]}.xlsx`,
      settings.companyName,
      activePurchaseTab === 'orders'
        ? [18, 15, 12, 18, 22, 18, 25, 18, 18, 18]
        : [18, 15, 18, 18, 22, 15, 25, 10, 12, 20],
      isAr,
      user?.username,
      undefined,
      mergeRanges
    );
  }, [activePurchaseTab, filteredOrders, purchaseRequests, operationOrders, pendingItemRows, isAr, settings.companyName, user?.username]);

  const handleExportPDF = useCallback(async () => {
    let element: HTMLElement | null = null;
    if (selectedRequest) {
      element = document.getElementById('printable-request-container');
    } else if (selectedOrder) {
      element = document.getElementById('printable-purchaseorder-container');
    } else {
      const tableId = activePurchaseTab === 'items' ? 'purchasing-pending-items-table' : 'purchasing-table';
      element = document.getElementById(tableId);
    }

    if (element) {
      await pdfService.generateFromElement(element, isAr ? 'المشتريات' : 'Purchasing', false, user?.username);
    }
  }, [activePurchaseTab, isAr, user?.username]);

  const subHeaderActions = useMemo(() => ({
    onExportExcel: handleExportExcel,
    onExportPDF: handleExportPDF
  }), [handleExportExcel, handleExportPDF]);

  const lastSentTitle = useRef<string>('');
  const lastSentSubHeader = useRef<any>(null);
  const lastSentActions = useRef<any>(null);

  useEffect(() => {
    if (lastSentActions.current !== subHeaderActions) {
      setSubHeaderActions(subHeaderActions);
      lastSentActions.current = subHeaderActions;
    }
  }, [subHeaderActions, setSubHeaderActions]);

  const pageTitle = useMemo(() => {
    const activeItemsLabel = itemsViewFilter === 'received'
      ? (isAr ? 'مستلمة' : 'Received')
      : itemsViewFilter === 'waiting'
        ? (isAr ? 'انتظار' : 'Waiting')
        : (isAr ? 'الكل' : 'All');

    return (
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="fc-page-tabs flex items-center flex-wrap gap-2 bg-white/40 p-1 rounded-2xl neu-inset border border-white/20">
          <button
            type="button"
            onClick={() => setActivePurchaseTab('orders')}
            className={`px-4 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${activePurchaseTab === 'orders' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
          >
            {isAr ? 'طلبات الشراء' : 'Purchase Orders'}
          </button>
          <button
            type="button"
            onClick={() => setActivePurchaseTab('items')}
            className={`px-4 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${activePurchaseTab === 'items' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
          >
            {isAr ? 'عرض أصناف' : 'Items View'}
          </button>
        </div>

        {activePurchaseTab === 'items' && (
          <div className="flex flex-wrap items-center gap-2 bg-white/40 p-1 rounded-2xl neu-inset border border-white/20">
            {[
              { id: 'received', label: isAr ? 'مستلمة' : 'Received' },
              { id: 'waiting', label: isAr ? 'انتظار' : 'Waiting' },
              { id: 'all', label: isAr ? 'الكل' : 'All' }
            ].map(option => (
              <button
                key={option.id}
                type="button"
                onClick={() => setItemsViewFilter(option.id as 'all' | 'waiting' | 'received')}
                className={`px-4 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${itemsViewFilter === option.id ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}

        {activePurchaseTab === 'items' && (
          <div className="flex items-center gap-2 text-[10px] font-black text-blue-700 bg-white/60 rounded-xl px-2 py-1 border border-blue-200/60">
            <span>{isAr ? 'صفحة' : 'Page'}:</span>
            <span className="text-gray-700">{activeItemsLabel}</span>
          </div>
        )}

        {(selectedOrder || selectedRequest) && (
          <div className="flex items-center gap-3">
            <div className={`h-6 w-[2px] ${selectedOrder ? 'bg-blue-700/50' : 'bg-emerald-500/30'} mx-1 rounded-full`} />
            <div>
              <h1 className={`text-sm font-black leading-none mb-1 ${selectedOrder ? 'text-blue-600' : 'text-emerald-600'}`}>
                {selectedOrder
                  ? (isAr ? 'طلب توريد خامات من المخزن' : 'Issuing Details')
                  : (isAr ? 'طلب توريد خامات من المخزن' : 'Item Request Details')
                }
              </h1>
              <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest">
                #{selectedOrder ? selectedOrder.id : selectedRequest?.id}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }, [isAr, activePurchaseTab, itemsViewFilter, selectedOrder, selectedRequest]);

  const pageTitleKey = `${activePurchaseTab}-${itemsViewFilter}-${selectedRequest?.id ?? 'none'}-${selectedOrder?.id ?? 'none'}`;

  useEffect(() => {
    if (lastSentTitle.current !== pageTitleKey) {
      setPageTitleContent(pageTitle);
      lastSentTitle.current = pageTitleKey;
    }
    return () => {
      setPageTitleContent(null);
      lastSentTitle.current = '';
    };
  }, [pageTitle, pageTitleKey, setPageTitleContent]);

  const filterCounts = useMemo(() => ({
    all: purchaseOrders.length,
    pending: purchaseOrders.filter(o => o.status === 'pending').length,
    sent: purchaseOrders.filter(o => !!o.isSent).length,
    finished: purchaseOrders.filter(o => o.status === 'completed').length
  }), [purchaseOrders]);

  const subHeaderContent = useMemo(() => (
    <div className="purchasing-mgmt-toolbar flex flex-nowrap items-center gap-1.5 md:gap-3 flex-1 w-full overflow-hidden justify-end">
      <ExpandableSearch value={searchTerm} onChange={setSearchTerm} />
      <DisplayFilterSelect
        value={statusFilter}
        onChange={(value) => { setStatusFilter(value as any); soundService.playActive(); }}
        ariaLabel={isAr ? 'فلتر حالة أوامر الشراء' : 'Purchase order status filter'}
        isAr={isAr}
        options={[
          { value: 'all', label: isAr ? 'الكل' : 'All', icon: <Layers size={12} />, count: filterCounts.all },
          { value: 'pending', label: isAr ? 'منتظر' : 'Pending', icon: <Clock size={12} />, count: filterCounts.pending },
          { value: 'sent', label: isAr ? 'مرسل' : 'Sent', icon: <ArrowRightLeft size={12} />, count: filterCounts.sent },
          { value: 'finished', label: isAr ? 'منتهي' : 'Finished', icon: <CheckCircle2 size={12} />, count: filterCounts.finished }
        ]}
      />

      <div className="flex items-center gap-3 shrink-0">
        <DateRangeFilter 
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
        />
      </div>

      <div className="flex gap-0.5 md:gap-1 bg-white/45 p-0.5 md:p-1 rounded-xl border border-gray-200/70 shrink-0 backdrop-blur-sm">
        <button
          onClick={() => setViewMode('standard')}
          className={`px-1.5 py-1 rounded-lg transition-all flex items-center gap-2 ${viewMode === 'standard' ? 'bg-white text-blue-600 ring-1 ring-blue-200/70 shadow-sm' : 'text-gray-600 hover:bg-white/70 hover:text-blue-600'}`}
          title={isAr ? 'عرض عادي' : 'Standard View'}
        >
          <Layers size={12} />
        </button>
        <button
          onClick={() => setViewMode('sheet')}
          className={`px-1.5 py-1 rounded-lg transition-all flex items-center gap-2 ${viewMode === 'sheet' ? 'bg-white text-blue-600 ring-1 ring-blue-200/70 shadow-sm' : 'text-gray-600 hover:bg-white/70 hover:text-blue-600'}`}
          title={isAr ? 'عرض شيت' : 'Sheet View'}
        >
          <FileSpreadsheet size={12} />
        </button>
      </div>

      <button
        onClick={() => setSortOrder(prev => prev === 'newest' ? 'oldest' : 'newest')}
        className="neu-button p-1 md:p-1.5 rounded-xl text-gray-600 shrink-0 hover:text-blue-600"
        title={isAr ? 'ترتيب' : 'Sort'}
      >
        <ArrowUpDown size={14} />
      </button>

    </div>
  ), [isAr, statusFilter, searchTerm, showDateFilter, sortOrder, filterCounts, isRefreshing, viewMode]);

  useEffect(() => {
    if (lastSentSubHeader.current !== subHeaderContent) {
      setSubHeaderContent(subHeaderContent);
      lastSentSubHeader.current = subHeaderContent;
    }
  }, [subHeaderContent, setSubHeaderContent]);

  useEffect(() => {
    return () => {
      setPageTitleContent(null);
      setSubHeaderContent(null);
      setSubHeaderActions(undefined);
      lastSentTitle.current = null;
      lastSentSubHeader.current = null;
      lastSentActions.current = null;
    };
  }, [setPageTitleContent, setSubHeaderContent, setSubHeaderActions]);

  const markPurchaseOrderAsSeen = async (order: PurchaseOrder) => {
    if (!order.isNew) return order;

    const updatedOrder = { ...order, isNew: false };
    try {
      await dbService.savePurchaseOrder(updatedOrder);
      emitDataUpdated('purchaseOrders', updatedOrder);
      await refreshPurchaseOrders();
      return updatedOrder;
    } catch (error) {
      console.error('Failed to mark purchase order as seen:', error);
      toast.error(isAr ? 'تعذر تحديث علامة أمر التوريد الجديد' : 'Could not update the new supply order indicator');
      return order;
    }
  };

  const openViewModal = async (order: PurchaseOrder) => {
    setSelectedOrder(await markPurchaseOrderAsSeen(order));
  };

  const handlePreviewOrder = (order: PurchaseOrder) => {
    const request = purchaseRequests.find(item => item.id === order.requestId);
    setPreviewData({
      title: isAr ? `طلب شراء خامات #${order.id}` : `Raw Material Purchase Request #${order.id}`,
      type: 'purchase-order',
      data: {
        ...order,
        representative: request
          ? getPurchaseRequestRepresentative(request, operationOrders)
          : getPurchaseOrderRepresentative(order, purchaseRequests, operationOrders)
      },
      previousTab: 'purchasing'
    });
  };

  const handleReceiveItemInternal = async (order: PurchaseOrder, item: PurchaseOrderItem, quantity: number, price: number) => {
    if (quantity <= 0) return;

    const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());

    if (product) {
      // Update existing product
      const updatedProduct = { 
        ...product, 
        stock: product.stock + quantity,
        cost: price > 0 ? price : product.cost
      };
      await dbService.saveProduct(updatedProduct, {
        source: 'purchase',
        reference: order.orderNumber || order.id,
        unitCost: price > 0 ? price : product.cost,
        notes: isAr ? 'استلام مشتريات' : 'Purchase receipt'
      });
      emitDataUpdated('products');
    } else {
      // Create new product if it doesn't exist
      const newProduct: Product = {
        id: `p-${generateId()}`,
        name: item.itemName,
        price: price * 1.5, // Default markup
        cost: price,
        stock: quantity,
        category: isAr ? 'خامات' : 'Raw Materials',
        unit: item.specs.split(' ')[0] || (isAr ? 'وحدة' : 'unit')
      };
      await dbService.saveProduct(newProduct, {
        source: 'purchase',
        reference: order.orderNumber || order.id,
        unitCost: price,
        notes: isAr ? 'استلام مشتريات لصنف جديد' : 'Purchase receipt of a new item'
      });
      emitDataUpdated('products');
    }

    // Update PO item status
    const updatedItems = order.items.map(i => {
      if (i.id === item.id) {
        const newAvailable = (i.availableQty || 0) + quantity;
        let newStatus: PurchaseOrderItem['status'] = 'not_available';
        if (newAvailable >= i.quantity) newStatus = 'available';
        else if (newAvailable > 0) newStatus = 'partial';
        
        return { ...i, availableQty: newAvailable, status: newStatus };
      }
      return i;
    });

    const allAvailable = updatedItems.every(i => i.status === 'available');
    const updatedOrder: PurchaseOrder = { 
      ...order, 
      items: updatedItems,
      status: allAvailable ? 'completed' : 'pending'
    };

    await savePurchaseOrder(updatedOrder);
    await refreshPurchaseOrders();
    emitDataUpdated('purchaseOrders');
    await refreshProducts();
    
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
  };

  const handleReceiveItems = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveData.itemName || receiveData.quantity <= 0) return;

    const order = purchaseOrders.find(o => o.id === receiveData.orderId);
    if (!order) return;

    const item = order.items.find(i => i.id === receiveData.itemId);
    if (!item) return;
    const remainingPurchaseQuantity = Math.max(0, item.quantity - (Number(item.availableQty) || 0));
    const linkedRequest = purchaseRequests.find(request => request.id === order.requestId);
    const linkedRequestItem = linkedRequest?.items.find(requestItem =>
      item.requestItemId ? requestItem.id === item.requestItemId : requestItem.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase()
    );
    const remainingRequestQuantity = linkedRequestItem
      ? Math.max(0, linkedRequestItem.quantity - (Number(linkedRequestItem.availableQty) || 0))
      : Number.POSITIVE_INFINITY;
    const allowedReceiptQuantity = Math.min(remainingPurchaseQuantity, remainingRequestQuantity);
    if (receiveData.quantity > allowedReceiptQuantity) {
      toast.error(isAr ? `الكمية المتبقية للاستلام ${allowedReceiptQuantity}` : `Only ${allowedReceiptQuantity} remains to be received`);
      return;
    }

    // 1. Update Inventory
    const product = products.find(p => p && p.name && p.name.toLowerCase() === receiveData.itemName.toLowerCase());
    if (product) {
      const updatedProduct = { 
        ...product, 
        stock: product.stock + receiveData.quantity,
        unit: receiveData.unit || product.unit,
        cost: receiveData.unitPrice || product.cost,
        tax: settings.defaultTax,
        supplierName: receiveData.supplierName || product.supplierName
      };
      await dbService.saveProduct(updatedProduct, {
        source: 'purchase',
        reference: order.orderNumber || order.id,
        unitCost: receiveData.unitPrice || product.cost,
        supplierName: receiveData.supplierName || product.supplierName,
        notes: isAr ? 'استلام مشتريات' : 'Purchase receipt'
      });
      emitDataUpdated('products');
    } else {
      // Create new product if doesn't exist
      const newProduct: Product = {
        id: generateId(),
        name: receiveData.itemName,
        price: receiveData.unitPrice * 1.5,
        cost: receiveData.unitPrice,
        tax: settings.defaultTax,
        stock: receiveData.quantity,
        unit: receiveData.unit,
        category: isAr ? 'خامات' : 'Raw Materials',
        image: 'https://picsum.photos/200/200',
        supplierName: receiveData.supplierName,
        isNew: true,
      };
      await dbService.saveProduct(newProduct, {
        source: 'purchase',
        reference: order.orderNumber || order.id,
        unitCost: receiveData.unitPrice,
        supplierName: receiveData.supplierName,
        notes: isAr ? 'استلام مشتريات لصنف جديد' : 'Purchase receipt of a new item'
      });
      emitDataUpdated('products');
    }

    // Register new supplier if it doesn't exist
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

    // 2. Update MaterialPrice if it exists or create new one
    const existingMaterialPrice = materialPrices.find(mp => mp.materialName.toLowerCase() === receiveData.itemName.toLowerCase());
    if (existingMaterialPrice && existingMaterialPrice.price !== receiveData.unitPrice) {
      // Update existing material price if the received price is different
      const updatedMaterialPrice: MaterialPrice = {
        ...existingMaterialPrice,
        price: receiveData.unitPrice,
        unit: receiveData.unit || existingMaterialPrice.unit,
        supplierName: receiveData.supplierName || existingMaterialPrice.supplierName,
        lastUpdated: new Date().toISOString()
      };
      await dbService.saveMaterialPrice(updatedMaterialPrice);
      emitDataUpdated('materialPrices');
    } else if (!existingMaterialPrice && receiveData.unitPrice > 0) {
      // Create new material price if it doesn't exist
      const newMaterialPrice: MaterialPrice = {
        id: generateId(),
        materialName: receiveData.itemName,
        price: receiveData.unitPrice,
        unit: receiveData.unit || (isAr ? 'وحدة' : 'unit'),
        supplierName: receiveData.supplierName || '',
        lastUpdated: new Date().toISOString()
      };
      await dbService.saveMaterialPrice(newMaterialPrice);
      emitDataUpdated('materialPrices');
    }

    // 3. Update PO item status
    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    const updatedItems = order.items.map(i => {
      if (i.id === item.id) {
        const newAvailable = Math.min(i.quantity, (Number(i.availableQty) || 0) + receiveData.quantity);
        let newStatus: PurchaseOrderItem['status'] = 'not_available';
        const isFullyReceived = newAvailable >= i.quantity;
        
        if (isFullyReceived) newStatus = 'available';
        else if (newAvailable > 0) newStatus = 'partial';
        
        return { 
          ...i, 
          availableQty: newAvailable, 
          status: newStatus, 
          invoiceNumber: receiveData.invoiceNumber,
          isIssued: isFullyReceived,
          issuedAt: isFullyReceived ? now : i.issuedAt
        };
      }
      return i;
    });

    const allAvailable = updatedItems.every(i => i.status === 'available' && i.isIssued);
    const updatedOrder: PurchaseOrder = { 
      ...order, 
      items: updatedItems,
      status: allAvailable ? 'completed' : 'pending'
    };

    await savePurchaseOrder(updatedOrder);
    emitDataUpdated('purchaseOrders');
    
    // 4. Update the original PurchaseRequest (Supply Request)
    const request = purchaseRequests.find(r => r.id === order.requestId);
    if (request) {
      const isProductionIssue = request.department !== (isAr ? 'المشتريات الخارجية' : 'External Purchasing');
      const updatedRequestItems = request.items.map(ri => {
        const isLinkedItem = item.requestItemId
          ? ri.id === item.requestItemId
          : ri.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase();
        if (!isLinkedItem) return ri;

        const receivedQuantity = Math.min(ri.quantity, (Number(ri.availableQty) || 0) + receiveData.quantity);
        return {
          ...ri,
          availableQty: receivedQuantity,
          isReceived: receivedQuantity >= ri.quantity,
          receivedAt: now,
          status: (receivedQuantity >= ri.quantity ? 'available' : 'partial') as PurchaseRequestItem['status'],
          invoiceNumber: receiveData.invoiceNumber || ri.invoiceNumber
        };
      });
      const updatedRequest = {
        ...request,
        items: updatedRequestItems,
        status: (isProductionIssue
          ? updatedRequestItems.every(ri => ri.isIssued || (Number(ri.issuedQuantity) || 0) >= ri.quantity)
          : updatedRequestItems.every(ri => ri.isReceived || (Number(ri.availableQty) || 0) >= ri.quantity))
          ? 'received' as const
          : 'pending' as const
      };
      await savePurchaseRequest(updatedRequest);
      await refreshPurchaseRequests();
      emitDataUpdated('purchaseRequests');
    }

    await refreshPurchaseOrders();
    await refreshProducts();
    
    // Update view state
    if (selectedOrder?.id === order.id) {
      setSelectedOrder(updatedOrder);
    }

    setShowReceiveModal(false);
    setReceiveData({ itemName: '', quantity: 0, unit: '', unitPrice: 0, tax: settings.defaultTax, orderId: '', itemId: '', supplierName: '', invoiceNumber: '' });
    toast.success(isAr ? 'تم استلام الأصناف بنجاح وتحديث الأسعار' : 'Items received successfully and prices updated');
  };

  const handleStartExecution = (order: PurchaseOrder) => {
    // Only items that are not available or partial
    const itemsToExec = order.items.filter(i => i.status !== 'available' && !i.isIssued);
    const currentExecItems = itemsToExec.map(i => ({ ...i }));
    let selectedSupplierId = '';
    
    setPreviewData({
      title: isAr ? 'تنفيذ طلب شراء خارجي' : 'Execute External Purchase',
      previousTab: 'purchasing',
      content: (
        <div className="w-full min-h-full p-8 md:p-12 relative bg-white" dir={isAr ? 'rtl' : 'ltr'}>
          <div className="flex justify-between items-center mb-10 border-b border-gray-200 pb-6">
            <div>
              <h2 className="text-3xl font-black text-gray-700 flex items-center gap-4">
                <Truck className="text-blue-600" />
                {isAr ? 'تنفيذ طلب شراء خارجي' : 'Execute External Purchase'}
              </h2>
              <p className="text-gray-400 font-bold mt-2">
                {isAr ? 'تعديل الأصناف غير المتوفرة لإرسالها للمشتريات' : 'Edit unavailable items to send to purchasing'}
              </p>
            </div>
            <button 
              onClick={() => {
                setPreviewData(null);
                setActiveTab('purchasing');
              }} 
              className="neu-button p-4 rounded-2xl text-gray-600"
            >
              <X size={24} />
            </button>
          </div>

          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{isAr ? 'اختيار المورد' : 'Select Supplier'}</label>
                <select 
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold bg-transparent border-none"
                  onChange={e => selectedSupplierId = e.target.value}
                >
                  <option value="">{isAr ? 'اختر مورد...' : 'Select Supplier...'}</option>
                  {Array.from(new Map(clients.filter(c => c.type === 'supplier').map(s => [s.name, s])).values()).map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{isAr ? 'رقم الطلب الأصلي' : 'Original Order ID'}</label>
                <div className="p-4 neu-inset rounded-2xl font-black text-blue-600">#{order.orderId}</div>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-4 px-6 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">
              <div className="col-span-5 text-right">{isAr ? 'الصنف' : 'Item Name'}</div>
              <div className="col-span-2">{isAr ? 'الكمية' : 'Qty'}</div>
              <div className="col-span-4">{isAr ? 'المواصفات' : 'Specs'}</div>
              <div className="col-span-1"></div>
            </div>

            <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar scrollbar-right">
              {currentExecItems.map((item, idx) => (
                <div key={item.id || `exec-item-${idx}`} className="grid grid-cols-12 gap-4 items-center p-4 neu-inset rounded-2xl bg-white">
                  <div className="col-span-5">
                    <input 
                      className="w-full p-2 bg-transparent font-black text-gray-700 border-none outline-none"
                      defaultValue={item.itemName}
                      onChange={e => {
                        currentExecItems[idx].itemName = e.target.value;
                      }}
                    />
                  </div>
                  <div className="col-span-2">
                    <input 
                      type="text"
                      inputMode="decimal"
                      className="w-full p-2 neu-inset rounded-xl text-center font-black text-blue-600 border-none outline-none"
                      defaultValue={item.quantity}
                      onChange={e => {
                        const val = e.target.value;
                        if (val === '' || /^\d*\.?\d*$/.test(val)) {
                          currentExecItems[idx].quantity = val === '' ? 0 : Number(val);
                        }
                      }}
                    />
                  </div>
                  <div className="col-span-4">
                    <input 
                      className="w-full p-2 bg-transparent text-xs italic text-gray-500 border-none outline-none"
                      defaultValue={item.specs}
                      onChange={e => {
                        currentExecItems[idx].specs = e.target.value;
                      }}
                    />
                  </div>
                  <div className="col-span-1 flex justify-center">
                    <button 
                      onClick={() => {
                        currentExecItems.splice(idx, 1);
                        handleStartExecution(order); 
                      }}
                      className="text-red-400 hover:text-red-600"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-12 flex gap-6">
            <button 
              onClick={async () => {
                await handleSaveExecutionInternal(order, currentExecItems, selectedSupplierId);
                setPreviewData(null);
                setActiveTab('purchasing');
              }}
              className="flex-1 p-6 neu-button rounded-[35px] text-emerald-600 font-black text-2xl flex items-center justify-center gap-4 transition-all hover:scale-[1.02]"
            >
              <Save size={28} />
              {isAr ? 'حفظ وإرسال' : 'Save & Send'}
            </button>
            <button 
              onClick={() => {
                setPreviewData(null);
                setActiveTab('purchasing');
              }}
              className="flex-1 p-6 neu-button rounded-[35px] text-gray-400 font-black text-2xl"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </div>
      )
    });
    setActiveTab('preview');
  };

  const handleSaveExecutionInternal = async (order: PurchaseOrder, items: PurchaseOrderItem[], supplierId: string) => {
    // Create a new Purchase Request (External)
    const baseId = 410101000;
    const existingIds = purchaseRequests
      .map(pr => parseInt(pr.id))
      .filter(id => !isNaN(id) && id >= baseId);
    const nextId = existingIds.length > 0 ? Math.max(...existingIds) + 1 : baseId;
    const requestId = nextId.toString();
    
    const supplier = clients.find(c => c.id === supplierId || c.name === supplierId);
    
    // Merge duplicate items
    const mergedItems: PurchaseRequestItem[] = [];
    items.forEach(item => {
      const existing = mergedItems.find(v => 
        v.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase() && 
        (v.unit || '').trim().toLowerCase() === (item.unit || '').trim().toLowerCase()
      );
      if (existing) {
        existing.quantity += item.quantity;
        if (item.specs && !existing.specs.includes(item.specs)) {
          existing.specs = existing.specs ? `${existing.specs} | ${item.specs}` : item.specs;
        }
      } else {
        const qty = item.quantity;
        const price = 0; // Initial price
        const tax = (qty * price) * (settings.defaultTax / 100);
        mergedItems.push({
          id: generateId(),
          itemName: item.itemName,
          quantity: qty,
          unit: item.unit || '',
          specs: item.specs,
          isReceived: false,
          unitPrice: price,
          tax: tax,
          totalCost: (qty * price) + tax
        });
      }
    });

    const originalRequest = purchaseRequests.find(pr => pr.id === order.requestId);

    const newRequest: PurchaseRequest = {
      id: requestId,
      department: isAr ? 'المشتريات الخارجية' : 'External Purchasing',
      date: new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'),
      status: 'sent',
      items: mergedItems,
      orderId: order.orderId,
      orderNumber: order.orderNumber,
      purchaseOrderId: order.id,
      quotationId: originalRequest?.quotationId,
      clientName: supplier?.name || order.clientName,
      representative: originalRequest
        ? getPurchaseRequestRepresentative(originalRequest, operationOrders)
        : getPurchaseOrderRepresentative(order, purchaseRequests, operationOrders),
      createdAt: Date.now(),
      isNew: true
    };

    await savePurchaseRequest(newRequest);
    await refreshPurchaseRequests();
    emitDataUpdated('purchaseRequests');

    // Update OperationOrder if it exists
    if (originalRequest?.quotationId) {
      const orderToUpdate = operationOrders.find(o => o.quotationId === originalRequest.quotationId);
      if (orderToUpdate) {
        const updatedOrder = {
          ...orderToUpdate,
          purchaseRequestNumber: newRequest.id
        };
        await saveOperationOrder(updatedOrder);
        emitDataUpdated('operationOrders');
      }
    }
    
    // Mark order as executed
    const updatedOrder = { ...order, isExecuted: true };
    await savePurchaseOrder(updatedOrder);
    await refreshPurchaseOrders();
    emitDataUpdated('purchaseOrders');
    
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
  };

  const handleIssueRequestItem = async (reqId: string, itemId: string) => {
    const request = purchaseRequests.find(r => r.id === reqId);
    if (!request) return;

    const item = request.items.find(i => i.id === itemId);
    if (!item || item.isReceived) return;

    // Find product in inventory
    const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
    if (!product) {
      toast.error(isAr ? 'المنتج غير موجود في المخزن' : 'Product not found in inventory');
      return;
    }

    if (product.stock < item.quantity) {
      toast.error(isAr ? 'الكمية المتوفرة في المخزن غير كافية' : 'Insufficient stock in inventory');
      return;
    }

    // Deduct from inventory immediately
    const updatedProduct = { ...product, stock: product.stock - item.quantity };
    await dbService.saveProduct(updatedProduct, {
      source: 'order',
      reference: request.id,
      notes: isAr ? 'صرف خامات للإنتاج' : 'Material issued to production'
    });
    await refreshProducts();
    emitDataUpdated('products');

    // Mark item as issued/received immediately
    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    const updatedRequest: PurchaseRequest = {
      ...request,
      items: request.items.map(i => i.id === itemId ? { ...i, isReceived: true, issuedAt: now } : i)
    };

    // Check if all items are received
    const allReceived = updatedRequest.items.every(i => i.isReceived);
    if (allReceived) {
      updatedRequest.status = 'received';
    }

    await savePurchaseRequest(updatedRequest);
    await refreshPurchaseRequests();
    toast.success(isAr ? 'تم صرف الصنف للانتاج بنجاح' : 'Item issued to production successfully');
  };

  const handleIssueAllAvailableRequest = async (reqId: string) => {
    const request = purchaseRequests.find(r => r.id === reqId);
    if (!request) return;

    const availableItems = request.items.filter(item => {
      if (item.isReceived) return false;
      const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
      return product ? product.stock >= item.quantity : false;
    });

    if (availableItems.length === 0) {
      toast.error(isAr ? 'لا توجد أصناف متوفرة للصرف' : 'No available items to issue');
      return;
    }

    const confirmed = await confirm({
      title: isAr ? 'تأكيد صرف الكل للانتاج' : 'Confirm Issue All to Production',
      message: isAr ? `هل أنت متأكد من صرف جميع الأصناف المتوفرة (${availableItems.length}) للانتاج؟` : `Are you sure you want to issue all available items (${availableItems.length}) to production?`,
      type: 'warning'
    });

    if (!confirmed) return;

    // Process each item
    for (const item of availableItems) {
      const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase())!;
      const updatedProduct = { ...product, stock: product.stock - item.quantity };
      await dbService.saveProduct(updatedProduct, {
        source: 'order',
        reference: request.id,
        notes: isAr ? 'صرف خامات للإنتاج' : 'Material issued to production'
      });
    }

    await refreshProducts();
    emitDataUpdated('products');

    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    const updatedRequest: PurchaseRequest = {
      ...request,
      items: request.items.map(i => {
        const isAvailable = availableItems.some(ai => ai.id === i.id);
        return isAvailable ? { ...i, isReceived: true, issuedAt: now } : i;
      })
    };

    const allReceived = updatedRequest.items.every(i => i.isReceived);
    if (allReceived) {
      updatedRequest.status = 'received';
    }

    await savePurchaseRequest(updatedRequest);
    await refreshPurchaseRequests();
    toast.success(isAr ? 'تم صرف جميع الأصناف المتوفرة للانتاج بنجاح' : 'All available items issued to production successfully');
  };

  const handleOpenReceiveInPurchases = (reqId: string, itemId: string) => {
    const request = purchaseRequests.find(r => r.id === reqId);
    if (!request) return;
    const item = request.items.find(i => i.id === itemId);
    if (!item) return;

    const quantityToReceive = Math.max(0, item.quantity - (item.availableQty || 0));

    setPurchaseReceivePrefill({
      requestId: reqId,
      itemId,
      itemName: item.itemName,
      quantity: quantityToReceive || item.quantity,
      unit: item.unit || '',
      unitPrice: item.unitPrice || 0
    });

    setReturnToTabOnClose('purchasing');
    setActiveTab('purchases');
    setPurchaseRequestToViewId(reqId);
  };

  const handleIssue = async (order: PurchaseOrder, item: PurchaseOrderItem) => {
    if (item.isIssued) return;

    // 1. Find product in inventory
    const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
    if (!product) {
      toast.error(isAr ? 'المنتج غير موجود في المخزن' : 'Product not found in inventory');
      return;
    }

    const confirmed = await confirm({
      title: isAr ? 'تأكيد الاستلام' : 'Confirm Receipt',
      message: isAr ? `هل أنت متأكد من استلام ${item.quantity} من ${item.itemName}؟` : `Are you sure you want to receive ${item.quantity} of ${item.itemName}?`,
      type: 'warning'
    });

    if (!confirmed) return;

    // 2. Add to inventory (remaining quantity)
    const quantityToAdd = Math.max(0, item.quantity - (item.availableQty || 0));
    const updatedProduct = { ...product, stock: product.stock + quantityToAdd };
    await dbService.saveProduct(updatedProduct, {
      source: 'purchase',
      reference: order.orderNumber || order.id,
      unitCost: item.unitPrice || product.cost,
      notes: isAr ? 'استلام مشتريات' : 'Purchase receipt'
    });
    await refreshProducts();
    emitDataUpdated('products');

    // 3. Mark item as issued in PurchaseOrder
    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    const updatedOrder: PurchaseOrder = {
      ...order,
      items: order.items.map(i => i.id === item.id ? { 
        ...i, 
        isIssued: true, 
        issuedAt: now,
        availableQty: i.quantity,
        status: 'available'
      } : i)
    };
    
    // Check if all items are issued
    const allIssued = updatedOrder.items.every(i => i.isIssued);
    if (allIssued) {
      updatedOrder.status = 'completed';
    }
    
    await savePurchaseOrder(updatedOrder);
    await refreshPurchaseOrders();

    addNotification({
      title: { ar: 'تحديث طلب شراء', en: 'Purchase Order Updated' },
      message: { 
        ar: `تم تحديث حالة طلب الشراء #${updatedOrder.id} ${allIssued ? 'إلى مكتمل' : ''}`, 
        en: `Purchase order #${updatedOrder.id} status updated ${allIssued ? 'to completed' : ''}` 
      },
      type: 'info',
      link: 'purchasing'
    });

    // 4. Update the original PurchaseRequest (Supply Request)
    const request = purchaseRequests.find(r => r.id === order.requestId);
    if (request) {
      const updatedRequest = {
        ...request,
        items: request.items.map(ri => {
          if (ri.itemName.toLowerCase() === item.itemName.toLowerCase()) {
            return { 
              ...ri, 
              issuedAt: now,
              status: item.status
            };
          }
          return ri;
        })
      };
      
      await savePurchaseRequest(updatedRequest);

      // 5. Update Operation Order if exists
      const opOrder = operationOrders.find(o => o.id === request.orderId || o.quotationId === request.orderId);
      if (opOrder) {
        const updatedOpOrder: OperationOrder = {
          ...opOrder,
          status: opOrder.status === 'pending' ? 'in_progress' : opOrder.status,
          items: opOrder.items.map(oi => {
            if (oi.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase()) {
              return { ...oi, isReceived: true };
            }
            return oi;
          })
        };
        await saveOperationOrder(updatedOpOrder);
        await refreshOperationOrders();
        emitDataUpdated('operationOrders');
      }

      await refreshPurchaseRequests();
      emitDataUpdated('purchaseRequests');
    }

    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
    
    // Refresh preview if open
    openViewModal(updatedOrder);
  };

  const stats = {
    total: purchaseOrders.length,
    pending: purchaseOrders.filter(o => o.status === 'pending').length,
    completed: purchaseOrders.filter(o => o.status === 'completed').length,
    sent: purchaseOrders.filter(o => o.isSent).length
  };

  const getStatusBadge = (status: PurchaseOrderItem['status']) => {
    switch (status) {
      case 'available': return <span className="bg-green-100 text-green-600 px-2 py-1 rounded-lg text-[10px] font-black">{isAr ? 'متوفر' : 'Available'}</span>;
      case 'partial': return <span className="bg-orange-100 text-orange-600 px-2 py-1 rounded-lg text-[10px] font-black">{isAr ? 'متوفر جزء' : 'Partial'}</span>;
      case 'not_available': return <span className="bg-red-100 text-red-600 px-2 py-1 rounded-lg text-[10px] font-black">{isAr ? 'غير متوفر' : 'Not Available'}</span>;
      default: return null;
    }
  };

  const getSentStatusInfo = (isSent?: boolean, emailStatus?: 'sent' | 'failed' | 'pending') => {
    if (emailStatus === 'sent' || isSent) {
      return {
        label: isAr ? 'تم الإرسال' : 'Sent',
        color: 'bg-emerald-100 text-emerald-600',
        icon: <CheckCircle2 size={12} className="text-emerald-500" />
      };
    }
    if (emailStatus === 'failed') {
      return {
        label: isAr ? 'فشل الإرسال' : 'Failed',
        color: 'bg-red-100 text-red-600',
        icon: <AlertCircle size={12} className="text-red-500" />
      };
    }
    return {
      label: isAr ? 'لم يرسل' : 'Not Sent',
      color: 'bg-gray-100 text-gray-400',
      icon: <Clock size={12} className="text-gray-400" />
    };
  };

  return (
    <div className="mx-2 space-y-4 pb-4" dir={isAr ? 'rtl' : 'ltr'}>
      <AnimatePresence mode="wait">
        {!selectedOrder && !selectedRequest ? (
          <motion.div 
            key="table"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="space-y-4"
          >
            {showDateFilter && (
              <div className="px-4 md:px-0">
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-4 bg-white/50 p-3 rounded-2xl border border-white/20 shadow-sm mb-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] font-black text-gray-400 uppercase">{isAr ? 'من' : 'From'}</span>
                    <input type="date" className="p-1.5 neu-inset rounded-lg text-[10px] font-bold outline-none" value={dateRange.from} onChange={e => setDateRange({...dateRange, from: e.target.value})} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] font-black text-gray-400 uppercase">{isAr ? 'إلى' : 'To'}</span>
                    <input type="date" className="p-1.5 neu-inset rounded-lg text-[10px] font-bold outline-none" value={dateRange.to} onChange={e => setDateRange({...dateRange, to: e.target.value})} />
                  </div>
                  <button onClick={() => setDateRange({from: '', to: ''})} className="text-[9px] font-black text-red-400 uppercase hover:text-red-600">{isAr ? 'إعادة تعيين' : 'Reset'}</button>
                </motion.div>
              </div>
            )}

              {activePurchaseTab === 'orders' ? (
                <div ref={purchasingTableRef} className="overflow-auto custom-scrollbar" id="purchasing-table"
                  style={{ maxHeight: `calc(100dvh - var(--top-bar-size) - var(--filter-bar-size) - var(--title-bar-size) - 24px)` }}
                >
                  <table className={`w-full text-right border-collapse ${viewMode === 'sheet' ? '' : ''}`} dir={isAr ? 'rtl' : 'ltr'}>
                    <thead className={`sticky top-0 z-30 shadow-md bg-blue-700 text-white`}>
                      <tr className="h-8">
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'رقم طلب المشتريات' : 'Purchase Request ID'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'رقم أمر التشغيل' : 'Order #'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'النوع' : 'Type'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'رقم عرض السعر' : 'Quotation #'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'العميل' : 'Client'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'المندوب' : 'Representative'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'تاريخ ووقت الطلب' : 'Req. Date & Time'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'تاريخ تسليم الطلبية' : 'Delivery Date'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'حالة الإرسال' : 'Sent Status'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white`}>{isAr ? 'الحالة' : 'Status'}</th>
                        <th className={`sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-center text-white`}>{isAr ? 'الإجراءات' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody className={viewMode === 'sheet' ? '' : 'divide-y divide-gray-200'}>
                      {pagedOrders.map((order) => {
                      const relatedRequest = purchaseRequests.find(pr => pr.id === order.requestId);
                      const isCompleted = order.status === 'completed';
                      const isPending = order.status === 'pending';
                      
                      const rowBg = viewMode === 'sheet' 
                        ? (isCompleted ? 'bg-emerald-50/80' : isPending ? 'bg-orange-50/80' : 'bg-white')
                        : 'hover:bg-blue-50/60';

                        return (
                        <tr 
                          key={`purch-order-${order.id}`} 
                          onClick={() => openViewModal(order)} 
                          className={`${rowBg} transition-colors group cursor-pointer h-10 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}
                        >
                          <td className={`px-2 py-1 font-black text-[10px] ${viewMode === 'sheet' ? 'border border-blue-200 text-blue-800' : 'text-blue-700 border border-gray-100'}`}>
                            <div 
                              className="flex items-center gap-2 cursor-pointer hover:underline"
                              onClick={async (e) => {
                                e.stopPropagation();
                                await markPurchaseOrderAsSeen(order);
                                const req = purchaseRequests.find(pr => pr.id === order.requestId);
                                if (req) {
                                  setSelectedRequest(req);
                                } else {
                                  setActiveTab('purchases');
                                  setPurchaseRequestToViewId(order.requestId);
                                }
                              }}
                            >
                              #{order.id}
                              {order.isNew && (
                                <span className="bg-emerald-500 text-white text-[7px] font-black px-1.5 py-0.5 rounded animate-pulse">
                                  {isAr ? 'جديد' : 'NEW'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={`px-2 py-1 text-[10px] font-black text-gray-700 border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>{order.orderNumber || '-'}</td>
                          <td className={`px-2 py-1 text-[10px] font-black border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>
                            <span className={`px-2 py-0.5 rounded-lg text-[8px] font-black uppercase ${
                              order.orderType === 'sample' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-800'
                            }`}>
                              {isAr ? (order.orderType === 'sample' ? 'عينة' : 'طلبية') : (order.orderType || 'order')}
                            </span>
                          </td>
                          <td 
                            className={`px-2 py-1 text-[10px] font-black text-blue-600 cursor-pointer hover:underline border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const req = purchaseRequests.find(pr => pr.id === order.requestId);
                              if (req) {
                                setSelectedRequest(req);
                              } else {
                                setActiveTab('purchases');
                                setPurchaseRequestToViewId(order.requestId);
                              }
                            }}
                          >
                            {relatedRequest?.quotationId || '-'}
                          </td>
                          <td className={`px-2 py-1 text-[10px] font-black text-gray-700 border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>{order.clientName || '-'}</td>
                          <td className={`px-2 py-1 text-[10px] font-black text-gray-700 border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>{getPurchaseOrderRepresentative(order, purchaseRequests, operationOrders) || '-'}</td>
                          <td className={`px-2 py-1 text-[10px] font-black text-gray-700 border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>
                            {relatedRequest?.createdAt ? new Date(relatedRequest.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : '-'}
                          </td>
                          <td className={`px-2 py-1 text-[10px] font-black text-gray-700 border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>{order.date?.replace('T', ' ') || '-'}</td>
                          <td className={`px-2 py-1 border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>
                            {(() => {
                              const sentInfo = getSentStatusInfo(order.isSent, order.emailStatus);
                              return (
                                <div className="flex items-center gap-2">
                                  <div className={`flex items-center gap-2 px-2 py-0.5 rounded-lg w-fit ${sentInfo.color}`}>
                                    {sentInfo.icon}
                                    <span className="text-[8px] font-black uppercase tracking-wider">{sentInfo.label}</span>
                                  </div>
                                  {order.emailStatus === 'failed' && (
                                    <button 
                                      onClick={async (e) => { 
                                        e.stopPropagation(); 
                                        toast.loading(isAr ? 'جاري إعادة الإرسال...' : 'Resending...');
                                        const success = await resendPurchaseOrderEmail(order);
                                        toast.dismiss();
                                        if (success) {
                                          toast.success(isAr ? 'تم الإرسال بنجاح' : 'Sent successfully');
                                        } else {
                                          toast.error(isAr ? 'فشل الإرسال' : 'Failed to send');
                                        }
                                      }}
                                      className="p-1 hover:bg-red-50 rounded-lg text-red-500 transition-colors neu-button"
                                      title={isAr ? 'إعادة الإرسال' : 'Resend'}
                                    >
                                      <RefreshCw size={10} />
                                    </button>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          <td className={`px-2 py-1 border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-lg text-[8px] font-black uppercase inline-block w-fit ${getStatusColorClass(order.status)}`}>
                                  {isAr ? (order.status === 'completed' ? 'مكتمل' : 'قيد المعالجة') : order.status}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-0.5 items-center">
                                {order.items.map((item, idx) => {
                                  const isIssued = item.isIssued;
                                  const isAvailable = item.status === 'available' || item.status === 'partial';
                                  
                                  return (
                                    <div 
                                      key={item.id || `item-${idx}`} 
                                      className="transition-all"
                                      title={`${item.itemName} - ${isIssued ? (isAr ? 'تم الاستلام' : 'Received') : isAvailable ? (isAr ? 'متوفر' : 'Available') : (isAr ? 'بانتظار الشراء' : 'Waiting Purchase')}`}
                                    >
                                      {isIssued ? (
                                        <Square size={10} className="fill-green-500 text-green-500" />
                                      ) : isAvailable ? (
                                        <Square size={10} className="fill-yellow-400 text-yellow-400" />
                                      ) : (
                                        <Square size={10} className="text-gray-300" />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </td>
                          <td className={`px-2 py-1 border border-gray-100 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>
                            <div className="flex justify-center gap-1">
                              <button 
                                onClick={(e) => { e.stopPropagation(); handlePreviewOrder(order); }} 
                                className="neu-button p-1 rounded-lg text-blue-600 hover:scale-110 transition-transform"
                                title={isAr ? 'معاينة كملف' : 'Preview as File'}
                              >
                                <Eye size={12} />
                              </button>
                              <button 
                                onClick={(e) => { e.stopPropagation(); openViewModal(order); }} 
                                className="neu-button p-1 rounded-lg text-orange-500 hover:scale-110 transition-transform"
                                title={isAr ? 'عرض التفاصيل' : 'View Details'}
                              >
                                <Edit3 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              ) : (
                <div className="overflow-auto custom-scrollbar" id="purchasing-pending-items-table"
                  style={{ maxHeight: `calc(100dvh - var(--top-bar-size) - var(--filter-bar-size) - var(--title-bar-size) - 24px)` }}
                >
                  <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
                    <thead className="sticky top-0 z-30 shadow-md bg-blue-700 text-white">
                      <tr className="h-10">
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'رقم طلب المشتريات' : 'Purchase Request ID'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'رقم أمر التشغيل' : 'Order #'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'رقم عرض السعر' : 'Quotation #'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'تاريخ الطلب' : 'Request Date'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'العميل' : 'Client'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'الحالة' : 'Status'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'الصنف' : 'Item'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'الكمية' : 'Qty'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'الوحدة' : 'Unit'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'المواصفات' : 'Specs'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-center text-white">{isAr ? 'الإجراءات' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {pendingItemRows.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="py-10 text-center text-gray-500 font-black text-sm">
                            {isAr ? 'لا توجد أصناف منتظرة للاستلام.' : 'No pending items to receive.'}
                          </td>
                        </tr>
                      ) : pagedPendingRows.map((row, rowIndex) => {
                        const showGroupedCells = rowIndex === 0 || pagedPendingRows[rowIndex - 1].order.id !== row.order.id;
                        const rowSpan = showGroupedCells ? pagedPendingRows.filter(r => r.order.id === row.order.id).length : undefined;
                        const relatedRequest = purchaseRequests.find(pr => pr.id === row.order.requestId);
                        const statusLabel = row.order.status === 'completed' ? (isAr ? 'مكتمل' : 'Completed') : (isAr ? 'قيد المعالجة' : 'Pending');

                        return (
                          <tr key={`pending-item-${row.order.id}-${row.item.id}`} className={`group ${rowIndex % 2 === 0 ? 'bg-white' : 'bg-blue-50/50'}`}>
                            {showGroupedCells && (
                              <>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-blue-700 border border-gray-100 align-top">#{row.order.id}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100 align-top">{row.order.orderNumber || '-'}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100 align-top">{relatedRequest?.quotationId || '-'}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100 align-top">{relatedRequest?.createdAt ? new Date(relatedRequest.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : '-'}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100 align-top">{relatedRequest?.clientName || '-'}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black border border-gray-100 align-top">
                                  <span className="px-2 py-1 rounded-lg bg-orange-100 text-orange-600 inline-block uppercase tracking-wider">{statusLabel}</span>
                                </td>
                              </>
                            )}
                            <td className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100">{row.item.itemName}</td>
                            <td className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100">{row.item.quantity}</td>
                            <td className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100">{row.item.unit || '-'}</td>
                            <td className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100">{row.item.specs || '-'}</td>
                            <td className="px-2 py-2 border border-gray-100 text-center">
                              <button
                                type="button"
                                onClick={() => handleReceiveFromPending(row.order, row.item)}
                                className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-[10px] font-black hover:bg-emerald-500 transition-colors"
                              >
                                {isAr ? 'استلام' : 'Receive'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
          </motion.div>
        ) : selectedOrder ? (
          viewMode === 'sheet' ? (
            <ExcelSheetView 
              isAr={isAr}
              title={isAr ? 'تفاصيل طلب الشراء' : 'Purchase Order Details'}
              id={selectedOrder.id}
              data={orderExcelData}
              onClose={() => setSelectedOrder(null)}
              metadata={orderMetadata}
              onExport={async () => {
                const { default: ExcelJS } = await import('exceljs');
                const workbook = new ExcelJS.Workbook();
                const ws = workbook.addWorksheet('Order');
                ws.addRow(orderExcelData.headers);
                orderExcelData.rows.forEach(r => ws.addRow(r));
                await workbook.xlsx.writeFile(`Order_${selectedOrder.id}.xlsx`);
              }}
            />
          ) : (
            <motion.div
              key="details"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <PurchaseOrderDetailsView 
                isAr={isAr}
                order={selectedOrder}
                purchaseRequests={purchaseRequests}
                exportId="printable-purchaseorder-container"
                onClose={() => setSelectedOrder(null)}
                onViewRequest={(reqId) => {
                  const req = purchaseRequests.find(pr => pr.id === reqId);
                  if (req) {
                    setSelectedRequest(req);
                  }
                }}
                onIssueItem={handleIssue}
                onReceiveItem={(orderId, item) => {
                  const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
                  setReceiveData({
                    itemName: item.itemName,
                    quantity: item.quantity - (item.availableQty || 0),
                    unit: item.unit || product?.unit || '',
                    unitPrice: product?.cost || 0,
                    tax: product?.tax || 0,
                    orderId: orderId,
                    itemId: item.id,
                    supplierName: product?.supplierName || '',
                    invoiceNumber: ''
                  });
                  setShowReceiveModal(true);
                }}
                products={products}
                currency={settings.currency}
              />
            </motion.div>
          )
        ) : (
          viewMode === 'sheet' ? (
            <ExcelSheetView 
              isAr={isAr}
              title={isAr ? 'تفاصيل طلب الصنف' : 'Item Request Details'}
              id={selectedRequest!.id}
              data={requestExcelData}
              onClose={() => setSelectedRequest(null)}
              metadata={requestMetadata}
              onExport={async () => {
                const { default: ExcelJS } = await import('exceljs');
                const workbook = new ExcelJS.Workbook();
                const ws = workbook.addWorksheet('Request');
                ws.addRow(requestExcelData.headers);
                requestExcelData.rows.forEach(r => ws.addRow(r));
                await workbook.xlsx.writeFile(`Request_${selectedRequest!.id}.xlsx`);
              }}
            />
          ) : (
            <motion.div
              key="request-details"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <SupplyRequestDetailsView 
                isAr={isAr}
                request={selectedRequest!}
                exportId="printable-supply-request-container"
                onClose={() => setSelectedRequest(null)}
                onIssueItem={handleIssueRequestItem}
                onOpenReceiveInPurchases={handleOpenReceiveInPurchases}
                onIssueAllAvailable={handleIssueAllAvailableRequest}
                products={products}
                currency={settings.currency}
                defaultTax={settings.defaultTax}
                isProductionIssue={true}
              />
            </motion.div>
          )
        )}
      </AnimatePresence>

      {showReceiveModal && (
        <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-[100] p-4 backdrop-blur-sm overflow-y-auto pt-10">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0, y: -20 }} 
            animate={{ scale: 1, opacity: 1, y: 0 }} 
            className="neu-flat w-full max-w-2xl rounded-3xl p-8 bg-white mb-10"
          >
            <h2 className="text-2xl font-bold text-gray-700 mb-6 flex items-center gap-3">
              <ArrowDownToLine className="text-emerald-500" />
              {isAr ? 'استلام أصناف للمخزن' : 'Receive Items to Stock'}
            </h2>
            <form onSubmit={handleReceiveItems} className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2 relative md:col-span-2">
                <label className="text-sm text-gray-400 font-bold">{isAr ? 'اسم الصنف' : 'Item Name'}</label>
                <AutocompleteInput
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700"
                  placeholder={isAr ? 'ابحث عن صنف...' : 'Search item...'}
                  value={receiveData.itemName || ''}
                  onChange={(val) => setReceiveData({ ...receiveData, itemName: val })}
                  onSelect={(val) => {
                    const material = materialPrices.find(mp => mp.materialName.toLowerCase() === val.toLowerCase());
                    const product = products.find(p => p.name.toLowerCase() === val.toLowerCase());
                    setReceiveData({
                      ...receiveData,
                      itemName: val,
                      unit: material?.unit || product?.unit || receiveData.unit || '',
                      unitPrice: material?.price ?? product?.cost ?? receiveData.unitPrice,
                      supplierName: material?.supplierName || receiveData.supplierName || product?.supplierName || ''
                    });
                  }}
                  contextName="item"
                  suggestions={itemNameSuggestions}
                  isAr={isAr}
                  required
                />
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
                <AutocompleteInput
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700"
                  placeholder={isAr ? 'ابحث عن مورد...' : 'Search for supplier...'}
                  value={receiveData.supplierName || ''}
                  onChange={(val) => setReceiveData({ ...receiveData, supplierName: val })}
                  onSelect={(val) => setReceiveData({ ...receiveData, supplierName: val })}
                  contextName="supplier"
                  suggestions={supplierNameSuggestions}
                  isAr={isAr}
                />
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
                  {((receiveData.unitPrice || 0) + (receiveData.tax || 0)) * (receiveData.quantity || 0)} {settings.currency}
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

      <AnimatePresence>
        {showManagerSettings && (
          <div className="fixed inset-0 z-[100] flex items-start justify-center p-4 bg-black/40 backdrop-blur-sm overflow-y-auto pt-10">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -20 }}
              className="bg-white rounded-[40px] shadow-2xl w-full max-w-md overflow-hidden neu-flat mb-10"
            >
              <div className="p-8 border-b border-gray-100 flex items-center justify-between bg-blue-50/50">
                <div className="flex items-center gap-4">
                  <div className="p-3 rounded-2xl bg-blue-700 text-white shadow-lg shadow-blue-600/25">
                    <SettingsIcon size={24} />
                  </div>
                  <ManagerEmailToggle />
                  <div>
                    <h2 className="text-xl font-black text-gray-800 leading-none mb-1">
                      {isAr ? 'إعدادات مدير المشتريات' : 'Purchasing Manager Settings'}
                    </h2>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                      {isAr ? 'بيانات التواصل التلقائي' : 'Automated Contact Details'}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowManagerSettings(false)}
                  className="p-2 rounded-2xl hover:bg-white text-gray-400 hover:text-red-500 transition-all neu-button"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-8 space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">
                    {isAr ? 'اسم مدير المشتريات' : 'Purchasing Manager Name'}
                  </label>
                  <div className="relative group">
                    <div className={`absolute inset-y-0 ${isAr ? 'right-0 pr-4' : 'left-0 pl-4'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-600 transition-colors`}>
                      <UserIcon size={18} />
                    </div>
                    <input
                      type="text"
                      value={managerData.name}
                      onChange={(e) => setManagerData(prev => ({ ...prev, name: e.target.value }))}
                      className={`w-full p-4 ${isAr ? 'pr-12' : 'pl-12'} rounded-2xl bg-gray-50 border-none focus:ring-2 focus:ring-blue-500/25 text-sm font-bold text-gray-700 neu-inset transition-all`}
                      placeholder={isAr ? 'أدخل الاسم...' : 'Enter name...'}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">
                    {isAr ? 'رقم الجوال' : 'Phone Number'}
                  </label>
                  <div className="relative group">
                    <div className={`absolute inset-y-0 ${isAr ? 'right-0 pr-4' : 'left-0 pl-4'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-600 transition-colors`}>
                      <Truck size={18} />
                    </div>
                    <input
                      type="text"
                      value={managerData.phone}
                      onChange={(e) => setManagerData(prev => ({ ...prev, phone: e.target.value }))}
                      className={`w-full p-4 ${isAr ? 'pr-12' : 'pl-12'} rounded-2xl bg-gray-50 border-none focus:ring-2 focus:ring-blue-500/25 text-sm font-bold text-gray-700 neu-inset transition-all`}
                      placeholder={isAr ? '010...' : '010...'}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">
                    {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                  </label>
                  <div className="relative group">
                    <div className={`absolute inset-y-0 ${isAr ? 'right-0 pr-4' : 'left-0 pl-4'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-600 transition-colors`}>
                      <FileText size={18} />
                    </div>
                    <input
                      type="email"
                      value={managerData.email}
                      onChange={(e) => setManagerData(prev => ({ ...prev, email: e.target.value }))}
                      className={`w-full p-4 ${isAr ? 'pr-12' : 'pl-12'} rounded-2xl bg-gray-50 border-none focus:ring-2 focus:ring-blue-500/25 text-sm font-bold text-gray-700 neu-inset transition-all`}
                      placeholder="zanounsystems@gmail.com"
                    />
                  </div>
                </div>

                <div className="pt-4 space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-2xl bg-blue-50/70 border border-blue-200/60">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg transition-all ${managerData.emailAutomationEnabled ? 'bg-blue-700 text-white shadow-lg shadow-blue-600/25' : 'bg-gray-100 text-gray-400 border border-gray-200'}`}>
                        {managerData.emailAutomationEnabled ? (
                          <RefreshCw size={14} className="animate-spin-slow" />
                        ) : (
                          <BellOff size={14} />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-black text-gray-700">{isAr ? 'تفعيل الأتمتة البريدية' : 'Enable Email Automation'}</p>
                        <p className="text-[9px] text-gray-400 font-bold">{isAr ? 'تفعيل إرسال الرسائل التلقائية' : 'Enable automated email sending'}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setManagerData(prev => ({ ...prev, emailAutomationEnabled: !prev.emailAutomationEnabled }))}
                      className={`w-10 h-5 rounded-full transition-all relative ${managerData.emailAutomationEnabled ? 'bg-blue-700' : 'bg-gray-300'}`}
                    >
                      <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${isAr ? (managerData.emailAutomationEnabled ? 'left-1' : 'right-1') : (managerData.emailAutomationEnabled ? 'right-1' : 'left-1')}`} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-2xl bg-emerald-50/50 border border-emerald-100/50">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${managerData.notifyOnNewRequest ? 'bg-emerald-500 text-white' : 'bg-gray-200 text-gray-400'}`}>
                        <Mail size={14} />
                      </div>
                      <div>
                        <p className="text-xs font-black text-gray-700">{isAr ? 'إشعار بالطلبات الجديدة' : 'Notify on New Requests'}</p>
                        <p className="text-[9px] text-gray-400 font-bold">{isAr ? 'إرسال إيميل عند إضافة طلب توريد خامات من المخزن' : 'Send email when a supply request is added'}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setManagerData(prev => ({ ...prev, notifyOnNewRequest: !prev.notifyOnNewRequest }))}
                      className={`w-10 h-5 rounded-full transition-all relative ${managerData.notifyOnNewRequest ? 'bg-emerald-500' : 'bg-gray-300'}`}
                    >
                      <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${isAr ? (managerData.notifyOnNewRequest ? 'left-1' : 'right-1') : (managerData.notifyOnNewRequest ? 'right-1' : 'left-1')}`} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-8 bg-gray-50/50 flex gap-4">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowManagerSettings(false)}
                  className="flex-1 p-4 rounded-2xl text-sm font-black text-gray-500 neu-button"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleSaveManagerSettings}
                  className="flex-1 p-4 rounded-2xl text-sm font-black text-white bg-blue-600 shadow-lg shadow-blue-600/25"
                >
                  {isAr ? 'حفظ التغييرات' : 'Save Changes'}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Purchasing;
