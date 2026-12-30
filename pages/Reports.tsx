import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useApp, useAppData, useAppFilters} from '../AppContext';
import { compressImageToDataUrl } from '../utils/imageCompression';
import ManagerEmailToggle from '../components/ManagerEmailToggle';
import { useTranslation } from 'react-i18next';
import { 
  FileBarChart, 
  TrendingUp, 
  Users, 
  Activity,
  Clock,
  X,
  Grid,
  List,
  LayoutGrid,
  Settings,
  Mail,
  MailX,
  Plus,
  Upload,
  CheckCircle2,
  Image as ImageIcon,
  Search,
  CalendarRange,
  CalendarDays,
  CalendarClock,
  ChevronDown,
  SlidersHorizontal,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import { EmployeeDailyReportItem } from '../types';
import { soundService } from '../soundService';
import { reportingService } from '../services/reportingService';
// removed unused xlsx-js-style import (report exports use reportingService)
import ProductionReportTable from '../components/reports/ProductionReportTable';
import EmployeeReportTable from '../components/reports/EmployeeReportTable';
import OvertimeReportTable from '../components/reports/OvertimeReportTable';
import MachineOperationReportTable from '../components/reports/MachineOperationReportTable';
import MachineReportTable from '../components/reports/MachineReportTable';
import { DateRangeFilter } from '../components/common/DateRangeFilter';
import QuickDateFilter from '../components/common/QuickDateFilter';
import MachineDateFilter from '../components/common/MachineDateFilter';
import Portal from '../components/common/Portal';
import ReportSettingsModal from '../components/reports/ReportSettingsModal';
import { PrintFooter } from '../components/PrintViews';
import { calculateActiveSectionsToday, calculateSectionProgress } from '../reportUtils';
import { toLocalDay, getTodayLocal, ALL_TIME_START, ALL_TIME_END, isAllTimeRange } from '../services/reportDateUtils';
import {
  sectionWorkedInRange,
  technicianWorkedOnSectionDuring,
  technicianWorkedOnSectionInRange
} from '../services/technicianWorkUtils';
import { reportService } from '../services/reportService';
import printJS from 'print-js';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import { generateId } from '../utils';
import { toast } from 'sonner';

interface ReportsProps {
  initialTab?: 'factory_sections' | 'employees' | 'overtime' | 'machine_operation' | 'machines';
  showMachineReportsTab?: boolean;
  showTabs?: boolean;
  hidePageTitleContent?: boolean;
  fullWidth?: boolean;
  openImageInPreview?: boolean;
  imagePreviewPreviousTab?: string;
}

const Reports: React.FC<ReportsProps> = ({
  initialTab = 'factory_sections',
  showMachineReportsTab = false,
  showTabs = true,
  hidePageTitleContent = false,
  fullWidth = true,
  openImageInPreview = false,
  imagePreviewPreviousTab = 'reports'
}) => {
  const { settings, setSubHeaderActions, setSubHeaderContent, setPageTitleContent, refreshOperationOrders, refreshEmployees, refreshAttendance, refreshSections, refreshPurchaseRequests, refreshPurchaseOrders, refreshCostSheets, refreshQuotations, refreshMaintenanceRequests, refreshOvertimeHistory, setPreviewData, setActiveTab, sendAutomatedEmail, updateSettings, prompt, user, setDateRange, saveSection } = useApp();
  const { orders, employees, attendance, overtimeHistory, operationOrders, purchaseRequests, purchaseOrders, costSheets, quotations, sections, maintenanceRequests } = useAppData();
  const { dateRange } = useAppFilters();
  const { t } = useTranslation();
  const isAr = settings.language === 'ar';
  const isStandaloneMachineReport = showMachineReportsTab && initialTab === 'machines';
  
  const [activeTab, setActiveTabLocal] = useState<'factory_sections' | 'employees' | 'overtime' | 'machine_operation' | 'machines'>(initialTab as any);
  const [sortBy, setSortBy] = useState<'date' | 'name' | 'status' | 'section'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>(null);
  const [showAddMachineModal, setShowAddMachineModal] = useState(false);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('all');
  const [machineLocalDateRange, setMachineLocalDateRange] = useState<{ from: string; to: string }>(() => {
    if (isStandaloneMachineReport) return { from: '', to: '' };
    const today = getTodayLocal();
    return { from: today, to: today };
  });
  const hasInitializedReportDateRange = useRef(false);
  const [machineSectionFilter, setMachineSectionFilter] = useState<string>('all');
  const [machineSearchQuery, setMachineSearchQuery] = useState<string>('');
  const [selectedMachine, setSelectedMachine] = useState<any | null>(null);
  const [machineModalMode, setMachineModalMode] = useState<'view' | 'edit' | null>(null);
  const [machineForm, setMachineForm] = useState({
    id: '',
    name: '',
    type: '',
    model: '',
    origin: '',
    receiptDate: new Date().toISOString().split('T')[0],
    operatingCostPerHour: 0,
    price: 0,
    productionCapacity: '',
    status: 'working' as 'working' | 'maintenance' | 'not_working',
    image: '',
    sectionId: '',
    technicalSpecs: [{ key: '', value: '' }],
    technicalSpecsDescription: '',
    commonUsages: [{ key: '', value: '' }],
    commonUsagesDescription: ''
  });
  const [selectedMachineImage, setSelectedMachineImage] = useState<string | null>(null);
  const [machinePreviewMeta, setMachinePreviewMeta] = useState<{ images: string[]; index: number; title: string } | null>(null);
  const [machineImageZoom, setMachineImageZoom] = useState(1);
  const [machineImagePan, setMachineImagePan] = useState({ x: 0, y: 0 });
  const [machineImageIsDragging, setMachineImageIsDragging] = useState(false);
  const machineImageDrag = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [selectedReportOrder, setSelectedReportOrder] = useState<any | null>(null);
  const machineDateRange = useMemo(() => {
    return {
      startDate: machineLocalDateRange.from || undefined,
      endDate: machineLocalDateRange.to || undefined
    };
  }, [machineLocalDateRange]);
  const machinePreviewImage = machinePreviewMeta
    ? machinePreviewMeta.images[machinePreviewMeta.index]
    : selectedMachineImage;

  useEffect(() => {
    setMachineImageZoom(1);
    setMachineImagePan({ x: 0, y: 0 });
    setMachineImageIsDragging(false);
    machineImageDrag.current = null;
  }, [machinePreviewImage]);

  const handleMachineImageWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const cursorX = event.clientX - rect.left - rect.width / 2;
    const cursorY = event.clientY - rect.top - rect.height / 2;
    const nextZoom = Math.min(5, Math.max(1, machineImageZoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2)));
    const scaleRatio = nextZoom / machineImageZoom;
    setMachineImageZoom(nextZoom);
    setMachineImagePan(nextZoom === 1 ? { x: 0, y: 0 } : {
      x: cursorX - (cursorX - machineImagePan.x) * scaleRatio,
      y: cursorY - (cursorY - machineImagePan.y) * scaleRatio
    });
  };

  const handleMachineImagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || machineImageZoom <= 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    machineImageDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    setMachineImageIsDragging(true);
  };

  const handleMachineImagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = machineImageDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setMachineImagePan((currentPan) => ({
      x: currentPan.x + event.clientX - drag.x,
      y: currentPan.y + event.clientY - drag.y
    }));
    machineImageDrag.current = { ...drag, x: event.clientX, y: event.clientY };
  };

  const handleMachineImagePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (machineImageDrag.current?.pointerId !== event.pointerId) return;
    machineImageDrag.current = null;
    setMachineImageIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };
  const [activeReportDetailTab, setActiveReportDetailTab] = useState<string>('order');
  const [newMachineForm, setNewMachineForm] = useState({
    name: '',
    type: '',
    model: '',
    origin: '',
    receiptDate: new Date().toISOString().split('T')[0],
    operatingCostPerHour: 0,
    price: 0,
    productionCapacity: '',
    status: 'working' as 'working' | 'maintenance' | 'not_working',
    image: '',
    technicalSpecs: [{ key: '', value: '' }],
    technicalSpecsDescription: '',
    commonUsages: [{ key: '', value: '' }],
    commonUsagesDescription: ''
  });
  // Use centralized view mode from settings to keep a single fixed display across reports
  const viewMode = (settings.orderViewMode || 'list') as 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'formatted';
  const [showSettings, setShowSettings] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const reportTabs = useMemo(() => {
    const tabs = [
      { id: 'factory_sections', icon: Activity, label: t('reports.productionReports') },
      { id: 'employees', icon: Users, label: t('reports.employeeReports') },
      { id: 'overtime', icon: TrendingUp, label: t('reports.overtimeReports') },
      { id: 'machine_operation', icon: Settings, label: t('reports.machineOperationReports') }
    ];

    if (showMachineReportsTab) {
      tabs.push({ id: 'machines', icon: FileBarChart, label: t('reports.machineReports') });
    }

    return tabs;
  }, [t, showMachineReportsTab]);

  const getStatusInfo = (status: string) => {
    const statusMap: Record<string, { label: string; color: string }> = isAr ? {
      pending: { label: 'قيد الانتظار', color: 'text-orange-600' },
      in_progress: { label: 'قيد التنفيذ', color: 'text-emerald-600' },
      completed: { label: 'مكتمل', color: 'text-green-600' },
      delayed: { label: 'متأخر', color: 'text-orange-600' }
    } : {
      pending: { label: 'Pending', color: 'text-orange-600' },
      in_progress: { label: 'In Progress', color: 'text-emerald-600' },
      completed: { label: 'Completed', color: 'text-green-600' },
      delayed: { label: 'Delayed', color: 'text-orange-600' }
    };
    return statusMap[status] || { label: status || (isAr ? 'غير معروف' : 'Unknown'), color: 'text-gray-600' };
  };

  const pageTitleContent = useMemo(() => (
    <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar min-w-0 rounded-[28px] bg-slate-900/10 border border-slate-300/40 px-2 py-1 shadow-sm">
      <div className="fc-page-tabs flex items-center gap-2">
        {reportTabs.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => { setActiveTabLocal(id as any); soundService.playActive(); }}
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 min-w-max transition-all text-[11px] font-black uppercase tracking-tight whitespace-nowrap ${
              activeTab === id
                ? 'bg-white text-slate-900 shadow-sm border border-violet-200 ring-1 ring-violet-200'
                : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
            }`}
          >
            <Icon size={16} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  ), [activeTab, reportTabs, isAr]);

  useEffect(() => {
    if (!hidePageTitleContent && showTabs) {
      setPageTitleContent(pageTitleContent);
    } else if (!hidePageTitleContent) {
      setPageTitleContent(null);
    }
    return () => setPageTitleContent(null);
  }, [pageTitleContent, setPageTitleContent, hidePageTitleContent, showTabs]);

  // When no date range is set in Reports, default to today for table data.
  const startDate = dateRange.from || ALL_TIME_START;
  const endDate = dateRange.to || ALL_TIME_END;
  const isAllTime = isAllTimeRange(startDate, endDate);
  const startLabel = isAllTime ? (isAr ? 'الكل' : 'All') : startDate;
  const endLabel = isAllTime ? (isAr ? 'الكل' : 'All') : endDate;

  useEffect(() => {
    if (hasInitializedReportDateRange.current) return;
    hasInitializedReportDateRange.current = true;
    if (isStandaloneMachineReport) return;
    if (dateRange.from || dateRange.to) return;

    const today = getTodayLocal();
    setDateRange({ from: today, to: today });
  }, [dateRange.from, dateRange.to, isStandaloneMachineReport, setDateRange]);

  useEffect(() => {
    if (selectedSectionId === 'all') return;
    if (!selectedSectionId && sections.length > 0) {
      setSelectedSectionId(sections[0].id);
    }
  }, [sections, selectedSectionId]);

  const resetMachineForm = useCallback(() => {
    if (!selectedSectionId || selectedSectionId === 'all' || !sections.some(s => s.id === selectedSectionId)) {
      setSelectedSectionId(sections[0]?.id || '');
    }
    setNewMachineForm({
      name: '',
      type: '',
      model: '',
      origin: '',
      receiptDate: new Date().toISOString().split('T')[0],
      operatingCostPerHour: 0,
      price: 0,
      productionCapacity: '',
      status: 'working' as 'working' | 'maintenance' | 'not_working',
      image: '',
      technicalSpecs: [{ key: '', value: '' }],
      technicalSpecsDescription: '',
      commonUsages: [{ key: '', value: '' }],
      commonUsagesDescription: ''
    });
  }, [selectedSectionId, sections]);

  const openAddMachineModal = useCallback(() => {
    if (!selectedSectionId || selectedSectionId === 'all' || !sections.some(s => s.id === selectedSectionId)) {
      setSelectedSectionId(sections[0]?.id || '');
    }
    resetMachineForm();
    setShowAddMachineModal(true);
  }, [resetMachineForm, selectedSectionId, sections]);

  const handleViewMachine = useCallback((machine: any) => {
    setSelectedMachine(machine);
    setMachineModalMode('view');
  }, []);

  const handleEditMachine = useCallback((machine: any) => {
    setSelectedMachine(machine);
    setMachineModalMode('edit');
    setMachineForm({
      id: machine.id,
      name: machine.name || '',
      type: machine.type || '',
      model: machine.model || '',
      origin: machine.origin || '',
      receiptDate: machine.receiptDate || new Date().toISOString().split('T')[0],
      operatingCostPerHour: machine.operatingCostPerHour || 0,
      price: machine.price || 0,
      productionCapacity: machine.productionCapacity || '',
      status: machine.status || 'working',
      image: machine.image || '',
      sectionId: machine.sectionId || sections.find(s => s.name === machine.section)?.id || 'all',
      technicalSpecs: machine.technicalSpecs || [{ key: '', value: '' }],
      technicalSpecsDescription: machine.technicalSpecsDescription || '',
      commonUsages: machine.commonUsages || [{ key: '', value: '' }],
      commonUsagesDescription: machine.commonUsagesDescription || ''
    });
  }, [sections]);

  const handleCloseMachineModal = useCallback(() => {
    setSelectedMachine(null);
    setMachineModalMode(null);
  }, []);

  const handleOpenMachineImage = useCallback((image: string) => {
    setMachinePreviewMeta(null);
    setSelectedMachineImage(image);
  }, []);

  const handleOpenMachineImagePreview = useCallback((payload: { image: string; index: number; images: string[]; machineName: string; machineId: string }) => {
    setSelectedMachineImage(null);
    setMachinePreviewMeta({
      images: payload.images,
      index: Math.max(0, Math.min(payload.index, payload.images.length - 1)),
      title: payload.machineName || (isAr ? 'صورة الماكينة' : 'Machine image')
    });
  }, [isAr]);

  const handleCloseMachineImage = useCallback(() => {
    setSelectedMachineImage(null);
    setMachinePreviewMeta(null);
  }, []);

  const handleMachinePreviewPrevious = useCallback(() => {
    setMachinePreviewMeta((current) => {
      if (!current || current.index <= 0) return current;
      return { ...current, index: current.index - 1 };
    });
  }, []);

  const handleMachinePreviewNext = useCallback(() => {
    setMachinePreviewMeta((current) => {
      if (!current || current.index >= current.images.length - 1) return current;
      return { ...current, index: current.index + 1 };
    });
  }, []);

  useEffect(() => {
    const handlePreviewKeyDown = (event: KeyboardEvent) => {
      if (!selectedMachineImage && !machinePreviewMeta) return;

      if (event.key === 'Escape') {
        handleCloseMachineImage();
      }

      if (event.key === 'ArrowLeft') {
        handleMachinePreviewPrevious();
      }

      if (event.key === 'ArrowRight') {
        handleMachinePreviewNext();
      }
    };

    window.addEventListener('keydown', handlePreviewKeyDown);
    return () => window.removeEventListener('keydown', handlePreviewKeyDown);
  }, [selectedMachineImage, machinePreviewMeta, handleCloseMachineImage, handleMachinePreviewPrevious, handleMachinePreviewNext]);

  const getOrderDetailData = useCallback((order: any) => {
    const relatedRequests = purchaseRequests.filter((req: any) => req.orderId === order.id);
    const relatedPurchaseOrders = purchaseOrders.filter((po: any) => po.orderId === order.id || relatedRequests.some((req: any) => req.id === po.requestId));
    const relatedCostSheet = costSheets.find((cs: any) => cs.orderId === order.id);
    const relatedQuotation = quotations.find((q: any) => q.id === order.quotationId || q.quotationNumber === order.quotationId);
    const deliveryNotes = order.deliveryNotes || [];

    return {
      order,
      requests: relatedRequests,
      purchaseOrders: relatedPurchaseOrders,
      costSheet: relatedCostSheet,
      quotation: relatedQuotation,
      deliveryNotes
    };
  }, [purchaseRequests, purchaseOrders, costSheets, quotations]);

  const getOrderDetailSections = useCallback((order: any) => {
    const data = getOrderDetailData(order);
    const sectionsList: any[] = [];

    if (data.quotation) {
      sectionsList.push({ title: isAr ? 'عرض السعر' : 'Quotation', type: 'quotation', data: data.quotation });
    }

    sectionsList.push({ title: isAr ? 'امر التشغيل' : 'Operation Order', type: 'order', data: data.order });

    data.requests.forEach((req: any) => {
      sectionsList.push({ title: isAr ? 'طلب التوريد' : 'Supply Request', type: 'request', data: req });
    });

    data.purchaseOrders.forEach((po: any) => {
      sectionsList.push({ title: isAr ? 'طلب الشراء' : 'Purchase Order', type: 'purchase-order', data: po });
    });

    if (data.costSheet) {
      sectionsList.push({
        title: isAr ? 'ملف تحليل التكاليف الفعلية' : 'Actual Cost Analysis',
        type: 'cost',
        data: {
          ...data.costSheet,
          productName: data.order.items?.[0]?.itemName || '',
          clientName: data.order.clientName,
          date: data.order.registrationDate
        }
      });
    }

    if (data.order.invoiceNumber) {
      sectionsList.push({ title: isAr ? 'الفاتورة' : 'Invoice', type: 'invoice', data: { ...data.quotation, invoiceNumber: data.order.invoiceNumber } });
    }

    if (data.deliveryNotes.length > 0) {
      sectionsList.push({ title: isAr ? 'سندات التسليم' : 'Delivery Notes', type: 'delivery-notes', data: data.deliveryNotes });
    }

    return sectionsList;
  }, [getOrderDetailData, isAr]);

  const handleOpenOrderDetails = useCallback((order: any) => {
    setSelectedReportOrder(order);
    const sectionsList = getOrderDetailSections(order);
    setActiveReportDetailTab(sectionsList[0]?.type || 'order');
  }, [getOrderDetailSections]);

  const handleCloseOrderDetails = useCallback(() => {
    setSelectedReportOrder(null);
    setActiveReportDetailTab('order');
  }, []);

  const orderDetailSections = useMemo(() => {
    if (!selectedReportOrder) return [];
    return getOrderDetailSections(selectedReportOrder);
  }, [selectedReportOrder, getOrderDetailSections]);

  useEffect(() => {
    if (orderDetailSections.length > 0) {
      setActiveReportDetailTab(orderDetailSections[0].type);
    }
  }, [orderDetailSections]);

  const handleExportOrderPDF = useCallback(async () => {
    if (!selectedReportOrder) return;
    const sectionsData = getOrderDetailSections(selectedReportOrder);
    const title = isAr ? 'التقرير الشامل للطلبية' : 'Full Order Report';
    const subtitle = `${isAr ? 'رقم الطلبية' : 'Order #'} ${selectedReportOrder.quotationId || selectedReportOrder.id}`;
    try {
      const blob = await reportService.generateFullOrderReport(title, subtitle, sectionsData, settings, isAr, user);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${isAr ? 'تقرير_طلبية' : 'Order_Report'}_${selectedReportOrder.quotationId || selectedReportOrder.id}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(t('common.success'));
      soundService.playSuccess();
    } catch (error) {
      console.error(error);
      toast.error(t('common.error'));
      soundService.playError();
    }
  }, [getOrderDetailSections, isAr, settings, t, user, selectedReportOrder]);

  const renderReportSectionContent = useCallback((section: any) => {
    if (!section) return null;

    switch (section.type) {
      case 'quotation':
        return (
          <div className="space-y-3">
            <p className="text-sm font-black text-gray-700">{isAr ? 'رقم العرض' : 'Quotation No.'}: <span className="font-normal">{section.data.quotationNumber || section.data.id || '-'}</span></p>
            <p className="text-sm font-black text-gray-700">{isAr ? 'العميل' : 'Client'}: <span className="font-normal">{section.data.clientName || '-'}</span></p>
            <p className="text-sm font-black text-gray-700">{isAr ? 'التاريخ' : 'Date'}: <span className="font-normal">{section.data.date || section.data.registrationDate || '-'}</span></p>
            <p className="text-sm font-black text-gray-700">{isAr ? 'الإجمالي' : 'Total'}: <span className="font-normal">{section.data.total || section.data.amount || '-'}</span></p>
            <div className="grid grid-cols-1 gap-2">
              {(section.data.items || []).map((item: any, idx: number) => (
                <div key={`quotation-item-${idx}`} className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-sm font-black text-gray-700">{item.itemName || item.name || '-'}</p>
                  <p className="text-xs text-gray-500">{isAr ? 'الكمية' : 'Qty'}: {item.quantity || item.qty || '-'}</p>
                </div>
              ))}
            </div>
          </div>
        );
      case 'order':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-gray-400">{isAr ? 'رقم الطلبية' : 'Order ID'}</p>
                <p className="font-black text-gray-700">{section.data.quotationId || section.data.id}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-widest text-gray-400">{isAr ? 'العميل' : 'Client'}</p>
                <p className="font-black text-gray-700">{section.data.clientName || '-'}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-gray-400">{isAr ? 'تاريخ التسجيل' : 'Registration Date'}</p>
                <p className="font-black text-gray-700">{section.data.registrationDate || '-'}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-widest text-gray-400">{isAr ? 'تاريخ التسليم' : 'Delivery Date'}</p>
                <p className="font-black text-gray-700">{section.data.deliveryDate || '-'}</p>
              </div>
            </div>
            <div className="space-y-2">
              {(section.data.items || []).map((item: any, idx: number) => (
                <div key={`order-item-${idx}`} className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-sm font-black text-gray-700">{item.itemName || item.name || '-'}</p>
                  <p className="text-xs text-gray-500">{isAr ? 'الكمية' : 'Qty'}: {item.quantity || item.qty || '-'}</p>
                </div>
              ))}
            </div>
          </div>
        );
      case 'request':
      case 'purchase-order':
        return (
          <div className="space-y-4">
            <p className="text-sm font-black text-gray-700">{isAr ? 'رقم الطلب' : 'Request/PO'}: <span className="font-normal">{section.data.id || section.data.requestNumber || section.data.orderNumber || '-'}</span></p>
            <p className="text-sm font-black text-gray-700">{isAr ? 'العميل' : 'Supplier'}: <span className="font-normal">{section.data.supplier || section.data.clientName || section.data.vendor || '-'}</span></p>
            <div className="grid grid-cols-1 gap-2">
              {(section.data.items || []).map((item: any, idx: number) => (
                <div key={`req-item-${idx}`} className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-sm font-black text-gray-700">{item.itemName || item.name || '-'}</p>
                  <p className="text-xs text-gray-500">{isAr ? 'الكمية' : 'Qty'}: {item.quantity || item.qty || '-'}</p>
                </div>
              ))}
            </div>
          </div>
        );
      case 'cost':
        return (
          <div className="space-y-4">
            <p className="text-sm font-black text-gray-700">{isAr ? 'المنتج' : 'Product'}: <span className="font-normal">{section.data.productName || '-'}</span></p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-gray-400">{isAr ? 'تكلفة المواد' : 'Material Cost'}</p>
                <p className="font-black text-gray-700">{section.data.materialCost || '-'}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-widest text-gray-400">{isAr ? 'تكلفة العمالة' : 'Labor Cost'}</p>
                <p className="font-black text-gray-700">{section.data.laborCost || '-'}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-gray-400">{isAr ? 'التكاليف العامة' : 'Overhead'}</p>
                <p className="font-black text-gray-700">{section.data.overheadFixed || 0}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-widest text-gray-400">{isAr ? 'التعديلات اليدوية' : 'Manual Adjustments'}</p>
                <p className="font-black text-gray-700">{section.data.manualAdjustments?.reduce((sum: number, adj: any) => sum + (adj.amount || 0), 0) || 0}</p>
              </div>
            </div>
          </div>
        );
      case 'invoice':
        return (
          <div className="space-y-3">
            <p className="text-sm font-black text-gray-700">{isAr ? 'رقم الفاتورة' : 'Invoice #'}: <span className="font-normal">{section.data.invoiceNumber || '-'}</span></p>
            <p className="text-sm font-black text-gray-700">{isAr ? 'العميل' : 'Client'}: <span className="font-normal">{section.data.clientName || '-'}</span></p>
            <p className="text-sm font-black text-gray-700">{isAr ? 'التاريخ' : 'Date'}: <span className="font-normal">{section.data.date || section.data.registrationDate || '-'}</span></p>
            <p className="text-sm font-black text-gray-700">{isAr ? 'الإجمالي' : 'Total'}: <span className="font-normal">{section.data.total || section.data.amount || '-'}</span></p>
          </div>
        );
      case 'delivery-notes':
        return (
          <div className="space-y-4">
            {section.data.map((note: any, idx: number) => (
              <div key={`delivery-note-${idx}`} className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <p className="text-sm font-black text-gray-700">{note.noteNumber || note.id || `${isAr ? 'ملاحظة' : 'Note'} ${idx + 1}`}</p>
                <p className="text-xs text-gray-500">{note.date || note.createdAt || '-'}</p>
                <p className="text-sm text-gray-600">{note.notes || note.description || '-'}</p>
              </div>
            ))}
          </div>
        );
      default:
        return (
          <div className="text-sm text-gray-500">
            {isAr ? 'لا توجد تفاصيل لعرضها' : 'No details available to display.'}
          </div>
        );
    }
  }, [isAr]);

  const handleSaveEditedMachine = useCallback(async () => {
    if (!selectedMachine) return;
    const sectionId = machineForm.sectionId || selectedMachine.sectionId;
    const sourceSection = sections.find(s => s.id === selectedMachine.sectionId);
    const targetSection = sections.find(s => s.id === sectionId) || sourceSection;
    if (!sourceSection || !targetSection) return;

    const updatedMachine = {
      ...selectedMachine,
      name: machineForm.name.trim(),
      type: machineForm.type.trim(),
      model: machineForm.model.trim() || undefined,
      origin: machineForm.origin.trim() || undefined,
      receiptDate: machineForm.receiptDate,
      operatingCostPerHour: Number.isFinite(machineForm.operatingCostPerHour) ? machineForm.operatingCostPerHour : undefined,
      price: machineForm.price !== undefined ? machineForm.price : undefined,
      productionCapacity: machineForm.productionCapacity.trim(),
      status: machineForm.status,
      image: machineForm.image || undefined,
      technicalSpecs: (machineForm.technicalSpecs || []).filter(s => s.key || s.value),
      technicalSpecsDescription: machineForm.technicalSpecsDescription || undefined,
      commonUsages: (machineForm.commonUsages || []).filter(s => s.key || s.value),
      commonUsagesDescription: machineForm.commonUsagesDescription || undefined
    };

    try {
      const updatedSourceMachines = (sourceSection.machines || []).filter((m: any) => m.id !== selectedMachine.id);
      if (targetSection.id !== sourceSection.id) {
        await saveSection({
          ...sourceSection,
          machines: updatedSourceMachines
        });
        await saveSection({
          ...targetSection,
          machines: [...(targetSection.machines || []), updatedMachine]
        });
      } else {
        await saveSection({
          ...sourceSection,
          machines: [...updatedSourceMachines, updatedMachine]
        });
      }

      toast.success(t('common.savedSuccessfully'));
      handleCloseMachineModal();
    } catch (error) {
      toast.error(isAr ? 'فشل حفظ الماكينة' : 'Failed to save machine');
    }
  }, [selectedMachine, machineForm, sections, saveSection, t, handleCloseMachineModal, isAr]);

  const handleSaveNewMachine = async () => {
    if (!newMachineForm.name.trim() || !sections.length) return;
    const section = sections.find(s => s.id === selectedSectionId) || sections[0];
    if (!section) return;

    const newMachine = {
      id: generateId(),
      name: newMachineForm.name.trim(),
      type: newMachineForm.type.trim(),
      status: newMachineForm.status,
      productionCapacity: newMachineForm.productionCapacity.trim(),
      model: newMachineForm.model.trim() || undefined,
      origin: newMachineForm.origin.trim() || undefined,
      receiptDate: newMachineForm.receiptDate,
      operatingCostPerHour: Number.isFinite(newMachineForm.operatingCostPerHour) ? newMachineForm.operatingCostPerHour : undefined,
      price: newMachineForm.price !== undefined ? newMachineForm.price : undefined,
      image: newMachineForm.image || undefined,
      technicalSpecs: (newMachineForm.technicalSpecs || []).filter(s => s.key || s.value),
      technicalSpecsDescription: newMachineForm.technicalSpecsDescription || undefined,
      commonUsages: (newMachineForm.commonUsages || []).filter(s => s.key || s.value),
      commonUsagesDescription: newMachineForm.commonUsagesDescription || undefined,
      createdBy: user?.id
    };

    try {
      await saveSection({
        ...section,
        machines: [...(section.machines || []), newMachine]
      });
      toast.success(t('common.savedSuccessfully'));
      setShowAddMachineModal(false);
      resetMachineForm();
    } catch (error) {
      toast.error('Failed to save machine');
    }
  };

  const pdfRef = useRef<HTMLDivElement>(null);
  const reportContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveTabLocal(initialTab);
  }, [initialTab]);

  // Listen for openMachineModal events from section modal and open edit modal
  useEffect(() => {
    const handler = (e: any) => {
      const detail = e?.detail;
      if (!detail) return;
      // detail may contain machine object and sectionId
      setSelectedMachine({ ...detail, section: sections.find(s => s.id === detail.sectionId)?.name || detail.section || '' });
      setMachineForm({
        id: detail.id || '',
        name: detail.name || '',
        type: detail.type || '',
        model: detail.model || '',
        origin: detail.origin || '',
        receiptDate: detail.receiptDate || new Date().toISOString().split('T')[0],
        operatingCostPerHour: detail.operatingCostPerHour || 0,
        price: detail.price || 0,
        productionCapacity: detail.productionCapacity || '',
        status: detail.status || 'working',
        image: detail.image || '',
        sectionId: detail.sectionId || sections.find(s => s.name === detail.section)?.id || 'all',
        technicalSpecs: detail.technicalSpecs || [{ key: '', value: '' }],
        technicalSpecsDescription: detail.technicalSpecsDescription || '',
        commonUsages: detail.commonUsages || [{ key: '', value: '' }],
        commonUsagesDescription: detail.commonUsagesDescription || ''
      });
      setMachineModalMode('edit');
    };
    window.addEventListener('openMachineModal', handler as any);
    return () => window.removeEventListener('openMachineModal', handler as any);
  }, [sections]);

  const orderHasSectionActivityInRange = useCallback((order: any, sectionId?: string) => {
    return (order.items || []).some((item: any) => {
      const itemSections: string[] = item.sections || [];
      const sectionsToCheck = sectionId
        ? itemSections.includes(sectionId) ? [sectionId] : []
        : itemSections;
      return sectionsToCheck.some(section =>
        sectionWorkedInRange(item, section, startDate, endDate)
      );
    });
  }, [endDate, startDate]);

  // حساب إحصائيات أقسام الإنتاج للفترة المختارة
  const factorySectionsStats = useMemo(() => {
    if (activeTab !== 'factory_sections') return [];

    let filtered = operationOrders.filter((order: any) =>
      orderHasSectionActivityInRange(
        order,
        selectedSectionId === 'all' ? undefined : selectedSectionId
      )
    );
    
    // Apply section filter
    if (selectedSectionId !== 'all') {
      filtered = filtered.filter((order: any) => 
        order.items.some((item: any) => item.sections?.includes(selectedSectionId))
      );
    }

    return [...filtered].sort((a: any, b: any) => {
      let comparison = 0;
      if (sortBy === 'date') comparison = a.registrationDate.localeCompare(b.registrationDate);
      if (sortBy === 'name') comparison = a.clientName.localeCompare(b.clientName);
      if (sortBy === 'status') comparison = a.status.localeCompare(b.status);
      if (sortOrder === 'asc') return comparison;
      if (sortOrder === 'desc') return -comparison;
      return sortBy === 'date' ? -comparison : comparison;
    });
  }, [activeTab, operationOrders, orderHasSectionActivityInRange, sortBy, sortOrder, selectedSectionId]);

  // حساب إحصائيات الموظفين للفترة المختارة
  const employeeStats = useMemo(() => {
    if (activeTab !== 'employees') return [];

    const stats: EmployeeDailyReportItem[] = [];
    const rangeAttendance = isAllTime
      ? attendance
      : attendance.filter(a => a.date >= startDate && a.date <= endDate);

    rangeAttendance.forEach(att => {
      // Skip absent employees
      if (att.status === 'absent') return;
      
      const emp = employees.find(e => e.id === att.employeeId);
      if (!emp) return;

      // Collect all unique sections for this employee today
      const sectionsWorked = new Set<string>();
      
      // Regular shift section
      const regularSectionId = att.assignedSectionId || emp.sectionId;
      if (regularSectionId) sectionsWorked.add(regularSectionId);
      
      // Overtime section
      if (att.overtimeSectionId) sectionsWorked.add(att.overtimeSectionId);

      sectionsWorked.forEach(sectionId => {
        const relevantOrders = operationOrders.filter(order => {
          return order.items.some(item =>
            (item.sections || []).includes(sectionId) &&
            technicianWorkedOnSectionInRange(item, sectionId, emp.id, att.date, att.date)
          );
        });
        
        let foundOrder = false;
        relevantOrders.forEach(order => {
          const employeeWorkedOnItem = order.items.some(item =>
            (item.sections || []).includes(sectionId) &&
            technicianWorkedOnSectionInRange(item, sectionId, emp.id, att.date, att.date)
          );
          if (employeeWorkedOnItem) {
            foundOrder = true;
            const id = `${emp.id}-${order.id}-${sectionId}-${att.date}`;
            const existing = stats.find(s => s.id === id);

            if (!existing) {
              // Determine overtime for this specific section row
              // If overtimeSectionId is set, only show overtime on that section's row
              // If not set, show it on the regular section's row
              let overtimeToShow = 0;
              if (att.overtimeSectionId) {
                overtimeToShow = (sectionId === att.overtimeSectionId) ? att.overtimeHours : 0;
              } else {
                overtimeToShow = (sectionId === regularSectionId) ? att.overtimeHours : 0;
              }

              const section = sections.find(s => s.id === sectionId);
              const sectionName = section ? (isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)) : sectionId;

              stats.push({
                id,
                employeeName: emp.name,
                sectionName,
                orderId: order.orderNumber || order.id,
                quotationId: order.quotationId,
                clientName: order.clientName,
                representative: order.representative,
                status: att.status === 'present'
                  ? t('reports.workingOnDuty')
                  : att.status === 'late'
                    ? t('late')
                    : t('exc'),
                orderStatus: order.status,
                overtime: overtimeToShow,
                hours: att.hours,
                date: att.date
              });
            }
          }
        });

        if (!foundOrder && att.status === 'present') {
          const id = `${emp.id}-idle-${sectionId}-${att.date}`;
          if (!stats.find(s => s.id === id)) {
            let overtimeToShow = 0;
            if (att.overtimeSectionId) {
              overtimeToShow = (sectionId === att.overtimeSectionId) ? att.overtimeHours : 0;
            } else {
              overtimeToShow = (sectionId === regularSectionId) ? att.overtimeHours : 0;
            }

            const section = sections.find(s => s.id === sectionId);
            const sectionName = section ? (isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)) : sectionId;

            stats.push({
              id,
              employeeName: emp.name,
              sectionName,
              orderId: '-',
              clientName: '-',
              status: t('reports.presentIdle'),
              overtime: overtimeToShow,
              hours: att.hours,
              date: att.date
            });
          }
        }
      });
    });

    return [...stats].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'date') comparison = (a.date || '').localeCompare(b.date || '');
      if (sortBy === 'name') comparison = a.employeeName.localeCompare(b.employeeName);
      if (sortBy === 'status') comparison = a.status.localeCompare(b.status);
      if (sortOrder === 'asc') return comparison;
      if (sortOrder === 'desc') return -comparison;
      return sortBy === 'date' ? -comparison : comparison;
    });
  }, [activeTab, attendance, startDate, endDate, isAllTime, employees, operationOrders, sections, orderHasSectionActivityInRange, t, isAr, sortBy, sortOrder]);

  const getReportData = useCallback(() => {
    let reportData: any = {
      title: activeTab === 'factory_sections' ? t('reports.productionReports') : 
             activeTab === 'employees' ? t('reports.employeeReports') :
             activeTab === 'overtime' ? t('reports.overtimeReports') :
             activeTab === 'machine_operation' ? t('reports.machineOperationReports') :
             t('reports.machineStatusReports'),
      subtitle: isAllTime ? (isAr ? 'بيانات كل الفترات' : 'All periods') : startDate === endDate ? `${t('reports.dataForDay')} ${startDate}` : `${t('reports.dataFromTo')} ${startDate} ${t('common.to')} ${endDate}`,
      columns: [],
      rows: []
    };

    if (activeTab === 'factory_sections') {
      reportData.columns = [t('reports.orderNumber'), t('reports.client'), t('reports.date'), t('reports.deptsAndProgress'), t('reports.isOvertime'), t('reports.status')];
      reportData.rows = factorySectionsStats.map(o => {
        const activeSectionsInRange: string[] = [];
        let hasOvertime = false;
        
        o.items.forEach(item => {
          (item.sections || []).forEach(sectionId => {
            if (!sectionWorkedInRange(item, sectionId, startDate, endDate)) return;
            if (!activeSectionsInRange.includes(sectionId)) activeSectionsInRange.push(sectionId);

            if (overtimeHistory.some(session =>
              session.date >= startDate && session.date <= endDate &&
              technicianWorkedOnSectionDuring(
                item,
                sectionId,
                session.employeeId,
                session.startTime,
                session.endTime
              )
            )) {
              hasOvertime = true;
            }
          });
        });
        const sectionDetails = activeSectionsInRange.map(sectionId => {
          const section = sections.find(s => s.id === sectionId || s.name === sectionId);
          const sectionName = section ? (isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)) : sectionId;
          return `(${sectionName} - ${calculateSectionProgress(o, sectionId).toFixed(0)}%)`;
        }).join(' | ');
        return [
          o.quotationId || o.id, 
          o.clientName, 
          o.registrationDate, 
          sectionDetails || '-', 
          hasOvertime ? t('reports.yes') : t('reports.no'),
          o.status
        ];
      });
    } else if (activeTab === 'machines') {
      reportData.columns = [
        t('reports.machineName'),
        t('reports.department'),
        t('reports.model'),
        t('reports.origin'),
        t('reports.receiptDate'),
        t('reports.totalOpHours'),
        t('reports.status'),
        t('reports.capacity')
      ];
      
      const machineList: any[] = [];
      sections.forEach(section => {
        section.machines?.forEach(machine => {
          const hasPendingMaintenance = maintenanceRequests.some(
            req => req.machineName === machine.name && req.department === section.name && req.status === 'pending'
          );
          const status = hasPendingMaintenance ? 'maintenance' : machine.status;
          
          let totalMinutes = 0;
          operationOrders.forEach(order => {
            order.items.forEach(item => {
              if (item.machineAssignmentsPerSection) {
                Object.entries(item.machineAssignmentsPerSection).forEach(([sectionId, machines]) => {
                  const assignment = (machines as any)[machine.id] || (machines as any)[machine.name];
                  if (assignment?.workMinutes) {
                    const timestamp = item.actualEndTimestampPerSection?.[sectionId] || 
                                     item.actualStartTimestampPerSection?.[sectionId] || 
                                     order.registrationTimestamp;
                    
                    if (startDate && endDate && timestamp) {
                      const recordDate = toLocalDay(timestamp);
                      if (recordDate < startDate || recordDate > endDate) return;
                    }
                    totalMinutes += assignment.workMinutes;
                  }
                });
              }
            });
          });

          machineList.push([
            machine.name,
            section.name,
            machine.model || '-',
            machine.origin || '-',
            machine.receiptDate || '-',
            (totalMinutes / 60).toFixed(2),
            status === 'working' ? t('reports.working') : status === 'maintenance' ? t('reports.maintenance') : t('reports.notWorking'),
            machine.productionCapacity
          ]);
        });
      });
      reportData.rows = machineList;
    } else if (activeTab === 'machine_operation') {
      reportData.columns = [
        t('reports.machine'),
        t('reports.department'),
        t('reports.client'),
        t('reports.orderNumber'),
        t('reports.item'),
        t('reports.operatingHours'),
        t('reports.date')
      ];
      
      const records: any[] = [];
      operationOrders.forEach(order => {
        order.items.forEach(item => {
          if (item.machineAssignmentsPerSection) {
            Object.entries(item.machineAssignmentsPerSection).forEach(([sectionId, machines]) => {
              const section = sections.find(s => s.name === sectionId || s.id === sectionId);
              const sectionName = section?.name || sectionId;
              const timestamp = item.actualEndTimestampPerSection?.[sectionId] || 
                               item.actualStartTimestampPerSection?.[sectionId] || 
                               order.registrationTimestamp;

              if (!timestamp) return;
              const recordDate = new Date(timestamp);

              const recordDateStr = toLocalDay(recordDate);
              const include = recordDateStr >= startDate && recordDateStr <= endDate;

              if (!include) return;

              Object.entries(machines).forEach(([machineId, assignment]) => {
                if (assignment.workMinutes && assignment.workMinutes > 0) {
                  let machineName = machineId;
                  sections.forEach(s => {
                    const m = s.machines?.find(m => m.id === machineId || m.name === machineId);
                    if (m) machineName = m.name;
                  });

                  records.push([
                    machineName,
                    sectionName,
                    order.clientName,
                    order.orderNumber || order.id.slice(0, 8),
                    item.quantity ? `${item.quantity}×${item.itemName}` : item.itemName,
                    (assignment.workMinutes / 60).toFixed(2),
                    format(recordDate, 'yyyy/MM/dd HH:mm')
                  ]);
                }
              });
            });
          }
        });
      });
      reportData.rows = records;
    } else if (activeTab === 'overtime') {
      const relevantOvertime = overtimeHistory.filter(session => session.date >= startDate && session.date <= endDate);
      const overtimeProduction = operationOrders.filter(order => {
        return order.items.some(item => {
          return (item.sections || []).some(sectionId =>
            relevantOvertime.some(session =>
              technicianWorkedOnSectionDuring(
                item,
                sectionId,
                session.employeeId,
                session.startTime,
                session.endTime
              )
            )
          );
        });
      });

      reportData.columns = [t('reports.orderNumber'), t('reports.client'), t('reports.date'), t('reports.deptsInOT'), t('reports.status')];
      reportData.rows = overtimeProduction.map(o => {
        const activeSectionsInOT: string[] = [];
        o.items.forEach(item => {
          (item.sections || []).forEach(sectionId => {
            const wasInOT = relevantOvertime.some(session =>
              technicianWorkedOnSectionDuring(
                item,
                sectionId,
                session.employeeId,
                session.startTime,
                session.endTime
              )
            );
            if (wasInOT && !activeSectionsInOT.includes(sectionId)) {
              activeSectionsInOT.push(sectionId);
            }
          });
        });
        const sectionDetails = activeSectionsInOT.map(sectionId => {
          const section = sections.find(s => s.id === sectionId || s.name === sectionId);
          const sectionName = section ? (isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)) : sectionId;
          return `(${sectionName} - ${calculateSectionProgress(o, sectionId).toFixed(0)}%)`;
        }).join(' | ');
        return [o.quotationId || o.id, o.clientName, o.registrationDate, sectionDetails || '-', o.status];
      });
    } else {
      reportData.columns = [t('reports.date'), t('reports.employee'), t('reports.department'), t('reports.order'), t('reports.employeeStatus'), t('reports.ot'), t('reports.hours')];
      reportData.rows = employeeStats.map(s => [
        s.date,
        s.employeeName,
        s.sectionName,
        s.orderId,
        s.status,
        s.overtime || 0,
        s.hours || 0
      ]);
    }

    return reportData;
  }, [activeTab, startDate, endDate, factorySectionsStats, overtimeHistory, operationOrders, employeeStats, t, sections, maintenanceRequests]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        refreshEmployees(),
        refreshAttendance(),
        refreshOperationOrders(),
        refreshSections(),
        refreshPurchaseRequests(),
        refreshPurchaseOrders(),
        refreshCostSheets(),
        refreshQuotations(),
        refreshMaintenanceRequests(),
        refreshOvertimeHistory()
      ]);
    } catch (error) {
      console.error('Reports refresh failed:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [refreshEmployees, refreshAttendance, refreshOperationOrders, refreshSections, refreshPurchaseRequests, refreshPurchaseOrders, refreshCostSheets, refreshQuotations, refreshMaintenanceRequests, refreshOvertimeHistory]);

  const handleExportToPDF = useCallback(async () => {
    soundService.playActive();
    const reportData = getReportData();
    try {
      const blob = await reportService.generateGenericReport(
        reportData.title,
        reportData.subtitle,
        reportData.columns,
        reportData.rows,
        null,
        settings,
        isAr,
        user || undefined
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Report_${activeTab}_${startDate}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(t('common.success'));
      soundService.playSuccess();
    } catch (error) {
      console.error(error);
      toast.error(t('common.error'));
      soundService.playError();
    }
  }, [getReportData, isAr, settings, activeTab, startDate, t, user]);

  const exportExcelActionRef = useRef<() => void>(() => undefined);

  const handlePrintReport = useCallback(() => {
    soundService.playActive();
    const reportData = getReportData();

    setPreviewData({
      type: 'report',
      data: reportData,
      title: isAr ? `معاينة التقرير: ${reportData.title}` : `Preview Report: ${reportData.title}`,
      previousTab: 'reports',
      onExportExcel: () => exportExcelActionRef.current(),
      onDownload: async () => {
        try {
          const blob = await reportService.generateGenericReport(
            reportData.title,
            reportData.subtitle,
            reportData.columns,
            reportData.rows,
            null,
            settings,
            isAr,
            user || undefined
          );
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `Report_${activeTab}_${startDate}.pdf`;
          link.click();
          URL.revokeObjectURL(url);
          toast.success(t('common.success'));
          soundService.playSuccess();
        } catch (error) {
          console.error(error);
          toast.error(t('common.error'));
          soundService.playError();
        }
      }
    });
  }, [getReportData, isAr, setPreviewData, settings, activeTab, startDate, t, user]);

  const handleSendEmail = useCallback(async () => {
    // Determine default manager email based on active tab
    let defaultEmail = settings.reportManagerEmail || '';
    
    if (activeTab === 'factory_sections') {
      defaultEmail = (settings as any).planningManagerEmail || defaultEmail;
    } else if (activeTab === 'employees' || activeTab === 'overtime') {
      defaultEmail = (settings as any).hrManagerEmail || defaultEmail;
    } else if (activeTab === 'machine_operation' || activeTab === 'machines') {
      defaultEmail = (settings as any).executiveManagerEmail || defaultEmail;
    }

    // Include linked emails for reports
    const linkedEmails = settings.linkedEmails?.['reports'] || [];
    const allRecipients = Array.from(new Set([
      ...(defaultEmail ? [defaultEmail] : []),
      ...linkedEmails
    ])).filter(Boolean).join(',');

    const recipientEmail = await prompt({
      title: isAr ? 'إرسال التقرير بالبريد الإلكتروني' : 'Send Report via Email',
      message: isAr 
        ? `هل تريد إرسال التقرير إلى بريد المدير المسجل؟ يمكنك تأكيد البريد أو تغييره أدناه:` 
        : `Do you want to send the report to the registered manager email? You can confirm or change it below:`,
      placeholder: isAr ? 'البريد الإلكتروني' : 'Email Address',
      initialValue: allRecipients,
      required: true
    });

    if (!recipientEmail) return;

    try {
      toast.loading(isAr ? 'جاري إنشاء التقرير وإرساله...' : 'Generating and sending report...');
      
      const reportData = getReportData();
      const blob = await reportService.generateGenericReport(
        reportData.title,
        reportData.subtitle,
        reportData.columns,
        reportData.rows,
        null,
        settings,
        isAr,
        user || undefined
      );

      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onloadend = async () => {
        const base64Data = reader.result as string;
        const base64Content = base64Data.split(',')[1];

        const success = await sendAutomatedEmail({
          to: recipientEmail,
          subject: isAr ? `تقرير ${t(`reports.${activeTab === 'factory_sections' ? 'productionReports' : activeTab === 'employees' ? 'employeeReports' : activeTab === 'overtime' ? 'overtimeReports' : activeTab === 'machine_operation' ? 'machineOperationReports' : 'machineStatusReports'}`)} - ${startDate}` : `${t(`reports.${activeTab === 'factory_sections' ? 'productionReports' : activeTab === 'employees' ? 'employeeReports' : activeTab === 'overtime' ? 'overtimeReports' : activeTab === 'machine_operation' ? 'machineOperationReports' : 'machineStatusReports'}`)} Report - ${startDate}`,
          body: isAr ? `مرفق تقرير للفترة من ${startLabel} إلى ${endLabel}` : `Attached is the report from ${startLabel} to ${endLabel}`,
          attachments: [
            {
              filename: `Report_${activeTab}_${startDate}.pdf`,
              content: base64Content,
              encoding: 'base64',
              contentType: 'application/pdf'
            }
          ]
        });

        toast.dismiss();
        if (success) {
          toast.success(isAr ? 'تم إرسال التقرير بنجاح' : 'Report sent successfully');
          soundService.playSuccess();
        } else {
          toast.error(isAr ? 'فشل إرسال التقرير' : 'Failed to send report');
          soundService.playError();
        }
      };
    } catch (error) {
      console.error('Error sending report email:', error);
      toast.dismiss();
      toast.error(isAr ? 'حدث خطأ أثناء إرسال التقرير' : 'Error sending report');
      soundService.playError();
    }
  }, [activeTab, settings, isAr, prompt, startDate, endDate, sendAutomatedEmail, t, getReportData]);

  const handleExportToExcel = useCallback(() => {
    let wsData: any[] = [];
    let fileName = "";
    let sheetName = "Report";

    const headerStyle = {
      fill: { fgColor: { rgb: "4F81BD" } },
      font: { color: { rgb: "FFFFFF" }, bold: true },
      alignment: { horizontal: "center", vertical: "center" },
      border: {
        top: { style: "thin", color: { rgb: "000000" } },
        bottom: { style: "thin", color: { rgb: "000000" } },
        left: { style: "thin", color: { rgb: "000000" } },
        right: { style: "thin", color: { rgb: "000000" } }
      }
    };

    if (activeTab === 'factory_sections') {
      wsData = factorySectionsStats.map(order => {
        const activeSectionsInRange: string[] = [];
        let hasOvertime = false;

        order.items.forEach(item => {
          (item.sections || []).forEach(sectionId => {
            if (!sectionWorkedInRange(item, sectionId, startDate, endDate)) return;
            if (!activeSectionsInRange.includes(sectionId)) activeSectionsInRange.push(sectionId);
            if (overtimeHistory.some(session =>
              session.date >= startDate && session.date <= endDate &&
              technicianWorkedOnSectionDuring(
                item,
                sectionId,
                session.employeeId,
                session.startTime,
                session.endTime
              )
            )) {
              hasOvertime = true;
            }
          });
        });

        const sectionDetails = activeSectionsInRange.map(sectionId => {
          const section = sections.find(s => s.id === sectionId || s.name === sectionId);
          const sectionName = section ? (isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)) : sectionId;
          const progress = calculateSectionProgress(order, sectionId);
          return `(${sectionName} - ${progress.toFixed(0)}%)`;
        }).join('\n');

        const itemsDetails = (order.items || []).map((item: any) => {
          if (item.quantity != null && item.quantity !== '') {
            return `${item.quantity} × ${item.itemName}`;
          }
          return item.itemName;
        }).join('\n');
        
        return {
          [isAr ? 'عرض السعر' : 'Quotation']: order.quotationId || `#${order.id}`,
          [isAr ? 'العميل' : 'Client']: order.clientName,
          [isAr ? 'المندوب' : 'Representative']: order.representative || '-',
          [isAr ? 'التاريخ' : 'Date']: order.registrationDate,
          [isAr ? 'تاريخ التسليم' : 'Delivery Date']: order.deliveryDate || '-',
          [isAr ? 'الصنف' : 'Item']: itemsDetails || '-',
          [isAr ? 'الأقسام النشطة ونسبة التنفيذ' : 'Active Depts & Progress']: sectionDetails || '-',
          [isAr ? 'الحالة' : 'Status']: getStatusInfo(order.status).label
        };
      });
      fileName = `Factory_Sections_Report_${startLabel}_to_${endLabel}.xlsx`;
      sheetName = isAr ? 'تقارير الإنتاج' : 'Production Reports';
    } else if (activeTab === 'overtime') {
      const relevantOvertime = overtimeHistory.filter(session => session.date >= startDate && session.date <= endDate);
      
      wsData = relevantOvertime.map(ot => {
        const linkedOrders = operationOrders.filter(order => {
          return order.items.some((item: any) =>
            (item.sections || []).some((sectionId: string) =>
              sectionWorkedInRange(item, sectionId, ot.date, ot.date)
            )
          );
        });

        return {
          [isAr ? 'الموظف' : 'Employee']: ot.employeeName,
          [isAr ? 'عرض السعر' : 'Quotation']: linkedOrders.length > 0 ? linkedOrders.map(o => o.quotationId || `#${o.id}`).join(', ') : '-',
          [isAr ? 'العميل' : 'Client']: linkedOrders.length > 0 ? Array.from(new Set(linkedOrders.map(o => o.clientName))).join(', ') : '-',
          [isAr ? 'المندوب' : 'Representative']: linkedOrders.length > 0 ? Array.from(new Set(linkedOrders.map(o => o.representative || '-'))).join(', ') : '-',
          [isAr ? 'التاريخ' : 'Date']: ot.date,
          [isAr ? 'البداية' : 'Start']: format(new Date(ot.startTime), 'HH:mm'),
          [isAr ? 'النهاية' : 'End']: format(new Date(ot.endTime), 'HH:mm'),
          [isAr ? 'المدة' : 'Duration']: `${((ot.endTime - ot.startTime) / (1000 * 60 * 60)).toFixed(1)} ${isAr ? 'ساعة' : 'hrs'}`
        };
      });
      
      fileName = `Overtime_Report_${startLabel}_to_${endLabel}.xlsx`;
      sheetName = isAr ? 'تقارير الإضافي' : 'Overtime Reports';
    } else if (activeTab === 'machines') {
      const machineRows: any[] = [];
      const groupedMachineRows = new Map<string, any[]>();

      sections.forEach(section => {
        section.machines?.forEach(machine => {
          const hasPendingMaintenance = maintenanceRequests.some(
            req => req.machineName === machine.name && req.department === section.name && req.status === 'pending'
          );
          const status = hasPendingMaintenance ? 'maintenance' : machine.status;

          let totalMinutes = 0;
          operationOrders.forEach(order => {
            order.items.forEach(item => {
              if (item.machineAssignmentsPerSection) {
                Object.entries(item.machineAssignmentsPerSection).forEach(([sectionId, machines]) => {
                  const assignment = machines[machine.id] || machines[machine.name];
                  if (assignment?.workMinutes) {
                    const timestamp = item.actualEndTimestampPerSection?.[sectionId] || 
                                     item.actualStartTimestampPerSection?.[sectionId] || 
                                     order.registrationTimestamp;

                    if (startDate && endDate && timestamp) {
                      const recordDate = toLocalDay(timestamp);
                      if (recordDate < startDate || recordDate > endDate) return;
                    }

                    totalMinutes += assignment.workMinutes;
                  }
                });
              }
            });
          });

          const row = {
            '#': machineRows.length + 1,
            [isAr ? 'صورة الماكينة' : 'Machine Image']: machine.image || '',
            [isAr ? 'القسم' : 'Section']: section.name,
            [isAr ? 'اسم الماكينة' : 'Machine Name']: machine.name,
            [isAr ? 'الحالة' : 'Status']: status === 'working' ? (isAr ? 'تعمل' : 'Working') : status === 'maintenance' ? (isAr ? 'صيانة' : 'Maintenance') : (isAr ? 'لا تعمل' : 'Not Working'),
            [isAr ? 'إجمالي ساعات العمل' : 'Total Work Hours']: (totalMinutes / 60).toFixed(2),
            [isAr ? 'المواصفات الفنية' : 'Technical Specs']: machine.technicalSpecs && machine.technicalSpecs.length > 0 ? machine.technicalSpecs.map((s: any) => `${s.key}: ${s.value}`).join('\n') : (machine.technicalSpecsDescription || '-'),
            [isAr ? 'الاستخدامات الشائعة' : 'Common Usages']: machine.commonUsages && machine.commonUsages.length > 0 ? machine.commonUsages.map((s: any) => `${s.key}: ${s.value}`).join('\n') : (machine.commonUsagesDescription || '-')
          };
          machineRows.push(row);
          const sectionName = section.name;
          if (!groupedMachineRows.has(sectionName)) groupedMachineRows.set(sectionName, []);
          groupedMachineRows.get(sectionName)?.push(row);
        });
      });

      wsData = machineRows;
      const sectionColumnName = isAr ? 'القسم' : 'Section';
      const mergeRanges = [] as Array<{ start: { row: number; col: number }; end: { row: number; col: number } }>;
      let currentExcelRow = 3;
      groupedMachineRows.forEach((rows) => {
        const sectionKeyIndex = Object.keys(wsData[0] || {}).indexOf(sectionColumnName);
        if (rows.length > 1 && sectionKeyIndex >= 0) {
          mergeRanges.push({
            start: { row: currentExcelRow, col: sectionKeyIndex + 1 },
            end: { row: currentExcelRow + rows.length - 1, col: sectionKeyIndex + 1 }
          });
        }
        currentExcelRow += rows.length;
      });
      fileName = `Machine_Status_Report_${new Date().toISOString().split('T')[0]}.xlsx`;
      sheetName = isAr ? 'حالة الماكينات' : 'Machine Status';
      reportingService.exportGenericToExcel(
        wsData,
        sheetName,
        fileName,
        settings.companyName,
        [],
        isAr,
        user?.username,
        [isAr ? 'صورة الماكينة' : 'Machine Image'],
        mergeRanges
      );
      soundService.playActive();
      return;
    } else if (activeTab === 'machine_operation') {
      wsData = [];
      operationOrders.forEach(order => {
        order.items.forEach((item: any) => {
          if (item.machineAssignmentsPerSection) {
            Object.entries(item.machineAssignmentsPerSection).forEach(([sectionId, machines]: [string, any]) => {
              const timestamp = item.actualEndTimestampPerSection?.[sectionId] || 
                                item.actualStartTimestampPerSection?.[sectionId] || 
                                order.registrationTimestamp;

              if (!timestamp) return;
              const recordDate = new Date(timestamp);
              const recordDateStr = toLocalDay(recordDate);
              const include = recordDateStr >= startDate && recordDateStr <= endDate;

              if (!include) return;

              Object.entries(machines).forEach(([machineId, assignment]: [string, any]) => {
                if (assignment.workMinutes && assignment.workMinutes > 0) {
                  let machineName = machineId;
                  sections.forEach(s => {
                    const m = s.machines?.find(m => m.id === machineId || m.name === machineId);
                    if (m) machineName = m.name;
                  });

                  wsData.push({
                    [isAr ? 'الماكينة' : 'Machine']: machineName,
                    [isAr ? 'أمر التشغيل' : 'Operation Order']: order.orderNumber || order.id.slice(0, 8),
                    [isAr ? 'التاريخ' : 'Date']: format(recordDate, 'yyyy-MM-dd HH:mm'),
                    [isAr ? 'المدة' : 'Duration']: `${(assignment.workMinutes / 60).toFixed(1)} ${isAr ? 'ساعة' : 'hrs'}`
                  });
                }
              });
            });
          }
        });
      });
      fileName = `Machine_Operation_Report_${startLabel}_to_${endLabel}.xlsx`;
      sheetName = isAr ? 'تشغيل الماكينات' : 'Machine Operation';
    } else {
      wsData = employeeStats.map(s => ({
        [isAr ? 'الموظف' : 'Employee']: s.employeeName,
        [isAr ? 'القسم' : 'Section']: s.sectionName,
        [isAr ? 'عرض السعر' : 'Quotation']: s.quotationId || s.orderId,
        [isAr ? 'العميل' : 'Client']: s.clientName,
        [isAr ? 'المندوب' : 'Representative']: s.representative || '-',
        [isAr ? 'الحالة' : 'Status']: s.status,
        [isAr ? 'إضافي' : 'OT']: s.overtime || 0,
        [isAr ? 'التاريخ' : 'Date']: s.date
      }));
      fileName = `Employee_Report_${startLabel}_to_${endLabel}.xlsx`;
      sheetName = isAr ? 'تقارير الموظفين' : 'Employee Reports';
    }

    const finalFileName = fileName || `Report_${startLabel}_to_${endLabel}.xlsx`;
    const finalSheetName = sheetName || (isAr ? 'تقرير' : 'Report');
    const currentTab = activeTab as string;

    if (currentTab === 'machines') {
      return;
    }

    reportingService.exportGenericToExcel(
      wsData, 
      finalSheetName, 
      finalFileName, 
      settings.companyName, 
      [], 
      isAr,
      user?.username,
      currentTab === 'machines' ? [isAr ? 'صورة الماكينة' : 'Machine Image'] : undefined
    );
    soundService.playActive();
  }, [activeTab, factorySectionsStats, startDate, endDate, isAr, overtimeHistory, operationOrders, employeeStats, t, sections, maintenanceRequests, settings.companyName]);

  useEffect(() => {
    exportExcelActionRef.current = handleExportToExcel;
  }, [handleExportToExcel]);

  const subHeaderActions = useMemo(() => ({
    onPrint: handlePrintReport,
    onExportExcel: handleExportToExcel,
    onExportPDF: handleExportToPDF,
    sortFilter: {
      options: activeTab === 'factory_sections' || activeTab === 'employees' ? [
        { value: 'date', label: isAr ? 'التاريخ' : 'Date' },
        { value: 'name', label: isAr ? 'الاسم' : 'Name' },
        { value: 'status', label: isAr ? 'الحالة' : 'Status' }
      ] : [],
      value: sortBy,
      order: sortOrder,
      onValueChange: (value: string) => {
        if (value === 'date' || value === 'name' || value === 'status') setSortBy(value);
      },
      onOrderChange: setSortOrder
    }
  }), [activeTab, isAr, sortBy, sortOrder, setSortBy, setSortOrder, handleExportToExcel, handleExportToPDF, handlePrintReport]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActions);
    return () => setSubHeaderActions(undefined);
  }, [subHeaderActions, setSubHeaderActions]);

  const subHeaderContent = useMemo(() => {
    const machineFilterControls = (
      <div className="w-full">
        <div className="w-full rounded-[30px] bg-transparent p-0">
          <div className="flex items-center gap-2 w-full h-8">
            {/* البحث - في البداية */}
            <ExpandableSearch value={machineSearchQuery} onChange={setMachineSearchQuery} />

            <SubHeaderAddButton
              type="button"
              onClick={openAddMachineModal}
              title={t('addMachine')}
              aria-label={t('addMachine')}
            >
              <Plus size={16} />
            </SubHeaderAddButton>

            {/* فلاتر التاريخ */}
            <div className="flex items-center">
              <MachineDateFilter currentRange={machineLocalDateRange} onChange={(r) => setMachineLocalDateRange(r)} isAr={isAr} />
            </div>

            {/* فلتر الأقسام */}
            {(() => {
              const selectedSection = sections.find((section) => section.id === machineSectionFilter);
              const allSectionsLabel = isAr ? 'جميع الأقسام' : 'All Sections';
              const selectedLabel = machineSectionFilter === 'all' || !selectedSection
                ? allSectionsLabel
                : isAr
                  ? (selectedSection.nameAr || selectedSection.name)
                  : (selectedSection.nameEn || selectedSection.name);

              return (
                <div
                  className="fc-machine-section-filter-wrap relative h-[30px] shrink-0"
                  dir={isAr ? 'rtl' : 'ltr'}
                  title={selectedLabel}
                >
                  <div
                    aria-hidden="true"
                    data-filter-modified={machineSectionFilter !== 'all' ? 'true' : 'false'}
                    className="fc-filter-rectangle pointer-events-none flex h-full w-full items-center justify-between gap-2 px-2.5"
                  >
                    <span className="min-w-0 flex-1 truncate text-[10px] font-black">{selectedLabel}</span>
                    <ChevronDown size={14} className="shrink-0" />
                  </div>
                  <select
                    aria-label={isAr ? 'فلتر الأقسام' : 'Section filter'}
                    value={machineSectionFilter}
                    onChange={(e) => setMachineSectionFilter(e.target.value)}
                    className="fc-machine-section-filter absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  >
                    <option value="all">{allSectionsLabel}</option>
                    {sections.map((section) => (
                      <option key={section.id} value={section.id}>
                        {isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })()}

          </div>
        </div>
      </div>
    );

    return (
      <div className="w-full flex flex-col gap-2">
        {activeTab === 'machines' ? (
          <>
            {machineFilterControls}
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0 py-1">
            <DateRangeFilter 
              onRefresh={handleRefresh}
              isRefreshing={isRefreshing}
              showDateInputs={false}
            />
            <QuickDateFilter currentRange={{ from: dateRange.from, to: dateRange.to }} onChange={(r) => setDateRange(r)} />

            {activeTab === 'factory_sections' && sections.length > 0 && (
              <select
                value={selectedSectionId}
                onChange={(e) => { setSelectedSectionId(e.target.value); soundService.playActive(); }}
                className="px-4 py-2 rounded-lg bg-white/40 neu-inset text-[10px] font-bold text-gray-700 border border-white/20 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
              >
                <option value="all">{isAr ? 'الكل' : 'All'}</option>
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>
    );
  }, [isAr, startDate, endDate, setDateRange, handleRefresh, isRefreshing, activeTab, selectedSectionId, sections, machineLocalDateRange, machineSearchQuery, machineSectionFilter, openAddMachineModal]);

  useEffect(() => {
    setSubHeaderContent(subHeaderContent);
    return () => setSubHeaderContent(null);
  }, [subHeaderContent, setSubHeaderContent]);

  return (
    <>
      <div className={fullWidth ? 'w-full h-full pb-20' : 'space-y-8 pb-20'}>
        <div className={fullWidth ? 'w-full bg-transparent p-0 rounded-none border-0 shadow-none overflow-visible min-h-0' : 'neu-flat p-8 rounded-[45px] bg-white/60 border border-white/40 shadow-xl overflow-hidden min-h-[500px]'}>
        {!fullWidth && (
        <div className="flex items-center gap-4 mb-6">
          <div className={`p-3 rounded-2xl ${
            activeTab === 'factory_sections' ? 'bg-emerald-50 text-emerald-600' : 
            activeTab === 'employees' ? 'bg-blue-50 text-blue-600' : 
            activeTab === 'overtime' ? 'bg-orange-50 text-orange-600' : 
            activeTab === 'machine_operation' ? 'bg-blue-50 text-blue-600' : 
            'bg-indigo-50 text-indigo-600'
          }`}>
            {activeTab === 'factory_sections' ? <Activity size={24} /> : 
             activeTab === 'employees' ? <Users size={24} /> : 
             activeTab === 'overtime' ? <TrendingUp size={24} /> : 
             activeTab === 'machine_operation' ? <Settings size={24} /> : 
             <Settings size={24} />}
          </div>
          <div className="flex-1 flex items-center justify-between gap-4">
          <h2 className="text-xl font-black text-gray-700">
            {activeTab === 'factory_sections' ? t('reports.productionReports') : 
             activeTab === 'employees' ? t('reports.employeeReports') :
             activeTab === 'overtime' ? t('reports.overtimeReports') :
             activeTab === 'machine_operation' ? t('reports.machineOperationReports') :
             t('reports.machineStatusReports')}
          </h2>
        </div>
        </div>
        )}

        <AnimatePresence>
          {showAddMachineModal && (
            <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/30 p-4 overflow-y-auto">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className="w-full max-w-6xl mx-auto neu-flat bg-white rounded-[40px] p-8 md:p-10 relative overflow-y-auto max-h-[calc(100vh-120px)] custom-scrollbar"
              >
                <div className="flex items-center justify-between mb-8">
                  <button 
                    onClick={() => setShowAddMachineModal(false)}
                    className="w-10 h-10 rounded-xl neu-button flex items-center justify-center text-gray-400 hover:text-red-500 transition-all"
                  >
                    <X size={20} />
                  </button>
                  <div className="flex items-center gap-4 text-right">
                    <div className="flex flex-col items-end">
                      <h3 className="text-2xl md:text-3xl font-black text-[#2d3748]">
                        {t('addMachine')}
                      </h3>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                        {sections.find(s => s.id === selectedSectionId)?.name || ''}
                      </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-inner">
                      <Plus size={24} />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4 md:col-span-2">
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('reports.department')}
                    </label>
                    <select
                      value={selectedSectionId}
                      onChange={(e) => setSelectedSectionId(e.target.value)}
                      className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      {sections.map((section) => (
                        <option key={section.id} value={section.id}>
                          {section.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('reports.machineName')}
                    </label>
                    <input
                      type="text"
                      value={newMachineForm.name}
                      onChange={(e) => setNewMachineForm({ ...newMachineForm, name: e.target.value })}
                      className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      placeholder={isAr ? 'مثال: ماكينة ليزر 1' : 'e.g. Laser Machine 1'}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('type')}
                    </label>
                    <input
                      type="text"
                      value={newMachineForm.type}
                      onChange={(e) => setNewMachineForm({ ...newMachineForm, type: e.target.value })}
                      className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      placeholder={isAr ? 'مثال: CNC' : 'e.g. CNC'}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('reports.model')}
                    </label>
                    <input
                      type="text"
                      value={newMachineForm.model}
                      onChange={(e) => setNewMachineForm({ ...newMachineForm, model: e.target.value })}
                      className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      placeholder={isAr ? 'مثال: موديل A' : 'e.g. Model A'}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('reports.origin')}
                    </label>
                    <input
                      type="text"
                      value={newMachineForm.origin}
                      onChange={(e) => setNewMachineForm({ ...newMachineForm, origin: e.target.value })}
                      className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      placeholder={isAr ? 'مثال: بلد الصنع' : 'e.g. Country of origin'}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('common.price')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={newMachineForm.price}
                      onChange={(e) => setNewMachineForm({ ...newMachineForm, price: Number(e.target.value) })}
                      className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      placeholder="0.00"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('reports.receiptDate')}
                    </label>
                    <input
                      type="date"
                      value={newMachineForm.receiptDate}
                      onChange={(e) => setNewMachineForm({ ...newMachineForm, receiptDate: e.target.value })}
                      className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('productionCapacity')}
                    </label>
                    <input
                      type="text"
                      value={newMachineForm.productionCapacity}
                      onChange={(e) => setNewMachineForm({ ...newMachineForm, productionCapacity: e.target.value })}
                      className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      placeholder={isAr ? 'مثال: 100 قطعة/ساعة' : 'e.g. 100 pcs/hr'}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('operatingCostPerHour')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={newMachineForm.operatingCostPerHour}
                      onChange={(e) => setNewMachineForm({ ...newMachineForm, operatingCostPerHour: Number(e.target.value) })}
                      className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      placeholder="0.00"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('machineImage')}
                    </label>
                    <div className="flex items-center gap-4">
                      <div className="w-24 h-24 rounded-3xl neu-inset flex items-center justify-center overflow-hidden bg-gray-50">
                        {newMachineForm.image ? (
                          <img src={newMachineForm.image} alt="Machine" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <ImageIcon size={32} className="text-gray-300" />
                        )}
                      </div>
                      <div className="flex-1">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              compressImageToDataUrl(file)
                                .then(image => setNewMachineForm({ ...newMachineForm, image }))
                                .catch(() => undefined);
                            }
                          }}
                          className="hidden"
                          id="machine-image-upload"
                        />
                        <label 
                          htmlFor="machine-image-upload"
                          className="neu-button px-6 py-3 rounded-2xl text-xs font-black text-blue-600 cursor-pointer inline-flex items-center gap-2 hover:scale-105 active:scale-95 transition-all"
                        >
                          <Upload size={14} />
                          {isAr ? 'رفع صورة' : 'Upload Image'}
                        </label>
                        {newMachineForm.image && (
                          <button 
                            onClick={() => setNewMachineForm({...newMachineForm, image: ''})}
                            className="text-red-500 text-[10px] font-black uppercase tracking-widest ml-4 hover:underline"
                          >
                            {isAr ? 'إزالة' : 'Remove'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                      {t('reports.status')}
                    </label>
                    <div className="grid grid-cols-3 gap-3">
                      {['working', 'maintenance', 'not_working'].map((status) => (
                        <button
                          type="button"
                          key={status}
                          onClick={() => setNewMachineForm({ ...newMachineForm, status: status as any })}
                          className={`p-4 rounded-2xl text-[10px] font-black uppercase transition-all ${newMachineForm.status === status ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'neu-button text-gray-400 hover:text-gray-600'}`}
                        >
                          {status === 'working' ? (isAr ? 'تعمل' : 'Working') : status === 'maintenance' ? (isAr ? 'صيانة' : 'Maintenance') : (isAr ? 'متوقفة' : 'Down')}
                        </button>
                      ))}

                    </div>

                  </div>

                  {/* Technical Specs (two-column dynamic table) */}
                  <div className="md:col-span-2 space-y-3">
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">{isAr ? 'المواصفات الفنية' : 'Technical Specifications'}</label>
                    <div className="w-full border border-gray-100 rounded-2xl p-3 bg-white space-y-2">
                      <div className="grid grid-cols-2 gap-2 bg-gray-100 p-2 rounded text-[10px] font-black text-gray-700">
                        <div className="text-center">{isAr ? 'المجال' : 'Field'}</div>
                        <div className="text-center">{isAr ? 'القيمة' : 'Value'}</div>
                      </div>
                      {(newMachineForm.technicalSpecs || []).map((row, idx) => (
                        <div key={`spec-${row.key || row.value}-${idx}`} className="grid grid-cols-2 gap-2">
                          <input
                            className="p-3 neu-button rounded-xl outline-none"
                            placeholder={isAr ? 'مثال: القوة' : 'e.g. Power'}
                            value={row.key}
                            onChange={(e) => {
                              const arr = (newMachineForm.technicalSpecs || []).slice();
                              arr[idx] = { ...arr[idx], key: e.target.value };
                              setNewMachineForm({ ...newMachineForm, technicalSpecs: arr });
                              // auto add new empty row when last row filled
                              if (idx === (newMachineForm.technicalSpecs || []).length - 1 && e.target.value.trim() !== '' && (row.value || '').trim() !== '') {
                                setNewMachineForm({ ...newMachineForm, technicalSpecs: [...arr, { key: '', value: '' }] });
                              }
                            }}
                          />
                          <input
                            className="p-3 neu-button rounded-xl outline-none"
                            placeholder={isAr ? 'مثال: 5kW' : 'e.g. 5kW'}
                            value={row.value}
                            onChange={(e) => {
                              const arr = (newMachineForm.technicalSpecs || []).slice();
                              arr[idx] = { ...arr[idx], value: e.target.value };
                              setNewMachineForm({ ...newMachineForm, technicalSpecs: arr });
                              if (idx === (newMachineForm.technicalSpecs || []).length - 1 && e.target.value.trim() !== '' && (row.key || '').trim() !== '') {
                                setNewMachineForm({ ...newMachineForm, technicalSpecs: [...arr, { key: '', value: '' }] });
                              }
                            }}
                          />
                        </div>
                      ))}

                      <textarea
                        className="w-full p-3 neu-inset rounded-xl mt-2"
                        placeholder={isAr ? 'وصف إضافي للمواصفات (اختياري)' : 'Additional technical specs description (optional)'}
                        value={newMachineForm.technicalSpecsDescription}
                        onChange={(e) => setNewMachineForm({ ...newMachineForm, technicalSpecsDescription: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Common Usages (two-column dynamic table) */}
                  <div className="md:col-span-2 space-y-3">
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">{isAr ? 'الاستخدامات الشائعة' : 'Common Usages'}</label>
                    <div className="w-full border border-gray-100 rounded-2xl p-3 bg-white space-y-2">
                      <div className="grid grid-cols-2 gap-2 bg-gray-100 p-2 rounded text-[10px] font-black text-gray-700">
                        <div className="text-center">{isAr ? 'الوصف' : 'Description'}</div>
                        <div className="text-center">{isAr ? 'ملاحظة' : 'Note'}</div>
                      </div>
                      {(newMachineForm.commonUsages || []).map((row, idx) => (
                        <div key={`usage-${row.key || row.value}-${idx}`} className="grid grid-cols-2 gap-2">
                          <input
                            className="p-3 neu-button rounded-xl outline-none"
                            placeholder={isAr ? 'مثال: قطع غيار' : 'e.g. Spare parts'}
                            value={row.key}
                            onChange={(e) => {
                              const arr = (newMachineForm.commonUsages || []).slice();
                              arr[idx] = { ...arr[idx], key: e.target.value };
                              setNewMachineForm({ ...newMachineForm, commonUsages: arr });
                              if (idx === (newMachineForm.commonUsages || []).length - 1 && e.target.value.trim() !== '' && (row.value || '').trim() !== '') {
                                setNewMachineForm({ ...newMachineForm, commonUsages: [...arr, { key: '', value: '' }] });
                              }
                            }}
                          />
                          <input
                            className="p-3 neu-button rounded-xl outline-none"
                            placeholder={isAr ? 'مثال: استخدام يومي' : 'e.g. Daily use'}
                            value={row.value}
                            onChange={(e) => {
                              const arr = (newMachineForm.commonUsages || []).slice();
                              arr[idx] = { ...arr[idx], value: e.target.value };
                              setNewMachineForm({ ...newMachineForm, commonUsages: arr });
                              if (idx === (newMachineForm.commonUsages || []).length - 1 && e.target.value.trim() !== '' && (row.key || '').trim() !== '') {
                                setNewMachineForm({ ...newMachineForm, commonUsages: [...arr, { key: '', value: '' }] });
                              }
                            }}
                          />
                        </div>
                      ))}

                      <textarea
                        className="w-full p-3 neu-inset rounded-xl mt-2"
                        placeholder={isAr ? 'وصف إضافي للاستخدامات (اختياري)' : 'Additional usages description (optional)'}
                        value={newMachineForm.commonUsagesDescription}
                        onChange={(e) => setNewMachineForm({ ...newMachineForm, commonUsagesDescription: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex gap-4 mt-10">
                  <button
                    onClick={() => setShowAddMachineModal(false)}
                    className="flex-1 py-4 rounded-2xl neu-button text-sm font-black text-gray-500 hover:text-gray-700 transition-all"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={!newMachineForm.name.trim() || !selectedSectionId}
                    onClick={handleSaveNewMachine}
                    className="flex-[2] py-4 rounded-2xl bg-emerald-500 text-white text-base font-black shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2 disabled:opacity-50 disabled:shadow-none hover:scale-[1.02] active:scale-[0.98] transition-all"
                  >
                    <CheckCircle2 size={20} />
                    <span>{t('save')}</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {selectedReportOrder && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/50 p-4"
            >
              <motion.div
                initial={{ scale: 0.98, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.98, opacity: 0 }}
                className="w-full max-w-6xl overflow-hidden rounded-[32px] bg-white shadow-2xl"
              >
                <div className="flex items-center justify-between gap-3 border-b border-gray-200 p-5">
                  <div>
                    <h2 className="text-lg font-black text-gray-900">{isAr ? 'تفاصيل الطلبية' : 'Order Details'}</h2>
                    <p className="text-sm text-gray-500">{selectedReportOrder.quotationId || selectedReportOrder.id}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseOrderDetails}
                    className="rounded-2xl bg-slate-100 px-4 py-2 text-sm font-black text-gray-600 hover:bg-slate-200"
                  >
                    {isAr ? 'إغلاق' : 'Close'}
                  </button>
                </div>
                <div className="space-y-4 border-b border-gray-100 p-5">
                  <div className="flex flex-wrap gap-2">
                    {orderDetailSections.map((section: any) => (
                      <button
                        key={section.type}
                        type="button"
                        onClick={() => setActiveReportDetailTab(section.type)}
                        className={`rounded-2xl px-4 py-2 text-sm font-black transition-all ${activeReportDetailTab === section.type ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                      >
                        {section.title}
                      </button>
                    ))}
                  </div>
                  <div className="text-sm text-gray-500">{isAr ? 'اختر القسم لعرض تفاصيل الطلبية أو قم بتصدير التقرير الكامل.' : 'Select a section to view order details or export the full report.'}</div>
                </div>
                <div className="max-h-[60vh] overflow-y-auto p-5">
                  {renderReportSectionContent(orderDetailSections.find((section: any) => section.type === activeReportDetailTab) || orderDetailSections[0])}
                </div>
                <div className="flex flex-col gap-3 border-t border-gray-200 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-sm text-gray-500">{isAr ? 'يمكنك تصدير التقرير الكامل كملف PDF.' : 'You can export the full report as a PDF.'}</div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleExportOrderPDF}
                      className="rounded-2xl bg-blue-600 px-4 py-3 text-sm font-black text-white hover:bg-blue-700"
                    >
                      {isAr ? 'تصدير PDF' : 'Export PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseOrderDetails}
                      className="rounded-2xl bg-slate-100 px-4 py-3 text-sm font-black text-slate-600 hover:bg-slate-200"
                    >
                      {isAr ? 'إغلاق' : 'Close'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {!(showAddMachineModal || (machineModalMode && selectedMachine)) && (
          <div className="overflow-x-auto reports-fullwidth w-full m-0 p-0" ref={reportContentRef}> 
            {(viewMode === 'list' || viewMode === 'table') ? (
            activeTab === 'factory_sections' ? (
              <ProductionReportTable 
                isAr={isAr} 
                productionStats={factorySectionsStats} 
                startDate={startDate}
                endDate={endDate}
                overtimeHistory={overtimeHistory}
                sections={sections}
                onSendEmail={handleSendEmail}
                onRowClick={handleOpenOrderDetails}
              />
            ) : activeTab === 'employees' ? (
              <EmployeeReportTable 
                isAr={isAr} 
                employeeStats={employeeStats} 
                onSendEmail={handleSendEmail}
              />
            ) : activeTab === 'overtime' ? (
              <OvertimeReportTable 
                isAr={isAr} 
                orders={operationOrders} 
                overtimeHistory={overtimeHistory} 
                startDate={startDate} 
                endDate={endDate} 
                onSendEmail={handleSendEmail}
              />
            ) : activeTab === 'machine_operation' ? (
              <MachineOperationReportTable 
                isAr={isAr} 
                operationOrders={operationOrders} 
                sections={sections}
                startDate={startDate}
                endDate={endDate}
                onSendEmail={handleSendEmail}
              />
            ) : (
              <MachineReportTable 
                isAr={isAr} 
                sections={sections} 
                maintenanceRequests={maintenanceRequests} 
                operationOrders={operationOrders}
                startDate={isStandaloneMachineReport ? machineLocalDateRange.from || undefined : startDate}
                endDate={isStandaloneMachineReport ? machineLocalDateRange.to || undefined : endDate}
                machineSectionFilter={machineSectionFilter}
                machineSearchQuery={machineSearchQuery}
                machineDateRange={machineLocalDateRange}
                onSendEmail={handleSendEmail}
                onViewMachine={handleViewMachine}
                onEditMachine={handleEditMachine}
                onImageClick={(payload) => {
                  if (openImageInPreview && payload && typeof payload !== 'string') {
                    handleOpenMachineImagePreview(payload);
                  } else if (typeof payload === 'string') {
                    handleOpenMachineImage(payload);
                  }
                }}
              />
            )
          ) : viewMode === 'formatted' && activeTab === 'factory_sections' ? (
            <div className="flex flex-row-reverse gap-6 overflow-x-auto pb-4 scrollbar-hide">
              {factorySectionsStats.map((order, idx) => (
                <div key={`report-order-${order.id}-${idx}`} className="neu-flat p-6 rounded-[32px] space-y-4 min-w-[300px] flex-shrink-0">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-black text-gray-700 text-sm">{order.clientName}</h3>
                      <p className="text-[10px] text-blue-600 font-mono font-bold">{order.quotationId || `#${order.id}`}</p>
                    </div>
                    <span className="text-[10px] text-gray-400 font-bold">{order.registrationDate}</span>
                  </div>
                  <div className="space-y-2">
                    <p className="text-[10px] text-gray-600 font-bold line-clamp-1">{(order.items || []).map(i => i.quantity ? `${i.quantity}×${i.itemName}` : i.itemName).join(' - ')}</p>
                    <div className="flex flex-wrap gap-2">
                      {(order.items || []).flatMap(item => item.sections).filter((v, i, a) => a.indexOf(v) === i).map(section => (
                        <div key={`report-section-${order.id}-${section}`} className="neu-inset px-2 py-1 rounded-lg text-[9px] font-black text-indigo-600">
                          {section}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="pt-4 border-t border-gray-100 flex justify-between items-center">
                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600">{order.status}</span>
                    <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden neu-inset p-0.5">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${order.progress}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className={`grid gap-6 ${
              viewMode === 'compact' ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5' :
              viewMode === 'icon' ? 'grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10' :
              'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
            }`}>
              {activeTab === 'factory_sections' ? (
                factorySectionsStats.map((order, idx) => (
                  <div key={`report-order-${order.id}-${idx}`} className={`neu-flat ${viewMode === 'compact' ? 'p-4' : viewMode === 'icon' ? 'p-2 flex flex-col items-center text-center' : 'p-6'} rounded-[32px] space-y-4`}> 
                    {viewMode === 'icon' ? (
                      <>
                        <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl mb-2">
                          <Activity size={24} />
                        </div>
                        <p className="text-[8px] font-black text-gray-700 line-clamp-1 w-full">{order.clientName}</p>
                        <p className="text-[7px] text-blue-600 font-bold">{order.progress}%</p>
                      </>
                    ) : (
                      <>
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className={`font-black text-gray-700 ${viewMode === 'compact' ? 'text-xs' : 'text-sm'}`}>{order.clientName}</h3>
                            <p className="text-[10px] text-blue-600 font-mono font-bold">{order.quotationId || `#${order.id}`}</p>
                          </div>
                          <span className="text-[10px] text-gray-400 font-bold">{order.registrationDate}</span>
                        </div>
                        <div className="space-y-2">
                          <p className={`text-[10px] text-gray-600 font-bold line-clamp-1 ${viewMode === 'compact' ? 'hidden' : ''}`}>{(order.items || []).map(i => i.quantity ? `${i.quantity}×${i.itemName}` : i.itemName).join(' - ')}</p>
                          <div className="flex flex-wrap gap-2">
                            {(order.items || []).flatMap(item => item.sections).filter((v, i, a) => a.indexOf(v) === i).map(section => (
                              <div key={`report-section-${order.id}-${section}`} className="neu-inset px-2 py-1 rounded-lg text-[9px] font-black text-indigo-600">
                                {section}
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="pt-4 border-t border-gray-100 flex justify-between items-center">
                          <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600">{order.status}</span>
                          <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden neu-inset p-0.5">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${order.progress}%` }} />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ))
              ) : activeTab === 'employees' ? (
                employeeStats.map(s => (
                  <div key={s.id} className={`neu-flat ${viewMode === 'compact' ? 'p-4' : viewMode === 'icon' ? 'p-2 flex flex-col items-center text-center' : 'p-6'} rounded-[32px] space-y-4`}>
                    {viewMode === 'icon' ? (
                      <>
                        <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl mb-2">
                          <Users size={24} />
                        </div>
                        <p className="text-[8px] font-black text-gray-700 line-clamp-1 w-full">{s.employeeName}</p>
                        <p className="text-[7px] text-indigo-600 font-bold">{s.status}</p>
                      </>
                    ) : (
                      <>
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className={`font-black text-gray-700 ${viewMode === 'compact' ? 'text-xs' : 'text-sm'}`}>{s.employeeName}</h3>
                            <p className="text-[10px] text-blue-600 font-bold">{s.sectionName}</p>
                          </div>
                          <span className="text-[10px] text-gray-400 font-bold">{s.date}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="neu-inset p-3 rounded-2xl text-center">
                            <p className="text-[8px] text-gray-400 font-black uppercase tracking-widest mb-1">{t('reports.hours')}</p>
                            <p className="text-lg font-black text-indigo-600 leading-none">{s.hours || 0}</p>
                          </div>
                          <div className="neu-inset p-3 rounded-2xl text-center">
                            <p className="text-[8px] text-gray-400 font-black uppercase tracking-widest mb-1">{t('reports.ot')}</p>
                            <p className="text-lg font-black text-orange-500 leading-none">{s.overtime || 0}</p>
                          </div>
                        </div>
                        <div className="pt-4 border-t border-gray-100">
                          <p className="text-[10px] font-black text-emerald-600 text-center uppercase tracking-widest">{s.status}</p>
                        </div>
                      </>
                    )}
                  </div>
                ))
              ) : (
                <div className="col-span-full text-center py-20 text-gray-400 font-black uppercase tracking-widest">
                  {t('common.noData')}
                </div>
              )}
            </div>
          )}
          
          </div>
        )}

          <AnimatePresence>
            {machineModalMode && selectedMachine && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 20, opacity: 0 }}
                  className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white rounded-[32px] shadow-2xl"
                >
                  <div className="flex items-center justify-between gap-4 p-5 border-b border-gray-200">
                    <div>
                      <h2 className="text-lg font-black text-slate-900">
                        {machineModalMode === 'view'
                          ? (isAr ? 'تفاصيل الماكينة' : 'Machine Details')
                          : (isAr ? 'تعديل الماكينة' : 'Edit Machine')}
                      </h2>
                      <p className="text-sm text-gray-500">{selectedMachine.name}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseMachineModal}
                      className="p-3 rounded-full hover:bg-gray-100 transition-colors"
                      aria-label={isAr ? 'إغلاق' : 'Close'}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="grid gap-6 p-5 md:grid-cols-2">
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{isAr ? 'اسم الماكينة' : 'Machine Name'}</label>
                        {machineModalMode === 'edit' ? (
                          <input
                            value={machineForm.name}
                            onChange={(e) => setMachineForm({ ...machineForm, name: e.target.value })}
                            className="w-full p-3 rounded-2xl border border-gray-200 outline-none"
                          />
                        ) : (
                          <p className="text-sm text-gray-700">{selectedMachine.name}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{isAr ? 'القسم' : 'Section'}</label>
                        <p className="text-sm text-gray-700">{selectedMachine.section}</p>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{isAr ? 'الحالة' : 'Status'}</label>
                        {machineModalMode === 'edit' ? (
                          <select
                            value={machineForm.status}
                            onChange={(e) => setMachineForm({ ...machineForm, status: e.target.value as any })}
                            className="w-full p-3 rounded-2xl border border-gray-200 outline-none"
                          >
                            <option value="working">{isAr ? 'تعمل' : 'Working'}</option>
                            <option value="maintenance">{isAr ? 'صيانة' : 'Maintenance'}</option>
                            <option value="not_working">{isAr ? 'لا تعمل' : 'Not Working'}</option>
                          </select>
                        ) : (
                          <p className="text-sm text-gray-700 capitalize">{selectedMachine.status}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{isAr ? 'الموديل' : 'Model'}</label>
                        {machineModalMode === 'edit' ? (
                          <input
                            value={machineForm.model}
                            onChange={(e) => setMachineForm({ ...machineForm, model: e.target.value })}
                            className="w-full p-3 rounded-2xl border border-gray-200 outline-none"
                          />
                        ) : (
                          <p className="text-sm text-gray-700">{selectedMachine.model || '-'}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{isAr ? 'المنشأ' : 'Origin'}</label>
                        {machineModalMode === 'edit' ? (
                          <input
                            value={machineForm.origin}
                            onChange={(e) => setMachineForm({ ...machineForm, origin: e.target.value })}
                            className="w-full p-3 rounded-2xl border border-gray-200 outline-none"
                          />
                        ) : (
                          <p className="text-sm text-gray-700">{selectedMachine.origin || '-'}</p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{isAr ? 'حجم الإنتاج' : 'Capacity'}</label>
                        {machineModalMode === 'edit' ? (
                          <input
                            value={machineForm.productionCapacity}
                            onChange={(e) => setMachineForm({ ...machineForm, productionCapacity: e.target.value })}
                            className="w-full p-3 rounded-2xl border border-gray-200 outline-none"
                          />
                        ) : (
                          <p className="text-sm text-gray-700">{selectedMachine.productionCapacity || '-'}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{t('common.price')}</label>
                        {machineModalMode === 'edit' ? (
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={machineForm.price}
                            onChange={(e) => setMachineForm({ ...machineForm, price: Number(e.target.value) })}
                            className="w-full p-3 rounded-2xl border border-gray-200 outline-none"
                          />
                        ) : (
                          <p className="text-sm text-gray-700">{selectedMachine.price != null ? Number(selectedMachine.price).toFixed(2) : '-'}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{isAr ? 'تاريخ الاستلام' : 'Receipt Date'}</label>
                        {machineModalMode === 'edit' ? (
                          <input
                            type="date"
                            value={machineForm.receiptDate}
                            onChange={(e) => setMachineForm({ ...machineForm, receiptDate: e.target.value })}
                            className="w-full p-3 rounded-2xl border border-gray-200 outline-none"
                          />
                        ) : (
                          <p className="text-sm text-gray-700">{selectedMachine.receiptDate || '-'}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{isAr ? 'ساعات التشغيل' : 'Op Hours'}</label>
                        <p className="text-sm text-gray-700">{selectedMachine.totalWorkHours?.toFixed(1) || '0.0'}</p>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black uppercase text-gray-500">{isAr ? 'صورة الماكينة' : 'Machine Image'}</label>
                        <div className="rounded-3xl border border-dashed border-gray-200 p-3 bg-gray-50">
                          <div className="w-full h-48 rounded-3xl overflow-hidden bg-white border border-gray-100 flex items-center justify-center">
                            {machineModalMode === 'edit' ? (
                              machineForm.image ? (
                                <img src={machineForm.image} alt={machineForm.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                <div className="text-sm text-gray-400">{isAr ? 'لا توجد صورة' : 'No image'}</div>
                              )
                            ) : machineModalMode === 'view' ? (
                              selectedMachine.image ? (
                                <img src={selectedMachine.image} alt={selectedMachine.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                <div className="text-sm text-gray-400">{isAr ? 'لا توجد صورة' : 'No image'}</div>
                              )
                            ) : null}
                          </div>

                          {machineModalMode === 'edit' && (
                            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm font-black text-blue-600 hover:text-blue-800">
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  compressImageToDataUrl(file)
                                    .then(image => setMachineForm({ ...machineForm, image }))
                                    .catch(() => undefined);
                                }}
                              />
                              {isAr ? 'تحميل صورة جديدة' : 'Upload new image'}
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Technical Specs & Common Usages for edit mode */}
                  <div className="p-5 md:px-10 md:py-6">
                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">{isAr ? 'المواصفات الفنية' : 'Technical Specifications'}</label>
                        <div className="border border-gray-100 rounded-2xl p-3 bg-white space-y-2">
                          <div className="grid grid-cols-2 gap-2 bg-gray-100 p-2 rounded text-[10px] font-black text-gray-700">
                            <div className="text-center">{isAr ? 'المجال' : 'Field'}</div>
                            <div className="text-center">{isAr ? 'القيمة' : 'Value'}</div>
                          </div>
                          {(machineForm.technicalSpecs || []).map((row, idx) => (
                            <div key={`espec-${row.key || row.value}-${idx}`} className="grid grid-cols-2 gap-2">
                              <input
                                className="p-3 neu-button rounded-xl outline-none"
                                placeholder={isAr ? 'مثال: الطاقة' : 'e.g. Power'}
                                value={row.key}
                                onChange={(e) => {
                                  const arr = (machineForm.technicalSpecs || []).slice();
                                  arr[idx] = { ...arr[idx], key: e.target.value };
                                  setMachineForm({ ...machineForm, technicalSpecs: arr });
                                  if (idx === (machineForm.technicalSpecs || []).length - 1 && e.target.value.trim() !== '' && (row.value || '').trim() !== '') {
                                    setMachineForm({ ...machineForm, technicalSpecs: [...arr, { key: '', value: '' }] });
                                  }
                                }}
                              />
                              <input
                                className="p-3 neu-button rounded-xl outline-none"
                                placeholder={isAr ? 'مثال: 5kW' : 'e.g. 5kW'}
                                value={row.value}
                                onChange={(e) => {
                                  const arr = (machineForm.technicalSpecs || []).slice();
                                  arr[idx] = { ...arr[idx], value: e.target.value };
                                  setMachineForm({ ...machineForm, technicalSpecs: arr });
                                  if (idx === (machineForm.technicalSpecs || []).length - 1 && e.target.value.trim() !== '' && (row.key || '').trim() !== '') {
                                    setMachineForm({ ...machineForm, technicalSpecs: [...arr, { key: '', value: '' }] });
                                  }
                                }}
                              />
                            </div>
                          ))}

                          <textarea
                            className="w-full p-3 neu-inset rounded-xl mt-2"
                            placeholder={isAr ? 'وصف إضافي للمواصفات (اختياري)' : 'Additional technical specs description (optional)'}
                            value={machineForm.technicalSpecsDescription}
                            onChange={(e) => setMachineForm({ ...machineForm, technicalSpecsDescription: e.target.value })}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">{isAr ? 'الاستخدامات الشائعة' : 'Common Usages'}</label>
                        <div className="border border-gray-100 rounded-2xl p-3 bg-white space-y-2">
                          <div className="grid grid-cols-2 gap-2 bg-gray-100 p-2 rounded text-[10px] font-black text-gray-700">
                            <div className="text-center">{isAr ? 'الوصف' : 'Description'}</div>
                            <div className="text-center">{isAr ? 'ملاحظة' : 'Note'}</div>
                          </div>
                          {(machineForm.commonUsages || []).map((row, idx) => (
                            <div key={`eusage-${row.key || row.value}-${idx}`} className="grid grid-cols-2 gap-2">
                              <input
                                className="p-3 neu-button rounded-xl outline-none"
                                placeholder={isAr ? 'مثال: قطع غيار' : 'e.g. Spare parts'}
                                value={row.key}
                                onChange={(e) => {
                                  const arr = (machineForm.commonUsages || []).slice();
                                  arr[idx] = { ...arr[idx], key: e.target.value };
                                  setMachineForm({ ...machineForm, commonUsages: arr });
                                  if (idx === (machineForm.commonUsages || []).length - 1 && e.target.value.trim() !== '' && (row.value || '').trim() !== '') {
                                    setMachineForm({ ...machineForm, commonUsages: [...arr, { key: '', value: '' }] });
                                  }
                                }}
                              />
                              <input
                                className="p-3 neu-button rounded-xl outline-none"
                                placeholder={isAr ? 'مثال: استخدام يومي' : 'e.g. Daily use'}
                                value={row.value}
                                onChange={(e) => {
                                  const arr = (machineForm.commonUsages || []).slice();
                                  arr[idx] = { ...arr[idx], value: e.target.value };
                                  setMachineForm({ ...machineForm, commonUsages: arr });
                                  if (idx === (machineForm.commonUsages || []).length - 1 && e.target.value.trim() !== '' && (row.key || '').trim() !== '') {
                                    setMachineForm({ ...machineForm, commonUsages: [...arr, { key: '', value: '' }] });
                                  }
                                }}
                              />
                            </div>
                          ))}

                          <textarea
                            className="w-full p-3 neu-inset rounded-xl mt-2"
                            placeholder={isAr ? 'وصف إضافي للاستخدامات (اختياري)' : 'Additional usages description (optional)'}
                            value={machineForm.commonUsagesDescription}
                            onChange={(e) => setMachineForm({ ...machineForm, commonUsagesDescription: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {machineModalMode === 'edit' && (
                    <div className="flex items-center justify-end gap-3 border-t border-gray-200 p-5">
                      <button
                        type="button"
                        onClick={handleCloseMachineModal}
                        className="px-5 py-3 rounded-2xl bg-gray-100 text-gray-700 font-black uppercase tracking-tight"
                      >
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveEditedMachine}
                        className="px-5 py-3 rounded-2xl bg-emerald-500 text-white font-black uppercase tracking-tight"
                      >
                        {isAr ? 'حفظ التغييرات' : 'Save Changes'}
                      </button>
                    </div>
                  )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          <Portal>
            <AnimatePresence>
              {(selectedMachineImage || machinePreviewMeta) && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-auto"
                  data-disable-app-table-hover="overlay"
                >
                <button
                  type="button"
                  onClick={handleCloseMachineImage}
                  className="absolute top-4 right-4 z-20 rounded-full bg-white p-3 shadow-lg text-gray-700 hover:text-black transition-colors"
                  aria-label={isAr ? 'إغلاق' : 'Close'}
                >
                  <X size={18} />
                </button>
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className="relative max-w-5xl max-h-[90vh] w-full overflow-hidden rounded-[30px] bg-white shadow-2xl"
                >
                  <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-4 pointer-events-none">
                    <button
                      type="button"
                      onClick={handleMachinePreviewPrevious}
                      disabled={!machinePreviewMeta || machinePreviewMeta.index <= 0}
                      className="pointer-events-auto rounded-full bg-white/90 p-3 shadow-lg text-gray-700 hover:text-black transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      aria-label={isAr ? 'السابق' : 'Previous'}
                    >
                      <ArrowLeft size={18} />
                    </button>
                    <div className="pointer-events-auto rounded-full bg-white/90 px-4 py-2 shadow-lg text-sm font-black text-gray-700">
                      {machinePreviewMeta
                        ? `${machinePreviewMeta.index + 1} / ${machinePreviewMeta.images.length}`
                        : isAr ? 'عرض الصورة' : 'Image Preview'}
                    </div>
                    <button
                      type="button"
                      onClick={handleMachinePreviewNext}
                      disabled={!machinePreviewMeta || machinePreviewMeta.index >= (machinePreviewMeta?.images.length || 0) - 1}
                      className="pointer-events-auto rounded-full bg-white/90 p-3 shadow-lg text-gray-700 hover:text-black transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      aria-label={isAr ? 'التالي' : 'Next'}
                    >
                      <ArrowRight size={18} />
                    </button>
                  </div>
                  <div
                    className={`relative h-full min-h-[320px] overflow-hidden bg-black flex items-center justify-center ${machineImageZoom > 1 ? (machineImageIsDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'}`}
                    onWheel={handleMachineImageWheel}
                    onPointerDown={handleMachineImagePointerDown}
                    onPointerMove={handleMachineImagePointerMove}
                    onPointerUp={handleMachineImagePointerUp}
                    onPointerCancel={handleMachineImagePointerUp}
                    onDragStart={(event) => event.preventDefault()}
                    style={{ touchAction: 'none' }}
                  >
                    <img
                      src={machinePreviewImage || undefined}
                      alt={machinePreviewMeta ? machinePreviewMeta.title : (isAr ? 'صورة الماكينة' : 'Machine image')}
                      className="max-h-[85vh] w-full select-none object-contain"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      style={{
                        transform: `translate(${machineImagePan.x}px, ${machineImagePan.y}px) scale(${machineImageZoom})`,
                        transformOrigin: 'center center'
                      }}
                    />
                  </div>
                </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </Portal>

          {/* Hidden footer for PDF export */}
          <div data-pdf-only="true" style={{ display: 'none' }} className="mt-12">
            <PrintFooter 
              isAr={isAr} 
              signatures={[
                { 
                  title: isAr ? 'مدير الانتاج' : 'Production Manager', 
                  image: settings.productionManagerSignature 
                }
              ]} 
            />
          </div>
        </div>
      </div>

      <ReportSettingsModal 
        isOpen={showSettings} 
        onClose={() => setShowSettings(false)} 
      />
    </>
  );
};

export default Reports;
