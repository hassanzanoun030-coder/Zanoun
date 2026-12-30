import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useApp, useAppData, useAppFilters} from '../../AppContext';
import { useClickOutside } from '../../hooks/useClickOutside';
import { 
  Truck, 
  ShoppingCart, 
  Edit3, 
  Trash2,
  Search,
  Plus,
  LayoutGrid,
  Grid3X3,
  LayoutList,
  StretchHorizontal,
  X,
  ClipboardList,
  Activity,
  Eye,
  Send,
  BellRing,
  Clock,
  FileCheck2,
  ChevronDown,
  CheckCircle,
  PackageCheck,
  Check,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  FileSearch,
  ChevronLeft,
  ChevronRight,
  History as HistoryIcon,
  List,
  Printer,
  FileDown
} from 'lucide-react';
import { getStatusColorClass } from '../../utils/statusColors';
import { DeliveryNote, OperationOrder, OperationOrderItem, Product, PurchaseRequest, OrderFilterStatus } from '../../types';
import { generateId } from '../../utils';
import { toast } from 'sonner';
import { 
  PurchaseStatusIcons,
  CostStatusIcons,
  ProgressStatusIcon,
  StatusFilterButtons,
  DaysLeftIndicator,
  OrderItemsStatus
} from './OrderComponents';
import { OrderCard } from './OrderCard';
import { SectionView } from './SectionView';
import { CreateSupplyRequestModal } from './CreateSupplyRequestModal';
import { InlineOrderCostDetails } from './InlineOrderCostDetails';
import { OrderTableColumnKey, OrderTableColumnVisibility } from './orderTableColumns';
import { getFinishedQuantityAcrossSections } from '../../src/lib/operationOrderProgress';
import { getDuplicateOrderQuotationIds } from '../../src/lib/orderQuotationDuplicates';
import { reportingService } from '../../services/reportingService';
import { canUserExport, canUserPrint } from '../../src/utils/actionPermissionService';
import DeliveryNoteDocument from '../invoices/DeliveryNoteDocument';

const getDeliveryNoteDocumentData = (order: OperationOrder, note: DeliveryNote, noteNumber: number) => {
  const items = (note.items || []).map((noteItem, index) => {
    const originalItem = order.items.find(item => item.id === noteItem.itemId);
    const itemId = noteItem.itemId || originalItem?.id || `delivery-note-item-${index}`;
    const laterDeliveredQuantity = (order.deliveryNotes || [])
      .slice(noteNumber)
      .flatMap(deliveryNote => deliveryNote.items || [])
      .filter(deliveryItem => deliveryItem.itemId === itemId)
      .reduce((total, deliveryItem) => total + deliveryItem.quantity, 0);
    return {
      ...(originalItem || {
        id: itemId,
        itemName: noteItem.itemName,
        technicalSpecs: '',
        sections: []
      }),
      id: itemId,
      itemName: noteItem.itemName || originalItem?.itemName || '-',
      quantity: originalItem?.quantity ?? noteItem.quantity,
      deliveredQuantity: Math.max(
        0,
        (originalItem?.deliveredQuantity || 0) - laterDeliveredQuantity - noteItem.quantity
      )
    };
  });
  const quantities = (note.items || []).reduce<Record<string, number>>((result, item, index) => {
    const orderItem = order.items.find(candidate => candidate.id === item.itemId);
    result[item.itemId || orderItem?.id || `delivery-note-item-${index}`] = item.quantity;
    return result;
  }, {});

  return {
    order: { ...order, items },
    quantities,
    deliveredBy: note.recipientName || '',
    noteDate: note.date,
    noteNumber,
    notes: note.notes
  };
};

interface OrderListProps {
  isAr: boolean;
  view: 'list' | 'add' | 'edit' | 'distribution' | 'supply-request' | 'rep-details' | 'section-tasks' | 'view-supply-request' | 'calendar' | 'delivery-note' | 'delivery-records';
  setView: (view: 'list' | 'add' | 'edit' | 'distribution' | 'supply-request' | 'rep-details' | 'section-tasks' | 'view-supply-request' | 'calendar' | 'delivery-note' | 'delivery-records') => void;
  statusFilter: OrderFilterStatus;
  setStatusFilter: (status: OrderFilterStatus) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  orderViewMode: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'sheet';
  setOrderViewMode: (mode: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'sheet') => void;
  filterCounts: Record<string, number>;
  columnVisibility: OrderTableColumnVisibility;
  filteredOrders: OperationOrder[];
  getStatusColor: (status: OperationOrder['status']) => string;
  getStatusLabel: (status: OperationOrder['status']) => string;
  getEffectiveOrderStatus: (order: OperationOrder) => OperationOrder['status'];
  getOrderPurchaseStatus: (orderId: string) => { status: string; items: any[] };
  getOrderProductionStages: (order: OperationOrder) => Record<string, any>;
  calculateActualProgress: (order: OperationOrder) => number;
  formatDateTime: (ts?: number) => string;
  handlePrintOrder: (order: OperationOrder) => void;
  handleEmailOrder: (order: OperationOrder) => void;
  handleSendManualUpdate: (order: OperationOrder) => void;
  handlePreviewOrder?: (order: OperationOrder) => void;
  handleOpenDeliveryNote?: (order: OperationOrder) => void;
  handleOpenDeliveryRecords?: (order: OperationOrder) => void;
  onSaveDeliveryNote?: (updatedOrder: OperationOrder, note: DeliveryNote) => Promise<boolean>;
  handleDeliverOrder: (order: OperationOrder) => void;
  handleActionPurchase: (order: OperationOrder) => void;
  createSupplyRequestOrder?: OperationOrder | null;
  onCloseSupplyRequest?: () => void;
  onSendSupplyRequest?: (request: PurchaseRequest) => void;
  handleEditOrder: (order: OperationOrder) => void;
  handleDeleteOrder: (id: string) => void;
  handleViewPurchaseDetails: (order: OperationOrder) => void;
  onReceivePurchaseItem?: (requestId: string, itemId: string) => void;
  onIssuePurchaseItem?: (requestId: string, itemId: string) => void;
  onDeletePurchaseItem?: (requestId: string, itemId: string) => Promise<void>;
  handleDelayRequest: (order: OperationOrder) => void;
  handleIssueInvoice?: (order: OperationOrder) => void;
  handleFullOrderReport?: (order: OperationOrder) => void;
  handleReturnToCompleted: (order: OperationOrder) => void;
  handleAddNewOrder: () => void;
  products: Product[];
  setSectionFilter: (filter: string | null) => void;
  setOrderFilter: (filter: string | null) => void;
  setReturnToTabOnClose: (tab: string | null) => void;
  calculateDaysLeft: (deadline: string) => number;
  expandedOrders: Record<string, boolean>;
  toggleOrderExpansion: (id: string) => void;
  formatOperationTime: (minutes: number) => string;
  activeLocks: Record<string, { userId: string, userName: string }>;
  permission?: 'full' | 'view' | 'none';
  purchasesPermission?: 'full' | 'view' | 'none';
  onStatusClick?: (order: OperationOrder) => void;
  onStatusChange?: (order: OperationOrder, status: OperationOrder['status']) => void;
  onClientClick?: (order: OperationOrder) => void;
  getSectionDisplayName: (name: string) => string;
  sortBy?: 'date' | 'registration' | 'deadline' | 'orderNumber' | 'total' | 'client' | 'status' | 'progress';
  sortOrder?: 'asc' | 'desc' | null;
  paginatedOrders?: OperationOrder[];
  totalOrders?: number;
  totalPages?: number;
  currentPage?: number;
  pageSize?: number;
  onLoadMore?: () => void;
  onPageChange?: (page: number) => void;
  hasMore?: boolean;
  isLoading?: boolean;
  selectedOrderId?: string | null;
  setSelectedOrderId?: (id: string | null) => void;
  setShowWorkersModal: (value: boolean) => void;
  refreshSections: () => void;
  handleStartItem: (orderId: string, itemId: string) => void;
  handleTechnicianToggle: (order: OperationOrder, employeeId: string) => void;
  handlePauseItem: (orderId: string, itemId: string) => void;
  handleCompleteItem: (orderId: string, itemId: string) => void;
  handleCompleteItems?: (items: { orderId: string; itemId: string }[]) => Promise<boolean>;
  handleMachineStatusChange?: (orderId: string, itemId: string, machineId: string, machineName: string, status: any) => void;
  handleSetSuggestedTime: (orderId: string, itemId: string) => void;
  handlePreviewSectionOrder?: (order: OperationOrder) => void;
  handleFullSectionOrderReport?: (order: OperationOrder) => void;
}

export const OrderList: React.FC<OrderListProps> = ({
  isAr,
  view,
  setView,
  statusFilter,
  setStatusFilter,
  searchTerm,
  setSearchTerm,
  orderViewMode,
  setOrderViewMode,
  filterCounts,
  columnVisibility,
  filteredOrders,
  paginatedOrders,
  totalOrders,
  totalPages,
  currentPage,
  pageSize,
  onLoadMore,
  onPageChange,
  hasMore,
  isLoading,
  getStatusColor,
  getStatusLabel,
  getEffectiveOrderStatus,
  getOrderPurchaseStatus,
  getOrderProductionStages,
  calculateActualProgress,
  formatDateTime,
  handlePrintOrder,
  handleEmailOrder,
  handleSendManualUpdate,
  handlePreviewOrder,
  handleOpenDeliveryNote,
  handleOpenDeliveryRecords,
  onSaveDeliveryNote,
  handleDeliverOrder,
  handleActionPurchase,
  createSupplyRequestOrder,
  onCloseSupplyRequest,
  onSendSupplyRequest,
  handleEditOrder,
  handleDeleteOrder,
  handleViewPurchaseDetails,
  onReceivePurchaseItem,
  onIssuePurchaseItem,
  onDeletePurchaseItem,
  handleDelayRequest,
  handleIssueInvoice,
  handleFullOrderReport,
  handleReturnToCompleted,
  handleAddNewOrder,
  products,
  setSectionFilter,
  setOrderFilter,
  setReturnToTabOnClose,
  calculateDaysLeft,
  expandedOrders,
  toggleOrderExpansion,
  formatOperationTime,
  activeLocks,
  permission = 'full',
  purchasesPermission = 'full',
  onStatusClick,
  onStatusChange,
  onClientClick,
  getSectionDisplayName,
  sortBy,
  sortOrder,
  selectedOrderId: selectedOrderIdFromCalendar,
  setSelectedOrderId: setSelectedOrderIdFromCalendar,
  setShowWorkersModal,
  refreshSections,
  handleStartItem,
  handleTechnicianToggle,
  handlePauseItem,
  handleCompleteItem,
  handleCompleteItems,
  handleMachineStatusChange,
  handleSetSuggestedTime,
  handlePreviewSectionOrder,
  handleFullSectionOrderReport
}) => {
  const { t } = useTranslation();
  const { setSubHeaderContent, settings, toggleItemSelection, saveOperationOrder, calculateOrderCosts, sectionFilter, orderFilter, setDateRange, setSortBy, setSortOrder, setPreviewData, activeTab, user } = useApp();
  const { quotations, materialPrices, operationOrders, purchaseRequests } = useAppData();
  const { dateRange, sortBy: activeSortBy, sortOrder: activeSortOrder } = useAppFilters();
  const [deliveryNotePdfRequest, setDeliveryNotePdfRequest] = useState<{
    id: number;
    order: OperationOrder;
    note: DeliveryNote;
    noteNumber: number;
  } | null>(null);
  const nextDeliveryNotePdfRequestId = useRef(0);
  const startedDeliveryNotePdfRequestId = useRef<number | null>(null);

  useEffect(() => {
    if (!deliveryNotePdfRequest || startedDeliveryNotePdfRequestId.current === deliveryNotePdfRequest.id) return;
    startedDeliveryNotePdfRequestId.current = deliveryNotePdfRequest.id;

    const exportDeliveryNote = async () => {
      await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()));
      try {
        await reportingService.exportToPDF(
          `inline-delivery-note-pdf-${deliveryNotePdfRequest.id}`,
          `${isAr ? 'سند_التسليم' : 'Delivery_Note'}_${deliveryNotePdfRequest.order.orderNumber || deliveryNotePdfRequest.order.id.slice(0, 8)}_${deliveryNotePdfRequest.noteNumber}.pdf`,
          user?.username
        );
        toast.success(isAr ? 'تم تصدير سند التسليم بنجاح' : 'Delivery note exported successfully');
      } catch (error) {
        console.error('Failed to export delivery note PDF:', error);
        toast.error(isAr ? 'تعذر تصدير سند التسليم بصيغة PDF' : 'Could not export delivery note as PDF');
      } finally {
        setDeliveryNotePdfRequest(null);
      }
    };

    void exportDeliveryNote();
  }, [deliveryNotePdfRequest, isAr, user?.username]);

  const handlePrintDeliveryNote = (order: OperationOrder, note: DeliveryNote, noteNumber: number) => {
    if (!canUserPrint()) {
      toast.error(isAr ? 'ليس لديك صلاحية الطباعة' : 'You do not have permission to print');
      return;
    }

    const documentData = getDeliveryNoteDocumentData(order, note, noteNumber);
    setPreviewData({
      type: 'delivery-note',
      data: documentData,
      title: isAr ? `سند التسليم رقم ${noteNumber}` : `Delivery Note #${noteNumber}`,
      previousTab: activeTab
    });
  };

  const handleExportDeliveryNote = (order: OperationOrder, note: DeliveryNote, noteNumber: number) => {
    if (!canUserExport()) {
      toast.error(isAr ? 'ليس لديك صلاحية التصدير' : 'You do not have permission to export');
      return;
    }

    setDeliveryNotePdfRequest({
      id: ++nextDeliveryNotePdfRequestId.current,
      order,
      note,
      noteNumber
    });
  };
  const markOperationOrderAsSeen = useCallback((order: OperationOrder) => {
    if (!order.isNew) return;

    void saveOperationOrder({ ...order, isNew: false }, {
      skipFinishedProductsSync: true,
      skipEmailNotifications: true,
      useSingleRecordSync: true,
      skipLocalNotification: true
    }).catch(error => {
      console.error('Failed to mark operation order as seen:', error);
    });
  }, [saveOperationOrder]);
  const duplicateQuotationOrderIds = useMemo(
    () => getDuplicateOrderQuotationIds(operationOrders),
    [operationOrders]
  );

  const getDateSortValue = (column: 'registration' | 'deadline') => (
    activeSortBy === column
      ? activeSortOrder ?? (column === 'registration' ? 'desc' : 'none')
      : 'none'
  );

  const updateDateSort = (column: 'registration' | 'deadline') => {
    const currentSort = getDateSortValue(column);
    const value = currentSort === 'asc' ? 'desc' : currentSort === 'desc' ? 'none' : 'asc';
    if (value === 'none') {
      setSortBy('date');
      setSortOrder(null);
      return;
    }

    setSortBy(column);
    setSortOrder(value as 'asc' | 'desc');
  };

  const renderDateSortControl = (column: 'registration' | 'deadline') => {
    const sortValue = getDateSortValue(column);
    const SortIcon = sortValue === 'asc' ? ArrowUp : sortValue === 'desc' ? ArrowDown : ArrowUpDown;
    const dateLabel = column === 'registration' ? (isAr ? 'التسجيل' : 'registration') : (isAr ? 'التسليم' : 'delivery');
    const nextAction = sortValue === 'asc'
      ? (isAr ? 'الترتيب من الأحدث للأقدم' : 'Sort newest to oldest')
      : sortValue === 'desc'
        ? (isAr ? 'إلغاء الفلتر' : 'Clear sorting')
        : (isAr ? 'الترتيب من الأقدم للأحدث' : 'Sort oldest to newest');

    return (
      <button
        type="button"
        aria-label={`${dateLabel}: ${nextAction}`}
        title={nextAction}
        className="inline-flex h-4 w-4 items-center justify-center rounded text-white hover:bg-white/20 focus:outline-none focus:ring-1 focus:ring-white"
        onClick={event => {
          event.stopPropagation();
          updateDateSort(column);
        }}
      >
        <SortIcon size={12} aria-hidden="true" />
      </button>
    );
  };

  const quotationsByIdOrNumber = React.useMemo(() => {
    const byIdOrNumber = new Map<string, (typeof quotations)[number]>();
    for (const quotation of quotations) {
      if (!byIdOrNumber.has(quotation.id)) byIdOrNumber.set(quotation.id, quotation);
      if (quotation.quotationNumber && !byIdOrNumber.has(quotation.quotationNumber)) {
        byIdOrNumber.set(quotation.quotationNumber, quotation);
      }
    }
    return byIdOrNumber;
  }, [quotations]);

  const productsByNormalizedName = React.useMemo(() => {
    const byName = new Map<string, Product>();
    for (const product of products) {
      const normalizedName = product.name.trim().toLowerCase();
      if (normalizedName && !byName.has(normalizedName)) byName.set(normalizedName, product);
    }
    return byName;
  }, [products]);

  const deliveredSampleQuotationIds = React.useMemo(() => {
    const quotationIds = new Set<string>();
    for (const order of operationOrders) {
      if (order.orderType === 'sample' && order.sampleDelivered && order.quotationId) {
        quotationIds.add(order.quotationId);
      }
    }
    return quotationIds;
  }, [operationOrders]);

  const getQuotationTotalForOrder = (order: OperationOrder) => {
    const quotation = quotationsByIdOrNumber.get(order.quotationId || '')
      || quotationsByIdOrNumber.get(order.orderNumber || '');

    return order.quotationTotal != null ? order.quotationTotal : Number(quotation?.total ?? 0);
  };

  const dataCellStyle: React.CSSProperties = {
    fontSize: (settings.registeredDataFontSize ?? settings.dataFontSize) as any,
    color: settings.registeredDataFontColor ?? settings.dataFontColor,
    fontFamily: settings.dataFont || undefined
  };

  const getEffectiveCostForOrder = React.useCallback((order: OperationOrder) => {
    const costs = calculateOrderCosts(order);
    return order.manualOperationCost != null ? order.manualOperationCost : costs.totalCost;
  }, [calculateOrderCosts]);

  // debug flag removed for production

  const [openActionsId, setOpenActionsId] = React.useState<string | null>(null);
  const [openHistoryId, setOpenHistoryId] = React.useState<string | null>(null);
  const [localSelectedOrderId, setLocalSelectedOrderId] = useState<string | null>(selectedOrderIdFromCalendar || null);
  const [editingDeliveryOrderId, setEditingDeliveryOrderId] = useState<string | null>(null);
  const [deliveryDateValue, setDeliveryDateValue] = useState<string>('');
  const [itemImagePreview, setItemImagePreview] = useState<{ images: string[]; name: string; specs: string; top?: number; bottom?: number; left: number } | null>(null);
  const [itemImageModal, setItemImageModal] = useState<{ images: { src: string; name: string }[]; index: number } | null>(null);
  const [itemImageZoom, setItemImageZoom] = useState(1);
  const [itemImagePan, setItemImagePan] = useState({ x: 0, y: 0 });
  const [isPanningItemImage, setIsPanningItemImage] = useState(false);
  const [supplyItemsTextMode, setSupplyItemsTextMode] = useState(false);
  const [deletingPurchaseItemKey, setDeletingPurchaseItemKey] = useState<string | null>(null);
  const itemImageDragRef = useRef<{ pointerId: number; startX: number; startY: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    setItemImageZoom(1);
    setItemImagePan({ x: 0, y: 0 });
    setIsPanningItemImage(false);
    itemImageDragRef.current = null;
  }, [itemImageModal?.index]);

  useEffect(() => {
    if (!itemImageModal || itemImageModal.images.length < 2) return;

    const handleImageNavigation = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      setItemImageModal(current => {
        if (!current) return current;
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        return { ...current, index: (current.index + direction + current.images.length) % current.images.length };
      });
    };

    window.addEventListener('keydown', handleImageNavigation);
    return () => window.removeEventListener('keydown', handleImageNavigation);
  }, [itemImageModal]);

  const selectedOrderId = setSelectedOrderIdFromCalendar
    ? selectedOrderIdFromCalendar
    : localSelectedOrderId;

  const showItemImagePreview = (event: React.MouseEvent<HTMLElement>, name: string, specs: string, images: string[] = []) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 280;
    const estimatedHeight = 360;
    const gap = 4;
    const preferredLeft = isAr ? rect.right - width : rect.left;
    const left = Math.max(8, Math.min(preferredLeft, window.innerWidth - width - 8));
    const placeBelow = rect.bottom + estimatedHeight + gap <= window.innerHeight - 8;
    setItemImagePreview(placeBelow
      ? { images, name, specs, top: rect.bottom + gap, left }
      : { images, name, specs, bottom: Math.max(8, window.innerHeight - rect.top + gap), left });
  };

  const getOrderImageGallery = (order: OperationOrder) => (order.items || []).flatMap((item, itemIndex) => {
    const itemName = String(item.itemName || '-');
    const product = productsByNormalizedName.get(itemName.trim().toLowerCase());
    const imageSources = Array.isArray(item.images) && item.images.length > 0
      ? item.images
      : (item.image || product?.image) ? [item.image || product?.image] : [];
    return imageSources.map(src => ({ src, name: itemName, itemIndex }));
  });
  
  const handleSelectOrder = (orderId: string) => {
    if (setSelectedOrderIdFromCalendar) {
      setSelectedOrderIdFromCalendar(orderId);
    } else {
      setLocalSelectedOrderId(orderId);
    }
  };

  const formatDeliveryDate = (order: OperationOrder) => {
    if (order.deliveryDate) return order.deliveryDate;
    if (order.deliveryTimestamp) {
      return new Date(order.deliveryTimestamp).toISOString().split('T')[0];
    }
    return '';
  };

  const getDeliveryDateForEdit = (order: OperationOrder) => {
    const value = formatDeliveryDate(order);
    return value || new Date().toISOString().split('T')[0];
  };

  const handleStartEditDeliveryDate = (order: OperationOrder) => {
    setEditingDeliveryOrderId(order.id);
    setDeliveryDateValue(getDeliveryDateForEdit(order));
  };

  const handleCancelEditDeliveryDate = () => {
    setEditingDeliveryOrderId(null);
    setDeliveryDateValue('');
  };

  const handleSaveDeliveryDate = async (order: OperationOrder) => {
    if (!deliveryDateValue) return;
    const timestamp = new Date(deliveryDateValue).setHours(0, 0, 0, 0);
    await saveOperationOrder({
      ...order,
      deliveryDate: deliveryDateValue,
      deliveryTimestamp: Number.isNaN(timestamp) ? order.deliveryTimestamp : timestamp
    });
    setEditingDeliveryOrderId(null);
    setDeliveryDateValue('');
  };
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const [localCurrentPage, setLocalCurrentPage] = useState<number>(1);
  const [localOrderUpdates, setLocalOrderUpdates] = useState<Record<string, OperationOrder>>({});

  const mergedOrders = React.useMemo(() => {
    const source = paginatedOrders ?? filteredOrders;
    return source.map(order => localOrderUpdates[order.id] ? localOrderUpdates[order.id] : order);
  }, [filteredOrders, paginatedOrders, localOrderUpdates]);

  // Keep localOrderUpdates in sync with global operationOrders for visible orders
  useEffect(() => {
    if (!operationOrders || operationOrders.length === 0) return;
    const visibleIds = new Set((paginatedOrders ?? filteredOrders).map(o => o.id));
    setLocalOrderUpdates(prev => {
      let changed = false;
      const next = { ...prev };
      for (const o of operationOrders) {
        if (!visibleIds.has(o.id)) continue;
        const existing = prev[o.id];
        if (existing !== o) {
          next[o.id] = o;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [operationOrders, paginatedOrders, filteredOrders]);
  const activeOrders = mergedOrders;
  const [inlinePurchaseOrderId, setInlinePurchaseOrderId] = useState<string | null>(null);
  const [inlineHistoryOrderId, setInlineHistoryOrderId] = useState<string | null>(null);
  const [deliveryRecordsOrderId, setDeliveryRecordsOrderId] = useState<string | null>(null);
  const [deliveryNoteOrderId, setDeliveryNoteOrderId] = useState<string | null>(null);
  const [deliveryByName, setDeliveryByName] = useState('');
  const [deliveryNoteText, setDeliveryNoteText] = useState('');
  const [deliveryQuantities, setDeliveryQuantities] = useState<Record<string, number>>({});
  const [deliveryNoteBusy, setDeliveryNoteBusy] = useState(false);
  const [manualStatusMenuOrderId, setManualStatusMenuOrderId] = useState<string | null>(null);
  const [inlineHistoryIndex, setInlineHistoryIndex] = useState<number | null>(null);
  const [inlineCostDetailsOrderId, setInlineCostDetailsOrderId] = useState<string | null>(null);

  const getItemSectionCompletionState = (item: OperationOrderItem) => {
    const sections = item.sections || [];
    const completedSections = sections.filter((section: string) => (item.statusPerSection?.[section] || 'pending') === 'completed').length;
    return {
      completedSections,
      totalSections: sections.length,
      isFullyComplete: sections.length > 0 && completedSections === sections.length,
      isPartiallyComplete: completedSections > 0 && completedSections < sections.length
    };
  };

  const toggleItemChecked = (orderId: string, itemKey: string) => {
    const order = activeOrders.find(candidate => candidate.id === orderId);
    if (!order) return;

    const itemIndex = order.items.findIndex((item, index) =>
      item.id != null ? `id:${item.id}` === itemKey : `index:${index}` === itemKey
    );
    if (itemIndex < 0) return;

    const item = order.items[itemIndex];
    const isSelected = !getItemSectionCompletionState(item).isFullyComplete;
    const updatedProducedQuantity = { ...(item.producedQuantityPerSection || {}) };
    const updatedStatusPerSection = { ...(item.statusPerSection || {}) };

    (item.sections || []).forEach(section => {
      updatedProducedQuantity[section] = isSelected ? item.quantity : 0;
      updatedStatusPerSection[section] = isSelected ? 'completed' : 'pending';
    });

    const updatedItems = [...order.items];
    updatedItems[itemIndex] = {
      ...item,
      isSelected,
      producedQuantityPerSection: updatedProducedQuantity,
      statusPerSection: updatedStatusPerSection
    };
    const updatedOrder = { ...order, items: updatedItems };

    setLocalOrderUpdates(previous => ({ ...previous, [orderId]: updatedOrder }));
    void toggleItemSelection(orderId, itemKey, isSelected, updatedOrder);
  };

  const sortedOrders = React.useMemo(() => {
    try {
      const arr = [...mergedOrders];
      const sBy = (sortBy as any) || null;
      const sOrder = sortOrder || null;
      if (!sBy || !sOrder) return arr;

      arr.sort((a: OperationOrder, b: OperationOrder) => {
        let va: number | string = 0;
        let vb: number | string = 0;

        if (sBy === 'registration') {
          va = a.registrationTimestamp || new Date(a.registrationDate).getTime();
          vb = b.registrationTimestamp || new Date(b.registrationDate).getTime();
        } else if (sBy === 'deadline') {
          va = new Date(a.deadline).getTime() || 0;
          vb = new Date(b.deadline).getTime() || 0;
        } else if (sBy === 'orderNumber') {
          const na = Number(a.orderNumber ?? a.id ?? 0) || 0;
          const nb = Number(b.orderNumber ?? b.id ?? 0) || 0;
          va = na; vb = nb;
        } else {
          return 0;
        }

        if (typeof va === 'string' || typeof vb === 'string') {
          const sa = String(va || '');
          const sb = String(vb || '');
          return sOrder === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
        }

        return sOrder === 'asc' ? (va as number) - (vb as number) : (vb as number) - (va as number);
      });

      return arr;
    } catch (e) {
      return paginatedOrders ?? filteredOrders;
    }
  }, [filteredOrders, paginatedOrders, sortBy, sortOrder, mergedOrders]);

  const internalPageSize = pageSize ?? 20;
  const findLinkedSupplyRequest = useMemo(() => {
    const byId = new Map<string, (typeof purchaseRequests)[number]>();
    const byOrder = new Map<string, (typeof purchaseRequests)>();
    const byQuotation = new Map<string, (typeof purchaseRequests)>();
    for (const request of purchaseRequests) {
      if (!byId.has(request.id)) byId.set(request.id, request);
      if (request.orderId) byOrder.set(request.orderId, [...(byOrder.get(request.orderId) || []), request]);
      if (request.quotationId) byQuotation.set(request.quotationId, [...(byQuotation.get(request.quotationId) || []), request]);
    }
    return (order: OperationOrder) => {
      const direct = (order.supplyRequestNumber && byId.get(order.supplyRequestNumber)) ||
        (order.purchaseRequestNumber && byId.get(order.purchaseRequestNumber));
      if (direct) return direct;
      const candidates = new Set<(typeof purchaseRequests)[number]>(byOrder.get(order.id) || []);
      if (order.quotationId) (byQuotation.get(order.quotationId) || []).forEach(request => candidates.add(request));
      return [...candidates].sort((first, second) =>
        Number(Boolean(second.editHistory?.length)) - Number(Boolean(first.editHistory?.length)) ||
        (second.createdAt || 0) - (first.createdAt || 0)
      )[0];
    };
  }, [purchaseRequests]);
  const totalCount = typeof totalOrders === 'number' ? totalOrders : sortedOrders.length;
  const totalCountPages = typeof totalPages === 'number' ? totalPages : Math.max(1, Math.ceil(sortedOrders.length / internalPageSize));
  const paginatedVisibleOrders = paginatedOrders
    ? sortedOrders
    : sortedOrders.slice((localCurrentPage - 1) * internalPageSize, localCurrentPage * internalPageSize);
  const selectedSectionOrder = sectionFilter && orderFilter
    ? operationOrders.find(order =>
      order.id === orderFilter && order.items.some(item => item.sections?.includes(sectionFilter))
    )
    : undefined;
  const visibleOrders = selectedSectionOrder
    ? [selectedSectionOrder]
    : createSupplyRequestOrder
    ? paginatedVisibleOrders.filter(order => order.id === createSupplyRequestOrder.id)
    : deliveryNoteOrderId
      ? paginatedVisibleOrders.filter(order => order.id === deliveryNoteOrderId)
    : deliveryRecordsOrderId
      ? paginatedVisibleOrders.filter(order => order.id === deliveryRecordsOrderId)
    : inlineCostDetailsOrderId
      ? paginatedVisibleOrders.filter(order => order.id === inlineCostDetailsOrderId)
      : inlinePurchaseOrderId
      ? paginatedVisibleOrders.filter(order => order.id === inlinePurchaseOrderId)
      : paginatedVisibleOrders;
  const isColumnVisible = (key: OrderTableColumnKey) => columnVisibility[key];
  const visibleColumnCount = Object.values(columnVisibility).filter(Boolean).length;
  const getOrderTotalPrice = (order: OperationOrder) => {
    const quotationTotal = getQuotationTotalForOrder(order);
    if (quotationTotal > 0) return quotationTotal;
    return (order.items || []).reduce((sum, item) => {
      const price = Number(item.unitPrice ?? (item as OperationOrderItem & { price?: number }).price ?? 0);
      return sum + (Number.isFinite(price) ? price : 0) * (Number(item.quantity) || 0);
    }, 0);
  };
  const filteredOrdersTotalPrice = filteredOrders.reduce((sum, order) => sum + getOrderTotalPrice(order), 0);

  const pageButtons = React.useMemo(() => {
    const current = paginatedOrders ? currentPage ?? 1 : localCurrentPage;
    const maxButtons = 5;
    let start = Math.max(1, current - 2);
    let end = Math.min(totalCountPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    const buttons: number[] = [];
    for (let page = start; page <= end; page += 1) {
      buttons.push(page);
    }
    return buttons;
  }, [currentPage, localCurrentPage, paginatedOrders, totalCountPages]);

  useEffect(() => {
    if (!paginatedOrders) {
      setLocalCurrentPage(1);
    }
  }, [filteredOrders, sortBy, sortOrder, internalPageSize, paginatedOrders]);

  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      const node = el as HTMLElement | null;
      if (!node) return false;
      const tag = node.tagName?.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || node.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || sortedOrders.length === 0) return;
      if (isTypingTarget(e.target)) return;

      e.preventDefault();

      const currentIdx = sortedOrders.findIndex((o) => o.id === selectedOrderId);
      let nextIdx = 0;
      if (currentIdx >= 0) {
        nextIdx = e.key === 'ArrowDown'
          ? Math.min(currentIdx + 1, sortedOrders.length - 1)
          : Math.max(currentIdx - 1, 0);
      } else {
        nextIdx = e.key === 'ArrowDown' ? 0 : sortedOrders.length - 1;
      }

      const next = sortedOrders[nextIdx];
      if (!next) return;
      handleSelectOrder(next.id);

      requestAnimationFrame(() => {
        const tableRows = containerRef.current?.querySelectorAll<HTMLTableRowElement>(
          '.order-list-table tr[data-order-row-id]'
        );
        tableRows?.forEach((tableRow) => tableRow.removeAttribute('data-app-table-selected'));
        const row = Array.from(tableRows || []).find(
          (tableRow) => tableRow.dataset.orderRowId === next.id
        );
        row?.setAttribute('data-app-table-selected', '');
        row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [orderViewMode, view, sortedOrders, selectedOrderId]);

  const ActionsMenu: React.FC<{ order: OperationOrder }> = ({ order }) => {
    const buttonRef = React.useRef<HTMLButtonElement | null>(null);
    const menuRef = React.useRef<HTMLDivElement | null>(null);
    const [anchorRect, setAnchorRect] = React.useState<DOMRect | null>(null);

    useClickOutside(menuRef as any, () => {
      if (openActionsId === order.id) setOpenActionsId(null);
    });

    const toggle = (e: React.MouseEvent) => {
      e.stopPropagation();
      const target = e.currentTarget as HTMLElement;
      const r = target?.getBoundingClientRect?.() || buttonRef.current?.getBoundingClientRect?.() || null;
      setAnchorRect(r as DOMRect | null);
      setOpenActionsId(prev => prev === order.id ? null : order.id);
    };

    const actions: Array<{ key: string; onClick: () => void; title: string; icon: React.ReactNode; className?: string }> = [];
    actions.push({ key: 'preview', onClick: () => { handlePreviewOrder?.(order); setOpenActionsId(null); }, title: t('orders.preview'), icon: <Eye size={16} />, className: 'text-emerald-600' });
    actions.push({ key: 'delivery-note', onClick: () => {
      const isOpen = deliveryNoteOrderId === order.id;
      setDeliveryNoteOrderId(isOpen ? null : order.id);
      setDeliveryByName('');
      setDeliveryNoteText('');
      setDeliveryQuantities({});
      setDeliveryRecordsOrderId(null);
      setInlinePurchaseOrderId(null);
      setInlineCostDetailsOrderId(null);
      setOpenActionsId(null);
    }, title: isAr ? 'سند تسليم' : 'Delivery Note', icon: <FileCheck2 size={16} />, className: 'text-amber-600' });
    actions.push({ key: 'delivery-records', onClick: () => {
      setDeliveryRecordsOrderId(current => current === order.id ? null : order.id);
      setDeliveryNoteOrderId(null);
      setInlinePurchaseOrderId(null);
      setInlineCostDetailsOrderId(null);
      setOpenActionsId(null);
    }, title: isAr ? 'سجلات التسليم' : 'Delivery Records', icon: <HistoryIcon size={16} />, className: order.deliveryNotes && order.deliveryNotes.length > 0 ? 'text-orange-600' : 'text-gray-400' });
    actions.push({ key: 'email', onClick: () => { handleEmailOrder(order); setOpenActionsId(null); }, title: t('orders.send'), icon: <Send size={16} />, className: 'text-blue-600' });
    actions.push({ key: 'notify', onClick: () => { handleSendManualUpdate(order); setOpenActionsId(null); }, title: t('orders.sendUpdate'), icon: <BellRing size={16} />, className: 'text-blue-600' });
    if (order.quotationId) actions.push({ key: 'report', onClick: () => { handleFullOrderReport?.(order); setOpenActionsId(null); }, title: isAr ? 'التقرير الشامل' : 'Full Report', icon: <FileSearch size={16} />, className: 'text-purple-600' });
    actions.push({ key: 'delay', onClick: () => { handleDelayRequest(order); setOpenActionsId(null); }, title: t('orders.delayReq'), icon: <Clock size={16} />, className: order.delayRequest?.status === 'approved' ? 'text-emerald-500' : order.delayRequest?.status === 'rejected' ? 'text-red-500' : order.delayRequest ? 'text-orange-500' : 'text-orange-400' });
    if (order.status === 'completed' && permission === 'full') actions.push({ key: 'deliver', onClick: () => { handleDeliverOrder(order); setOpenActionsId(null); }, title: t('orders.deliver'), icon: <Truck size={16} />, className: 'text-blue-600' });
    if (purchasesPermission === 'full') actions.push({ key: 'purchase', onClick: () => { handleActionPurchase(order); setOpenActionsId(null); }, title: t('orders.createSupplyRequest'), icon: <ShoppingCart size={16} />, className: 'text-blue-600' });
    actions.push({ key: 'edit', onClick: () => { handleEditOrder(order); setOpenActionsId(null); }, title: activeLocks[order.id] ? t('orders.editingBy', { user: activeLocks[order.id].userName }) : '', icon: activeLocks[order.id] ? <Activity size={16} /> : (permission === 'full' ? <Edit3 size={16} /> : <Eye size={16} />), className: activeLocks[order.id] ? 'text-gray-400' : 'text-blue-600' });
    if (permission === 'full') actions.push({ key: 'delete', onClick: () => { handleDeleteOrder(order.id); setOpenActionsId(null); }, title: activeLocks[order.id] ? (isAr ? 'قيد التحرير' : 'Being edited') : (order.quotationId && order.quotationId !== '0' ? (isAr ? 'لا يمكن حذف أمر تشغيل مرتبط بعرض سعر' : 'Cannot delete - linked to quotation') : (isAr ? 'حذف أمر التشغيل' : 'Delete work order')), icon: <Trash2 size={16} />, className: activeLocks[order.id] || (order.quotationId && order.quotationId !== '0') ? 'text-gray-300 pointer-events-none' : 'text-red-500' });

    const rect = anchorRect || buttonRef.current?.getBoundingClientRect?.() || (document.querySelector(`button[data-actions-menu-id=\"${order.id}\"]`) as HTMLElement)?.getBoundingClientRect?.() || null;

    const menu = openActionsId === order.id && rect ? createPortal(
      <div
        ref={menuRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          left: isAr ? (rect.left + rect.width + 8) : (rect.left - 8),
          top: rect.top,
          transform: isAr ? 'translate(0, -100%)' : 'translate(-100%, -100%)',
          zIndex: 20000,
          pointerEvents: 'auto'
        }}
      >
        <div dir={isAr ? 'rtl' : 'ltr'} className="order-actions-menu flex items-center gap-1.5 p-2 rounded-xl">
          {actions.map((act) => {
            const disabled = act.className?.includes('pointer-events-none');
            const colorMap: Record<string, string> = {
              preview: '#15803d',
              'delivery-note': '#a16207',
              'delivery-records': '#c2410c',
              email: '#2563eb',
              notify: '#7c3aed',
              report: '#6d28d9',
              delay: '#b45309',
              deliver: '#0f766e',
              purchase: '#0369a1',
              edit: '#0e7490',
              delete: '#dc2626'
            };
            const bg = disabled ? '#9ca3af' : (colorMap[act.key] || '#702638');

            return (
              <button
                key={`${order.id}-action-${act.key}`}
                onClick={(e) => { e.stopPropagation(); if (disabled) return; act.onClick(); }}
                title={act.title}
                aria-label={act.title}
                aria-disabled={disabled}
                className="order-actions-menu-button relative flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ background: bg, color: '#fff', border: '1px solid rgba(48, 10, 21, 0.2)', cursor: disabled ? 'default' : 'pointer' }}
              >
                {React.isValidElement(act.icon) ? React.cloneElement((act.icon as React.ReactElement<any>), { ...(act.icon.props as any), color: 'currentColor', size: 23 } as any) : act.icon}
                {act.key === 'delivery-records' && (order.deliveryNotes?.length || 0) > 0 && (
                  <span className="order-actions-notification-badge">
                    {order.deliveryNotes!.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>,
      document.body
    ) : null;

    return (
      <div className="inline-block">
        <button
          ref={buttonRef}
          data-actions-menu-id={order.id}
          onClick={toggle}
          className="p-1 neu-button rounded text-gray-700"
          title={t('orders.actions')}
          type="button"
          aria-haspopup="menu"
          aria-expanded={openActionsId === order.id}
        >
          <Eye size={14} />
        </button>
        {menu}
      </div>
    );
  };

  const renderShortcutActionIcon = (order: OperationOrder) => {
    if (statusFilter === 'completed' && permission === 'full') {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleDeliverOrder(order);
          }}
          title={t('orders.deliver')}
          className="p-1 neu-button rounded text-blue-600 hover:bg-blue-50 active:scale-95"
          aria-label={t('orders.deliver')}
        >
          <Truck size={14} />
        </button>
      );
    }

    if (statusFilter === 'active' && purchasesPermission === 'full') {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleActionPurchase(order);
          }}
          title={t('orders.createSupplyRequest')}
          className="p-1 neu-button rounded text-blue-600 hover:bg-blue-50 active:scale-95"
          aria-label={t('orders.createSupplyRequest')}
        >
          <ShoppingCart size={14} />
        </button>
      );
    }

    return null;
  };

  const HistoryMenu: React.FC<{ order: OperationOrder }> = ({ order }) => {
    const buttonRef = React.useRef<HTMLButtonElement | null>(null);
    const menuRef = React.useRef<HTMLDivElement | null>(null);
    const [anchorRect, setAnchorRect] = React.useState<DOMRect | null>(null);
    const [menuPosition, setMenuPosition] = React.useState<{ left: number; top: number } | null>(null);

    useClickOutside(menuRef as any, () => {
      if (openHistoryId === order.id) setOpenHistoryId(null);
    });

    const rect = anchorRect || buttonRef.current?.getBoundingClientRect?.() || (document.querySelector(`button[data-history-id="${order.id}"]`) as HTMLElement)?.getBoundingClientRect?.() || null;

    React.useLayoutEffect(() => {
      if (openHistoryId !== order.id || !rect || !menuRef.current) return;

      const menuRect = menuRef.current.getBoundingClientRect();
      const margin = 8;
      const belowTop = rect.bottom + margin;
      const aboveTop = rect.top - menuRect.height - margin;
      const top = belowTop + menuRect.height <= window.innerHeight - margin
        ? belowTop
        : aboveTop >= margin
          ? aboveTop
          : Math.max(margin, window.innerHeight - menuRect.height - margin);
      const preferredLeft = isAr
        ? rect.right + margin
        : rect.left - menuRect.width - margin;
      const left = Math.max(margin, Math.min(preferredLeft, window.innerWidth - menuRect.width - margin));

      setMenuPosition(current => current?.left === left && current.top === top ? current : { left, top });
    }, [isAr, openHistoryId, order.id, rect?.top, rect?.bottom, rect?.left, rect?.right, rect?.width, rect?.height]);

    const toggle = (e: React.MouseEvent) => {
      e.stopPropagation();
      const target = e.currentTarget as HTMLElement;
      const r = target?.getBoundingClientRect?.() || buttonRef.current?.getBoundingClientRect?.() || null;
      setAnchorRect(r as DOMRect | null);
      setMenuPosition(null);
      setOpenHistoryId(prev => prev === order.id ? null : order.id);
    };

    const historyItems = (order.statusHistory || []).filter(h => h.status !== 'delivered');

    const menu = openHistoryId === order.id && rect ? createPortal(
      <div
        ref={menuRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          left: menuPosition?.left ?? 8,
          top: menuPosition?.top ?? 8,
          visibility: menuPosition ? 'visible' : 'hidden',
          zIndex: 20000,
          pointerEvents: 'auto'
        }}
      >
        <div
          className="max-h-[min(420px,calc(100vh-16px))] min-w-[180px] max-w-[min(320px,calc(100vw-16px))] overflow-y-auto overflow-x-hidden rounded-lg border border-slate-200 bg-white p-2 text-sm text-slate-900 shadow-lg"
        >
          {historyItems.length === 0 ? (
            <div className="text-slate-500 px-2 py-1">{isAr ? 'لا توجد بيانات' : 'No history'}</div>
          ) : (
            historyItems.slice().reverse().map((h, i) => (
              <div key={`hist-${order.id}-${i}`} className="px-2 py-1 border-b last:border-b-0">
                <div className="font-medium">{getStatusLabel(h.status as any)}</div>
                <div className="text-xs text-slate-500">{h.ts ? new Date(h.ts).toLocaleString() : '-'}</div>
              </div>
            ))
          )}
        </div>
      </div>,
      document.body
    ) : null;

    return (
      <div className="inline-block">
        <button
          ref={buttonRef}
          data-history-id={order.id}
          onClick={toggle}
          title={isAr ? 'بيانات' : 'Details'}
          aria-expanded={openHistoryId === order.id}
          style={{
            width: 12,
            height: 12,
            padding: 0,
            minWidth: 12,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer'
          }}
        >
          <ChevronDown size={4} />
        </button>
        {menu}
      </div>
    );
  };

  

  const getSectionButtonStyle = (stat: any) => {
    const isDone = stat.done === stat.total;
    const isRunning = stat.currentStatus === 'running';
    const isPaused = stat.currentStatus === 'paused';
    const isWaiting = stat.currentStatus === 'waiting_purchases';

    if (isDone) return getStatusColorClass('completed');
    if (isRunning) return getStatusColorClass('running');
    if (isPaused) return getStatusColorClass('paused');
    if (isWaiting) return getStatusColorClass('waiting_purchases');

    return 'bg-gray-100 text-gray-600 border-gray-300';
  };

  const getRightMenuGlow = (hasAccess: boolean) => {
    return 'border-blue-500';
  };

  const getGridClass = () => {
    switch (orderViewMode) {
      case 'compact': return 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4';
      case 'list': return 'flex flex-col gap-3';
      case 'icon': return 'grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-3';
      default: return 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6';
    }
  };

  const deliveryNotePdfData = deliveryNotePdfRequest
    ? getDeliveryNoteDocumentData(
      deliveryNotePdfRequest.order,
      deliveryNotePdfRequest.note,
      deliveryNotePdfRequest.noteNumber
    )
    : null;

  return (
    <div ref={containerRef} className="flex flex-col h-full min-h-0 overflow-hidden">
      {orderViewMode === 'table' ? (
        <div ref={scrollContainerRef} className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain bg-blue-50/30 border-b border-blue-200/50 shadow-sm custom-scrollbar">
          <table
            className="order-list-table table-sticky table-auto w-full text-right border-separate border-spacing-0 border border-blue-200"
            data-app-table-has-serial={isColumnVisible('rowNumber') ? 'true' : undefined}
            data-app-table-filtered-total={totalCount}
            data-app-table-row-start={paginatedOrders
              ? ((currentPage ?? 1) - 1) * (pageSize ?? internalPageSize)
              : (localCurrentPage - 1) * internalPageSize}
            data-app-table-selection-ignore-descendants="true"
            dir={isAr ? 'rtl' : 'ltr'}
          >
            <thead className="bg-[#702638] shadow-md">
              <tr className="h-3">
                {isColumnVisible('rowNumber') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-1 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap" aria-label={t('orders.totalOrders') || 'عدد الأوامر'}>
                  <div className="text-xs font-bold text-center">{deliveryRecordsOrderId || deliveryNoteOrderId ? 1 : totalCount}</div>
                </th>}
                {isColumnVisible('type') && <th aria-label={t('orders.type')} className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 p-0" style={{ width: 24, minWidth: 24, maxWidth: 24 }} />}
                {isColumnVisible('registration') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">
                  <div className="flex items-center justify-center gap-1">
                    <span>{t('orders.registered')}</span>
                    {renderDateSortControl('registration')}
                  </div>
                </th>}
                {isColumnVisible('delivery') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">
                  <div className="flex items-center justify-center gap-1">
                    <span>{isAr ? 'التسليم' : 'Delivery'}</span>
                    {renderDateSortControl('deadline')}
                  </div>
                </th>}
                {isColumnVisible('status') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">{t('orders.status')}</th>}
                {isColumnVisible('orderNumber') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">
                  <div className="flex flex-col items-center">
                    <span>{isAr ? 'أمر' : 'Order'}</span>
                    <span>{isAr ? 'التشغيل' : 'Number'}</span>
                  </div>
                </th>}
                {isColumnVisible('quotation') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">
                  <div className="flex flex-col items-center">
                    <span>{isAr ? 'عرض' : t('orders.quotation')}</span>
                    <span>{isAr ? 'السعر' : 'Price'}</span>
                  </div>
                </th>}
                {isColumnVisible('client') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">
                  <div className="flex flex-col items-center">
                    <span>{isAr ? 'العميل' : 'Customer'}</span>
                    <span>{isAr ? 'المندوب' : 'Representative'}</span>
                  </div>
                </th>}
                {isColumnVisible('quantity') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap" title={isAr ? 'الكمية المسجلة & الكمية المكتملة' : 'registered quantity & completed quantity'}>
                  <div className="flex items-center justify-center gap-1">
                    {t('orders.quantity') || (isAr ? 'الكمية' : 'Quantity')}
                    <span className="text-[10px] font-black text-white/80" aria-label={isAr ? 'تلميح' : 'hint'}>?</span>
                  </div>
                </th>}
                {isColumnVisible('items') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap text-center">
                  {isAr ? 'الأصناف' : 'Items'}
                </th>}
                {isColumnVisible('price') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">{isAr ? 'السعر' : 'Price'}</th>}
                {isColumnVisible('totalPrice') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">
                  <div className="flex flex-col items-center">
                    <span>{isAr ? 'إجمالي السعر' : 'Total price'}</span>
                    <span className="text-[12px] font-black tabular-nums">{filteredOrdersTotalPrice.toLocaleString('en-US')}</span>
                  </div>
                </th>}
                {isColumnVisible('progress') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">{isAr ? 'الإنجاز' : t('orders.progressLabel')}</th>}
                {isColumnVisible('cost') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">{isAr ? 'تكاليف' : t('orders.costPercentage')}</th>}
                {isColumnVisible('purchases') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">{t('orders.purchases')}</th>}
                {isColumnVisible('supplyItems') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap" style={{ width: 'auto', minWidth: '110px' }}>
                  <div className="flex items-center justify-center gap-1">
                    <span>{isAr ? 'اصناف التوريد' : 'Supply Items'}</span>
                    <button
                      type="button"
                      onClick={() => setSupplyItemsTextMode(current => !current)}
                      className="rounded p-0.5 text-white/80 transition hover:bg-white/20 hover:text-white"
                      title={isAr ? (supplyItemsTextMode ? 'عرض الأصناف كرموز' : 'عرض الأصناف كتابةً') : (supplyItemsTextMode ? 'Show items as icons' : 'Show items as text')}
                      aria-label={isAr ? 'تغيير طريقة عرض أصناف التوريد' : 'Toggle supply item display'}
                      aria-pressed={supplyItemsTextMode}
                    >
                      <List size={12} />
                    </button>
                  </div>
                </th>}
                {isColumnVisible('stages') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">{t('orders.stages')}</th>}
                {isColumnVisible('actions') && <th className="sticky top-0 z-50 bg-[#702638] border border-[#702638]/30 px-2 py-0.5 text-white font-black uppercase text-[10px] tracking-tight whitespace-nowrap">{t('orders.actions')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-black">
              {visibleOrders.filter(order => !sectionFilter || !orderFilter || order.id === orderFilter).map((order, idx) => {
                const purchaseInfo = getOrderPurchaseStatus(order.id);
                const stages = getOrderProductionStages(order);
                const actualProgress = calculateActualProgress(order);
                const quotationTotal = getQuotationTotalForOrder(order);
                const orderTotalPrice = getOrderTotalPrice(order);
                const effectiveCost = getEffectiveCostForOrder(order);
                const isSelected = selectedOrderId === order.id;
                const rowNumber = paginatedOrders
                  ? ((currentPage ?? 1) - 1) * (pageSize ?? internalPageSize) + idx + 1
                  : ((localCurrentPage - 1) * internalPageSize) + idx + 1;
                const isInlineSectionView = Boolean(sectionFilter && orderFilter && order.id === orderFilter);
                const linkedSupplyRequest = findLinkedSupplyRequest(order);
                const requestHistory = linkedSupplyRequest?.editHistory || [];
                const isHistoryOpen = inlineHistoryOrderId === order.id && requestHistory.length > 0;
                return (
                  <React.Fragment key={`table-order-group-${order.id}`}>
                   <tr
                     id={`order-row-${order.id}`}
                     data-order-row-id={order.id}
                     onClickCapture={(event) => {
                       const target = event.target;
                       if (
                         target instanceof Element
                         && target.closest('button, a, input, select, textarea, [role="button"], [data-app-table-selection-ignore="true"]')
                       ) return;
                       handleSelectOrder(order.id);
                     }}
                     className={`transition-colors h-10 border-b border-black last:border-b-0 cursor-pointer ${activeLocks[order.id] ? 'opacity-75' : ''} ${isSelected ? 'bg-blue-300/60 ring-2 ring-blue-400 flash-highlight' : (order.status === 'completed' || order.status === 'delivered' ? 'bg-emerald-100/60' : 'hover:bg-blue-200/60')}`}
                   >
                    <td hidden={!isColumnVisible('rowNumber')} className="border border-blue-200 border-b-black px-2 py-1 text-center font-bold" style={dataCellStyle}>{rowNumber}</td>
                    <td hidden={!isColumnVisible('type')} className="order-list-type-cell border border-blue-200 border-b-black text-center" style={{ ...dataCellStyle, width: 24, minWidth: 24, maxWidth: 24 }}>
                      <div className="flex flex-col gap-1 items-center">
                        <span className={`order-type-pill rounded-md border text-[9px] font-black uppercase ${order.orderType === 'sample' ? 'bg-orange-100 text-orange-700 border-orange-200' : 'bg-blue-100 text-blue-700 border-blue-200'}`}>
                          <span className="order-type-pill-label">
                            {order.orderType === 'sample' ? t('orders.sample') : (isAr ? 'طلبية' : t('orders.order'))}
                          </span>
                        </span>
                        {order.orderType !== 'sample' && !!order.quotationId && deliveredSampleQuotationIds.has(order.quotationId) && (
                          <span className="order-type-sample-delivered" title={isAr ? 'تم تسليم عينة' : 'Sample Delivered'} aria-label={isAr ? 'تم تسليم عينة' : 'Sample Delivered'}>
                            <CheckCircle size={10} />
                          </span>
                        )}
                      </div>
                    </td>
                   <td hidden={!isColumnVisible('registration')} className="border border-blue-200 border-b-black px-2 py-1 text-blue-900 text-[10px] font-black whitespace-nowrap" style={dataCellStyle}>
                     {(() => {
                       try {
                         const locale = 'en-US';
                         let dateStr = '-';
                         let timeStr = '';
                         if (order.registrationTimestamp) {
                           const date = new Date(order.registrationTimestamp);
                           if (!isNaN(date.getTime())) {
                             dateStr = date.toLocaleDateString(locale, { year: 'numeric', month: 'numeric', day: 'numeric' });
                             timeStr = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
                           }
                         } else if (order.registrationDate) {
                           const date = new Date(order.registrationDate);
                           if (!isNaN(date.getTime())) {
                             dateStr = date.toLocaleDateString(locale, { year: 'numeric', month: 'numeric', day: 'numeric' });
                             timeStr = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
                           } else {
                             dateStr = order.registrationDate;
                           }
                         }
                         return (
                           <div className="flex flex-col items-center">
                             <span className="font-black">{dateStr}</span>
                             <span className="text-[10px] text-gray-500">{timeStr}</span>
                           </div>
                         );
                       } catch {
                         return order.registrationDate || '-';
                       }
                     })()}
                   </td>
                   <td hidden={!isColumnVisible('delivery')} className="border border-blue-200 border-b-black px-2 py-1 text-blue-900 text-[10px] font-black whitespace-nowrap" style={dataCellStyle}>
                     <div className="flex flex-col items-center gap-0.5">
                       {(() => {
                         try {
                           if (order.deadline) {
                             const date = new Date(order.deadline);
                             if (!isNaN(date.getTime())) {
                               return <span className="font-black" style={dataCellStyle}>{date.toLocaleDateString('en-US', { year: 'numeric', month: 'numeric', day: 'numeric' })}</span>;
                             }
                           }
                         } catch {
                           // Show the original value if it cannot be parsed.
                         }
                         return <span style={dataCellStyle}>{order.deadline || '-'}</span>;
                       })()}
                       {(order.status !== 'completed' && order.status !== 'delivered') && (
                         <div className="w-full flex justify-center">
                           {(() => {
                             const daysLeft = calculateDaysLeft(order.deadline);
                             if (daysLeft < 0) {
                               const overdueDays = Math.abs(daysLeft);
                               return (
                                 <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[9px] font-black ${getStatusColorClass('overdue')}`}>
                                   {isAr ? 'متأخر' : 'Overdue'}
                                   <b className="tabular-nums">{overdueDays}</b>
                                   <span>{isAr ? (overdueDays === 1 ? 'يوم' : 'أيام') : (overdueDays === 1 ? 'day' : 'days')}</span>
                                 </span>
                               );
                             }
                             return <DaysLeftIndicator isAr={isAr} deadline={order.deadline} calculateDaysLeft={calculateDaysLeft} />;
                           })()}
                         </div>
                       )}
                     </div>
                   </td>
                   <td hidden={!isColumnVisible('status')} className="border border-blue-200 border-b-black px-2 py-1 text-center" style={dataCellStyle}>
                      <div className="relative flex flex-col items-center">
                        <div className="flex items-center justify-center gap-1">
                          <span
                            className={`inline-flex whitespace-nowrap border px-2 py-0.5 rounded-md text-[9px] leading-none font-black uppercase ${getStatusColor(getEffectiveOrderStatus(order))}`}
                            title={getStatusLabel(getEffectiveOrderStatus(order))}
                          >
                            {getStatusLabel(getEffectiveOrderStatus(order))}
                          </span>
                          {onStatusChange && (
                            <button
                              type="button"
                              onClick={event => {
                                event.stopPropagation();
                                setManualStatusMenuOrderId(current => current === order.id ? null : order.id);
                              }}
                              className="inline-flex h-3 w-3 items-center justify-center rounded text-slate-600 hover:bg-blue-100"
                              title={isAr ? 'تغيير الحالة يدوياً' : 'Change status manually'}
                              aria-label={isAr ? 'تغيير الحالة يدوياً' : 'Change status manually'}
                              aria-expanded={manualStatusMenuOrderId === order.id}
                            >
                              <ChevronDown size={10} />
                            </button>
                          )}
                        </div>
                        {manualStatusMenuOrderId === order.id && onStatusChange && (
                          <div
                            className="absolute top-full z-[100] mt-1 flex min-w-28 flex-col rounded-lg border border-blue-200 bg-white p-1 text-right shadow-xl"
                            onClick={event => event.stopPropagation()}
                          >
                            {(['pending', 'in_progress'] as const).map(status => (
                              <button
                                key={status}
                                type="button"
                                onClick={() => {
                                  setManualStatusMenuOrderId(null);
                                  if (status !== order.status) onStatusChange(order, status);
                                }}
                                className={`whitespace-nowrap rounded px-2 py-1 text-[10px] font-bold hover:bg-blue-50 ${
                                  status === getEffectiveOrderStatus(order) ? getStatusColorClass(status) : 'text-slate-700'
                                }`}
                              >
                                {getStatusLabel(status)}
                              </button>
                            ))}
                          </div>
                        )}
                        {Object.values(stages).some((s: any) => s.currentStatus === 'running') && (
                          <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase flex items-center gap-1 ${getStatusColorClass('running')}`}>
                            <Activity size={8} />
                            {t('orders.running')}
                          </span>
                        )}
                        {order.status === 'delivered' && (
                          <div className="flex items-center gap-1 text-[10px] text-slate-700 mt-1">
                            {editingDeliveryOrderId === order.id ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="date"
                                  className="bg-white text-[10px] border border-slate-300 rounded px-1 py-0.5 outline-none"
                                  value={deliveryDateValue}
                                  onChange={(e) => setDeliveryDateValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      handleSaveDeliveryDate(order);
                                    } else if (e.key === 'Escape') {
                                      handleCancelEditDeliveryDate();
                                    }
                                  }}
                                  autoFocus
                                />
                                <button type="button" onClick={(e) => { e.stopPropagation(); handleSaveDeliveryDate(order); }} className="text-blue-600 hover:text-blue-800">
                                  <Check size={12} />
                                </button>
                                <button type="button" onClick={(e) => { e.stopPropagation(); handleCancelEditDeliveryDate(); }} className="text-gray-400 hover:text-gray-700">
                                  <X size={12} />
                                </button>
                              </div>
                            ) : (
                              <>
                                <span>{formatDeliveryDate(order) || '-'}</span>
                                <button type="button" onClick={(e) => { e.stopPropagation(); handleStartEditDeliveryDate(order); }} className="text-blue-500 hover:text-blue-700" title={isAr ? 'تعديل تاريخ التسليم' : 'Edit delivery date'}>
                                  <Edit3 size={12} />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                        {/* History / بيانات button beneath status label */}
                        <div className="mt-1">
                          <HistoryMenu order={order} />
                        </div>
                      </div>
                    </td>
                    <td hidden={!isColumnVisible('orderNumber')} className="border border-blue-200 border-b-black px-2 py-1 font-mono text-[10px] text-blue-900 font-bold whitespace-nowrap" style={{ ...dataCellStyle, width: 'max-content' }}>{(() => {
                        try {
                          if (order.orderNumber != null && order.orderNumber !== '') {
                            const n = Number(order.orderNumber as any);
                            return isNaN(n) ? String(order.orderNumber) : n.toLocaleString('en-US');
                          }
                        } catch (e) {
                          // ignore
                        }
                        return '-';
                      })()}</td>
                    <td hidden={!isColumnVisible('quotation')} className="border border-blue-200 border-b-black px-2 py-1 font-mono text-[10px] text-blue-900 font-bold" style={dataCellStyle}>
                      <div className="flex flex-col items-center gap-0.5">
                        <span>{order.quotationId || '-'}</span>
                        {duplicateQuotationOrderIds.has(order.id) && (
                          <span className="font-sans text-[9px] font-black text-red-600">
                            {isAr ? 'مكرر' : 'Duplicate'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td hidden={!isColumnVisible('client')} className="border border-blue-200 border-b-black px-2 py-1 font-bold text-blue-900 text-[10px]" style={dataCellStyle}>
                      <div className="flex flex-col gap-0.5">
                        <span onClick={(event) => { event.stopPropagation(); onClientClick?.(order); }} className="cursor-pointer hover:text-blue-600 transition-colors" title={isAr ? 'فتح تفاصيل العميل' : 'Open customer details'}>
                          {order.clientName || '-'}
                        </span>
                        <span className="border-t border-slate-300 pt-0.5 mt-0.5 text-[11px] font-semibold text-red-600">
                          {order.representative || '-'}
                        </span>
                      </div>
                    </td>
                      <td hidden={!isColumnVisible('quantity')} dir="ltr" className="border border-blue-200 border-b-black px-2 py-1 text-blue-900 text-[10px]" style={{ ...dataCellStyle, textAlign: 'left', direction: 'ltr' }}>
                          <div className="flex w-full max-w-[120px] flex-col items-start gap-0.5 text-left">
                            {(order.items || []).map((it: any, idx: number) => {
                              const finishedQty = getFinishedQuantityAcrossSections(it, Number(it.quantity) || 0);
                              return (
                                <span key={`${order.id}-qty-${it.id ?? idx}`} dir="ltr" className="block w-full truncate text-left text-[10px]" style={{ ...dataCellStyle, textAlign: 'left', direction: 'ltr' }}>{(() => {
                                  try {
                                    const v = Number(it.quantity ?? 0);
                                    const formatted = isNaN(v) ? String(it.quantity ?? 0) : v.toLocaleString('en-US');
                                    return finishedQty > 0 ? (
                                      <span dir="ltr" className="inline-flex items-center gap-1">
                                        <span>{formatted}</span>
                                        <span className="text-slate-800 font-black">*</span>
                                        <span className="font-black text-emerald-600">{finishedQty}</span>
                                      </span>
                                    ) : formatted;
                                  } catch (e) {
                                    return it.quantity ?? 0;
                                  }
                                })()}</span>
                              );
                            })}
                          </div>
                        </td>

                      

                      <td hidden={!isColumnVisible('items')} className="border border-blue-200 border-b-black px-1 py-1 text-blue-900 text-[10px] w-px" style={dataCellStyle}>
                          <div className="flex flex-col gap-0.5 w-fit max-w-[200px]">
                            {(order.items || []).map((it: any, idx: number) => {
                              const itemKey = it.id != null ? `id:${it.id}` : `index:${idx}`;
                              const completion = getItemSectionCompletionState(it);
                              const checkboxClasses = completion.isFullyComplete
                                ? 'bg-emerald-500 border-emerald-600 text-white'
                                : completion.isPartiallyComplete
                                  ? 'bg-emerald-100 border-emerald-300 text-emerald-700'
                                  : 'bg-white border-gray-300';

                              return (
                                <div
                                  key={`${order.id}-item-${it.id ?? idx}`}
                                  className={`flex items-center gap-2 ${order.items.length > 1 && idx % 2 === 1 ? 'bg-slate-100/80' : ''}`}
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); toggleItemChecked(order.id, itemKey); }}
                                    className={`w-4 h-4 border rounded-sm flex items-center justify-center cursor-pointer transition-all ${checkboxClasses}`}
                                    aria-pressed={completion.isFullyComplete}
                                    aria-label={isAr ? `تغيير اكتمال الصنف ${it.itemName || it.name || ''}` : `Toggle completion for ${it.itemName || it.name || ''}`}
                                  >
                                    {completion.isFullyComplete ? <Check size={12} /> : completion.isPartiallyComplete ? <span className="text-[10px] font-black">•</span> : null}
                                  </button>
                                  {(() => {
                                    const itemName = String(it.itemName || it.name || '-');
                                    const product = productsByNormalizedName.get(itemName.trim().toLowerCase());
                                    const imageSources = Array.isArray(it.images) && it.images.length > 0
                                      ? it.images
                                      : (it.image || product?.image) ? [it.image || product?.image] : [];
                                    const itemSpecs = String(it.technicalSpecs || it.specs || '');
                                    return (
                                      <span className="min-w-0 max-w-full" onClick={e => e.stopPropagation()}>
                                        <span
                                          className="block max-w-[170px] cursor-help truncate text-[10px]"
                                          style={dataCellStyle}
                                          onMouseEnter={event => showItemImagePreview(event, itemName, itemSpecs, imageSources)}
                                          onMouseLeave={() => setItemImagePreview(null)}
                                          onClick={event => {
                                            event.stopPropagation();
                                            if (imageSources.length > 0) {
                                              const images = getOrderImageGallery(order);
                                              const index = images.findIndex(image => image.itemIndex === idx);
                                              setItemImageModal({ images, index: Math.max(0, index) });
                                            }
                                          }}
                                        >
                                          {itemName}
                                        </span>
                                      </span>
                                    );
                                  })()}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                    <td hidden={!isColumnVisible('price')} className="border border-blue-200 border-b-black px-2 py-1 text-center text-blue-900 text-[10px] tabular-nums" style={dataCellStyle}>
                      <div className="flex flex-col gap-0.5">
                        {(order.items || []).map((item, itemIndex) => {
                          const price = Number(item.unitPrice ?? (item as OperationOrderItem & { price?: number }).price ?? 0);
                          return (
                            <span key={`${order.id}-price-${item.id ?? itemIndex}`} className={price === 0 ? 'text-red-600' : undefined}>
                              {Number.isFinite(price) ? price.toLocaleString('en-US') : '-'}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td hidden={!isColumnVisible('totalPrice')} className={`border border-blue-200 border-b-black px-2 py-1 text-center text-[10px] font-bold tabular-nums ${orderTotalPrice === 1 ? 'text-red-600' : 'text-blue-900'}`} style={{ ...dataCellStyle, ...(orderTotalPrice === 1 ? { color: 'var(--zanoun-danger)' } : {}) }}>
                      {orderTotalPrice.toLocaleString('en-US')}
                    </td>
                    <td hidden={!isColumnVisible('progress')} className="border border-blue-200 border-b-black px-1 py-1 text-center" style={dataCellStyle}>
                      <ProgressStatusIcon 
                          isAr={isAr} 
                          progress={actualProgress} 
                          variant="liquid"
                        />
                    </td>
                    <td hidden={!isColumnVisible('cost')} className={`border border-blue-200 border-b-black px-1 py-1 text-center cursor-pointer transition-colors ${inlineCostDetailsOrderId === order.id ? 'bg-blue-50' : ''}`} onClick={(e) => { e.stopPropagation(); setInlinePurchaseOrderId(null); setInlineCostDetailsOrderId(current => current === order.id ? null : order.id); }} style={dataCellStyle} title={isAr ? 'عرض تفاصيل التكاليف أسفل الأمر' : 'Show cost details below this order'}>
                      <CostStatusIcons
                        isAr={isAr}
                        costValue={effectiveCost}
                        quotationTotal={quotationTotal}
                      />
                    </td>
                    <td hidden={!isColumnVisible('purchases')} className={`border border-blue-200 border-b-black px-1 py-1 text-center cursor-pointer transition-colors ${inlinePurchaseOrderId === order.id ? 'bg-blue-50' : ''}`} onClick={(e) => { e.stopPropagation(); setInlineCostDetailsOrderId(null); setInlinePurchaseOrderId(current => current === order.id ? null : order.id); }} style={dataCellStyle} title={isAr ? 'عرض تفاصيل طلب الصرف أسفل الأمر' : 'Show supply request below this order'}>
                      <PurchaseStatusIcons 
                          isAr={isAr} 
                          purchaseInfo={purchaseInfo as any} 
                          products={products} 
                          size={10} 
                          quotationTotal={quotationTotal}
                        />
                    </td>
                    <td hidden={!isColumnVisible('supplyItems')} className="border border-blue-200 border-b-black px-1 py-1 text-center" style={dataCellStyle}>
                      {purchaseInfo.items.length > 0 ? (
                        <OrderItemsStatus
                          isAr={isAr}
                          items={purchaseInfo.items}
                          displayMode={supplyItemsTextMode ? 'text' : 'icons'}
                        />
                      ) : (
                        <span className="text-[9px] font-semibold text-slate-400">
                          {isAr ? 'لا توجد أصناف توريد' : 'No supply items'}
                        </span>
                      )}
                    </td>
                    <td hidden={!isColumnVisible('stages')} className="border border-blue-200 border-b-black px-1 py-1" style={dataCellStyle}>
                      <div className="grid grid-cols-3 gap-1 justify-items-center">
                        {Object.entries(stages).map(([sect, stat]: [string, any], idx) => {
                          const isDone = stat.done === stat.total;
                          const isRunning = stat.currentStatus === 'running';
                          const isPaused = stat.currentStatus === 'paused';
                          const isWaiting = stat.currentStatus === 'waiting_purchases';
                          const isOpen = sectionFilter === sect && orderFilter === order.id;
                          const statusClasses = getSectionButtonStyle(stat);
                          const labelTextClass = (isDone || isRunning || isPaused || isWaiting) ? 'text-white' : 'text-gray-700';
                          
                          return (
                            <button 
                              key={`${order.id}-${sect}`} 
                              onClick={(e) => { e.stopPropagation(); setSectionFilter(sect); setOrderFilter(order.id); setReturnToTabOnClose(null); }} 
                              className={`w-full max-w-[84px] h-6 flex items-center justify-center rounded-lg border text-[10px] font-black uppercase transition-all hover:opacity-90 active:scale-95 ${statusClasses} ${isOpen ? 'border-red-600 ring-2 ring-red-500 ring-offset-1 ring-offset-white' : ''}`} 
                              aria-pressed={isOpen}
                              title={`${getSectionDisplayName(sect)}: ${stat.done}/${stat.total}`}
                            >
                              <span className={`truncate px-1 leading-none block text-[10px] ${labelTextClass}`} style={{ ...dataCellStyle, fontSize: settings.registeredDataFontSize ?? settings.dataFontSize ?? 12, maxWidth: '72px' }}>{String(getSectionDisplayName(sect)).slice(0, 11)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td hidden={!isColumnVisible('actions')} className="border border-blue-200 border-b-black px-1 py-1" style={dataCellStyle}>
                      <div className="flex gap-1 justify-center items-center">
                        {renderShortcutActionIcon(order)}
                        <ActionsMenu order={order} />
                      </div>
                    </td>
                   </tr>
                   {deliveryNoteOrderId === order.id && (
                     <tr data-app-table-selection-ignore="true" className="bg-amber-50/40">
                       <td colSpan={visibleColumnCount} onClick={(event) => event.stopPropagation()} className="border-x border-b border-amber-200 p-0">
                         <div className="m-2 overflow-hidden rounded-xl border border-amber-200 bg-white shadow-sm" dir={isAr ? 'rtl' : 'ltr'}>
                           <div className="flex items-center justify-between gap-3 border-b border-amber-100 bg-amber-50 px-3 py-2">
                             <div>
                               <h3 className="text-[11px] font-black text-amber-800">{isAr ? 'سند تسليم جديد' : 'New Delivery Note'}</h3>
                               <p className="text-[9px] font-bold text-slate-500">
                                 {isAr ? 'أمر التشغيل' : 'Work order'}: {order.orderNumber || order.id}
                                 {' · '}
                                 {isAr ? 'العميل' : 'Client'}: {order.clientName || '-'}
                                 {' · '}
                                 {isAr ? 'التاريخ' : 'Date'}: {new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}
                               </p>
                             </div>
                             <button
                               type="button"
                               onClick={() => setDeliveryNoteOrderId(null)}
                               className="rounded-lg px-2 py-1 text-[9px] font-bold text-slate-500 hover:bg-white hover:text-red-600"
                             >
                               {isAr ? 'إغلاق' : 'Close'}
                             </button>
                           </div>
                           <div className="overflow-x-auto">
                             <table className="w-full border-collapse text-[10px]">
                               <thead className="bg-amber-100/70 text-amber-900">
                                 <tr>
                                   <th className="border border-amber-100 px-2 py-1.5 text-center">{isAr ? 'م' : '#'}</th>
                                   <th className="border border-amber-100 px-2 py-1.5 text-right">{isAr ? 'الصنف' : 'Item'}</th>
                                   <th className="border border-amber-100 px-2 py-1.5 text-center">{isAr ? 'الكمية الإجمالية' : 'Total Qty'}</th>
                                   <th className="border border-amber-100 px-2 py-1.5 text-center">{isAr ? 'تم تسليمه سابقا' : 'Previously Delivered'}</th>
                                   <th className="border border-amber-100 px-2 py-1.5 text-center">{isAr ? 'المتبقي' : 'Remaining'}</th>
                                   <th className="border border-amber-100 px-2 py-1.5 text-center">{isAr ? 'الكمية المسلمة الآن' : 'Delivering Now'}</th>
                                 </tr>
                               </thead>
                               <tbody>
                                 {(order.items || []).map((item, itemIndex) => {
                                   const itemId = item.id || `delivery-item-${itemIndex}`;
                                   const totalQuantity = Number(item.quantity) || 0;
                                   const previouslyDelivered = Number(item.deliveredQuantity) || 0;
                                   const remaining = Math.max(0, totalQuantity - previouslyDelivered);
                                   const delivering = Number(deliveryQuantities[itemId]) || 0;
                                   return (
                                     <tr key={`${order.id}-${itemId}`} className="border-b border-slate-100 odd:bg-white even:bg-amber-50/30">
                                       <td className="border border-slate-100 px-2 py-1.5 text-center font-bold">{itemIndex + 1}</td>
                                       <td className="border border-slate-100 px-2 py-1.5 font-bold text-slate-700">
                                         {item.itemName || '-'}
                                         {item.technicalSpecs && <span className="block text-[9px] font-normal text-slate-500">{item.technicalSpecs}</span>}
                                       </td>
                                       <td className="border border-slate-100 px-2 py-1.5 text-center">{totalQuantity}</td>
                                       <td className="border border-slate-100 px-2 py-1.5 text-center font-bold text-blue-700">{previouslyDelivered}</td>
                                       <td className="border border-slate-100 px-2 py-1.5 text-center font-bold text-orange-700">{remaining - delivering}</td>
                                       <td className="border border-slate-100 px-2 py-1.5 text-center">
                                         <input
                                           type="number"
                                           min={0}
                                           max={remaining}
                                           value={delivering}
                                           onChange={(event) => {
                                             const quantity = Math.min(remaining, Math.max(0, Number.parseInt(event.target.value, 10) || 0));
                                             setDeliveryQuantities(current => ({ ...current, [itemId]: quantity }));
                                           }}
                                           className="w-20 rounded-md border border-amber-200 px-2 py-1 text-center font-bold outline-none focus:border-amber-500"
                                           aria-label={`${isAr ? 'الكمية المسلمة الآن' : 'Delivering now'}: ${item.itemName}`}
                                         />
                                       </td>
                                     </tr>
                                   );
                                 })}
                               </tbody>
                             </table>
                           </div>
                           <div className="grid gap-2 border-t border-slate-100 bg-slate-50/60 p-3 md:grid-cols-[1fr_2fr_auto] md:items-end">
                             <label className="flex flex-col gap-1 text-[9px] font-black text-slate-600">
                               {isAr ? 'اسم المسلم' : 'Delivered By'}
                               <input
                                 type="text"
                                 value={deliveryByName}
                                 onChange={(event) => setDeliveryByName(event.target.value)}
                                 className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-medium outline-none focus:border-amber-400"
                                 placeholder={isAr ? 'أدخل اسم المسلم' : 'Enter name'}
                               />
                             </label>
                             <label className="flex flex-col gap-1 text-[9px] font-black text-slate-600">
                               {isAr ? 'ملاحظات السند' : 'Note Details'}
                               <input
                                 type="text"
                                 value={deliveryNoteText}
                                 onChange={(event) => setDeliveryNoteText(event.target.value)}
                                 className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-medium outline-none focus:border-amber-400"
                                 placeholder={isAr ? 'ملاحظات اختيارية' : 'Optional notes'}
                               />
                             </label>
                             <div className="flex justify-end gap-2">
                               <button
                                 type="button"
                                 onClick={() => setDeliveryNoteOrderId(null)}
                                 className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[9px] font-bold text-slate-600 hover:bg-slate-100"
                               >
                                 {isAr ? 'إلغاء' : 'Cancel'}
                               </button>
                               <button
                                 type="button"
                                 disabled={deliveryNoteBusy}
                                 onClick={async () => {
                                   if (!deliveryByName.trim()) {
                                     toast.error(isAr ? 'يرجى إدخال اسم المسلم' : 'Please enter delivered by name');
                                     return;
                                   }
                                   if (!onSaveDeliveryNote) {
                                     toast.error(isAr ? 'تعذر حفظ سند التسليم' : 'Unable to save delivery note');
                                     return;
                                   }
                                   const deliveryItems = (order.items || []).flatMap((item, itemIndex) => {
                                     const itemId = item.id || `delivery-item-${itemIndex}`;
                                     const quantity = Number(deliveryQuantities[itemId]) || 0;
                                     return quantity > 0 ? [{ itemId, itemName: item.itemName || '-', quantity }] : [];
                                   });
                                   if (deliveryItems.length === 0) {
                                     toast.error(isAr ? 'يرجى تحديد كمية للتسليم' : 'Please specify a delivery quantity');
                                     return;
                                   }
                                   const updatedItems = (order.items || []).map((item, itemIndex) => {
                                     const itemId = item.id || `delivery-item-${itemIndex}`;
                                     return { ...item, deliveredQuantity: (Number(item.deliveredQuantity) || 0) + (Number(deliveryQuantities[itemId]) || 0) };
                                   });
                                   const allDelivered = updatedItems.every(item => (Number(item.deliveredQuantity) || 0) >= (Number(item.quantity) || 0));
                                   const note: DeliveryNote = {
                                     id: generateId(),
                                     date: new Date().toISOString(),
                                     recipientName: deliveryByName.trim(),
                                     items: deliveryItems,
                                     ...(deliveryNoteText.trim() ? { notes: deliveryNoteText.trim() } : {})
                                   };
                                   setDeliveryNoteBusy(true);
                                   try {
                                     const saved = await onSaveDeliveryNote({
                                       ...order,
                                       items: updatedItems,
                                       status: allDelivered ? 'delivered' : order.status,
                                       deliveryDate: allDelivered ? new Date().toISOString().split('T')[0] : order.deliveryDate
                                     }, note);
                                     if (!saved) return;
                                     setDeliveryNoteOrderId(null);
                                     setDeliveryByName('');
                                     setDeliveryNoteText('');
                                     setDeliveryQuantities({});
                                   } finally {
                                     setDeliveryNoteBusy(false);
                                   }
                                 }}
                                 className="rounded-lg bg-amber-600 px-3 py-1.5 text-[9px] font-black text-white hover:bg-amber-700 disabled:opacity-50"
                               >
                                 {deliveryNoteBusy ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : (isAr ? 'حفظ سند التسليم' : 'Save Delivery Note')}
                               </button>
                             </div>
                           </div>
                         </div>
                       </td>
                     </tr>
                   )}
                   {deliveryRecordsOrderId === order.id && (
                     <tr data-app-table-selection-ignore="true" className="bg-orange-50/40">
                       <td colSpan={visibleColumnCount} onClick={(event) => event.stopPropagation()} className="border-x border-b border-orange-200 p-0">
                         <div className="m-2 overflow-hidden rounded-xl border border-orange-200 bg-white shadow-sm" dir={isAr ? 'rtl' : 'ltr'}>
                           <div className="flex items-center justify-between gap-3 border-b border-orange-100 bg-orange-50 px-3 py-2">
                             <div>
                               <h3 className="text-[11px] font-black text-orange-800">{isAr ? 'سجلات التسليم' : 'Delivery Records'}</h3>
                               <p className="text-[9px] font-bold text-slate-500">
                                 {isAr ? 'أمر التشغيل' : 'Work order'}: {order.orderNumber || order.id}
                                 {' · '}
                                 {isAr ? 'إجمالي السندات' : 'Notes'}: {(order.deliveryNotes || []).length}
                               </p>
                             </div>
                             <button
                               type="button"
                               onClick={() => setDeliveryRecordsOrderId(null)}
                               className="rounded-lg px-2 py-1 text-[9px] font-bold text-slate-500 hover:bg-white hover:text-red-600"
                             >
                               {isAr ? 'إغلاق' : 'Close'}
                             </button>
                           </div>
                           {(order.deliveryNotes || []).length > 0 ? (
                             <div className="overflow-x-auto">
                               <table className="w-full border-collapse text-[10px]">
                                 <thead className="bg-orange-100/70 text-orange-900">
                                   <tr>
                                     <th className="border border-orange-100 px-2 py-1.5 text-center">{isAr ? 'رقم السند' : 'Note #'}</th>
                                     <th className="border border-orange-100 px-2 py-1.5 text-center">{isAr ? 'التاريخ' : 'Date'}</th>
                                     <th className="border border-orange-100 px-2 py-1.5 text-right">{isAr ? 'اسم المستلم' : 'Recipient'}</th>
                                     <th className="border border-orange-100 px-2 py-1.5 text-right">{isAr ? 'الصنف' : 'Item'}</th>
                                     <th className="border border-orange-100 px-2 py-1.5 text-center">{isAr ? 'الكمية' : 'Quantity'}</th>
                                     <th className="border border-orange-100 px-2 py-1.5 text-right">{isAr ? 'ملاحظات السند' : 'Note Details'}</th>
                                     <th className="border border-orange-100 px-2 py-1.5 text-center">{isAr ? 'إجراءات' : 'Actions'}</th>
                                   </tr>
                                 </thead>
                                 <tbody>
                                   {(order.deliveryNotes || []).map((note, noteIndex) => {
                                     const noteDate = note.date
                                       ? new Date(note.date).toLocaleString(isAr ? 'ar-EG' : 'en-US')
                                       : '-';
                                     const items = note.items?.length ? note.items : [{ itemId: '', itemName: '-', quantity: 0 }];
                                     return (
                                       <React.Fragment key={note.id}>
                                         {items.map((item, itemIndex) => (
                                           <tr key={`${note.id}-${item.itemId || itemIndex}`} className="border-b border-slate-100 odd:bg-white even:bg-orange-50/30">
                                             <td className="border border-slate-100 px-2 py-1.5 text-center font-bold">{noteIndex + 1}</td>
                                             <td className="border border-slate-100 px-2 py-1.5 text-center">{noteDate}</td>
                                             <td className="border border-slate-100 px-2 py-1.5 font-bold">{note.recipientName || '-'}</td>
                                             <td className="border border-slate-100 px-2 py-1.5">{item.itemName || '-'}</td>
                                             <td className="border border-slate-100 px-2 py-1.5 text-center font-black text-emerald-700">{item.quantity}</td>
                                             <td className="border border-slate-100 px-2 py-1.5 whitespace-pre-wrap">{note.notes || '-'}</td>
                                             {itemIndex === 0 && (
                                               <td rowSpan={items.length} className="border border-slate-100 px-2 py-1.5">
                                                 <div className="flex items-center justify-center gap-1">
                                                   <button
                                                     type="button"
                                                     aria-label={isAr ? 'طباعة سند التسليم' : 'Print delivery note'}
                                                     title={isAr ? 'طباعة سند التسليم' : 'Print delivery note'}
                                                     onClick={event => {
                                                       event.stopPropagation();
                                                       handlePrintDeliveryNote(order, note, noteIndex + 1);
                                                     }}
                                                     className="rounded-md p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                                                   >
                                                     <Printer size={14} />
                                                   </button>
                                                   <button
                                                     type="button"
                                                     aria-label={isAr ? 'تصدير سند التسليم PDF' : 'Export delivery note PDF'}
                                                     title={isAr ? 'تصدير سند التسليم PDF' : 'Export delivery note PDF'}
                                                     disabled={Boolean(deliveryNotePdfRequest)}
                                                     onClick={event => {
                                                       event.stopPropagation();
                                                       handleExportDeliveryNote(order, note, noteIndex + 1);
                                                     }}
                                                     className="rounded-md p-1.5 text-slate-600 hover:bg-orange-50 hover:text-orange-700 disabled:cursor-not-allowed disabled:opacity-40"
                                                   >
                                                     <FileDown size={14} />
                                                   </button>
                                                 </div>
                                               </td>
                                             )}
                                           </tr>
                                         ))}
                                       </React.Fragment>
                                     );
                                   })}
                                 </tbody>
                               </table>
                             </div>
                           ) : (
                             <p className="p-4 text-center text-[10px] font-bold text-slate-500">
                               {isAr ? 'لا توجد سجلات تسليم لهذا الأمر' : 'No delivery records for this work order'}
                             </p>
                           )}
                           {deliveryNotePdfRequest?.order.id === order.id && deliveryNotePdfData && (
                             <div
                               id={`inline-delivery-note-pdf-${deliveryNotePdfRequest.id}`}
                               aria-hidden="true"
                               style={{ position: 'fixed', left: '-10000px', top: 0, zIndex: -1, width: '210mm' }}
                             >
                               <DeliveryNoteDocument
                                 order={deliveryNotePdfData.order}
                                 settings={settings}
                                 isAr={isAr}
                                 quantities={deliveryNotePdfData.quantities}
                                 deliveredBy={deliveryNotePdfRequest.note.recipientName || ''}
                                 noteDate={deliveryNotePdfRequest.note.date}
                                 noteNumber={deliveryNotePdfRequest.noteNumber}
                                 notes={deliveryNotePdfRequest.note.notes}
                               />
                             </div>
                           )}
                         </div>
                       </td>
                     </tr>
                   )}
                     {createSupplyRequestOrder?.id === order.id && onCloseSupplyRequest && onSendSupplyRequest && (
                       <tr onClickCapture={() => handleSelectOrder(order.id)} className="bg-slate-50/80">
                         <td colSpan={visibleColumnCount} onClick={(event) => event.stopPropagation()} className="p-0 border-x border-b border-blue-200">
                           <CreateSupplyRequestModal
                             isAr={isAr}
                             isOpen
                             onClose={onCloseSupplyRequest}
                             order={createSupplyRequestOrder}
                             onSend={onSendSupplyRequest}
                             settings={settings}
                             materialPrices={materialPrices}
                             embedded
                           />
                         </td>
                       </tr>
                     )}
                   {inlinePurchaseOrderId === order.id && (
                       <tr onClickCapture={() => handleSelectOrder(order.id)} className="bg-slate-50/80">
                       <td colSpan={visibleColumnCount} className="p-0 border-x border-b border-blue-200">
                         <div className="m-2 overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm" dir={isAr ? 'rtl' : 'ltr'}>
                           <div className="flex items-center justify-between gap-3 border-b border-blue-100 bg-blue-50 px-4 py-2">
                             <div className="flex items-center gap-2 text-blue-700">
                               <ShoppingCart size={14} />
                               <span className="text-[10px] font-black">{isAr ? 'تفاصيل طلب صرف الخامات' : 'Supply Request Details'}</span>
                               <span className="rounded-lg bg-white px-2 py-0.5 text-[9px] font-black text-blue-600">#{order.purchaseRequestNumber || '-'}</span>
                               {linkedSupplyRequest && (
                                 <button
                                   type="button"
                                   onClick={event => {
                                     event.stopPropagation();
                                     setPreviewData({
                                       title: isAr
                                         ? `طلب توريد خامات #${linkedSupplyRequest.id}`
                                         : `Materials Supply Request #${linkedSupplyRequest.id}`,
                                       type: 'request',
                                       data: linkedSupplyRequest,
                                       previousTab: activeTab
                                     });
                                   }}
                                   className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-blue-200 bg-white text-blue-600 transition hover:bg-blue-100"
                                   aria-label={isAr ? 'معاينة طلب صرف الخامات كملف' : 'Preview supply request as a file'}
                                   title={isAr ? 'معاينة طلب صرف الخامات كملف' : 'Preview supply request as a file'}
                                 >
                                   <Eye size={13} />
                                 </button>
                               )}
                               {requestHistory.length > 0 && (
                                 <button
                                   type="button"
                                   onClick={() => {
                                     if (isHistoryOpen) {
                                       setInlineHistoryOrderId(null);
                                       setInlineHistoryIndex(null);
                                     } else {
                                       setInlineHistoryOrderId(order.id);
                                       setInlineHistoryIndex(requestHistory.length - 1);
                                     }
                                   }}
                                   className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-100 px-2 py-1 text-[9px] font-black text-amber-800 hover:bg-amber-200"
                                   title={isAr ? 'عرض تفاصيل الطلب قبل التعديل' : 'View request details before editing'}
                                 >
                                   <HistoryIcon size={11} />
                                   {isAr ? 'تم التعديل' : 'Edited'}
                                   <span>{new Date(requestHistory[requestHistory.length - 1].editedAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}</span>
                                 </button>
                               )}
                             </div>
                             <button type="button" onClick={() => {
                               setInlinePurchaseOrderId(null);
                               setInlineHistoryOrderId(null);
                               setInlineHistoryIndex(null);
                             }} className="rounded-lg p-1 text-gray-400 hover:bg-white hover:text-red-500" title={isAr ? 'إغلاق' : 'Close'}>
                               <X size={14} />
                             </button>
                           </div>
                           {isHistoryOpen && inlineHistoryIndex !== null && requestHistory[inlineHistoryIndex] && (
                             <div className="border-b border-amber-200 bg-amber-50 p-3">
                               <div className="mb-2 flex flex-wrap items-center gap-2">
                                 <strong className="text-[10px] font-black text-amber-900">
                                   {isAr ? 'تفاصيل الطلب قبل التعديل' : 'Request details before editing'}
                                 </strong>
                                 {requestHistory.map((entry, historyIndex) => (
                                   <button
                                     key={`${entry.editedAt}-${historyIndex}`}
                                     type="button"
                                     onClick={() => setInlineHistoryIndex(historyIndex)}
                                     className={`rounded-md px-2 py-1 text-[9px] font-bold ${
                                       historyIndex === inlineHistoryIndex ? 'bg-amber-700 text-white' : 'bg-white text-amber-800'
                                     }`}
                                   >
                                     {new Date(entry.editedAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}
                                   </button>
                                 ))}
                               </div>
                               <div className="mb-2 text-[9px] font-bold text-gray-600">
                                 {isAr ? 'القسم:' : 'Department:'} {requestHistory[inlineHistoryIndex].previous.department}
                                 {' · '}
                                 {isAr ? 'تاريخ الطلب:' : 'Request date:'} {requestHistory[inlineHistoryIndex].previous.date}
                               </div>
                               <div className="overflow-x-auto rounded-lg bg-white">
                                 <table className="w-full table-fixed border-collapse text-xs">
                                   <thead className="bg-amber-100 text-amber-900">
                                     <tr>
                                       <th className="p-1.5 text-right">{isAr ? 'الصنف قبل التعديل' : 'Previous item'}</th>
                                       <th className="p-1.5 text-center">{isAr ? 'الكمية' : 'Qty'}</th>
                                       <th className="p-1.5 text-center">{isAr ? 'الوحدة' : 'Unit'}</th>
                                       <th className="p-1.5 text-right">{isAr ? 'المواصفات' : 'Specifications'}</th>
                                     </tr>
                                   </thead>
                                   <tbody>
                                     {requestHistory[inlineHistoryIndex].previous.items.map((item, historyItemIndex) => (
                                       <tr key={`${item.id}-${historyItemIndex}`} className="border-t border-gray-100">
                                         <td className="p-1.5 font-bold">{item.itemName}</td>
                                         <td className="p-1.5 text-center">{item.quantity}</td>
                                         <td className="p-1.5 text-center">{item.unit || '-'}</td>
                                         <td className="p-1.5 whitespace-pre-wrap">{item.specs || '-'}</td>
                                       </tr>
                                     ))}
                                   </tbody>
                                 </table>
                               </div>
                               {requestHistory[inlineHistoryIndex].previous.notes && (
                                 <p className="mt-2 text-[9px] text-gray-600">
                                   {isAr ? 'ملاحظات:' : 'Notes:'} {requestHistory[inlineHistoryIndex].previous.notes}
                                 </p>
                               )}
                             </div>
                           )}
                           <table data-app-table-has-serial="true" className="w-full table-fixed border-collapse text-[9px]">
                             <colgroup>
                               <col className="w-[4%]" />
                               <col className="w-[14%]" />
                               <col className="w-[6%]" />
                               <col className="w-[6%]" />
                               <col className="w-[22%]" />
                               <col className="w-[9%]" />
                               <col className="w-[7%]" />
                               <col className="w-[7%]" />
                               <col className="w-[9%]" />
                               <col className="w-[7%]" />
                               <col className="w-[9%]" />
                             </colgroup>
                             <thead className="bg-blue-600 text-white">
                               <tr>
                                 <th className="border border-blue-500 px-1 py-2 text-center whitespace-nowrap text-[9px]" aria-label={isAr ? 'رقم الصنف' : 'Item number'}>{isAr ? 'م' : 'No.'}</th>
                                 <th className="border border-blue-500 px-1 py-2 text-center whitespace-nowrap text-[9px]">{isAr ? 'حالة الصنف' : 'Status'}</th>
                                 <th className="border border-blue-500 px-2 py-2 text-center whitespace-nowrap">{isAr ? 'الكمية' : 'Qty'}</th>
                                 <th className="border border-blue-500 px-2 py-2 text-center whitespace-nowrap">{isAr ? 'الوحدة' : 'Unit'}</th>
                                 <th className="border border-blue-500 px-2 py-2 text-right whitespace-nowrap">{isAr ? 'الصنف' : 'Item'}</th>
                                 <th className="border border-blue-500 px-2 py-2 text-center whitespace-nowrap">{isAr ? 'رقم الفاتورة' : 'Invoice #'}</th>
                                 <th className="border border-blue-500 px-2 py-2 text-center whitespace-nowrap">{isAr ? 'المستلم' : 'Received'}</th>
                                 <th className="border border-blue-500 px-2 py-2 text-center whitespace-nowrap">{isAr ? 'المتبقي' : 'Remaining'}</th>
                                 <th className="border border-blue-500 px-2 py-2 text-center whitespace-nowrap">{isAr ? 'سعر الصنف' : 'Unit Price'}</th>
                                 <th className="border border-blue-500 px-2 py-2 text-center whitespace-nowrap">{isAr ? 'الضريبة' : 'Tax'}</th>
                                 <th className="border border-blue-500 px-2 py-2 text-center whitespace-nowrap">{isAr ? 'الإجمالي' : 'Total'}</th>
                               </tr>
                             </thead>
                             <tbody>
                               {purchaseInfo.items?.length ? purchaseInfo.items.map((item: any, itemIndex: number) => {
                                 const hasBeenPurchased = Boolean(item.receivedAt || item.isReceived || Number(item.availableQty) > 0);
                                 const isAvailableFromStock = item.status === 'available' || item.status === 'partial';
                                 const totalIssuedQuantity = Math.min(Number(item.quantity) || 0, Math.max(0, Number(item.issuedQuantity) || 0));
                                 const hasBeenIssued = Boolean(item.isIssued || (Number(item.quantity) > 0 && totalIssuedQuantity >= Number(item.quantity)));
                                 const requestId = String(item.requestId || order.purchaseRequestNumber || '');
                                 const itemId = String(item.id || itemIndex);
                                 const product = productsByNormalizedName.get(String(item.itemName || '').trim().toLowerCase());
                                 const quantity = Number(item.quantity) || 0;
                                 const receivedQuantity = Math.min(quantity, Math.max(0, Number(item.availableQty ?? (item.isReceived ? quantity : 0)) || 0));
                                 const issuedQuantity = Math.min(receivedQuantity, Math.max(0, Number(item.issuedQuantity ?? (item.isIssued ? quantity : 0)) || 0));
                                 const remainingQuantity = Math.max(0, quantity - receivedQuantity);
                                 const isPartialAvailable = (receivedQuantity > 0 && receivedQuantity < quantity || issuedQuantity > 0 && issuedQuantity < quantity || item.status === 'partial') && !hasBeenIssued;
                                 const unitPrice = Number(item.unitPrice ?? product?.cost ?? 0) || 0;
                                 const subtotal = unitPrice * quantity;
                                 const taxAmount = item.totalCost != null
                                   ? Math.max(0, Number(item.totalCost) - subtotal)
                                   : subtotal * ((Number(item.tax ?? product?.tax ?? 0) || 0) / 100);
                                 const total = item.totalCost != null ? Number(item.totalCost) : subtotal + taxAmount;
                                 const formatMoney = (value: number) => `${value.toFixed(2)} ${settings.currency || ''}`.trim();
                                 const formatStatusDate = (value?: string | number) => {
                                   if (!value) return '';
                                   const date = new Date(value);
                                   return Number.isNaN(date.getTime())
                                     ? String(value)
                                     : date.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { dateStyle: 'short' });
                                 };
                                 const receivedDate = formatStatusDate(item.receivedAt);
                                 const issuedDate = formatStatusDate(item.issuedAt);

                                 return (
                                 <tr key={`${order.id}-purchase-inline-${item.id || itemIndex}`} className="text-xs odd:bg-white even:bg-slate-50">
                                   <td className="border border-slate-200 px-1 py-1 text-center font-black text-slate-600 tabular-nums">{itemIndex + 1}</td>
                                   <td className="border border-slate-200 px-1 py-1 text-center font-black text-slate-600">
                                     <div className="flex flex-wrap items-center justify-center gap-1">
                                       {hasBeenPurchased ? (
                                         <div className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
                                           <button type="button" onClick={() => onReceivePurchaseItem?.(requestId, itemId)} aria-label={isAr ? 'تعديل بيانات استلام المشتريات' : 'Edit purchase receipt'} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700 transition hover:bg-blue-100" title={`${isAr ? 'تعديل بيانات استلام المشتريات' : 'Edit purchase receipt'}${receivedDate ? ` · ${receivedDate}` : ''}`}>
                                             <ShoppingCart size={11} />
                                           </button>
                                           {receivedDate && !hasBeenIssued && <span className="whitespace-nowrap text-[8px] font-bold text-slate-500" title={new Date(item.receivedAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}>{receivedDate}</span>}
                                         </div>
                                       ) : isAvailableFromStock ? (
                                         <span className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border px-1 py-0.5 text-[9px] font-black ${getStatusColorClass(item.status === 'partial' ? 'partial' : 'available')}`}>
                                           <PackageCheck size={11} />{item.status === 'partial' ? (isAr ? 'متاح جزئيًا' : 'Partial') : (isAr ? 'متوفر' : 'In stock')}
                                         </span>
                                       ) : (
                                         <div className="inline-flex shrink-0 items-center whitespace-nowrap">
                                           <button type="button" onClick={() => onReceivePurchaseItem?.(requestId, itemId)} className={`inline-flex items-center gap-0.5 rounded-md border px-1 py-0.5 text-[9px] font-black transition ${getStatusColorClass('pending')}`} title={isAr ? 'استلام الصنف من المشتريات' : 'Receive item from purchasing'}>
                                             <Clock size={11} />{isAr ? 'انتظار المشتريات' : 'Waiting'}
                                           </button>
                                         </div>
                                       )}
                                       {(hasBeenPurchased || isAvailableFromStock) && !hasBeenIssued && (
                                         <div className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
                                           <span className={`inline-flex items-center gap-0.5 rounded-md border px-1 py-0.5 text-[9px] font-black ${getStatusColorClass(isPartialAvailable ? 'partial' : 'available')}`}><PackageCheck size={11} />{isPartialAvailable ? (isAr ? 'صرف جزئي' : 'Partial') : (isAr ? 'متوفر' : 'Available')}</span>
                                           <button type="button" onClick={() => onIssuePurchaseItem?.(requestId, itemId)} aria-label={isAr ? 'صرف الصنف للانتاج' : 'Issue item to production'} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-orange-200 bg-orange-50 text-orange-700 transition hover:bg-orange-100" title={isAr ? 'صرف الصنف للانتاج' : 'Issue item to production'}>
                                             <Truck size={11} />
                                           </button>
                                         </div>
                                       )}
                                       {hasBeenIssued && <div className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap"><span className={`inline-flex items-center gap-0.5 rounded-md border px-1 py-0.5 text-[9px] font-black ${getStatusColorClass('completed')}`}><CheckCircle size={11} />{isAr ? 'تم الصرف' : 'Issued'}</span>{issuedDate && <span className="whitespace-nowrap text-[8px] font-bold text-slate-500">{issuedDate}</span>}</div>}
                                       {permission === 'full' && purchasesPermission === 'full' && item.id && requestId && onDeletePurchaseItem && (
                                         <button
                                           type="button"
                                           aria-label={isAr ? `حذف الصنف ${item.itemName || ''} من طلب الصرف` : `Delete ${item.itemName || ''} from supply request`}
                                           title={isAr ? 'حذف الصنف (متاح قبل الاستلام أو الصرف فقط)' : 'Delete item (only before receipt or issue)'}
                                           disabled={deletingPurchaseItemKey === `${requestId}:${itemId}`}
                                           onClick={async event => {
                                             event.stopPropagation();
                                             const key = `${requestId}:${itemId}`;
                                             setDeletingPurchaseItemKey(key);
                                             try {
                                               await onDeletePurchaseItem(requestId, itemId);
                                             } finally {
                                               setDeletingPurchaseItemKey(current => current === key ? null : current);
                                             }
                                           }}
                                           className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100 disabled:cursor-wait disabled:opacity-50"
                                         >
                                           <Trash2 size={11} />
                                         </button>
                                       )}
                                     </div>
                                   </td>
                                   <td className="border border-slate-200 px-2 py-2 text-center font-black text-blue-700">{item.quantity ?? '-'}</td>
                                   <td className="border border-slate-200 px-2 py-2 text-center text-slate-600">{item.unit || '-'}</td>
                                   <td className="border border-slate-200 px-2 py-2 text-right font-bold text-slate-700">{item.itemName || item.name || '-'}</td>
                                   <td className="border border-slate-200 px-2 py-2 text-center text-slate-600">{item.invoiceNumber || '-'}</td>
                                   <td className="border border-slate-200 px-2 py-2 text-center font-black text-blue-700">{receivedQuantity}</td>
                                   <td className="border border-slate-200 px-2 py-2 text-center font-black text-orange-700">{remainingQuantity}</td>
                                   <td className="border border-slate-200 px-2 py-2 text-center font-bold text-slate-700">{formatMoney(unitPrice)}</td>
                                   <td className="border border-slate-200 px-2 py-2 text-center font-bold text-amber-700">{formatMoney(taxAmount)}</td>
                                   <td className="border border-slate-200 px-2 py-2 text-center font-black text-emerald-700">{formatMoney(total)}</td>
                                 </tr>
                                 );
                               }) : (
                                 <tr><td colSpan={11} className="px-3 py-3 text-center text-gray-400">{isAr ? 'لا توجد أصناف في الطلب' : 'No items in request'}</td></tr>
                               )}
                             </tbody>
                             {purchaseInfo.items?.length ? (() => {
                               const totals = purchaseInfo.items.reduce((summary: { subtotal: number; tax: number; total: number }, item: any) => {
                                 const product = productsByNormalizedName.get(String(item.itemName || '').trim().toLowerCase());
                                 const quantity = Number(item.quantity) || 0;
                                 const unitPrice = Number(item.unitPrice ?? product?.cost ?? 0) || 0;
                                 const subtotal = unitPrice * quantity;
                                 const tax = item.totalCost != null
                                   ? Math.max(0, Number(item.totalCost) - subtotal)
                                   : subtotal * ((Number(item.tax ?? product?.tax ?? 0) || 0) / 100);
                                 const total = item.totalCost != null ? Number(item.totalCost) : subtotal + tax;
                                 return { subtotal: summary.subtotal + subtotal, tax: summary.tax + tax, total: summary.total + total };
                               }, { subtotal: 0, tax: 0, total: 0 });
                               const formatMoney = (value: number) => `${value.toFixed(2)} ${settings.currency || ''}`.trim();
                               return (
                                 <tfoot>
                                   <tr className="bg-slate-50 text-xs font-black text-slate-700">
                                     <td colSpan={8} className="border border-slate-200 px-2 py-3 text-right">{isAr ? 'الإجمالي قبل الضريبة' : 'Subtotal'}</td>
                                     <td colSpan={3} className="border border-slate-200 px-2 py-3 text-center text-blue-700">{formatMoney(totals.subtotal)}</td>
                                   </tr>
                                   <tr className="bg-amber-50 text-xs font-black text-slate-700">
                                     <td colSpan={8} className="border border-slate-200 px-2 py-3 text-right">{isAr ? 'إجمالي الضريبة' : 'Total tax'}</td>
                                     <td colSpan={3} className="border border-slate-200 px-2 py-3 text-center text-amber-700">{formatMoney(totals.tax)}</td>
                                   </tr>
                                   <tr className="bg-emerald-50 text-xs font-black text-slate-700">
                                     <td colSpan={8} className="border border-slate-200 px-2 py-3 text-right">{isAr ? 'الإجمالي شامل الضريبة' : 'Grand Total'}</td>
                                     <td colSpan={3} className="border border-slate-200 px-2 py-3 text-center text-emerald-700">{formatMoney(totals.total)}</td>
                                   </tr>
                                 </tfoot>
                               );
                             })() : null}
                           </table>
                         </div>
                       </td>
                     </tr>
                   )}
                     {inlineCostDetailsOrderId === order.id && (
                     <tr onClickCapture={() => handleSelectOrder(order.id)} className="bg-slate-50/80">
                         <td colSpan={visibleColumnCount} onClick={(event) => event.stopPropagation()} className="p-0 border-x border-b border-blue-200">
                           <InlineOrderCostDetails
                             key={order.id}
                             order={order}
                             isAr={isAr}
                             onClose={() => setInlineCostDetailsOrderId(null)}
                           />
                         </td>
                       </tr>
                     )}
                   {isInlineSectionView && (
                         <tr data-app-table-selection-ignore="true" className="bg-slate-50/80">
                       <td colSpan={visibleColumnCount} className="p-0 border-x border-b border-blue-200">
                         <div className="p-2 md:p-4">
                           <div className="flex justify-end pb-1">
                             <button
                               type="button"
                               onClick={() => { setSectionFilter(null); setOrderFilter(null); }}
                               className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-gray-500 shadow-sm transition-colors hover:bg-red-50 hover:text-red-600"
                               title={isAr ? 'إغلاق جدول القسم' : 'Close section table'}
                               aria-label={isAr ? 'إغلاق جدول القسم' : 'Close section table'}
                             >
                               <X size={16} />
                             </button>
                           </div>
                           <SectionView
                             isAr={isAr}
                             sectionFilter={sectionFilter}
                             handleGoBackToSections={() => { setSectionFilter(null); setOrderFilter(null); }}
                             setShowWorkersModal={setShowWorkersModal}
                             refreshSections={refreshSections}
                             filteredOrders={[order]}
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
                             filterCounts={filterCounts}
                             searchTerm={searchTerm}
                             setSearchTerm={setSearchTerm}
                             orderViewMode={orderViewMode}
                             setOrderViewMode={setOrderViewMode}
                             sortBy={(sortBy || 'date') as any}
                             setSortBy={() => undefined}
                             sortOrder={sortOrder || null}
                             setSortOrder={() => undefined}
                             dateRange={dateRange}
                             setDateRange={setDateRange}
                             getSectionDisplayName={getSectionDisplayName}
                             handlePreviewOrder={handlePreviewSectionOrder || handlePreviewOrder}
                             handleFullOrderReport={handleFullSectionOrderReport || handleFullOrderReport}
                             embedded
                           />
                         </div>
                       </td>
                     </tr>
                   )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          {!deliveryRecordsOrderId && !deliveryNoteOrderId && (paginatedOrders ? totalCountPages > 1 : totalCountPages > 1) && (
            <div className="mt-4 flex flex-col gap-3 border-t border-blue-200 bg-white p-4 md:flex-row md:items-center md:justify-between">
              <div className="text-[10px] font-bold text-slate-600">
                {isAr ? 'عرض' : 'Showing'} {paginatedOrders ? ((currentPage! - 1) * pageSize! + 1) : ((localCurrentPage - 1) * internalPageSize + 1)} - {paginatedOrders ? Math.min(currentPage! * pageSize!, totalCount) : Math.min(localCurrentPage * internalPageSize, totalCount)} {isAr ? 'من' : 'of'} {totalCount}
              </div>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  className="p-2 neu-button rounded-xl text-gray-500 disabled:opacity-40 disabled:cursor-not-allowed"
                  onClick={() => {
                    if (paginatedOrders) {
                      onPageChange?.(Math.max(1, (currentPage ?? 1) - 1));
                    } else {
                      setLocalCurrentPage((page) => Math.max(1, page - 1));
                    }
                  }}
                  disabled={isLoading || (paginatedOrders ? currentPage === 1 : localCurrentPage === 1)}
                >
                  {isAr ? 'السابق' : 'Previous'}
                </button>

                {pageButtons.map((pageNum) => {
                  const isActive = paginatedOrders ? pageNum === currentPage : pageNum === localCurrentPage;
                  return (
                    <button
                      key={`page-button-${pageNum}`}
                      type="button"
                      className={`w-10 h-10 rounded-xl text-[10px] font-black transition-all ${isActive ? 'neu-inset text-blue-600 bg-white' : 'neu-button text-gray-500'}`}
                      onClick={() => {
                        if (paginatedOrders) {
                          onPageChange?.(pageNum);
                        } else {
                          setLocalCurrentPage(pageNum);
                        }
                      }}
                      disabled={isLoading}
                    >
                      {pageNum}
                    </button>
                  );
                })}

                <button
                  type="button"
                  className="p-2 neu-button rounded-xl text-gray-500 disabled:opacity-40 disabled:cursor-not-allowed"
                  onClick={() => {
                    if (paginatedOrders) {
                      onPageChange?.(Math.min(totalCountPages, (currentPage ?? 1) + 1));
                    } else {
                      setLocalCurrentPage((page) => Math.min(totalCountPages, page + 1));
                    }
                  }}
                  disabled={isLoading || (paginatedOrders ? currentPage === totalCountPages : localCurrentPage === totalCountPages)}
                >
                  {isAr ? 'التالي' : 'Next'}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div ref={scrollContainerRef} className={`${getGridClass()} overflow-y-auto max-h-[calc(100vh-180px)]`}>
          {visibleOrders.map(order => {
            const purchaseInfo = getOrderPurchaseStatus(order.id);
            const stages = getOrderProductionStages(order);
            const actualProgress = calculateActualProgress(order);
            const quotationTotal = getQuotationTotalForOrder(order);
            
            return (
              <OrderCard 
                key={`card-order-${order.id}`}
                order={order}
                onNewOrderSeen={markOperationOrderAsSeen}
                isAr={isAr}
                activeLocks={activeLocks}
                orderViewMode={orderViewMode}
                getStatusColor={getStatusColor}
                getStatusLabel={getStatusLabel}
                getEffectiveOrderStatus={getEffectiveOrderStatus}
                calculateDaysLeft={calculateDaysLeft}
                handlePrintOrder={handlePrintOrder}
                handleEmailOrder={handleEmailOrder}
                handleSendManualUpdate={handleSendManualUpdate}
                handlePreviewOrder={handlePreviewOrder}
                handleOpenDeliveryRecords={handleOpenDeliveryRecords}
                handleDeliverOrder={handleDeliverOrder}
                handleReturnToCompleted={handleReturnToCompleted}
                handleActionPurchase={handleActionPurchase}
                handleEditOrder={handleEditOrder}
                handleDeleteOrder={handleDeleteOrder}
                handleViewPurchaseDetails={handleViewPurchaseDetails}
                handleDelayRequest={handleDelayRequest}
                handleIssueInvoice={handleIssueInvoice}
                handleFullOrderReport={handleFullOrderReport}
                formatDateTime={formatDateTime}
                stages={stages}
                actualProgress={actualProgress}
                products={products}
                purchaseInfo={purchaseInfo as any}
                quotationTotal={quotationTotal}
                expandedOrders={expandedOrders}
                toggleOrderExpansion={toggleOrderExpansion}
                formatOperationTime={formatOperationTime}
                setSectionFilter={setSectionFilter}
                setOrderFilter={setOrderFilter}
                setReturnToTabOnClose={setReturnToTabOnClose}
                permission={permission}
                purchasesPermission={purchasesPermission}
                onStatusClick={onStatusClick}
                onClientClick={onClientClick}
                getSectionDisplayName={getSectionDisplayName}
              />
            );
          })}
        </div>
      )}
      {itemImagePreview && createPortal(
        <div
          className="pointer-events-none fixed z-[30000] w-[280px] max-h-[min(85vh,420px)] overflow-hidden rounded-2xl border border-blue-200 bg-white p-3 shadow-2xl"
          style={{ top: itemImagePreview.top, bottom: itemImagePreview.bottom, left: itemImagePreview.left }}
        >
          <div className="max-h-[calc(min(85vh,420px)-24px)] overflow-y-auto">
            {itemImagePreview.images.length > 0 && (
              <div className="relative mb-2 h-40 w-full overflow-hidden rounded-xl bg-slate-100/70">
                {itemImagePreview.images.map((image, index) => {
                  const rotation = index === 0 ? 0 : (index % 2 === 0 ? 1 : -1) * Math.min(4 + index * 2, 12);
                  const offset = index === 0 ? 0 : Math.min(index * 3, 12);
                  return (
                    <img loading="lazy" decoding="async"
                      key={`${itemImagePreview.name}-hover-${index}`}
                      src={image}
                      alt={itemImagePreview.name}
                      className="absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] rounded-xl border-2 border-white bg-white object-contain shadow-lg"
                      style={{ zIndex: itemImagePreview.images.length - index, transform: `translate(${offset}px, ${offset}px) rotate(${rotation}deg)` }}
                      referrerPolicy="no-referrer"
                    />
                  );
                })}
                {itemImagePreview.images.length > 1 && (
                  <div className="absolute bottom-2 right-2 z-50 rounded-full bg-slate-900/75 px-2 py-0.5 text-[9px] font-black text-white">
                    +{itemImagePreview.images.length - 1} {isAr ? 'صور' : 'more'}
                  </div>
                )}
              </div>
            )}
            <div className="text-center text-xs font-black leading-relaxed text-slate-800">{itemImagePreview.name}</div>
            {itemImagePreview.specs.trim() && (
              <div className="mt-2 border-t border-slate-100 pt-2 text-right text-[11px] leading-relaxed text-slate-600" dir={isAr ? 'rtl' : 'ltr'}>
                <div className="mb-1 font-bold text-slate-500">{isAr ? 'المواصفات الفنية والقياسات' : 'Technical specifications & measurements'}</div>
                <div className="whitespace-pre-wrap break-words">{itemImagePreview.specs}</div>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
      {itemImageModal && createPortal(
        <div
          className="fixed inset-0 z-[40000] flex items-center justify-center bg-slate-950/60 p-6 backdrop-blur-sm"
          onClick={() => setItemImageModal(null)}
          role="dialog"
          aria-modal="true"
            aria-label={itemImageModal.images[itemImageModal.index]?.name || ''}
        >
          <div className="relative max-h-[90vh] max-w-[90vw] rounded-2xl border border-white/70 bg-white p-3 shadow-2xl" onClick={event => event.stopPropagation()}>
            <button
              type="button"
              onClick={() => setItemImageModal(null)}
              className="absolute -right-3 -top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-red-500 text-white shadow-lg transition hover:bg-red-600"
              aria-label={isAr ? 'إغلاق الصورة' : 'Close image'}
              title={isAr ? 'إغلاق' : 'Close'}
            >
              <X size={16} />
            </button>
            {itemImageModal.images.length > 1 && <button type="button" onClick={() => setItemImageModal(prev => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : prev)} className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/70 text-white shadow-lg hover:bg-slate-900" aria-label={isAr ? 'الصورة السابقة' : 'Previous image'}><ChevronLeft size={22} /></button>}
            {itemImageModal.images.length > 1 && <button type="button" onClick={() => setItemImageModal(prev => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : prev)} className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/70 text-white shadow-lg hover:bg-slate-900" aria-label={isAr ? 'الصورة التالية' : 'Next image'}><ChevronRight size={22} /></button>}
              <div
                className={`relative h-[min(72vh,620px)] w-[min(82vw,900px)] overflow-hidden rounded-xl bg-slate-50 ${isPanningItemImage ? 'cursor-grabbing' : itemImageZoom > 1 ? 'cursor-grab' : 'cursor-zoom-in'}`}
                onWheel={event => {
                  event.preventDefault();
                  event.stopPropagation();
                  const frame = event.currentTarget.getBoundingClientRect();
                  const cursorX = event.clientX - frame.left - frame.width / 2;
                  const cursorY = event.clientY - frame.top - frame.height / 2;
                  const nextZoom = Math.max(1, Math.min(5, itemImageZoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2)));
                  const zoomRatio = nextZoom / itemImageZoom;
                  setItemImagePan(nextZoom === 1
                    ? { x: 0, y: 0 }
                    : {
                        x: cursorX - (cursorX - itemImagePan.x) * zoomRatio,
                        y: cursorY - (cursorY - itemImagePan.y) * zoomRatio
                      });
                  setItemImageZoom(nextZoom);
                }}
                onPointerDown={event => {
                  if (event.button !== 0 || itemImageZoom <= 1) return;
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  itemImageDragRef.current = {
                    pointerId: event.pointerId,
                    startX: event.clientX,
                    startY: event.clientY,
                    panX: itemImagePan.x,
                    panY: itemImagePan.y
                  };
                  setIsPanningItemImage(true);
                }}
                onPointerMove={event => {
                  const drag = itemImageDragRef.current;
                  if (!drag || drag.pointerId !== event.pointerId) return;
                  setItemImagePan({
                    x: drag.panX + event.clientX - drag.startX,
                    y: drag.panY + event.clientY - drag.startY
                  });
                }}
                onPointerUp={event => {
                  if (itemImageDragRef.current?.pointerId !== event.pointerId) return;
                  itemImageDragRef.current = null;
                  setIsPanningItemImage(false);
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                    event.currentTarget.releasePointerCapture(event.pointerId);
                  }
                }}
                onPointerCancel={() => {
                  itemImageDragRef.current = null;
                  setIsPanningItemImage(false);
                }}
                onContextMenu={event => event.preventDefault()}
              >
                <img loading="lazy" decoding="async"
                  src={itemImageModal.images[itemImageModal.index]?.src}
                  alt={itemImageModal.images[itemImageModal.index]?.name || ''}
                  className="absolute inset-0 h-full w-full select-none object-contain"
                  style={{ transform: `translate(${itemImagePan.x}px, ${itemImagePan.y}px) scale(${itemImageZoom})` }}
                  draggable={false}
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="mt-2 text-center text-[10px] font-bold text-slate-400">
                {isAr ? 'عجلة الماوس للتكبير والتصغير، اضغط بزر الماوس الأيسر واسحب للتحريك' : 'Scroll to zoom; left-click and drag to pan'}
              </div>
              <div className="mt-2 text-center text-sm font-black text-slate-700">{itemImageModal.images[itemImageModal.index]?.name}</div>
            {itemImageModal.images.length > 1 && <div className="text-center text-[10px] font-bold text-slate-400">{itemImageModal.index + 1} / {itemImageModal.images.length}</div>}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
