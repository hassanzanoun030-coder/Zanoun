import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useApp, useAppData, useAppFilters} from '../AppContext';
import { motion, AnimatePresence } from 'framer-motion';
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
  Truck
} from 'lucide-react';
import { PurchaseRequest, PurchaseRequestItem, OperationOrder, Product, PurchaseOrder, PurchaseOrderItem } from '../types';
import { purchaseRequestSchema } from '../src/lib/schemas';
import { getPurchaseRequestRepresentative } from '../src/lib/orderSupplyRequests';
import { dbService } from '../dbService';
import { useClickOutside } from '../hooks/useClickOutside';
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
import { DateRangeFilter } from '../components/common/DateRangeFilter';
import { useTableToolbar } from '../components/common/TableToolbar';
import { toast } from 'sonner';
import { isDateWithinRange } from '../src/utils/dateRange';
import { uniqueByKey } from '../src/utils/arrayUtils';
import DisplayFilterSelect from '../components/common/DisplayFilterSelect';
import { getStatusColorClass } from '../utils/statusColors';

const Purchases: React.FC = () => {
    const { settings, user, refreshPurchaseRequests, purchasePrefill, setPurchasePrefill, purchaseSearchTerm, setPurchaseSearchTerm, purchaseRequestToViewId, setPurchaseRequestToViewId, returnToTabOnClose, setReturnToTabOnClose, setActiveTab, setPreviewData, addNotification, refreshProducts, purchaseReceivePrefill, setPurchaseReceivePrefill, refreshMaterialPrices, refreshPurchaseOrders, refreshOperationOrders, isAr, setHasUnseenPurchases, setHasUnseenPurchasing, setHasUnseenInventory, setDateRange, setSortBy, setSortOrder, setShowDateFilter, confirm, savePurchaseRequest, saveOperationOrder, savePurchaseOrder, resendPurchaseRequestEmail, sendAutomatedEmail, emitDataUpdated, updateSettings, setShowManagersModal, setManagerSelectionCallback, setSubHeaderContent, setSubHeaderActions, setPageTitleContent, saveProduct, deletePurchaseRequest, setIsTitleBarHidden, setIsFiltersBarHidden } = useApp();
  const { purchaseRequests, sections, clients, products, purchaseOrders, operationOrders } = useAppData();
  const { dateRange, sortBy, sortOrder, showDateFilter } = useAppFilters();
  
  const isDept = user?.role === 'department';
  const isPurchasesMgr = user?.role === 'purchases_manager';
  const isAdmin = user?.role === 'hassan' || user?.role === 'admin';
  
  const [statusFilter, setStatusFilter] = useState<'all' | 'received' | 'sent' | 'pending' | 'finished'>('all');
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const dateFilterRef = useRef<HTMLDivElement>(null);

  useClickOutside(dateFilterRef, () => setShowDateDropdown(false));
  const [selectedRequest, setSelectedRequest] = useState<PurchaseRequest | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);
  const [activePurchaseTab, setActivePurchaseTab] = useState<'orders' | 'items'>('orders');
  const [itemsViewFilter, setItemsViewFilter] = useState<'all' | 'waiting' | 'received'>('waiting');
  const [viewMode, setViewMode] = useState<'standard' | 'sheet'>('standard');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSearchExpandedLocal, setIsSearchExpandedLocal] = useState<boolean>(true);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    soundService.playActive();
    const toastId = toast.loading(isAr ? 'جاري التحديث...' : 'Refreshing...');
    
    try {
      await Promise.all([
        refreshPurchaseRequests(),
        refreshPurchaseOrders(),
        refreshProducts()
      ]);
      toast.success(isAr ? 'تم التحديث بنجاح' : 'Refreshed successfully', { id: toastId });
      soundService.playSuccess();
    } catch (error) {
      toast.error(isAr ? 'فشل التحديث' : 'Refresh failed', { id: toastId });
      soundService.playError();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleReceiveFromPending = (request: PurchaseRequest, item: PurchaseRequestItem) => {
    const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
    const receivedQuantity = Math.min(item.quantity, Math.max(0, Number(item.availableQty ?? (item.isReceived ? item.quantity : 0)) || 0));
    const linkedPurchaseOrder = purchaseOrders.find(order =>
      order.requestId === request.id && order.items.some(orderItem => orderItem.requestItemId === item.id || orderItem.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase())
    );
    setReceiveData({
      itemName: item.itemName,
      quantity: Math.max(0, item.quantity - receivedQuantity),
      unit: item.unit || product?.unit || '',
      unitPrice: product?.cost || item.unitPrice || 0,
      tax: settings.defaultTax,
      requestId: request.id,
      orderId: linkedPurchaseOrder?.id || '',
      itemId: item.id,
      supplierName: product?.supplierName || '',
      invoiceNumber: ''
    });
    setShowReceiveModal(true);
  };

  const excelData = useMemo(() => {
    if (!selectedRequest) return { headers: [], rows: [] };
    
    const headers = isAr 
      ? ['حالة الصنف', 'الكمية', 'الوحدة', 'الصنف', 'إجمالي التكلفة', 'تاريخ الاستلام']
      : ['Status', 'Qty', 'Unit', 'Item', 'Total Cost', 'Received Date'];
      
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
      { label: isAr ? 'المندوب' : 'Representative', value: selectedRequest.representative || '-' },
      { label: isAr ? 'تاريخ الطلب' : 'Request Date', value: selectedRequest.date || '-' },
      { label: isAr ? 'الحالة' : 'Status', value: selectedRequest.status || '-' }
    ];
  }, [selectedRequest, isAr]);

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

  const orderMetadata = useMemo(() => {
    if (!selectedOrder) return [];
    return [
      { label: isAr ? 'رقم أمر التشغيل' : 'Order No.', value: selectedOrder.orderNumber || '-' },
      { label: isAr ? 'العميل' : 'Client', value: selectedOrder.clientName || '-' },
      { label: isAr ? 'التاريخ' : 'Date', value: selectedOrder.date || '-' },
      { label: isAr ? 'الحالة' : 'Status', value: selectedOrder.status || '-' }
    ];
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
  const [isEditMode, setIsEditMode] = useState(false);
  const [editItems, setEditItems] = useState<PurchaseRequestItem[]>([]);
  const [hasChanges, setHasChanges] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState<string | null>(null);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showEmailSelection, setShowEmailSelection] = useState(false);
  const [emailSelectionType, setEmailSelectionType] = useState<'registered' | 'new'>('registered');
  const [customEmail, setCustomEmail] = useState('');
  const [emailTargetRequest, setEmailTargetRequest] = useState<PurchaseRequest | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [receiveData, setReceiveData] = useState({ 
    itemName: '', 
    quantity: 0,
    unit: 'حبة',
    unitPrice: 0,
    tax: 0,
    requestId: '',
    orderId: '',
    itemId: '',
    supplierName: '',
    invoiceNumber: ''
  });

  const itemNameSuggestions = useMemo(() => {
    const setNames = new Set<string>();
    products.forEach(p => {
      if (p?.name) setNames.add(p.name);
    });
    return Array.from(setNames);
  }, [products]);

  const supplierNameSuggestions = useMemo(() => {
    const setNames = new Set<string>();
    clients.filter(c => c.type === 'supplier').forEach(s => {
      if (s.name) setNames.add(s.name);
    });
    return Array.from(setNames);
  }, [clients]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const filteredRequests = useMemo(() => {
    return purchaseRequests.filter(r => {
      const matchesSearch = r.items.some(i => i.itemName.toLowerCase().includes(purchaseSearchTerm.toLowerCase())) || 
                            (r.orderId && r.orderId.includes(purchaseSearchTerm)) || 
                            (r.clientName && r.clientName.toLowerCase().includes(purchaseSearchTerm.toLowerCase()));
      
      let matchesStatus = true;
      if (statusFilter === 'received') matchesStatus = r.status === 'received';
      else if (statusFilter === 'sent') matchesStatus = r.status === 'sent';
      else if (statusFilter === 'pending') matchesStatus = r.status === 'pending';
      else if (statusFilter === 'finished') matchesStatus = r.status === 'received' || r.status === 'rejected';
      else if (statusFilter === 'all') matchesStatus = true;

      const matchesDept = isDept ? r.department === user?.jobTitle : true;
      
      const matchesDate = isDateWithinRange(r.date, dateRange);

      return matchesSearch && matchesStatus && matchesDept && matchesDate;
    }).sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
    });
  }, [purchaseRequests, purchaseSearchTerm, statusFilter, isDept, user?.jobTitle, dateRange, sortOrder]);

  const pendingItemRows = useMemo(() => {
    const rows = filteredRequests.flatMap(request => request.items.map(item => ({ request, item })));
    return rows.filter(({ item }) => {
      if (itemsViewFilter === 'waiting') {
        return !item.isReceived;
      }
      if (itemsViewFilter === 'received') {
        return item.isReceived;
      }
      return true;
    });
  }, [filteredRequests, itemsViewFilter]);

  const pendingItemRequestCounts = useMemo(() => {
    const counts = new Map<string, number>();
    pendingItemRows.forEach(({ request }) => {
      counts.set(request.id, (counts.get(request.id) || 0) + 1);
    });
    return counts;
  }, [pendingItemRows]);

  const purchasesTableRef = useRef<HTMLDivElement>(null);
  const purchasesToolbar = useTableToolbar({
    storageKey: activePurchaseTab === 'orders' ? 'purchases-orders' : 'purchases-items',
    total: activePurchaseTab === 'orders' ? filteredRequests.length : pendingItemRows.length,
    tableRef: activePurchaseTab === 'orders' ? purchasesTableRef : undefined,
    enabled: !selectedRequest && !showCreateModal && !selectedOrder,
    resetKey: `${activePurchaseTab}-${purchaseSearchTerm}-${statusFilter}-${itemsViewFilter}`
  });
  const pagedRequests = useMemo(() => purchasesToolbar.slice(filteredRequests), [purchasesToolbar.slice, filteredRequests]);
  const pagedPendingRows = useMemo(() => purchasesToolbar.slice(pendingItemRows), [purchasesToolbar.slice, pendingItemRows]);

  const filterCounts = useMemo(() => ({
    all: purchaseRequests.length,
    pending: purchaseRequests.filter(r => r.status === 'pending').length,
    sent: purchaseRequests.filter(r => r.status === 'sent').length,
    finished: purchaseRequests.filter(r => r.status === 'received' || r.status === 'rejected').length
  }), [purchaseRequests]);

  const handleExportExcel = useCallback(() => {
    // If a detail view is open, export its contents
    if (selectedRequest) {
      const headers = excelData.headers;
      const rows = excelData.rows;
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
        headers.map(() => 20),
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
      ? (status === 'received' ? 'مستلم' : status === 'sent' ? 'مرسل' : 'قيد المعالجة')
      : status;

    const formatType = (orderType?: string) => isAr
      ? (orderType === 'sample' ? 'عينة' : 'طلبية')
      : (orderType || 'order');

    const getWarehouseStatus = (item: PurchaseRequestItem) => {
      const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
      if (!product) return isAr ? 'غير معروف' : 'Unknown';
      if (product.stock >= item.quantity) return isAr ? 'متوفر' : 'Available';
      if (product.stock > 0) return isAr ? 'جزئي' : 'Partial';
      return isAr ? 'غير متوفر' : 'Out of Stock';
    };

    let data: any[] = [];
    let mergeRanges: Array<{start:{row:number,col:number},end:{row:number,col:number}}> | undefined;

    if (activePurchaseTab === 'orders') {
      data = filteredRequests.map(r => ({
        [isAr ? 'رقم طلب توريد خامات' : 'Raw Material Supply Req. ID']: r.id,
        [isAr ? 'رقم أمر التشغيل' : 'Order #']: r.orderNumber || '-',
        [isAr ? 'النوع' : 'Type']: formatType(r.orderType),
        [isAr ? 'رقم عرض السعر' : 'Quotation #']: r.quotationId || '-',
        [isAr ? 'العميل' : 'Client']: r.clientName || '-',
        [isAr ? 'المندوب' : 'Representative']: r.representative || '-',
        [isAr ? 'تاريخ ووقت الطلب' : 'Req. Date & Time']: r.createdAt ? new Date(r.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : '-',
        [isAr ? 'تاريخ تسليم الطلبية' : 'Delivery Date']: r.date?.replace('T', ' ') || '-',
        [isAr ? 'الحالة' : 'Status']: formatStatus(r.status)
      }));
    } else {
      // build rows and compute merge ranges for grouped requests
      const rows: any[] = [];
      const groups: Array<{id:string,start:number,count:number}> = [];
      const groupIndex = new Map<string, number>();
      pendingItemRows.forEach(({ request, item }, idx) => {
        rows.push({
          [isAr ? 'رقم طلب توريد خامات' : 'Supply Req ID']: request.id,
          [isAr ? 'رقم أمر التشغيل' : 'Order #']: request.orderNumber || '-',
          [isAr ? 'رقم عرض السعر' : 'Quotation #']: request.quotationId || '-',
          [isAr ? 'تاريخ الطلب' : 'Request Date']: request.date?.replace('T', ' ') || '-',
          [isAr ? 'العميل' : 'Client']: request.clientName || '-',
          [isAr ? 'الحالة' : 'Status']: formatStatus(request.status),
          [isAr ? 'الصنف' : 'Item']: item.itemName,
          [isAr ? 'الكمية' : 'Qty']: item.quantity,
          [isAr ? 'الوحدة' : 'Unit']: item.unit || '-',
          [isAr ? 'المواصفات' : 'Specs']: item.specs || '-',
          [isAr ? 'حالة المخزن' : 'Warehouse Status']: getWarehouseStatus(item)
        });

        if (!groupIndex.has(request.id)) {
          groupIndex.set(request.id, groups.length);
          groups.push({ id: request.id, start: idx, count: 1 });
        } else {
          const g = groups[groupIndex.get(request.id)!];
          g.count += 1;
        }
      });

      data = rows;

      if (groups.length > 0) {
        const headers = data.length > 0 ? Object.keys(data[0]) : [];
        const itemColIndex = headers.findIndex(h => h === (isAr ? 'الصنف' : 'Item')) + 1; // 1-based
        const dataStartRow = 3; // company header + header row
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
      isAr ? 'المشتريات' : 'Purchases',
      `Purchases_${new Date().toISOString().split('T')[0]}.xlsx`,
      settings.companyName,
      activePurchaseTab === 'orders'
        ? [18, 15, 12, 18, 22, 18, 25, 18, 18]
        : [18, 15, 18, 18, 22, 15, 25, 10, 12, 20, 18],
      isAr,
      user?.username,
      undefined,
      mergeRanges
    );
  }, [activePurchaseTab, filteredRequests, pendingItemRows, products, isAr, settings.companyName, user?.username]);

  const handleExportPDF = useCallback(async () => {
    let element: HTMLElement | null = null;
    if (selectedRequest) {
      element = document.getElementById('printable-request-container');
    } else if (selectedOrder) {
      element = document.getElementById('printable-order-container');
    } else {
      const tableId = activePurchaseTab === 'items' ? 'purchases-pending-items-table' : 'purchases-table';
      element = document.getElementById(tableId);
    }

    if (element) {
      await pdfService.generateFromElement(element, isAr ? 'المشتريات' : 'Purchases', false, user?.username);
    }
  }, [activePurchaseTab, isAr, user?.username]);

  const subHeaderActions = useMemo(() => ({
    onExportExcel: handleExportExcel,
    onExportPDF: handleExportPDF
  }), [handleExportExcel, handleExportPDF]);

  const lastSentTitle = useRef<string>('');
  const lastSentSubHeader = useRef<any>(null);
  const lastSentActions = useRef<any>(null);

  const pageTitle = useMemo(() => {
    const activeItemsLabel = itemsViewFilter === 'received'
      ? (isAr ? 'مستلمة' : 'Received')
      : itemsViewFilter === 'waiting'
        ? (isAr ? 'انتظار' : 'Waiting')
        : (isAr ? 'الكل' : 'All');

    if (selectedRequest || showCreateModal || selectedOrder) {
      return (
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="h-8 w-[1px] bg-gray-200/50 mx-1" />
            <div>
              <h1 className="text-sm font-black text-blue-600 leading-none mb-1">
                {showCreateModal 
                  ? (isAr ? 'إنشاء طلب شراء خامات' : 'Create Raw Material Purchase Request')
                  : selectedOrder
                  ? (isAr ? 'تفاصيل طلب شراء خامات' : 'Raw Material Purchase Request Details')
                  : (isAr ? 'تفاصيل طلب شراء خامات' : 'Raw Material Purchase Request Details')}
              </h1>
              <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest">
                {showCreateModal 
                  ? (isAr ? 'إضافة طلب جديد' : 'Add new request') 
                  : selectedOrder
                  ? `#${selectedOrder.id}`
                  : `#${selectedRequest?.id}`}
              </p>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="fc-page-tabs flex items-center flex-wrap gap-2 bg-white/40 p-1 rounded-2xl neu-inset border border-white/20">
          <button
            type="button"
            onClick={() => setActivePurchaseTab('orders')}
            className={`px-4 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${activePurchaseTab === 'orders' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
          >
            {isAr ? 'طلبات التوريد' : 'Supply Requests'}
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
      </div>
    );
  }, [isAr, selectedRequest, showCreateModal, selectedOrder, activePurchaseTab, itemsViewFilter]);

  useEffect(() => {
    const generatePreview = async () => {
      if (showEmailModal && emailTargetRequest) {
        // Wait for the printable element to be rendered
        setTimeout(async () => {
          const element = document.getElementById('printable-request-container');
          if (element) {
            try {
              const blob = await pdfService.generateFromElement(element, `Purchase_Request_${emailTargetRequest.id}`, true, user?.username);
              if (blob instanceof Blob) {
                const url = URL.createObjectURL(blob);
                setPreviewUrl(url);
              }
            } catch (err) {
              console.error('Failed to generate preview:', err);
            }
          }
        }, 500);
      } else {
        if (previewUrl) {
          URL.revokeObjectURL(previewUrl);
          setPreviewUrl(null);
        }
      }
    };

    generatePreview();
  }, [showEmailModal, emailTargetRequest]);

  const handleUpdateStatus = async (request: PurchaseRequest, newStatus: PurchaseRequest['status']) => {
    const updated = { ...request, status: newStatus };
    await savePurchaseRequest(updated);
    await refreshPurchaseRequests();
    emitDataUpdated('purchaseRequests');
    soundService.playActive();
  };

  const openViewModal = async (req: PurchaseRequest, itemsOverride?: PurchaseRequestItem[]) => {
    const requestToOpen = req.isNew ? { ...req, isNew: false } : req;
    if (req.isNew) {
      try {
        await dbService.savePurchaseRequest(requestToOpen);
        emitDataUpdated('purchaseRequests', requestToOpen);
        await refreshPurchaseRequests();
      } catch (error) {
        console.error('Failed to mark purchase request as seen:', error);
        toast.error(isAr ? 'تعذر تحديث علامة طلب الشراء الجديد' : 'Could not update the new purchase request indicator');
        return;
      }
    }
    
    const initialEditItems = itemsOverride || requestToOpen.items.map(item => {
      const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
      const unitPrice = product ? product.cost : (item.unitPrice || 0);
      const taxPerUnit = product ? (product.tax || 0) : 0;
      const totalTax = product ? (taxPerUnit * item.quantity) : (item.tax || 0);
      
      let status: PurchaseRequestItem['status'] = 'not_available';
      if (product) {
        if (product.stock >= item.quantity) status = 'available';
        else if (product.stock > 0) status = 'partial';
      }

      return { 
        ...item, 
        isReceived: !!item.isReceived,
        unit: item.unit || product?.unit || '',
        unitPrice,
        tax: totalTax,
        totalCost: (item.quantity * unitPrice) + totalTax,
        status: item.status || status
      };
    });

    setEditItems(initialEditItems);
    setSelectedRequest({ ...requestToOpen, items: initialEditItems });
    setIsEditMode(false);
    setHasChanges(false);
    setPreviewData(null);
    soundService.playActive();
  };

  const openCreateModal = () => {
    setShowCreateModal(true);
    setSelectedRequest(null);
  };

  useEffect(() => {
    if (!selectedRequest?.id) return;
    const updatedRequest = purchaseRequests.find(pr => pr.id === selectedRequest.id);
    if (updatedRequest && updatedRequest !== selectedRequest) {
      setSelectedRequest(updatedRequest);
    }
  }, [purchaseRequests, selectedRequest]);

  const subHeaderContent = useMemo(() => (
    <div className="flex flex-wrap items-center gap-3 flex-1 justify-end">
      <ExpandableSearch value={purchaseSearchTerm} onChange={setPurchaseSearchTerm} />
      <DisplayFilterSelect
        value={statusFilter}
        onChange={(value) => setStatusFilter(value as typeof statusFilter)}
        ariaLabel={isAr ? 'فلتر حالة طلبات الشراء' : 'Purchase request status filter'}
        isAr={isAr}
        options={[
          { value: 'all', label: isAr ? 'الكل' : 'All', icon: <Layers size={12} />, count: filterCounts.all },
          { value: 'pending', label: isAr ? 'منتظر' : 'Pending', icon: <Clock size={12} />, count: filterCounts.pending },
          { value: 'sent', label: isAr ? 'مرسل' : 'Sent', icon: <Send size={12} />, count: filterCounts.sent },
          { value: 'finished', label: isAr ? 'منتهي' : 'Finished', icon: <CheckCircle2 size={12} />, count: filterCounts.finished }
        ]}
      />

      <div className="flex gap-1 bg-white/20 p-1 rounded-xl neu-inset shrink-0">
        <button
          onClick={() => setViewMode('standard')}
          className={`px-1.5 py-1 rounded-lg transition-all flex items-center gap-2 ${viewMode === 'standard' ? 'neu-inset text-blue-600' : 'text-gray-400 hover:text-blue-400'}`}
          title={isAr ? 'عرض عادي' : 'Standard View'}
        >
          <Layers size={12} />
        </button>
        <button
          onClick={() => setViewMode('sheet')}
          className={`px-1.5 py-1 rounded-lg transition-all flex items-center gap-2 ${viewMode === 'sheet' ? 'neu-inset text-emerald-600' : 'text-gray-400 hover:text-emerald-400'}`}
          title={isAr ? 'عرض شيت' : 'Sheet View'}
        >
          <FileSpreadsheet size={12} />
        </button>
      </div>

      <div className="flex gap-1 md:gap-2 shrink-0">
        <DateRangeFilter 
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
        />
        {!isPurchasesMgr && (
          <SubHeaderAddButton
            type="button"
            onClick={openCreateModal}
            className="fc-filter-add-button neu-button rounded-xl text-blue-500"
            title={isAr ? 'طلب جديد' : 'New Request'}
            aria-label={isAr ? 'طلب جديد' : 'New Request'}
          >
            <Plus size={14} />
          </SubHeaderAddButton>
        )}
      </div>
    </div>
  ), [isAr, isPurchasesMgr, statusFilter, purchaseSearchTerm, filterCounts, setPurchaseSearchTerm, viewMode, isRefreshing, handleRefresh]);

  useEffect(() => {
    if (lastSentActions.current !== subHeaderActions) {
      setSubHeaderActions(subHeaderActions);
      lastSentActions.current = subHeaderActions;
    }
  }, [subHeaderActions, setSubHeaderActions]);

  const pageTitleKey = `${activePurchaseTab}-${itemsViewFilter}-${selectedRequest?.id ?? 'none'}-${selectedOrder?.id ?? 'none'}-${showCreateModal ? 'create' : 'view'}`;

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

  useEffect(() => {
    if (lastSentSubHeader.current !== subHeaderContent) {
      setSubHeaderContent(subHeaderContent);
      lastSentSubHeader.current = subHeaderContent;
    }
    return () => {
      setSubHeaderContent(null);
      lastSentSubHeader.current = null;
    };
  }, [subHeaderContent, setSubHeaderContent]);

  useEffect(() => {
    return () => {
      setSubHeaderActions(undefined);
      lastSentActions.current = null;
    };
  }, [setSubHeaderActions]);

  const [newRequestData, setNewRequestData] = useState<Partial<PurchaseRequest>>({
    department: user?.jobTitle || sections[0]?.name || '',
    items: [{ id: generateId(), itemName: '', quantity: 1, unit: 'حبة', specs: '', isReceived: false, unitPrice: 0, tax: 0, totalCost: 0 }],
    notes: '',
    date: new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'),
    quotationId: '',
    clientName: '',
    representative: user?.username || '',
    orderNumber: ''
  });

  useEffect(() => {
    if (showCreateModal && newRequestData.items?.length === 1 && newRequestData.items[0].itemName === '') {
      // Initialize the first item with default tax if it's a fresh modal
      setNewRequestData(prev => ({
        ...prev,
        items: prev.items?.map(item => ({ ...item, tax: 0 })) // We'll calculate it when price is entered
      }));
    }
  }, [showCreateModal]);

  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(null);

  useEffect(() => {
    if (purchaseRequestToViewId) {
      const targetReq = purchaseRequests.find(pr => pr.id === purchaseRequestToViewId);
      if (targetReq) {
        openViewModal(targetReq);
      }
      setPurchaseRequestToViewId(null);
    }
  }, [purchaseRequestToViewId, purchaseRequests]);

  useEffect(() => {
    if (purchasePrefill) {
      setNewRequestData({
        ...newRequestData,
        ...purchasePrefill,
        department: user?.jobTitle || purchasePrefill.department || sections[0]?.name || '',
        items: purchasePrefill.items && purchasePrefill.items.length > 0 
                ? [...purchasePrefill.items, { id: generateId(), itemName: '', quantity: 1, unit: 'حبة', specs: '', isReceived: false, unitPrice: 0, tax: 0, totalCost: 0 }]
                : [{ id: generateId(), itemName: '', quantity: 1, unit: 'حبة', specs: '', isReceived: false, unitPrice: 0, tax: 0, totalCost: 0 }],
        date: purchasePrefill.date || new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'),
        quotationId: purchasePrefill.quotationId || '',
        orderNumber: purchasePrefill.orderNumber || '',
        clientName: purchasePrefill.clientName || '',
        representative: getPurchaseRequestRepresentative(purchasePrefill, operationOrders) || user?.username || ''
      });
      setShowCreateModal(true);
      setPurchasePrefill(null); 
    }
  }, [purchasePrefill, operationOrders, user?.username]);

  useEffect(() => {
    if (!purchaseReceivePrefill) return;

    const targetRequest = purchaseRequests.find(r => r.id === purchaseReceivePrefill.requestId);
    if (!targetRequest) return;

    if (!selectedRequest || selectedRequest.id !== targetRequest.id) {
      openViewModal(targetRequest);
      return;
    }

    const item = selectedRequest.items.find(i => i.id === purchaseReceivePrefill.itemId);
    if (!item) return;

    const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
    setReceiveData({
      itemName: item.itemName,
      quantity: (purchaseReceivePrefill.quantity ?? item.quantity) - (item.availableQty || 0),
      unit: purchaseReceivePrefill.unit || item.unit || product?.unit || '',
      unitPrice: purchaseReceivePrefill.unitPrice ?? product?.cost ?? item.unitPrice ?? 0,
      tax: product?.tax ?? settings.defaultTax ?? 0,
      requestId: selectedRequest.id,
      orderId: selectedRequest.orderId || '',
      itemId: item.id,
      supplierName: product?.supplierName || selectedRequest.clientName || '',
      invoiceNumber: item.invoiceNumber || ''
    });
    setShowReceiveModal(true);
    setPurchaseReceivePrefill(null);
  }, [purchaseReceivePrefill, selectedRequest, purchaseRequests, products, settings.defaultTax, openViewModal]);

  const checkReturnFlow = () => {
    if (returnToTabOnClose) {
      setActiveTab(returnToTabOnClose);
      setReturnToTabOnClose(null);
    }
  };

  const handleIssue = async (order: PurchaseOrder, item: PurchaseOrderItem) => {
    if (item.isIssued) return;

    // 1. Find product in inventory
    const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
    if (!product) {
      toast.error(isAr ? 'المنتج غير موجود في المخزن' : 'Product not found in inventory');
      return;
    }

    if (product.stock < item.quantity) {
      toast.error(isAr ? 'الكمية في المخزن غير كافية' : 'Insufficient stock in inventory');
      return;
    }

    const confirmed = await confirm({
      title: isAr ? 'تأكيد الاستلام' : 'Confirm Receipt',
      message: isAr ? `هل أنت متأكد من استلام ${item.quantity} من ${item.itemName}؟` : `Are you sure you want to receive ${item.quantity} of ${item.itemName}?`,
      type: 'warning'
    });

    if (!confirmed) return;

    // 2. Add to inventory
    const updatedProduct = { ...product, stock: product.stock + item.quantity };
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
      items: order.items.map(i => i.id === item.id ? { ...i, isIssued: true, issuedAt: now } : i)
    };
    
    // Check if all items are issued
    const allIssued = updatedOrder.items.every(i => i.isIssued);
    if (allIssued) {
      updatedOrder.status = 'completed';
    }
    
    await savePurchaseOrder(updatedOrder);
    await refreshPurchaseOrders();
    emitDataUpdated('purchaseOrders');
    
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
  };

  const handleSaveAndClose = async (req?: PurchaseRequest, items?: PurchaseRequestItem[]) => {
    const currentRequest = req || selectedRequest;
    const currentItems = items || editItems;
    if (!currentRequest) return;
    
    setFormErrors({});
    
    if (hasChanges || isEditMode || items) {
      const rawItems = currentItems.filter(i => i.itemName.trim() !== '');
      const mergedItems: PurchaseRequestItem[] = [];
      rawItems.forEach(item => {
        const existing = mergedItems.find(v => 
          v.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase() && 
          (v.unit || '').trim().toLowerCase() === (item.unit || '').trim().toLowerCase()
        );
        if (existing) {
          existing.quantity += item.quantity;
          if (item.specs && !existing.specs.includes(item.specs)) {
            existing.specs = existing.specs ? `${existing.specs} | ${item.specs}` : item.specs;
          }
          if (existing.unitPrice) {
            existing.tax = (existing.tax || 0) + (item.tax || 0);
            existing.totalCost = (existing.totalCost || 0) + (item.totalCost || 0);
          }
        } else {
          mergedItems.push({ ...item });
        }
      });

      const allReceived = mergedItems.every(item => item.isReceived);
      const someReceived = mergedItems.some(item => item.isReceived);
      
      let newStatus = currentRequest.status;
      if (allReceived) newStatus = 'received';
      else if (someReceived && currentRequest.status === 'sent') newStatus = 'pending';

      const requestData = {
        ...currentRequest,
        status: newStatus,
        items: mergedItems
      };

      const result = purchaseRequestSchema.safeParse(requestData);
      if (!result.success) {
        const errors: Record<string, string> = {};
        result.error.issues.forEach(issue => {
          errors[issue.path.join('.')] = issue.message;
        });
        setFormErrors(errors);
        toast.error(isAr ? 'يرجى التحقق من البيانات المدخلة' : 'Please check the input data');
        return;
      }

      await savePurchaseRequest(result.data as PurchaseRequest);
      await refreshPurchaseRequests();
      soundService.playActive();
    }
    
    setSelectedRequest(null);
    setIsEditMode(false);
    setHasChanges(false);
    checkReturnFlow();
  };

  const handleCancelAndClose = () => {
    setSelectedRequest(null);
    setIsEditMode(false);
    setHasChanges(false);
    checkReturnFlow();
  };

  const updateItemField = (id: string, field: keyof PurchaseRequestItem, value: any, req?: PurchaseRequest, items?: PurchaseRequestItem[]) => {
    const currentItems = items || editItems;
    const updated = currentItems.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'unitPrice' || field === 'quantity') {
          const qty = field === 'quantity' ? value : item.quantity;
          const price = field === 'unitPrice' ? value : (item.unitPrice || 0);
          const tax = (qty * price) * (settings.defaultTax / 100);
          updatedItem.tax = tax;
          updatedItem.totalCost = (qty * price) + tax;
        } else if (field === 'tax') {
          const qty = item.quantity;
          const price = item.unitPrice || 0;
          updatedItem.totalCost = (qty * price) + value;
        }
        return updatedItem;
      }
      return item;
    });
    setEditItems(updated);
    setHasChanges(true);
    if (req) {
      openViewModal(req, updated);
    }
  };

  const handleReceiveItems = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveData.itemName || receiveData.quantity <= 0) return;

    const request = receiveData.requestId 
      ? purchaseRequests.find(r => r.id === receiveData.requestId)
      : receiveData.orderId
      ? purchaseRequests.find(r => r.id === purchaseOrders.find(po => po.id === receiveData.orderId)?.requestId)
      : null;
    
    if (!request) {
      // If no request, we might be receiving directly for a PO
      const order = receiveData.orderId ? purchaseOrders.find(po => po.id === receiveData.orderId) : null;
      if (order) {
        // Handle PO receiving only
        const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
        const updatedOrder: PurchaseOrder = {
          ...order,
          items: order.items.map(i => {
            if (i.id === receiveData.itemId) {
              const newAvailable = (i.availableQty || 0) + receiveData.quantity;
              const isFullyReceived = newAvailable >= i.quantity;
              let newStatus: PurchaseOrderItem['status'] = 'not_available';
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
          })
        };
        const allAvailable = updatedOrder.items.every(i => i.status === 'available');
        if (allAvailable) updatedOrder.status = 'completed';
        
        await savePurchaseOrder(updatedOrder);
        await refreshPurchaseOrders();
        emitDataUpdated('purchaseOrders');
        
        // Update inventory - ADD to stock
        const product = products.find(p => p && p.name && p.name.toLowerCase() === receiveData.itemName.toLowerCase());
        if (product) {
          const updatedProduct = { 
            ...product, 
            stock: product.stock + receiveData.quantity,
            cost: receiveData.unitPrice || product.cost,
            isNew: true
          };
          await dbService.saveProduct(updatedProduct, {
            source: 'purchase',
            reference: receiveData.orderId || request.id,
            unitCost: receiveData.unitPrice || product.cost,
            supplierName: receiveData.supplierName,
            notes: isAr ? 'استلام مشتريات' : 'Purchase receipt'
          });
        } else {
          const newProduct: Product = {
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
            isNew: true,
          };
          await saveProduct(newProduct, {
            source: 'purchase',
            reference: receiveData.orderId || request.id,
            unitCost: receiveData.unitPrice,
            supplierName: receiveData.supplierName,
            notes: isAr ? 'استلام مشتريات لصنف جديد' : 'Purchase receipt of a new item'
          });
        }
        await refreshProducts();
        emitDataUpdated('products');
        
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
        
        setShowReceiveModal(false);
        setReceiveData({ itemName: '', quantity: 0, unit: 'حبة', unitPrice: 0, tax: settings.defaultTax, requestId: '', orderId: '', itemId: '', supplierName: '', invoiceNumber: '' });
        toast.success(isAr ? 'تم تسجيل الاستلام بنجاح' : 'Receipt recorded successfully');
        return;
      }
      return;
    }

    const isExternal = request.department === (isAr ? 'المشتريات الخارجية' : 'External Purchasing');
    const requestItem = request.items.find(i => i.id === receiveData.itemId);
    const requestedQty = requestItem?.quantity || 0;
    if (!isExternal) {
      toast.error(isAr ? 'يجب صرف طلب الإنتاج من المخزون' : 'Production requests must be issued from inventory');
      return;
    }
    if (!requestItem) return;
    const alreadyReceived = Math.min(requestedQty, Math.max(0, Number(requestItem.availableQty ?? (requestItem.isReceived ? requestedQty : 0)) || 0));
    const remainingToReceive = Math.max(0, requestedQty - alreadyReceived);
    if (receiveData.quantity > remainingToReceive) {
      toast.error(isAr ? `الكمية المتبقية للاستلام ${remainingToReceive}` : `Only ${remainingToReceive} remains to be received`);
      return;
    }

    // Update inventory - ADD to stock
    const product = products.find(p => p && p.name && p.name.toLowerCase() === receiveData.itemName.toLowerCase());
    if (product) {
      const updatedProduct = { 
        ...product, 
        stock: product.stock + receiveData.quantity,
        cost: receiveData.unitPrice || product.cost,
        isNew: true
      };
      await dbService.saveProduct(updatedProduct, {
        source: 'purchase',
        reference: receiveData.orderId || request.id,
        unitCost: receiveData.unitPrice || product.cost,
        supplierName: receiveData.supplierName,
        notes: isAr ? 'استلام مشتريات' : 'Purchase receipt'
      });
    } else {
      const newProduct: Product = {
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
        isNew: true,
      };
      await saveProduct(newProduct, {
        source: 'purchase',
        reference: receiveData.orderId || request.id,
        unitCost: receiveData.unitPrice,
        supplierName: receiveData.supplierName,
        notes: isAr ? 'استلام مشتريات لصنف جديد' : 'Purchase receipt of a new item'
      });
    }
    await refreshProducts();
    emitDataUpdated('products');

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

    // 2. Update the Purchase Request Item
    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    const updatedItems = request.items.map(item => {
      if (item.id === receiveData.itemId) {
        const taxAmount = (receiveData.unitPrice * (settings.defaultTax / 100)) * requestedQty;
        const totalCost = (receiveData.unitPrice * requestedQty) + taxAmount;
        return { 
          ...item, 
          isReceived: Math.min(requestedQty, alreadyReceived + receiveData.quantity) >= requestedQty,
          availableQty: Math.min(requestedQty, alreadyReceived + receiveData.quantity),
          receivedAt: now,
          status: (alreadyReceived + receiveData.quantity >= requestedQty ? 'available' : 'partial') as PurchaseRequestItem['status'],
          unitPrice: receiveData.unitPrice,
          tax: taxAmount,
          totalCost: totalCost,
          invoiceNumber: receiveData.invoiceNumber
        };
      }
      return item;
    });

    const allReceived = updatedItems.every(i => i.isReceived);
    const updatedRequest = {
      ...request,
      items: updatedItems,
      status: (allReceived ? 'received' : 'pending') as any
    };
    
    await savePurchaseRequest(updatedRequest);
    emitDataUpdated('purchaseRequests');

    // Update PurchaseOrder if exists
    const order = purchaseOrders.find(po => po.id === receiveData.orderId) || purchaseOrders.find(po =>
      po.requestId === request.id && po.items.some(i => i.requestItemId === receiveData.itemId || i.itemName.trim().toLowerCase() === receiveData.itemName.trim().toLowerCase())
    );
    if (order) {
      const updatedOrder: PurchaseOrder = {
        ...order,
        items: order.items.map(i => {
          if (i.requestItemId ? i.requestItemId !== receiveData.itemId : i.itemName.trim().toLowerCase() !== receiveData.itemName.trim().toLowerCase()) return i;
          const newAvailable = Math.min(i.quantity, (Number(i.availableQty) || 0) + receiveData.quantity);
          const status: PurchaseOrderItem['status'] = newAvailable >= i.quantity ? 'available' : newAvailable > 0 ? 'partial' : 'not_available';
          return { ...i, availableQty: newAvailable, status, isIssued: status === 'available', invoiceNumber: receiveData.invoiceNumber || i.invoiceNumber };
        })
      };
      updatedOrder.status = updatedOrder.items.every(i => i.status === 'available') ? 'completed' : 'pending';
      await savePurchaseOrder(updatedOrder);
      await refreshPurchaseOrders();
      emitDataUpdated('purchaseOrders');
    }
    
    // If we are currently viewing this request, update the view state
    if (selectedRequest?.id === request.id) {
      const updatedEditItems = editItems.map(item => {
        if (item.id === receiveData.itemId) {
          return updatedRequest.items.find(updatedItem => updatedItem.id === item.id) || item;
        }
        return item;
      });
      setEditItems(updatedEditItems);
      setSelectedRequest(updatedRequest);
      await openViewModal(updatedRequest, updatedEditItems);
    }

    await refreshProducts();
    await refreshPurchaseRequests();

    setShowReceiveModal(false);
    setReceiveData({ itemName: '', quantity: 0, unit: 'حبة', unitPrice: 0, tax: settings.defaultTax, requestId: '', orderId: '', itemId: '', supplierName: '', invoiceNumber: '' });
    toast.success(isAr ? 'تم تسجيل الاستلام بنجاح' : 'Receipt recorded successfully');
  };

  const handleIssueAllAvailableRequest = async (reqId: string) => {
    const request = purchaseRequests.find(pr => pr.id === reqId);
    if (!request) return;

    const isExternal = request.department === (isAr ? 'المشتريات الخارجية' : 'External Purchasing');
    const isIssuance = !isExternal;

    const availableItems = request.items.filter(item => {
      if (isIssuance) {
        const remainingQuantity = Math.max(0, item.quantity - (Number(item.issuedQuantity) || 0));
        const legacyIssued = item.isReceived && !item.receivedAt && item.issuedAt;
        if (item.isIssued || legacyIssued || remainingQuantity <= 0) return false;
      } else {
        const receivedQuantity = Math.min(item.quantity, Math.max(0, Number(item.availableQty ?? (item.isReceived ? item.quantity : 0)) || 0));
        return receivedQuantity < item.quantity;
      }
      const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
      return Boolean(product && product.stock > 0);
    });

    if (availableItems.length === 0) return;

    const confirmed = await confirm({
      title: isAr ? (isIssuance ? 'تأكيد صرف الكل' : 'تأكيد استلام الكل') : (isIssuance ? 'Confirm Issue All' : 'Confirm Receipt All'),
      message: isAr 
        ? `هل أنت متأكد من ${isIssuance ? 'صرف' : 'استلام'} جميع الأصناف المتوفرة (${availableItems.length})؟` 
        : `Are you sure you want to ${isIssuance ? 'issue' : 'receive'} all available items (${availableItems.length})?`,
      type: 'warning'
    });

    if (!confirmed) return;

    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    let updatedItems = [...request.items];
    const remainingStock = new Map(products.map(product => [product.name.toLowerCase(), product.stock]));

    for (const item of availableItems) {
      const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
      const productKey = item.itemName.toLowerCase();
      const stock = remainingStock.get(productKey) || 0;
      const issuedQuantity = Number(item.issuedQuantity) || 0;
      const quantityToProcess = isIssuance
        ? Math.min(Math.max(0, item.quantity - issuedQuantity), stock)
        : Math.max(0, item.quantity - Math.min(item.quantity, Number(item.availableQty ?? (item.isReceived ? item.quantity : 0)) || 0));
      if (quantityToProcess <= 0) continue;

      if (product) {
        const updatedProduct = { 
          ...product, 
          stock: isIssuance ? stock - quantityToProcess : stock + quantityToProcess,
          cost: item.unitPrice || product.cost,
          isNew: true
        };
        await dbService.saveProduct(updatedProduct, {
          source: isIssuance ? 'order' : 'purchase',
          reference: request.id,
          unitCost: item.unitPrice || product.cost,
          supplierName: isExternal ? request.clientName : undefined,
          notes: isIssuance
            ? (isAr ? 'صرف خامات للإنتاج' : 'Material issued to production')
            : (isAr ? 'استلام مشتريات' : 'Purchase receipt')
        });
        remainingStock.set(productKey, updatedProduct.stock);
      } else if (isExternal) {
        const newProduct: Product = {
          id: generateId(),
          name: item.itemName,
          price: (item.unitPrice || 0) * 1.5,
          cost: item.unitPrice || 0,
          tax: settings.defaultTax,
          stock: quantityToProcess,
          unit: item.unit || (isAr ? 'حبة' : 'Unit'),
          category: isAr ? 'خامات' : 'Raw Materials',
          image: 'https://picsum.photos/200/200',
          supplierName: request.clientName || '',
          isNew: true,
        };
        await saveProduct(newProduct, {
          source: 'purchase',
          reference: request.id,
          unitCost: item.unitPrice,
          supplierName: request.clientName,
          notes: isAr ? 'استلام مشتريات لصنف جديد' : 'Purchase receipt of a new item'
        });
      }

      updatedItems = updatedItems.map(i => {
        if (i.id === item.id) {
          const currentProduct = products.find(p => p && p.name && p.name.toLowerCase() === i.itemName.toLowerCase());
          const unitPrice = currentProduct?.cost || i.unitPrice || 0;
          const taxRate = currentProduct?.tax || settings.defaultTax || 0;
          const taxAmount = (unitPrice * (taxRate / 100)) * i.quantity;
          const totalCost = (unitPrice * i.quantity) + taxAmount;
          const nextIssuedQuantity = Math.min(i.quantity, issuedQuantity + quantityToProcess);
          const nextReceivedQuantity = Math.min(i.quantity, (Number(i.availableQty) || 0) + quantityToProcess);

          return { 
            ...i, 
            ...(isIssuance ? {
              issuedQuantity: nextIssuedQuantity,
              isIssued: nextIssuedQuantity >= i.quantity,
              issuedAt: now
            } : {
              availableQty: nextReceivedQuantity,
              isReceived: nextReceivedQuantity >= i.quantity,
              receivedAt: now
            }),
            status: (isIssuance
              ? (nextIssuedQuantity >= i.quantity ? 'available' : 'partial')
              : (nextReceivedQuantity >= i.quantity ? 'available' : 'partial')) as PurchaseRequestItem['status'],
            unitPrice,
            tax: taxAmount,
            totalCost: totalCost
          };
        }
        return i;
      });

      // Update Material Price
      if (item.unitPrice && item.unitPrice > 0) {
        await dbService.updateMaterialPrice({
          materialName: item.itemName,
          price: item.unitPrice,
          supplierName: request.clientName || '',
          lastUpdated: new Date().toISOString()
        });
      }
    }

    const allReceived = updatedItems.every(i => isIssuance
      ? i.isIssued || (Number(i.issuedQuantity) || 0) >= i.quantity || (i.isReceived && !i.receivedAt && i.issuedAt)
      : i.isReceived || (Number(i.availableQty) || 0) >= i.quantity);
    const updatedRequest = {
      ...request,
      items: updatedItems,
      status: (allReceived ? 'received' : 'pending') as any
    };

    await savePurchaseRequest(updatedRequest);
    await refreshProducts();
    await refreshPurchaseRequests();
    await refreshMaterialPrices();
    
    setEditItems(updatedItems);
    setSelectedRequest(updatedRequest);
    emitDataUpdated('products');
    emitDataUpdated('purchaseRequests');
    
    toast.success(isAr ? 'تم استلام جميع الأصناف المتوفرة بنجاح' : 'All available items received successfully');
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
  };

  const handleIssueAllAvailableOrder = async (order: PurchaseOrder) => {
    const availableItems = order.items.filter(item => {
      return !item.isIssued && (item.availableQty || 0) > 0;
    });

    if (availableItems.length === 0) return;

    const confirmed = await confirm({
      title: isAr ? 'تأكيد استلام الكل' : 'Confirm Receipt All',
      message: isAr 
        ? `هل أنت متأكد من استلام جميع الأصناف المتوفرة (${availableItems.length})؟` 
        : `Are you sure you want to receive all available items (${availableItems.length})?`,
      type: 'warning'
    });

    if (!confirmed) return;

    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    let currentOrder = { ...order };

    for (const item of availableItems) {
      const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
      if (!product || product.stock < item.quantity) continue;

      // Add to inventory
      const updatedProduct = { ...product, stock: product.stock + item.quantity };
      await dbService.saveProduct(updatedProduct, {
        source: 'purchase',
        reference: order.orderNumber || order.id,
        unitCost: item.unitPrice || product.cost,
        notes: isAr ? 'استلام مشتريات' : 'Purchase receipt'
      });
      
      // Mark item as issued in PurchaseOrder
      currentOrder = {
        ...currentOrder,
        items: currentOrder.items.map(i => i.id === item.id ? { ...i, isIssued: true, issuedAt: now } : i)
      };
    }
    
    // Check if all items are issued
    const allIssued = currentOrder.items.every(i => i.isIssued);
    if (allIssued) {
      currentOrder.status = 'completed';
    }
    
    await savePurchaseOrder(currentOrder);
    await refreshPurchaseOrders();
    await refreshProducts();
    emitDataUpdated('products');
    emitDataUpdated('purchaseOrders');
    
    setSelectedOrder(currentOrder);
    
    toast.success(isAr ? 'تم استلام جميع الأصناف المتوفرة بنجاح' : 'All available items received successfully');
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
  };

  const toggleItemReceived = async (id: string, req?: PurchaseRequest, items?: PurchaseRequestItem[], skipConfirm = false) => {
    const currentRequest = req || selectedRequest;
    if (!currentRequest) return;

    const isExternal = currentRequest.department === (isAr ? 'المشتريات الخارجية' : 'External Purchasing');
    const isIssuance = !isExternal;
    const currentItems = items || editItems;
    const itemToToggle = currentRequest.items.find(i => i.id === id) || currentItems.find(i => i.id === id);
    if (!itemToToggle) return;

    const issuedBefore = Math.min(itemToToggle.quantity, Math.max(0, Number(itemToToggle.issuedQuantity) || 0));
    const legacyIssued = isIssuance && itemToToggle.isReceived && !itemToToggle.receivedAt && itemToToggle.issuedAt;
    if (isIssuance ? itemToToggle.isIssued || legacyIssued || issuedBefore >= itemToToggle.quantity : itemToToggle.isReceived) return;

    if (!skipConfirm) {
      const confirmed = await confirm({
        title: isAr ? (isIssuance ? 'تأكيد صرف للانتاج' : 'تأكيد العملية') : (isIssuance ? 'Confirm Issue to Production' : 'Confirm Operation'),
        message: isAr 
          ? (isExternal ? 'هل أنت متأكد من استلام هذا الصنف وإضافته للمخزن؟' : 'هل أنت متأكد من صرف هذا الصنف للانتاج؟ لا يمكن التراجع عن هذا الإجراء.') 
          : (isExternal ? 'Are you sure you want to receive this item and add it to stock?' : 'Are you sure you want to issue this item to production? This action cannot be undone.'),
        type: 'warning'
      });

      if (!confirmed) return;
    }

    const product = products.find(p => p && p.name && p.name.toLowerCase() === itemToToggle.itemName.toLowerCase());
    if (isIssuance && (!product || product.stock <= 0)) {
      toast.error(isAr ? 'الكمية المتوفرة في المخزن غير كافية' : 'Insufficient stock in inventory');
      return;
    }

    const receivedBefore = Math.min(itemToToggle.quantity, Math.max(0, Number(itemToToggle.availableQty) || 0));
    const quantityToProcess = isIssuance
      ? Math.min(itemToToggle.quantity - issuedBefore, product?.stock || 0)
      : itemToToggle.quantity - receivedBefore;
    if (quantityToProcess <= 0) return;

    if (product) {
      const updatedProduct = { 
        ...product, 
        stock: isIssuance ? product.stock - quantityToProcess : product.stock + quantityToProcess,
        cost: itemToToggle.unitPrice || product.cost,
        tax: product.tax,
        isNew: true
      };
      
      await dbService.saveProduct(updatedProduct, {
        source: isIssuance ? 'order' : 'purchase',
        reference: currentRequest.id,
        unitCost: itemToToggle.unitPrice || product.cost,
        supplierName: isExternal ? currentRequest.clientName : undefined,
        notes: isIssuance
          ? (isAr ? 'صرف خامات للإنتاج' : 'Material issued to production')
          : (isAr ? 'استلام مشتريات' : 'Purchase receipt')
      });
      emitDataUpdated('products');
    } else if (isExternal) {
      // Create new product only if it's an external purchase
      const newProduct: Product = {
        id: generateId(),
        name: itemToToggle.itemName,
        price: (itemToToggle.unitPrice || 0) * 1.5,
        cost: itemToToggle.unitPrice || 0,
        tax: settings.defaultTax,
        stock: quantityToProcess,
        unit: itemToToggle.unit || (isAr ? 'حبة' : 'Unit'),
        category: isAr ? 'خامات' : 'Raw Materials',
        image: 'https://picsum.photos/200/200',
        supplierName: currentRequest.clientName || '',
        isNew: true,
      };
      await saveProduct(newProduct, {
        source: 'purchase',
        reference: currentRequest.id,
        unitCost: itemToToggle.unitPrice,
        supplierName: currentRequest.clientName,
        notes: isAr ? 'استلام مشتريات لصنف جديد' : 'Purchase receipt of a new item'
      });
    }


    await refreshProducts();

    const now = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US');
    const updatedItems = currentRequest.items.map(item => {
      if (item.id !== id) return item;

      const nextIssuedQuantity = Math.min(item.quantity, issuedBefore + quantityToProcess);
      const nextReceivedQuantity = Math.min(item.quantity, receivedBefore + quantityToProcess);
      const unitPrice = itemToToggle.unitPrice || product?.cost || item.unitPrice || 0;
      const taxRate = product?.tax || settings.defaultTax || 0;
      const taxAmount = (unitPrice * (taxRate / 100)) * item.quantity;

      return {
        ...item,
        ...(isIssuance ? {
          issuedQuantity: nextIssuedQuantity,
          isIssued: nextIssuedQuantity >= item.quantity,
          issuedAt: now
        } : {
          availableQty: nextReceivedQuantity,
          isReceived: nextReceivedQuantity >= item.quantity,
          receivedAt: now
        }),
        status: (isIssuance
          ? (nextIssuedQuantity >= item.quantity ? 'available' : 'partial')
          : (nextReceivedQuantity >= item.quantity ? 'available' : 'partial')) as PurchaseRequestItem['status'],
        unitPrice,
        tax: taxAmount,
        totalCost: (unitPrice * item.quantity) + taxAmount
      };
    });
    const allCompleted = updatedItems.every(item => isIssuance
      ? item.isIssued || (Number(item.issuedQuantity) || 0) >= item.quantity || (item.isReceived && !item.receivedAt && item.issuedAt)
      : item.isReceived || (Number(item.availableQty) || 0) >= item.quantity);
    const updatedRequest = {
      ...currentRequest,
      items: updatedItems,
      status: (allCompleted ? 'received' : 'pending') as PurchaseRequest['status']
    };

    setEditItems(updatedItems);
    await savePurchaseRequest(updatedRequest);
    await refreshPurchaseRequests();
    setSelectedRequest(updatedRequest);

    if (!isIssuance && itemToToggle.unitPrice && itemToToggle.unitPrice > 0) {
      await dbService.updateMaterialPrice({
        materialName: itemToToggle.itemName,
        price: itemToToggle.unitPrice,
        supplierName: currentRequest.clientName || '',
        lastUpdated: new Date().toISOString()
      });
      await refreshMaterialPrices();
    }

    openViewModal(updatedRequest, updatedItems);

    setHasChanges(true);
    soundService.playActive();
  };

  const handleCreateRequest = async (e: React.FormEvent, data?: Partial<PurchaseRequest>) => {
    e.preventDefault();
    setFormErrors({});
    const currentData = data || newRequestData;
    
    // Merge duplicate items
    const rawItems = currentData.items?.filter(i => i.itemName.trim() !== '') || [];
    const validItems: PurchaseRequestItem[] = [];
    rawItems.forEach(item => {
      const existing = validItems.find(v => 
        v.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase() && 
        (v.unit || '').trim().toLowerCase() === (item.unit || '').trim().toLowerCase()
      );
      if (existing) {
        existing.quantity += item.quantity;
        if (item.specs && !existing.specs.includes(item.specs)) {
          existing.specs = existing.specs ? `${existing.specs} | ${item.specs}` : item.specs;
        }
      } else {
        validItems.push({ ...item });
      }
    });

    const baseId = 310101000;
    const numericIds = purchaseRequests
      .map(pr => {
        const id = parseInt(pr.id);
        return isNaN(id) ? 0 : id;
      })
      .filter(id => id >= baseId);
    
    const nextId = numericIds.length > 0 ? Math.max(...numericIds) + 1 : baseId;
    const requestId = nextId.toString();

    const requestData = {
      id: requestId,
      department: currentData.department!,
      items: validItems.map(item => ({
        ...item,
        isReceived: false,
        unitPrice: item.unitPrice || 0,
        tax: item.tax || 0,
        totalCost: item.totalCost || 0,
      })),
      status: 'sent',
      date: currentData.date || new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'),
      notes: currentData.notes,
      representative: getPurchaseRequestRepresentative(currentData, operationOrders) || user?.username || '',
      orderId: currentData.orderId,
      orderNumber: currentData.orderNumber,
      quotationId: currentData.quotationId,
      clientName: currentData.clientName,
      createdAt: Date.now(),
      isNew: true
    };

    const result = purchaseRequestSchema.safeParse(requestData);
    if (!result.success) {
      const errors: Record<string, string> = {};
      result.error.issues.forEach(issue => {
        errors[issue.path.join('.')] = issue.message;
      });
      setFormErrors(errors);
      toast.error(isAr ? 'يرجى التحقق من البيانات المدخلة' : 'Please check the input data');
      return;
    }

    const request = result.data as PurchaseRequest;
    // Map status based on inventory
    request.items = request.items.map(item => {
      const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
      let status: PurchaseRequestItem['status'] = 'not_available';
      if (product) {
        if (product.stock >= item.quantity) status = 'available';
        else if (product.stock > 0) status = 'partial';
      }
      return { ...item, status };
    });

    await savePurchaseRequest(request);

    // Auto-create Purchase Order for missing items
    const poItems: PurchaseOrderItem[] = [];
    for (const item of request.items) {
      const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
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
          unit: item.unit,
          specs: item.specs || '',
          status: status,
          availableQty: availableQty,
          isIssued: false,
          unitPrice: item.unitPrice,
          tax: item.tax,
          totalCost: item.totalCost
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
        requestId: request.id,
        orderId: request.orderId || '',
        orderNumber: request.orderNumber || '',
        clientName: request.clientName || '',
        representative: getPurchaseRequestRepresentative(request, operationOrders),
        date: request.date,
        items: poItems,
        status: 'pending',
        isNew: true,
      };
      await savePurchaseOrder(purchaseOrder);

      // Update OperationOrder if it exists
      if (request.quotationId) {
        const orderToUpdate = operationOrders.find(o => o.quotationId === request.quotationId);
        if (orderToUpdate) {
          const updatedOrder = {
            ...orderToUpdate,
            supplyRequestNumber: request.id,
            purchaseRequestNumber: poId,
            status: orderToUpdate.status === 'pending' ? 'in_progress' as const : orderToUpdate.status
          };
          await saveOperationOrder(updatedOrder);
          emitDataUpdated('operationOrders');
        }
      }
    } else {
      // Update OperationOrder if it exists but no PO was created
      if (request.quotationId) {
        const orderToUpdate = operationOrders.find(o => o.quotationId === request.quotationId);
        if (orderToUpdate) {
          const updatedOrder = {
            ...orderToUpdate,
            supplyRequestNumber: request.id,
            status: orderToUpdate.status === 'pending' ? 'in_progress' as const : orderToUpdate.status
          };
          await saveOperationOrder(updatedOrder);
          emitDataUpdated('operationOrders');
        }
      }
    }
    
    await refreshPurchaseRequests();
    emitDataUpdated('purchaseRequests');
    
    addNotification({
      title: { ar: 'طلب شراء خامات جديد', en: 'New Raw Material Purchase Request' },
      message: { 
        ar: `تم إنشاء طلب شراء خامات جديد برقم #${request.id}`, 
        en: `New raw material purchase request created with ID #${request.id}` 
      },
      type: 'success',
      link: 'purchases'
    });
    
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
    setShowCreateModal(false);
    setNewRequestData({
      department: user?.jobTitle || sections[0]?.name || '',
      items: [{ id: generateId(), itemName: '', quantity: 1, specs: '', isReceived: false, unitPrice: 0, tax: 0, totalCost: 0 }],
      notes: '',
      date: new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'),
      quotationId: '',
      clientName: '',
      representative: user?.username || ''
    });
    checkReturnFlow();
  };

  const handleNewItemFieldChange = (id: string, field: keyof PurchaseRequestItem, value: any) => {
    const updated = newRequestData.items?.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'unitPrice' || field === 'quantity') {
          const qty = field === 'quantity' ? value : item.quantity;
          const price = field === 'unitPrice' ? value : (item.unitPrice || 0);
          const tax = (qty * price) * (settings.defaultTax / 100);
          updatedItem.tax = tax;
          updatedItem.totalCost = (qty * price) + tax;
        }
        return updatedItem;
      }
      return item;
    }) || [];
    
    const lastItem = updated[updated.length - 1];
    if (lastItem && (lastItem.itemName.trim() !== '' || lastItem.specs.trim() !== '' || lastItem.unit?.trim() !== '')) {
      updated.push({ id: generateId(), itemName: '', quantity: 1, unit: 'حبة', specs: '', isReceived: false, unitPrice: 0, tax: 0, totalCost: 0 });
    }
    
    setNewRequestData({ ...newRequestData, items: updated });
  };

  const removeNewItemRow = (id: string) => {
    const updated = newRequestData.items?.filter(i => i.id !== id) || [];
    if (updated.length === 0) {
      updated.push({ id: generateId(), itemName: '', quantity: 1, unit: 'حبة', specs: '', isReceived: false, unitPrice: 0, tax: 0, totalCost: 0 });
    }
    setNewRequestData({ ...newRequestData, items: updated });
  };

  const handleEmailRequest = (req: PurchaseRequest) => {
    setEmailTargetRequest(req);
    setShowEmailSelection(true);
    setCustomEmail('');
    setEmailSelectionType('registered');
  };

  const proceedToEmailModal = () => {
    if (emailSelectionType === 'new' && !customEmail) {
      toast.error(isAr ? 'يرجى إدخال البريد الإلكتروني' : 'Please enter email address');
      return;
    }
    setShowEmailSelection(false);
    setShowEmailModal(true);
  };

  const generatePurchaseRequestHtml = useCallback((req: PurchaseRequest, userMessage: string) => {
    const itemsHtml = req.items.map((item, idx) => `
      <tr style="border-bottom: 1px solid #eee;">
        <td style="padding: 10px; text-align: center; border: 1px solid #eee;">${idx + 1}</td>
        <td style="padding: 10px; text-align: right; border: 1px solid #eee;">${item.itemName}</td>
        <td style="padding: 10px; text-align: center; border: 1px solid #eee;">${item.quantity} ${item.unit}</td>
        <td style="padding: 10px; text-align: right; border: 1px solid #eee; font-size: 11px; color: #666;">${item.specs || '-'}</td>
      </tr>
    `).join('');

    const formattedMessage = userMessage.replace(/\n/g, '<br/>');

    return `
      <div id="full-email-template" dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; color: #5a4b4d; max-width: 800px; margin: 0 auto; line-height: 1.6;">
        <div style="margin-bottom: 25px; font-size: 16px;">
          ${formattedMessage}
        </div>
        
        <div style="background-color: #faf8f5; border: 1px solid #e9e1de; border-radius: 12px; padding: 20px; margin-bottom: 25px;">
          <h2 style="color: #059669; margin-top: 0; margin-bottom: 15px; border-bottom: 2px solid #059669; padding-bottom: 10px; font-size: 18px;">
            ${isAr ? 'تفاصيل طلب شراء خامات' : 'Raw Material Purchase Request Details'} #${req.id}
          </h2>
          
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 14px;">
            <tr>
              <td style="padding: 6px 0; font-weight: bold; color: #786a6a; width: 120px;">${isAr ? 'التاريخ:' : 'Date:'}</td>
              <td style="padding: 6px 0; color: #302329;">${req.date || '-'}</td>
              <td style="padding: 6px 0; font-weight: bold; color: #786a6a; width: 120px;">${isAr ? 'العميل:' : 'Client:'}</td>
              <td style="padding: 6px 0; color: #302329;">${req.clientName || '-'}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-weight: bold; color: #786a6a;">${isAr ? 'المندوب:' : 'Representative:'}</td>
              <td style="padding: 6px 0; color: #302329;">${req.representative || '-'}</td>
              <td style="padding: 6px 0; font-weight: bold; color: #786a6a;">${isAr ? 'رقم العرض:' : 'Quotation #:'}</td>
              <td style="padding: 6px 0; color: #302329;">${req.quotationId || '-'}</td>
            </tr>
          </table>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; border: 1px solid #e9e1de;">
          <thead>
            <tr style="background-color: #059669; color: white;">
              <th style="padding: 12px; border: 1px solid #059669; width: 40px;">${isAr ? 'م' : 'No.'}</th>
              <th style="padding: 12px; border: 1px solid #059669; text-align: right;">${isAr ? 'الصنف' : 'Item'}</th>
              <th style="padding: 12px; border: 1px solid #059669; width: 100px;">${isAr ? 'الكمية' : 'Qty'}</th>
              <th style="padding: 12px; border: 1px solid #059669; text-align: right;">${isAr ? 'المواصفات' : 'Specs'}</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>
        
        <p style="margin-top: 25px; font-size: 12px; color: #b5a7a0; text-align: center;">
          ${isAr ? 'تم إنشاء هذا الطلب تلقائياً من نظام Zanoun' : 'This request was automatically generated from Zanoun System'}
        </p>
      </div>
    `;
  }, [isAr]);

  const confirmSendEmail = useCallback(async (recipient: string, subject: string, body: string) => {
    if (!emailTargetRequest) return;
    
    setIsSendingEmail(emailTargetRequest.id);
    soundService.playActive();
    setShowEmailModal(false); // Close modal immediately

    const toastId = toast.loading(isAr ? 'جاري تحضير وإرسال البريد الإلكتروني...' : 'Preparing and sending email...');

    (async () => {
      try {
        const element = document.getElementById('printable-request-container');
        if (!element) throw new Error('Printable element not found');

        const blob = await pdfService.generateFromElement(element, `Purchase_Request_${emailTargetRequest.id}`, true, user?.username);
        if (!(blob instanceof Blob)) throw new Error('Failed to generate PDF blob');

        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve) => {
          reader.onloadend = () => {
            const base64String = (reader.result as string).split(',')[1];
            resolve(base64String);
          };
        });
        reader.readAsDataURL(blob);
        const base64Data = await base64Promise;

        const htmlBody = generatePurchaseRequestHtml(emailTargetRequest, body);

        const success = await sendAutomatedEmail({
          to: recipient,
          subject: subject,
          text: body,
          html: htmlBody,
          category: 'purchase_request',
          attachments: [{
            filename: `Purchase_Request_${emailTargetRequest.id}.pdf`,
            content: base64Data,
            contentType: 'application/pdf'
          }]
        });
        
        if (success) {
          // Update request status to 'sent' if it was 'pending'
          if (emailTargetRequest.status === 'pending') {
            await savePurchaseRequest({ ...emailTargetRequest, status: 'sent' });
            await refreshPurchaseRequests();
            emitDataUpdated('purchaseRequests');
          }

          addNotification({
            title: { ar: 'تم الإرسال بنجاح', en: 'Sent Successfully' },
            message: { 
              ar: `تم إرسال طلب شراء خامات #${emailTargetRequest.id} بصيغة PDF إلى: ${recipient}`, 
              en: `Raw Material Purchase Request #${emailTargetRequest.id} sent as PDF to: ${recipient}` 
            },
            type: 'success',
            link: 'purchases'
          });
          soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
          toast.success(isAr ? 'تم إرسال الإيميل بنجاح' : 'Email sent successfully', { id: toastId });
        } else {
          toast.error(isAr ? 'فشل إرسال الإيميل' : 'Failed to send email', { id: toastId });
        }
      } catch (error) {
        console.error('Error sending email:', error);
        toast.error(isAr ? 'حدث خطأ أثناء إرسال الإيميل' : 'Error sending email', { id: toastId });
      } finally {
        setIsSendingEmail(null);
      }
    })();
  }, [emailTargetRequest, isAr, sendAutomatedEmail, addNotification, settings.notificationSound, settings.customNotificationSound, savePurchaseRequest, refreshPurchaseRequests]);

  return (
    <div className="relative min-h-full" dir={isAr ? 'rtl' : 'ltr'}>
      <AnimatePresence mode="wait">
        {showCreateModal ? (
          <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-[100] p-4 backdrop-blur-sm overflow-y-auto pt-10">
            <motion.div 
              key="create"
              initial={{ scale: 0.9, opacity: 0, y: -20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: -20 }}
              className="neu-flat w-full max-w-6xl rounded-[40px] p-8 bg-[#f0f2f5] mb-10 relative border border-white/40"
            >
              {/* Close Button */}
              <button 
                onClick={() => setShowCreateModal(false)}
                className="absolute top-8 left-8 p-3 neu-button rounded-xl text-gray-400 hover:text-red-500 transition-all z-10"
              >
                <X size={20} />
              </button>

              {/* Header */}
              <div className="flex justify-end items-center mb-10">
                <div className="flex items-center gap-4">
                  <div className="p-3 neu-inset rounded-2xl text-blue-500">
                    <Plus size={28} />
                  </div>
                  <h2 className="text-3xl font-black text-gray-700">
                    {isAr ? 'إنشاء طلب شراء خامات' : 'Create Raw Material Purchase Request'}
                  </h2>
                </div>
              </div>

              <form onSubmit={(e) => handleCreateRequest(e)} className="space-y-8">
                  {/* Top Row Inputs */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    {/* Date */}
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-gray-400 uppercase px-4 flex justify-between">
                        <span>{isAr ? 'التاريخ' : 'Date'}</span>
                        <Calendar size={12} />
                      </label>
                      <input 
                        type="datetime-local"
                        className="w-full p-5 neu-inset rounded-[25px] outline-none border-none font-black text-gray-700 text-center bg-transparent"
                        value={newRequestData.date || ''}
                        onChange={e => setNewRequestData({...newRequestData, date: e.target.value})}
                      />
                    </div>

                    {/* Client Name */}
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-gray-400 uppercase px-4 flex justify-between">
                        <span>{isAr ? 'اسم العميل' : 'Client Name'}</span>
                        <UserIcon size={12} />
                      </label>
                      <div className="relative">
                        <select 
                          className="w-full p-5 neu-inset rounded-[25px] outline-none border-none font-black text-gray-700 text-center appearance-none bg-transparent"
                          value={newRequestData.clientName || ''}
                          onChange={e => setNewRequestData({...newRequestData, clientName: e.target.value})}
                        >
                          <option value="">{isAr ? 'اختر عميل...' : 'Select client...'}</option>
                          {uniqueByKey(clients, c => c.name).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                        </select>
                        <div className="absolute left-6 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
                          <ChevronDown size={18} />
                        </div>
                      </div>
                    </div>

                    {/* Quotation ID */}
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-gray-400 uppercase px-4 flex justify-between">
                        <span>{isAr ? 'رقم عرض السعر' : 'Quotation #'}</span>
                        <Hash size={12} />
                      </label>
                      <input 
                        className="w-full p-5 neu-inset rounded-[25px] outline-none border-none font-black text-blue-600 text-center bg-transparent"
                        value={newRequestData.quotationId || ''}
                        onChange={e => setNewRequestData({...newRequestData, quotationId: e.target.value})}
                        placeholder="...-QT"
                      />
                    </div>
                  </div>

                  {/* Items Section */}
                  <div className="space-y-6">
                    <div className="flex justify-between items-center px-4">
                      <h3 className="text-2xl font-black text-gray-700">
                        {isAr ? 'الأصناف المطلوبة' : 'Requested Items'}
                      </h3>
                      <button 
                        type="button"
                        onClick={() => {
                          const updated = [...(newRequestData.items || [])];
                          updated.push({ id: generateId(), itemName: '', quantity: 1, unit: isAr ? 'حبة' : 'Unit', specs: '', isReceived: false, unitPrice: 0, tax: 0, totalCost: 0 });
                          setNewRequestData({ ...newRequestData, items: updated });
                        }}
                        className="p-2 neu-button rounded-xl text-blue-500 hover:scale-110 transition-transform"
                      >
                        <Plus size={20} />
                      </button>
                    </div>
                    
                    <div className="overflow-x-auto max-h-[500px] overflow-y-auto pr-2 custom-scrollbar scrollbar-right">
                      <table className="w-full border-collapse bg-white rounded-2xl overflow-hidden shadow-sm">
                        <thead>
                          <tr className="bg-blue-600 text-white">
                            <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-16">#</th>
                            <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-24">{isAr ? 'الكمية' : 'Qty'}</th>
                            <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-24">{isAr ? 'الوحدة' : 'Unit'}</th>
                            <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-right">{isAr ? 'اسم الصنف' : 'Item Name'}</th>
                            <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-right">{isAr ? 'المواصفات' : 'Specs'}</th>
                            <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-24">{isAr ? 'السعر' : 'Price'}</th>
                            <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-24">{isAr ? 'الضريبة' : 'Tax'}</th>
                            <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-32">{isAr ? 'الإجمالي' : 'Total'}</th>
                            <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-16"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {newRequestData.items?.map((item, idx) => (
                            <tr key={item.id || `purchase-item-${idx}`} className="hover:bg-blue-50/30 transition-colors">
                              <td className="p-2 border border-gray-100 text-center font-bold text-gray-400 text-xs">
                                {idx + 1}
                              </td>
                              <td className="p-1 border border-gray-100">
                                <input 
                                  type="number"
                                  className="w-full p-2 bg-transparent font-black text-blue-600 border-none outline-none text-center"
                                  value={item.quantity}
                                  onChange={(e) => handleNewItemFieldChange(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                                />
                              </td>
                              <td className="p-1 border border-gray-100">
                                <input 
                                  className="w-full p-2 bg-transparent font-black text-gray-500 border-none outline-none text-center"
                                  placeholder="..."
                                  value={item.unit || ''}
                                  onChange={(e) => handleNewItemFieldChange(item.id, 'unit', e.target.value)}
                                />
                              </td>
                              <td className="p-1 border border-gray-100 relative">
                                <input 
                                  className="w-full p-2 bg-transparent font-black text-gray-700 border-none outline-none text-right"
                                  placeholder={isAr ? 'اسم الصنف...' : 'Item Name...'}
                                  value={item.itemName}
                                  onChange={(e) => handleNewItemFieldChange(item.id, 'itemName', e.target.value)}
                                  onFocus={() => setActiveSuggestionId(item.id)}
                                  onBlur={() => setTimeout(() => setActiveSuggestionId(null), 200)}
                                />
                                {activeSuggestionId === item.id && item.itemName.length > 1 && (
                                  <div className="absolute top-full right-0 left-0 bg-white shadow-2xl rounded-2xl z-50 mt-2 p-2 border border-gray-100 max-h-48 overflow-y-auto">
                                    {products
                                      .filter(p => p.name.toLowerCase().includes(item.itemName.toLowerCase()))
                                      .map(p => (
                                        <button
                                          key={p.id}
                                          type="button"
                                          onClick={() => {
                                            const updatedItems = [...(newRequestData.items || [])];
                                            const itemIndex = updatedItems.findIndex(i => i.id === item.id);
                                            if (itemIndex !== -1) {
                                              const qty = updatedItems[itemIndex].quantity || 1;
                                              const price = p.cost || 0;
                                              const tax = (qty * price) * (settings.defaultTax / 100);
                                              
                                              updatedItems[itemIndex] = { 
                                                ...updatedItems[itemIndex], 
                                                itemName: p.name, 
                                                unit: p.unit || '', 
                                                specs: p.description || '',
                                                unitPrice: price,
                                                tax: tax,
                                                totalCost: (qty * price) + tax
                                              };

                                              if (itemIndex === updatedItems.length - 1) {
                                                updatedItems.push({ 
                                                  id: generateId(), 
                                                  itemName: '', 
                                                  quantity: 1, 
                                                  unit: isAr ? 'حبة' : 'Unit', 
                                                  specs: '', 
                                                  isReceived: false, 
                                                  unitPrice: 0, 
                                                  tax: 0, 
                                                  totalCost: 0 
                                                });
                                              }
                                            }
                                            setNewRequestData({ ...newRequestData, items: updatedItems });
                                            setActiveSuggestionId(null);
                                          }}
                                          className="w-full text-right p-3 hover:bg-blue-50 rounded-xl transition-colors flex justify-between items-center"
                                        >
                                          <span className="font-bold text-gray-700">{p.name}</span>
                                          <span className="text-[10px] font-black text-blue-500 bg-blue-50 px-2 py-1 rounded-lg">
                                            {isAr ? 'متوفر:' : 'Stock:'} {p.stock} {p.unit}
                                          </span>
                                        </button>
                                      ))}
                                  </div>
                                )}
                              </td>
                              <td className="p-1 border border-gray-100">
                                <input 
                                  className="w-full p-2 bg-transparent font-bold text-gray-500 border-none outline-none text-right italic"
                                  placeholder={isAr ? 'المواصفات...' : 'Specs...'}
                                  value={item.specs || ''}
                                  onChange={(e) => handleNewItemFieldChange(item.id, 'specs', e.target.value)}
                                />
                              </td>
                              <td className="p-1 border border-gray-100">
                                <input 
                                  type="number"
                                  className="w-full p-2 bg-transparent font-black text-gray-700 border-none outline-none text-center"
                                  value={item.unitPrice || 0}
                                  onChange={(e) => handleNewItemFieldChange(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                                />
                              </td>
                              <td className="p-1 border border-gray-100 text-center font-bold text-gray-400 text-xs">
                                {(item.tax || 0).toLocaleString()}
                              </td>
                              <td className="p-1 border border-gray-100 text-center font-black text-emerald-600 text-xs">
                                {(item.totalCost || 0).toLocaleString()}
                              </td>
                              <td className="p-1 border border-gray-100 text-center">
                                <button 
                                  type="button"
                                  onClick={() => removeNewItemRow(item.id)}
                                  className="p-2 text-red-400 hover:text-red-600 transition-colors hover:scale-110"
                                >
                                  <Trash2 size={18} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Total Amount Display */}
                    <div className="flex justify-end px-4">
                      <div className="neu-inset p-4 rounded-2xl bg-white/50 border border-white flex items-center gap-4">
                        <span className="text-sm font-black text-gray-400 uppercase">
                          {isAr ? 'إجمالي الفاتورة' : 'Total Invoice'}
                        </span>
                        <span className="text-2xl font-black text-blue-600">
                          {newRequestData.items?.reduce((sum, item) => sum + (item.totalCost || 0), 0).toLocaleString()} {settings.currency}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Footer Buttons */}
                  <div className="flex gap-8 pt-10 border-t border-gray-200">
                    <button 
                      type="submit"
                      className="flex-1 p-6 neu-button rounded-[35px] text-gray-700 font-black text-2xl flex items-center justify-center gap-4 transition-all hover:scale-[1.02]"
                    >
                      <Send size={28} className="-rotate-45" />
                      {isAr ? 'إرسال الطلب' : 'Send Request'}
                    </button>
                    <button 
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="flex-1 p-6 neu-button rounded-[35px] text-gray-700 font-black text-2xl active:scale-95 transition-all"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
        ) : selectedRequest ? (
          viewMode === 'sheet' ? (
            <ExcelSheetView 
              isAr={isAr}
              title={isAr ? 'تفاصيل طلب شراء خامات' : 'Raw Material Purchase Request Details'}
              id={selectedRequest.id}
              data={excelData}
              onClose={() => setSelectedRequest(null)}
              metadata={requestMetadata}
              onExport={async () => {
                const { default: ExcelJS } = await import('exceljs');
                const workbook = new ExcelJS.Workbook();
                const ws = workbook.addWorksheet('Request');
                ws.addRow(excelData.headers);
                excelData.rows.forEach(r => ws.addRow(r));
                await workbook.xlsx.writeFile(`Request_${selectedRequest.id}.xlsx`);
              }}
            />
          ) : (
            <SupplyRequestDetailsView 
              isAr={isAr}
              request={selectedRequest}
              onClose={() => setSelectedRequest(null)}
              exportId="printable-request-container"
              onViewOrder={(orderId) => {
                const order = purchaseOrders.find(po => po.id === orderId);
                if (order) {
                  setSelectedOrder(order);
                }
              }}
              onIssueItem={(reqId, itemId) => {
                const item = selectedRequest.items.find(i => i.id === itemId);
                if (!item) return;
                const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
                const isProductionIssue = selectedRequest.department !== (isAr ? 'المشتريات الخارجية' : 'External Purchasing');

                if (isProductionIssue) {
                  if (product && product.stock > 0) toggleItemReceived(itemId, selectedRequest, undefined, true);
                  else toast.error(isAr ? 'الكمية المتوفرة في المخزن غير كافية' : 'Insufficient stock in inventory');
                  return;
                }

                const receivedQuantity = Math.min(item.quantity, Math.max(0, Number(item.availableQty ?? (item.isReceived ? item.quantity : 0)) || 0));
                const linkedPurchaseOrder = purchaseOrders.find(order =>
                  order.requestId === selectedRequest.id && order.items.some(orderItem => orderItem.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase())
                );
                setReceiveData({
                  itemName: item.itemName,
                  quantity: Math.max(0, item.quantity - receivedQuantity),
                  unit: item.unit || product?.unit || '',
                  unitPrice: product?.cost || item.unitPrice || 0,
                  tax: product?.tax || item.tax || 0,
                  requestId: reqId,
                  orderId: linkedPurchaseOrder?.id || '',
                  itemId,
                  supplierName: product?.supplierName || '',
                  invoiceNumber: item.invoiceNumber || ''
                });
                setShowReceiveModal(true);
              }}
              onIssueAllAvailable={handleIssueAllAvailableRequest}
              onSendEmail={handleEmailRequest}
              products={products}
              currency={settings.currency}
              defaultTax={settings.defaultTax}
              isProductionIssue={selectedRequest.department !== (isAr ? 'المشتريات الخارجية' : 'External Purchasing')}
            />
          )
        ) : selectedOrder ? (
          viewMode === 'sheet' ? (
            <ExcelSheetView 
              isAr={isAr}
              title={isAr ? 'تفاصيل طلب شراء خامات' : 'Raw Material Purchase Request Details'}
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
            <PurchaseOrderDetailsView 
              isAr={isAr}
              order={selectedOrder}
              exportId="printable-order-container"
              purchaseRequests={purchaseRequests}
              onClose={() => setSelectedOrder(null)}
              onViewRequest={(reqId) => {
                const req = purchaseRequests.find(pr => pr.id === reqId);
                if (req) {
                  void openViewModal(req);
                }
              }}
              onIssueItem={(order, item) => {
                handleIssue(order, item);
              }}
              onIssueAllAvailable={handleIssueAllAvailableOrder}
              onReceiveItem={(orderId, item) => {
                const product = products.find(p => p && p.name && p.name.toLowerCase() === item.itemName.toLowerCase());
                setReceiveData({
                  itemName: item.itemName,
                  quantity: item.quantity - (item.availableQty || 0),
                  unit: item.unit || product?.unit || '',
                  unitPrice: product?.cost || 0,
                  tax: product?.tax || 0,
                  requestId: '',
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
          )
        ) : (
            <div className="w-full pb-0 print:p-0 m-0 p-0">
              {activePurchaseTab === 'orders' ? (
                <div ref={purchasesTableRef} className="overflow-x-auto overflow-y-auto custom-scrollbar purchases-fullwidth" id="purchases-table"
                  style={{ maxHeight: `calc(100dvh - var(--top-bar-size) - var(--filter-bar-size) - var(--title-bar-size) - 24px)` }}
                >
                  <table className={`w-full text-right ${viewMode === 'sheet' ? 'border-collapse' : ''}`} dir={isAr ? 'rtl' : 'ltr'}>
                    <thead className="sticky top-0 z-40 shadow-md bg-blue-700 border-b border-blue-800">
                      <tr className="h-8">
                        <th className={`px-2 py-1 font-black uppercase text-[10px] sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'رقم طلب توريد خامات' : 'Raw Material Supply Req. ID'}</th>
                        <th className={`px-2 py-1 font-black uppercase text-[10px] sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'رقم أمر التشغيل' : 'Order #'}</th>
                        <th className={`px-2 py-1 font-black uppercase text-[10px] sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'النوع' : 'Type'}</th>
                        <th className={`px-2 py-1 font-black uppercase text-[10px] sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'رقم عرض السعر' : 'Quotation #'}</th>
                        <th className={`px-2 py-1 font-black uppercase text-[10px] sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'العميل' : 'Client'}</th>
                        <th className={`px-2 py-1 font-black uppercase text-[10px] sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'المندوب' : 'Representative'}</th>
                        <th className={`px-2 py-1 font-black uppercase text-[10px] sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'تاريخ ووقت الطلب' : 'Req. Date & Time'}</th>
                        <th className={`px-2 py-1 font-black uppercase text-[10px] sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'تاريخ تسليم الطلبية' : 'Delivery Date'}</th>
                        <th className={`px-2 py-1 font-black uppercase text-[10px] sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'الحالة' : 'Status'}</th>
                        <th className={`px-2 py-1 font-black uppercase text-[10px] text-center print:hidden sticky top-0 bg-blue-700 ${viewMode === 'sheet' ? 'border border-blue-800 text-blue-50' : 'text-blue-50'}`}>{isAr ? 'إجراءات' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody className={viewMode === 'sheet' ? '' : 'divide-y divide-gray-100'}>
                      {pagedRequests.map((request) => {
                        const isSending = isSendingEmail === request.id;
                        const isReceived = request.status === 'received';
                        const isSent = request.status === 'sent';
                        const isPending = request.status === 'pending';
                        
                        const rowBg = viewMode === 'sheet' 
                          ? (isReceived ? 'bg-emerald-50/80' : isSent ? 'bg-blue-50/80' : isPending ? 'bg-orange-50/80' : 'bg-white')
                          : 'hover:bg-gray-50';

                        return (
                          <tr 
                            key={request.id} 
                            onClick={() => { void openViewModal(request); }}
                            className={`${rowBg} transition-colors group relative cursor-pointer h-10 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}
                          >
                            <td className={`px-2 py-1 font-black text-[10px] ${viewMode === 'sheet' ? 'border border-blue-200 text-blue-700' : 'text-blue-600'}`}>
                              <div className="flex items-center gap-2">
                                #{request.id}
                                {request.isNew && (
                                  <span className="bg-emerald-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm animate-bounce">
                                    {isAr ? 'جديد' : 'NEW'}
                                  </span>
                                )}
                                {request.editHistory?.length ? (
                                  <span className="bg-amber-100 text-amber-800 text-[8px] font-black px-1.5 py-0.5 rounded">
                                    {isAr ? 'تم التعديل' : 'Edited'}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td 
                              className={`px-2 py-1 text-[10px] font-black text-blue-500 cursor-pointer hover:underline ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (request.orderId) {
                                  const order = purchaseOrders.find(po => po.id === request.orderId);
                                  if (order) {
                                    setSelectedOrder(order);
                                  } else {
                                    setActiveTab('purchasing');
                                    setPurchaseRequestToViewId(request.orderId);
                                  }
                                }
                              }}
                            >
                              {request.orderNumber || '-'}
                            </td>
                            <td className={`px-2 py-1 text-[10px] font-black ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>
                              <span className={`px-2 py-0 rounded-lg text-[8px] font-black uppercase ${
                                request.orderType === 'sample' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-600'
                              }`}>
                                {isAr ? (request.orderType === 'sample' ? 'عينة' : 'طلبية') : (request.orderType || 'order')}
                              </span>
                            </td>
                            <td className={`px-2 py-1 text-[10px] font-black text-gray-700 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>{request.quotationId || '-'}</td>
                            <td className={`px-2 py-1 text-[10px] font-black text-gray-700 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>{request.clientName || '-'}</td>
                            <td className={`px-2 py-1 text-[10px] font-black text-gray-700 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>{getPurchaseRequestRepresentative(request, operationOrders) || '-'}</td>
                            <td className={`px-2 py-1 text-[10px] font-black text-gray-700 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>
                              {request.createdAt ? new Date(request.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : '-'}
                            </td>
                            <td className={`px-2 py-1 text-[10px] font-black text-gray-700 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>{request.date?.replace('T', ' ') || '-'}</td>
                            <td className={`px-2 py-1 ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>
                              <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-2">
                                  <span className={`px-2 py-0 rounded-lg text-[8px] font-black uppercase inline-block w-fit ${getStatusColorClass(request.status)}`}>
                                    {isAr ? (
                                      request.status === 'received' ? 'مكتمل' : 
                                      request.status === 'sent' ? 'تم الإرسال' : 
                                      request.status === 'rejected' ? 'مرفوض' : 'بانتظار'
                                    ) : request.status}
                                  </span>
                                  
                                  <div className="flex items-center gap-1">
                                    {request.emailStatus === 'sent' ? (
                                      <span className="px-1 py-0 rounded-md text-[7px] font-bold flex items-center gap-1 bg-emerald-100 text-emerald-600">
                                        <CheckCircle2 size={7} />
                                        {isAr ? 'تم الإرسال' : 'Sent'}
                                      </span>
                                    ) : request.emailStatus === 'failed' ? (
                                      <span className="px-1 py-0 rounded-md text-[7px] font-bold flex items-center gap-1 bg-red-100 text-red-600">
                                        <AlertCircle size={7} />
                                        {isAr ? 'فشل الإرسال' : 'Failed'}
                                      </span>
                                    ) : null}

                                    {request.status !== 'received' && request.status !== 'rejected' && (
                                      <button 
                                        onClick={(e) => { e.stopPropagation(); handleEmailRequest(request); }}
                                        className={`p-0.5 rounded transition-colors ${request.emailStatus === 'sent' ? 'hover:bg-emerald-50 text-emerald-500' : 'hover:bg-blue-50 text-blue-500'}`}
                                        title={request.emailStatus === 'sent' ? (isAr ? 'إعادة إرسال بالايميل' : 'Resend via Email') : (isAr ? 'إرسال بالايميل' : 'Send via Email')}
                                      >
                                        {request.emailStatus === 'sent' ? (
                                          <RefreshCw size={10} className={isSendingEmail === request.id ? 'animate-spin' : ''} />
                                        ) : (
                                          <Mail size={10} className={isSendingEmail === request.id ? 'animate-spin' : ''} />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div className="flex flex-wrap gap-1 items-center">
                                  {request.items.map((item, idx) => {
                                    const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
                                    let status = item.status || 'not_available';
                                    if (product) {
                                      if (product.stock >= item.quantity) status = 'available';
                                      else if (product.stock > 0) status = 'partial';
                                    }
                                    
                                    const isIssued = item.isReceived;
                                    const isAvailable = status === 'available' || status === 'partial';
                                    
                                    return (
                                      <div 
                                        key={item.id || `item-${idx}`} 
                                        className="transition-all"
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
                            <td className={`px-2 py-1 print:hidden ${viewMode === 'sheet' ? 'border border-blue-200' : ''}`}>
                              <div className="flex justify-center gap-1">
                                <button 
                                  onClick={(e) => { 
                                    e.stopPropagation(); 
                                    setPreviewData({
                                      type: 'request',
                                      data: { ...request, representative: getPurchaseRequestRepresentative(request, operationOrders) },
                                      title: isAr ? `طلب توريد خامات #${request.id}` : `Materials Supply Request #${request.id}`,
                                      previousTab: 'purchases'
                                    });
                                  }} 
                                  className="p-1 text-blue-500 hover:scale-110 transition-transform"
                                  title={isAr ? 'معاينة كملف' : 'Preview as File'}
                                >
                                  <Eye size={12} />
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
                <div ref={purchasesTableRef} className="overflow-x-auto overflow-y-auto custom-scrollbar purchases-fullwidth" id="purchases-pending-items-table"
                  style={{ maxHeight: `calc(100dvh - var(--top-bar-size) - var(--filter-bar-size) - var(--title-bar-size) - 24px)` }}
                >
                  <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
                    <thead className="sticky top-0 z-40 shadow-md bg-blue-700 text-white">
                      <tr className="h-10">
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'رقم طلب توريد خامات' : 'Supply Req ID'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'رقم أمر التشغيل' : 'Order #'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'رقم عرض السعر' : 'Quotation #'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'تاريخ الطلب' : 'Request Date'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'العميل' : 'Client'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'الحالة' : 'Status'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'الصنف' : 'Item'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'الكمية' : 'Qty'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'الوحدة' : 'Unit'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'المواصفات' : 'Specs'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-white">{isAr ? 'حالة المخزن' : 'Warehouse Status'}</th>
                        <th className="sticky top-0 bg-blue-700 px-2 py-1 font-black uppercase text-[10px] tracking-tight whitespace-nowrap border border-blue-800/50 text-center text-white">{isAr ? 'إجراءات' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {pendingItemRows.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="py-10 text-center text-gray-500 font-black text-sm">
                            {isAr ? 'لا توجد أصناف منتظرة للاستلام.' : 'No pending items to receive.'}
                          </td>
                        </tr>
                      ) : pagedPendingRows.map((row, rowIndex) => {
                        const showGroupedCells = rowIndex === 0 || pagedPendingRows[rowIndex - 1].request.id !== row.request.id;
                        const rowSpan = showGroupedCells ? pagedPendingRows.filter(r => r.request.id === row.request.id).length : undefined;
                        const statusLabel = row.request.status === 'received' ? (isAr ? 'مكتمل' : 'Completed') : (row.request.status === 'sent' ? (isAr ? 'تم الإرسال' : 'Sent') : (isAr ? 'بانتظار' : 'Waiting'));
                        const product = products.find(p => p && p.name && p.name.toLowerCase() === row.item.itemName.toLowerCase());
                        const warehouseStatus = product
                          ? product.stock >= row.item.quantity
                            ? (isAr ? 'متوفر' : 'Available')
                            : product.stock > 0
                              ? (isAr ? 'جزئي' : 'Partial')
                              : (isAr ? 'غير متوفر' : 'Out of Stock')
                          : (isAr ? 'غير معروف' : 'Unknown');
                        const warehouseStatusClass = product
                          ? product.stock >= row.item.quantity
                            ? 'bg-green-100 text-green-600'
                            : product.stock > 0
                              ? 'bg-yellow-100 text-yellow-600'
                              : 'bg-red-100 text-red-600'
                          : 'bg-gray-100 text-gray-500';
                        const warehouseStatusDetail = product
                          ? `${warehouseStatus} · ${product.stock}${isAr ? '' : ''}`
                          : warehouseStatus;

                        return (
                          <tr key={`pending-item-${row.request.id}-${row.item.id}`} className={`group ${rowIndex % 2 === 0 ? 'bg-white' : 'bg-blue-50/50'}`}>
                            {showGroupedCells && (
                              <>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-blue-700 border border-gray-100 align-top">#{row.request.id}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100 align-top">{row.request.orderNumber || '-'}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100 align-top">{row.request.quotationId || '-'}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100 align-top">{row.request.date?.replace('T', ' ') || '-'}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100 align-top">{row.request.clientName || '-'}</td>
                                <td rowSpan={rowSpan} className="px-2 py-2 text-[10px] font-black border border-gray-100 align-top">
                                  <span className="px-2 py-1 rounded-lg bg-orange-100 text-orange-600 inline-block uppercase tracking-wider">{statusLabel}</span>
                                </td>
                              </>
                            )}
                            <td className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100">{row.item.itemName}</td>
                            <td className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100">{row.item.quantity}</td>
                            <td className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100">{row.item.unit || '-'}</td>
                            <td className="px-2 py-2 text-[10px] font-black text-gray-700 border border-gray-100">{row.item.specs || '-'}</td>
                            <td className="px-2 py-2 border border-gray-100 align-top">
                              <span className={`px-2 py-1 rounded-lg inline-block uppercase tracking-wider ${warehouseStatusClass}`}>{warehouseStatusDetail}</span>
                            </td>
                            <td className="px-2 py-2 border border-gray-100 text-center">
                              <button
                                type="button"
                                onClick={() => handleReceiveFromPending(row.request, row.item)}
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
            </div>
          )
        }
      </AnimatePresence>
      <AnimatePresence>
        {showEmailSelection && (
          <div className="fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[110] p-4 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.9, opacity: 0 }}
              className="neu-flat w-full max-w-md rounded-3xl p-8 bg-white"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold text-gray-700 flex items-center gap-2">
                  <Mail className="text-blue-500" />
                  {isAr ? 'إرسال طلب شراء خامات' : 'Send Raw Material Purchase Request'}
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
        }}
        onSend={confirmSendEmail}
        initialRecipient={
          emailSelectionType === 'new' 
            ? customEmail 
            : (settings.purchasingManagerEmail || settings.generalManagerEmail || clients.find(c => c.name === emailTargetRequest?.clientName)?.email || '')
        }
        subject={isAr ? `طلب شراء خامات #${emailTargetRequest?.id}` : `Raw Material Purchase Request #${emailTargetRequest?.id}`}
        attachmentName={`Purchase_Request_${emailTargetRequest?.id}.pdf`}
        previewUrl={previewUrl || undefined}
      />

      {/* Hidden Printable Elements for PDF Generation */}
      <div className="fixed top-[-9999px] left-[-9999px] opacity-0 pointer-events-none">
        {emailTargetRequest && (
          <div id="printable-request-container">
            <PrintView type="request" data={emailTargetRequest} isAr={isAr} />
          </div>
        )}
      </div>

      {showReceiveModal && (
        <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-[100] p-4 backdrop-blur-sm overflow-y-auto pt-10">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0, y: -20 }} 
            animate={{ scale: 1, opacity: 1, y: 0 }} 
            className="neu-flat w-full max-w-2xl rounded-3xl p-8 bg-white mb-10"
          >
            <h2 className="text-2xl font-bold text-gray-700 mb-6 flex items-center gap-3">
              <PackageCheck className="text-emerald-500" />
              {isAr ? 'استلام صنف لامر التشغيل' : 'Receive Item to Operation Order'}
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
                    const product = products.find(p => p.name.toLowerCase() === val.toLowerCase());
                    setReceiveData({
                      ...receiveData,
                      itemName: val,
                      unit: product?.unit || receiveData.unit || '',
                      unitPrice: product?.cost || receiveData.unitPrice,
                      tax: settings.defaultTax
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
    </div>
  );
};

export default Purchases;