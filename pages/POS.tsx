
import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useMemo, useState, useEffect, useDeferredValue, memo, FC, ReactNode, MouseEvent, cloneElement, ReactElement, useRef } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData } from '../AppContext';
import ManagerEmailToggle from '../components/ManagerEmailToggle';
import { soundService } from '../soundService';
import { 
  Search, 
  Box, 
  Hammer, 
  Truck, 
  LayoutGrid, 
  ChevronLeft, 
  Activity, 
  Clock, 
  CheckCircle2, 
  List,
  Users,
  UserCheck,
  Wrench,
  AlertTriangle,
  Send,
  LayoutList,
  Upload,
  Image as ImageIcon,
  Info,
  X,
  FileText,
  Cpu,
  Plus,
  Users2,
  Save,
  Settings,
  BellOff,
  ListFilter
} from 'lucide-react';
import { toast } from 'sonner';
import { EmployeesDistributionView } from '../components/orders/EmployeesDistributionView';
import { SectionView } from '../components/orders/SectionView';
import { OrderFilters } from '../components/orders/OrderFilters';
import QuickDateFilter from '../components/common/QuickDateFilter';
import { motion, AnimatePresence } from 'framer-motion';
import { AttendanceRecord, Employee, MaintenanceRequest, OperationOrder, OrderFilterStatus, Section, SectionItemStatus } from '../types';
import { ChevronRight } from 'lucide-react';
import { compressImageToDataUrl } from '../utils/imageCompression';
import { dbService } from '../dbService';
import { generateId, isTimeInRange } from '../utils';
import { reportingService } from '../services/reportingService';
import { closeTechnicianWorkSession } from '../services/technicianWorkUtils';
import { getEmployeeWorkPeriodState } from '../src/utils/employeeUtils';

type ViewMode = 'compact' | 'standard' | 'list' | 'table' | 'icon';
type SectionStatusFilter = 'all' | 'workers' | 'orders' | 'running' | 'completed';

const AutoFontSize = ({ text, className, maxFontSize = 16, minFontSize = 8 }: { text: string, className?: string, maxFontSize?: number, minFontSize?: number }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const adjustFontSize = () => {
      if (!containerRef.current || !textRef.current) return;
      
      let currentSize = maxFontSize;
      textRef.current.style.fontSize = `${currentSize}px`;
      
      while (
        (textRef.current.scrollWidth > containerRef.current.clientWidth || 
         textRef.current.scrollHeight > containerRef.current.clientHeight) && 
        currentSize > minFontSize
      ) {
        currentSize -= 0.5;
        textRef.current.style.fontSize = `${currentSize}px`;
      }
    };

    adjustFontSize();
    const observer = new ResizeObserver(adjustFontSize);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [text, maxFontSize, minFontSize]);

  return (
    <div ref={containerRef} className={`w-full h-full flex items-center justify-end overflow-hidden ${className}`}>
      <span ref={textRef} className="whitespace-nowrap font-black transition-all duration-200">
        {text}
      </span>
    </div>
  );
};

const FactorySections: FC = memo(() => {
  const { settings, user, setActiveTab, setEmployeesSubTab, setSectionFilter, setOrderFilter, setReturnToTabOnClose, orderFilter, refreshOperationOrders, refreshMaintenanceRequests, setHasUnseenMaintenance, addNotification, setSubHeaderContent, setSubHeaderActions, setPreviewData, refreshAttendance, refreshSections, saveAttendance, saveSection, saveMaintenanceRequest, saveOperationOrder, emitDataUpdated, confirm, prompt, stopSectionOrders, setPageTitleContent, setIsTitleBarHidden, setIsFiltersBarHidden, setIsFullScreenView, posView: view, setPosView: setView } = useApp();
  const { sections, operationOrders, attendance, maintenanceRequests, employees } = useAppData();
  const isAr = settings.language === 'ar';
  const { t } = useTranslation();
  const [selectedSectionForInfo, setSelectedSectionForInfo] = useState<Section | null>(null);
  const [selectedSectionForOrders, setSelectedSectionForOrders] = useState<Section | null>(null);
  const [sectionOrderStatusFilter, setSectionOrderStatusFilter] = useState<OrderFilterStatus>('active');
  const [sectionOrderSortBy, setSectionOrderSortBy] = useState<'status' | 'progress' | 'date' | 'registration' | 'deadline' | 'total' | 'client' | 'orderNumber'>('date');
  const [sectionOrderSortOrder, setSectionOrderSortOrder] = useState<'asc' | 'desc' | null>(null);
  const [sectionOrderDateRange, setSectionOrderDateRange] = useState({ from: '', to: '' });
  const [sectionOrderDateMode, setSectionOrderDateMode] = useState<'registration' | 'scheduled_delivery' | 'actual_delivery'>('registration');
  const [sectionOrderClientFilter, setSectionOrderClientFilter] = useState<string | null>(null);
  const [sectionOrderRepFilter, setSectionOrderRepFilter] = useState<string | null>(null);
  const [isSectionOrdersRefreshing, setIsSectionOrdersRefreshing] = useState(false);
  const [showSectionWorkersMenu, setShowSectionWorkersMenu] = useState(false);
  const [sectionWorkersSearchTerm, setSectionWorkersSearchTerm] = useState('');
  const sectionWorkersButtonRef = useRef<HTMLButtonElement>(null);
  const sectionWorkersMenuRef = useRef<HTMLDivElement>(null);
  const [sectionWorkersMenuPosition, setSectionWorkersMenuPosition] = useState<{ left: number } | null>(null);
  const [sectionStatusFilter, setSectionStatusFilter] = useState<SectionStatusFilter>('all');
  const [isSectionFilterOpen, setIsSectionFilterOpen] = useState(false);
  const [sectionFilterPosition, setSectionFilterPosition] = useState<{ top: number; left?: number; right?: number } | null>(null);
  const sectionFilterButtonRef = useRef<HTMLButtonElement>(null);
  const sectionFilterMenuRef = useRef<HTMLDivElement>(null);
  const [activeInfoTab, setActiveInfoTab] = useState<'machines' | 'workers'>('machines');
  const [showSectionModal, setShowSectionModal] = useState(false);
  const [editingSection, setEditingSection] = useState<Partial<Section> | null>(null);
  const [showAddMachineModal, setShowAddMachineModal] = useState(false);
  const [newMachineForm, setNewMachineForm] = useState({
    name: '',
    type: '',
    productionCapacity: '',
    operatingCostPerHour: 0,
    status: 'working' as 'working' | 'not_working',
    image: ''
  });
  const [editingMachine, setEditingMachine] = useState<{ sectionId: string, machineId: string } | null>(null);
  const isMachineFormValid = Boolean(
    newMachineForm.name?.trim() &&
    newMachineForm.type?.trim() &&
    newMachineForm.productionCapacity?.trim()
  );
  const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
  const [selectedSectionForMaintenance, setSelectedSectionForMaintenance] = useState<string | null>(null);
  const [maintenanceForm, setMaintenanceForm] = useState<Partial<MaintenanceRequest>>({
    machineName: '',
    issue: '',
    priority: 'medium',
    status: 'pending'
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [viewMode] = useState<ViewMode>('compact');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const deferredSearchTerm = useDeferredValue(searchTerm);

  useEffect(() => {
    const hideAppBars = showSectionModal || view === 'section-info' || showAddMachineModal;
    setIsFiltersBarHidden(hideAppBars);
    setIsTitleBarHidden(hideAppBars);
    setIsFullScreenView(hideAppBars || Boolean(selectedSectionForOrders));
    return () => {
      setIsFiltersBarHidden(false);
      setIsTitleBarHidden(false);
      setIsFullScreenView(false);
    };
  }, [showSectionModal, view, showAddMachineModal, selectedSectionForOrders, setIsFiltersBarHidden, setIsTitleBarHidden, setIsFullScreenView]);

  const getSectionDisplayName = (sectionOrName: Section | string | null | undefined) => {
    if (!sectionOrName) return '';
    let section: Section | undefined;
    if (typeof sectionOrName === 'string') {
      if (sectionOrName === 'idle') return isAr ? 'بدون قسم' : 'Idle';
      section = sections.find(s => s.name === sectionOrName);
      if (!section) return sectionOrName;
    } else {
      section = sectionOrName;
    }
    return isAr ? section.nameAr || section.name : section.nameEn || section.name;
  };

  const getSectionStatusInfo = (stats: any) => {
    if (stats.activeRunning > 0) return { 
      text: isAr ? 'جاري التشغيل' : 'Running', 
      color: 'text-green-600',
      bg: 'bg-green-50'
    };
    if (stats.waiting > 0) return { 
      text: isAr ? 'انتظار' : 'Waiting', 
      color: 'text-amber-600',
      bg: 'bg-amber-50'
    };
    if (stats.totalOrders > 0) return {
      text: isAr ? 'توجد أوامر تشغيل' : 'Orders exist',
      color: 'text-blue-600',
      bg: 'bg-blue-50'
    };
    return { 
      text: isAr ? 'لا يوجد أوامر تشغيل' : 'No Orders', 
      color: 'text-gray-400',
      bg: 'bg-gray-50'
    };
  };

  const filteredSections = useMemo(() => {
    const collator = new Intl.Collator(isAr ? 'ar' : 'en', {
      sensitivity: 'base',
      numeric: true
    });

    return (sections || [])
      .filter(s => {
        if (!s || !s.name) return false;
        const displayName = getSectionDisplayName(s);
        const matchesSearch = displayName.toLowerCase().includes(deferredSearchTerm.toLowerCase()) || 
                             s.name.toLowerCase().includes(deferredSearchTerm.toLowerCase());
        return matchesSearch;
      })
      .sort((a, b) => collator.compare(getSectionDisplayName(a), getSectionDisplayName(b)));
  }, [sections, deferredSearchTerm, isAr]);

  const sectionOrderIndex = useMemo(() => {
    const index = new Map<string, Array<{
      order: OperationOrder;
      items: OperationOrder['items'];
      statuses: string[];
      hasRunning: boolean;
      registrationTime: number;
      deadlineTime: number;
      registrationDateKey: string;
      deadlineDateKey: string;
      deliveryDateKey: string;
    }>>();

    const getDateKey = (value?: string | number | null) => {
      const date = typeof value === 'number' ? new Date(value) : new Date(String(value || ''));
      return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
    };

    operationOrders.forEach(order => {
      if (order.mergedIntoId) return;
      const registrationTime = order.registrationTimestamp || new Date(order.registrationDate).getTime() || 0;
      const deadlineTime = new Date(order.deadline).getTime() || 0;
      const registrationDateKey = getDateKey(order.registrationTimestamp ?? order.registrationDate);
      const deadlineDateKey = getDateKey(order.deadline);
      const deliveryDateKey = getDateKey(order.deliveryTimestamp ?? order.deliveryDate);
      const itemsBySection = new Map<string, OperationOrder['items']>();
      (order.items || []).forEach(item => {
        new Set(item.sections || []).forEach(sectionName => {
          const items = itemsBySection.get(sectionName) || [];
          items.push(item);
          itemsBySection.set(sectionName, items);
        });
      });

      itemsBySection.forEach((items, sectionName) => {
        const statuses = items.map(item => item.statusPerSection?.[sectionName] || 'pending');
        const entries = index.get(sectionName) || [];
        entries.push({
          order,
          items,
          statuses,
          hasRunning: statuses.includes('running'),
          registrationTime,
          deadlineTime,
          registrationDateKey,
          deadlineDateKey,
          deliveryDateKey
        });
        index.set(sectionName, entries);
      });
    });

    return index;
  }, [operationOrders]);

  const sectionOrderCandidates = useMemo(() => {
    if (!selectedSectionForOrders) return [];
    const sectionName = selectedSectionForOrders.name;
    const query = searchTerm.trim().toLocaleLowerCase();

    return (sectionOrderIndex.get(sectionName) || []).filter(({ order, items, registrationDateKey, deadlineDateKey, deliveryDateKey }) => {
      if (sectionOrderClientFilter && order.clientName !== sectionOrderClientFilter) return false;
      if (sectionOrderRepFilter && order.representative !== sectionOrderRepFilter) return false;
      if (query && ![order.orderNumber, order.clientName, ...items.map(item => item.itemName)]
        .some(value => value?.toLocaleLowerCase().includes(query))) return false;

      const orderDate = sectionOrderDateMode === 'scheduled_delivery'
        ? deadlineDateKey
        : sectionOrderDateMode === 'actual_delivery'
          ? deliveryDateKey
          : registrationDateKey;
      if (sectionOrderDateRange.from && (!orderDate || orderDate < sectionOrderDateRange.from)) return false;
      if (sectionOrderDateRange.to && (!orderDate || orderDate > sectionOrderDateRange.to)) return false;
      return true;
    });
  }, [selectedSectionForOrders, sectionOrderIndex, searchTerm, sectionOrderDateRange, sectionOrderDateMode, sectionOrderClientFilter, sectionOrderRepFilter]);

  const sectionOrderFilterCounts = useMemo(() => {
    const sectionName = selectedSectionForOrders?.name;
    const counts: Record<string, number> = {
      all: sectionOrderCandidates.length,
      active: 0,
      running: 0,
      in_progress: 0,
      pending: 0,
      completed: 0,
      delivered: 0
    };
    if (!sectionName) return counts;

    sectionOrderCandidates.forEach(({ order, statuses }) => {
      if (statuses.includes('running')) counts.running += 1;
      if (order.status === 'in_progress') counts.in_progress += 1;
      if (order.status !== 'completed' && order.status !== 'delivered' && statuses.some(status => status !== 'completed')) counts.active += 1;
      if (!statuses.includes('running') && (statuses.includes('pending') || order.status === 'pending')) counts.pending += 1;
      if (order.status === 'delivered') counts.delivered += 1;
      if (order.status !== 'delivered' && statuses.length > 0 && statuses.every(status => status === 'completed')) counts.completed += 1;
    });
    return counts;
  }, [sectionOrderCandidates, selectedSectionForOrders]);

  const sectionOrders = useMemo(() => {
    const sectionName = selectedSectionForOrders?.name;
    if (!sectionName) return [];
    const filtered = sectionOrderCandidates.filter(({ order, statuses }) => {
      switch (sectionOrderStatusFilter) {
        case 'running': return statuses.includes('running');
        case 'in_progress': return order.status === 'in_progress';
        case 'active': return order.status !== 'completed' && order.status !== 'delivered' && statuses.some(status => status !== 'completed');
        case 'pending': return !statuses.includes('running') && (statuses.includes('pending') || order.status === 'pending');
        case 'completed': return order.status !== 'delivered' && statuses.length > 0 && statuses.every(status => status === 'completed');
        case 'delivered': return order.status === 'delivered';
        default: return true;
      }
    });

    return filtered.sort((aEntry, bEntry) => {
      const { order: a } = aEntry;
      const { order: b } = bEntry;
      let result = 0;
      if (sectionOrderSortBy === 'registration' || sectionOrderSortBy === 'date') result = aEntry.registrationTime - bEntry.registrationTime;
      else if (sectionOrderSortBy === 'deadline') result = aEntry.deadlineTime - bEntry.deadlineTime;
      else if (sectionOrderSortBy === 'orderNumber') result = String(a.orderNumber || a.id).localeCompare(String(b.orderNumber || b.id), undefined, { numeric: true });
      else if (sectionOrderSortBy === 'client') result = a.clientName.localeCompare(b.clientName);
      else if (sectionOrderSortBy === 'status') result = a.status.localeCompare(b.status);
      else if (sectionOrderSortBy === 'progress') result = a.progress - b.progress;
      else if (sectionOrderSortBy === 'total') result = (a.totalPrice || 0) - (b.totalPrice || 0);
      if (sectionOrderSortOrder === 'desc') return -result;
      if (sectionOrderSortOrder === 'asc') return result;
      return bEntry.registrationTime - aEntry.registrationTime;
    }).map(({ order }) => order);
  }, [sectionOrderCandidates, sectionOrderStatusFilter, selectedSectionForOrders, sectionOrderSortBy, sectionOrderSortOrder]);

  const todayAttendanceDate = new Date().toISOString().split('T')[0];
  const attendanceByEmployeeToday = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendance.forEach(record => {
      if (record.date === todayAttendanceDate && !map.has(record.employeeId)) {
        map.set(record.employeeId, record);
      }
    });
    return map;
  }, [attendance, todayAttendanceDate]);
  const activeEmployees = useMemo(() => employees.filter(employee =>
    getEmployeeWorkPeriodState(employee).isActive
  ), [employees]);
  const presentEmployees = useMemo(() => activeEmployees.filter(employee => {
    const record = attendanceByEmployeeToday.get(employee.id);
    return record?.status === 'present' || record?.status === 'late';
  }), [activeEmployees, attendanceByEmployeeToday]);
  const filteredSectionWorkers = useMemo(() => {
    const query = sectionWorkersSearchTerm.trim().toLocaleLowerCase();
    if (!query) return presentEmployees;
    return presentEmployees.filter(employee => employee.name.toLocaleLowerCase().includes(query));
  }, [presentEmployees, sectionWorkersSearchTerm]);
  const assignedWorkersCount = useMemo(() => presentEmployees.filter(employee =>
    attendanceByEmployeeToday.get(employee.id)?.assignedSectionId === selectedSectionForOrders?.name
  ).length, [presentEmployees, attendanceByEmployeeToday, selectedSectionForOrders]);

  const refreshSelectedSectionOrders = async () => {
    setIsSectionOrdersRefreshing(true);
    try {
      await refreshOperationOrders();
    } catch (error) {
      console.error('Could not refresh production section orders:', error);
      toast.error(isAr ? 'تعذر تحديث أوامر التشغيل' : 'Could not refresh operation orders');
    } finally {
      setIsSectionOrdersRefreshing(false);
    }
  };

  const exportSectionOrdersExcel = async () => {
    try {
      await reportingService.exportOperationOrdersToExcel(
        sectionOrders,
        t,
        isAr,
        settings.companyName || '',
        user?.username
      );
    } catch (error) {
      console.error('Could not export production section orders to Excel:', error);
      toast.error(isAr ? 'تعذر تصدير أوامر التشغيل' : 'Could not export operation orders');
    }
  };

  const exportSectionOrdersPdf = async () => {
    try {
      const title = isAr
        ? `أوامر التشغيل بقسم ${getSectionDisplayName(selectedSectionForOrders)}`
        : `Operation orders - ${getSectionDisplayName(selectedSectionForOrders)}`;
      await reportingService.exportToPDF('production-section-orders-export', title, user?.username);
    } catch (error) {
      console.error('Could not export production section orders to PDF:', error);
      toast.error(isAr ? 'تعذر تصدير أوامر التشغيل إلى PDF' : 'Could not export operation orders to PDF');
    }
  };

  const sectionOrderHeaderActions = useMemo(() => selectedSectionForOrders ? ({
    onExportExcel: () => { void exportSectionOrdersExcel(); },
    onExportPDF: () => { void exportSectionOrdersPdf(); },
    sortFilter: {
      options: [
        { value: 'registration', label: isAr ? 'تاريخ التسجيل' : 'Registration date' },
        { value: 'deadline', label: isAr ? 'موعد التسليم' : 'Delivery date' },
        { value: 'orderNumber', label: isAr ? 'رقم التشغيل' : 'Order number' },
        { value: 'client', label: isAr ? 'العميل' : 'Client' },
        { value: 'status', label: isAr ? 'الحالة' : 'Status' },
        { value: 'progress', label: isAr ? 'نسبة الإنجاز' : 'Progress' },
        { value: 'total', label: isAr ? 'الإجمالي' : 'Total' }
      ],
      value: sectionOrderSortBy === 'date' ? 'registration' : sectionOrderSortBy,
      order: sectionOrderSortOrder,
      onValueChange: (value: string) => {
        if (value === 'registration' || value === 'deadline' || value === 'orderNumber' || value === 'client' || value === 'status' || value === 'progress' || value === 'total') setSectionOrderSortBy(value);
      },
      onOrderChange: setSectionOrderSortOrder
    }
  }) : undefined, [selectedSectionForOrders, exportSectionOrdersExcel, exportSectionOrdersPdf, isAr, sectionOrderSortBy, sectionOrderSortOrder, setSectionOrderSortBy]);

  const sectionOrdersToolbar = useMemo(() => {
    if (!selectedSectionForOrders) return null;
    return (
      <div className="flex flex-1 min-w-0 items-center gap-1 overflow-x-auto overflow-y-visible no-scrollbar">
        <OrderFilters
          onRefresh={refreshSelectedSectionOrders}
          isRefreshing={isSectionOrdersRefreshing}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          clientFilter={sectionOrderClientFilter}
          setClientFilter={setSectionOrderClientFilter}
          repFilter={sectionOrderRepFilter}
          setRepFilter={setSectionOrderRepFilter}
          statusFilter={sectionOrderStatusFilter}
          setStatusFilter={setSectionOrderStatusFilter}
          filterCounts={sectionOrderFilterCounts}
          dateRange={sectionOrderDateRange}
          setDateRange={setSectionOrderDateRange}
          dateMode={sectionOrderDateMode}
          setDateMode={setSectionOrderDateMode}
          hideCalendarDateModeFilter
        />
        <button
          ref={sectionWorkersButtonRef}
          type="button"
          onClick={() => setShowSectionWorkersMenu(open => !open)}
          className="flex h-[30px] w-[50px] shrink-0 items-center justify-center gap-1 rounded-md border border-[var(--zanoun-gold-hover)] bg-[var(--zanoun-gold)] text-[var(--zanoun-primary)] transition-colors hover:bg-[var(--zanoun-gold-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--zanoun-primary)]"
          title={`${t('orders.manageStaff')} (${assignedWorkersCount})`}
          aria-label={`${t('orders.manageStaff')} (${assignedWorkersCount})`}
          aria-expanded={showSectionWorkersMenu}
        >
          <Users size={13} />
          <span className="text-[10px] font-black tabular-nums">{assignedWorkersCount}</span>
        </button>
      </div>
    );
  }, [
    selectedSectionForOrders,
    refreshSelectedSectionOrders,
    isSectionOrdersRefreshing,
    searchTerm,
    sectionOrderStatusFilter,
    sectionOrderClientFilter,
    sectionOrderRepFilter,
    sectionOrderFilterCounts,
    sectionOrderDateRange,
    sectionOrderDateMode,
    assignedWorkersCount,
    t,
    showSectionWorkersMenu
  ]);

  useEffect(() => {
    setSubHeaderActions(sectionOrderHeaderActions);
  }, [sectionOrderHeaderActions, setSubHeaderActions]);

  useEffect(() => () => setSubHeaderActions(undefined), [setSubHeaderActions]);

  useEffect(() => {
    setPageTitleContent(
      <div className="fc-page-tabs flex items-center gap-1 bg-white/40 p-1 rounded-2xl neu-inset border border-white/20">
        <button 
          onClick={() => {
            setSelectedSectionForOrders(null);
            setSelectedSectionForInfo(null);
            setView('sections');
            soundService.playActive();
          }}
          className={`px-4 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${view === 'sections' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
        >
          {isAr ? 'أقسام الإنتاج' : 'Production Sections'}
        </button>
        <button 
          onClick={() => {
            setSelectedSectionForOrders(null);
            setSelectedSectionForInfo(null);
            setView('distribution');
            soundService.playActive();
          }}
          className={`px-4 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${view === 'distribution' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
        >
          {isAr ? 'توزيع الموظفين' : 'Employee Distribution'}
        </button>
        {view === 'section-info' && selectedSectionForInfo && (
          <div className="flex items-center gap-2 px-4 py-1.5 rounded-xl bg-white text-blue-600 shadow-sm border border-blue-100">
            <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
            <span className="text-[11px] font-black uppercase tracking-widest">
              {getSectionDisplayName(selectedSectionForInfo)}
            </span>
          </div>
        )}
      </div>
    );
    return () => setPageTitleContent(null);
  }, [view, isAr, setPageTitleContent, selectedSectionForInfo]);
  
  const registeredEmployeesBySection = useMemo(() => {
    if (view !== 'sections' || selectedSectionForOrders) return {};

    const employeesByIdentifier = new Map<string, Employee[]>();
    activeEmployees.forEach(employee => {
      const key = employee.sectionId.trim().toLocaleLowerCase();
      const registered = employeesByIdentifier.get(key) || [];
      registered.push(employee);
      employeesByIdentifier.set(key, registered);
    });

    const result: Record<string, Employee[]> = {};
    sections.forEach(section => {
      if (!section?.name) return;
      const registered = new Map<string, Employee>();
      [section.id, section.name].forEach(identifier => {
        employeesByIdentifier.get(identifier.trim().toLocaleLowerCase())
          ?.forEach(employee => registered.set(employee.id, employee));
      });
      result[section.name] = Array.from(registered.values());
    });
    return result;
  }, [sections, activeEmployees, view, selectedSectionForOrders]);

  const sectionStats = useMemo<Record<string, { 
    totalOrders: number;
    activeOrders: number;
    totalActive: number; 
    activeRunning: number; 
    waiting: number; 
    completed: number; 
    progressPercent: number; 
    activeWorkers: number;
    registeredWorkers: number;
    presentWorkers: number;
    absentWorkers: number;
  }>>(() => {
    if (view !== 'sections' || selectedSectionForOrders) return {};

    const stats: Record<string, { totalOrders: number; activeOrders: number; totalActive: number; activeRunning: number; waiting: number; completed: number; progressPercent: number; activeWorkers: number; registeredWorkers: number; presentWorkers: number; absentWorkers: number }> = {};
    const today = new Date().toISOString().split('T')[0];

    sections.forEach(s => {
      if (!s || !s.name) return;
      stats[s.name] = {
        totalOrders: 0,
        activeOrders: 0,
        totalActive: 0,
        activeRunning: 0,
        waiting: 0,
        completed: 0,
        progressPercent: 0,
        activeWorkers: 0,
        registeredWorkers: 0,
        presentWorkers: 0,
        absentWorkers: 0
      };
    });

    const sectionNamesByKey = new Map<string, string>();
    sections.forEach(section => {
      if (!section?.name) return;
      sectionNamesByKey.set(section.name.trim().toLocaleLowerCase(), section.name);
      if (section.id) sectionNamesByKey.set(section.id.trim().toLocaleLowerCase(), section.name);
    });

    const parseDateKey = (value?: string | number | null) => {
      const toLocalDateKey = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      if (value === undefined || value === null) return null;
      if (typeof value === 'number') {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : toLocalDateKey(date);
      }

      const text = String(value).trim();
      const isoMatch = text.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
      if (isoMatch) return `${isoMatch[1]}-${String(isoMatch[2]).padStart(2, '0')}-${String(isoMatch[3]).padStart(2, '0')}`;

      const localMatch = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
      if (localMatch) {
        const first = Number(localMatch[1]);
        const second = Number(localMatch[2]);
        const month = first > 12 ? second : first;
        const day = first > 12 ? first : second;
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
          return `${localMatch[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
        return null;
      }

      const date = new Date(text);
      return Number.isNaN(date.getTime()) ? null : toLocalDateKey(date);
    };

    operationOrders.forEach(order => {
      if (order.mergedIntoId) return;

      if (order.status === 'delivered') return;

      if (dateRange.from || dateRange.to) {
        const orderDateKey = parseDateKey(order.registrationTimestamp ?? order.registrationDate);
        if (!orderDateKey || (dateRange.from && orderDateKey < dateRange.from) || (dateRange.to && orderDateKey > dateRange.to)) return;
      }

      const referencedSectionNames = [
        ...order.items.flatMap(item => item?.sections || [])
      ];
      const orderSections = new Set(
        referencedSectionNames
          .map(sectionName => sectionNamesByKey.get(String(sectionName).trim().toLocaleLowerCase()))
          .filter((sectionName): sectionName is string => Boolean(sectionName && stats[sectionName]))
      );
      const orderSectionStatuses: Record<string, string[]> = {};
      order.items.forEach(item => {
        if (!item || !item.sections) return;

        item.sections.forEach(sectionReference => {
          const sectionName = sectionNamesByKey.get(String(sectionReference).trim().toLocaleLowerCase());
          if (!sectionName || !stats[sectionName]) return;

          const status = item.statusPerSection?.[sectionReference] || item.statusPerSection?.[sectionName] || 'pending';
          stats[sectionName].totalActive += 1;
          (orderSectionStatuses[sectionName] ||= []).push(status);

          if (status === 'running') {
            stats[sectionName].activeRunning += 1;
          } else if (status !== 'completed') {
            stats[sectionName].waiting += 1;
          }
        });
      });

      // Orders are counted once per section; an order is completed only when all its items there are completed.
      orderSections.forEach(sectionName => {
        stats[sectionName].totalOrders += 1;
        const statuses = orderSectionStatuses[sectionName] || [];
        if (statuses.some(status => status !== 'completed')) {
          stats[sectionName].activeOrders += 1;
        }
        if (statuses.length > 0 && statuses.every(status => status === 'completed')) {
          stats[sectionName].completed += 1;
        }
      });
    });

    sections.forEach(s => {
      if (!s || !s.name || !stats[s.name]) return;
      const sStats = stats[s.name];
      const registeredEmployees = registeredEmployeesBySection[s.name] || [];
      const presentCount = registeredEmployees.filter(employee => {
        const status = attendanceByEmployeeToday.get(employee.id)?.status;
        return status === 'present' || status === 'late';
      }).length;
      sStats.registeredWorkers = registeredEmployees.length;
      sStats.presentWorkers = presentCount;
      sStats.absentWorkers = Math.max(0, registeredEmployees.length - presentCount);
      sStats.activeWorkers = presentCount;
      sStats.progressPercent = sStats.totalOrders > 0 ? (sStats.completed / sStats.totalOrders) * 100 : 0;
    });

    return stats;
  }, [sections, operationOrders, attendanceByEmployeeToday, registeredEmployeesBySection, dateRange, view, selectedSectionForOrders]);

  const visibleSections = useMemo(() => filteredSections.filter(section => {
    const stats = sectionStats[section.name];
    if (!stats) return false;
    if (sectionStatusFilter === 'workers') return stats.activeWorkers > 0;
    if (sectionStatusFilter === 'orders') return stats.totalOrders > 0;
    if (sectionStatusFilter === 'running') return stats.activeRunning > 0;
    if (sectionStatusFilter === 'completed') return stats.completed > 0;
    return true;
  }), [filteredSections, sectionStats, sectionStatusFilter]);

  useEffect(() => {
    if (!isSectionFilterOpen) return;

    const updatePosition = () => {
      const buttonRect = sectionFilterButtonRef.current?.getBoundingClientRect();
      if (!buttonRect) return;
      setSectionFilterPosition({
        top: buttonRect.bottom + 8,
        ...(isAr ? { right: window.innerWidth - buttonRect.right } : { left: buttonRect.left })
      });
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!sectionFilterButtonRef.current?.contains(target) && !sectionFilterMenuRef.current?.contains(target)) {
        setIsSectionFilterOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsSectionFilterOpen(false);
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSectionFilterOpen, isAr]);

  useEffect(() => {
    if (!showSectionWorkersMenu || !selectedSectionForOrders) {
      setSectionWorkersMenuPosition(null);
      setSectionWorkersSearchTerm('');
      return;
    }

    const updatePosition = () => {
      const buttonRect = sectionWorkersButtonRef.current?.getBoundingClientRect();
      if (!buttonRect) return;
      const menuWidth = Math.min(360, window.innerWidth - 16);
      let left = isAr ? buttonRect.right - menuWidth : buttonRect.left;
      left = Math.max(8, Math.min(left, window.innerWidth - menuWidth - 8));
      setSectionWorkersMenuPosition(current => current?.left === left ? current : { left });
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!sectionWorkersButtonRef.current?.contains(target) && !sectionWorkersMenuRef.current?.contains(target)) {
        setShowSectionWorkersMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowSectionWorkersMenu(false);
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showSectionWorkersMenu, selectedSectionForOrders, isAr]);

  const subHeaderContent = useMemo(() => {
    if (selectedSectionForOrders) return sectionOrdersToolbar;
    return (
      <div className="flex items-center justify-end gap-3 flex-1">
        {/* Search Icon / Input */}
        <ExpandableSearch
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder={view === 'distribution' 
            ? (isAr ? 'بحث عن موظف...' : 'Search employee...') 
            : (isAr ? 'بحث عن قسم...' : 'Search section...')}
        />

        {view === 'sections' && (
          <div className="relative shrink-0">
            <button
              ref={sectionFilterButtonRef}
              type="button"
              onClick={() => {
                if (!isSectionFilterOpen) {
                  const buttonRect = sectionFilterButtonRef.current?.getBoundingClientRect();
                  if (buttonRect) {
                    setSectionFilterPosition({
                      top: buttonRect.bottom + 8,
                      ...(isAr ? { right: window.innerWidth - buttonRect.right } : { left: buttonRect.left })
                    });
                  }
                }
                setIsSectionFilterOpen(open => !open);
              }}
              className={`fc-pos-section-filter-button neu-button relative p-2.5 rounded-xl transition-all ${sectionStatusFilter === 'all' ? 'text-gray-500 hover:text-blue-500' : 'text-blue-600'}`}
              title={isAr ? 'تصفية الأقسام' : 'Filter sections'}
              aria-label={isAr ? 'تصفية الأقسام' : 'Filter sections'}
              aria-expanded={isSectionFilterOpen}
            >
              <ListFilter size={14} />
              {sectionStatusFilter !== 'all' && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-blue-500" />}
            </button>
            {isSectionFilterOpen && sectionFilterPosition && createPortal(
              <div
                ref={sectionFilterMenuRef}
                className="fixed z-[9999] w-48 p-1.5 rounded-xl neu-flat border border-white/70 shadow-xl"
                style={sectionFilterPosition}
              >
                {([
                  ['all', isAr ? 'كل الأقسام' : 'All sections'],
                  ['workers', isAr ? 'تحتوي على عمال' : 'With workers'],
                  ['orders', isAr ? 'تحتوي على أوامر تشغيل' : 'With operation orders'],
                  ['running', isAr ? 'أوامر قيد التشغيل' : 'Orders in progress'],
                  ['completed', isAr ? 'مكتملة ولم تُسلّم' : 'Completed, not delivered']
                ] as [SectionStatusFilter, string][]).map(([filter, label]) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => {
                      setSectionStatusFilter(filter);
                      setIsSectionFilterOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-lg text-[10px] font-bold text-start transition-colors ${sectionStatusFilter === filter ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>,
              document.body
            )}
          </div>
        )}

        {/* Date Filters */}
        <div className="shrink-0">
          <QuickDateFilter currentRange={dateRange} onChange={setDateRange} />
        </div>

        <div className="fc-pos-section-stats flex items-center rounded-xl">
           <div className="fc-pos-section-stat text-center">
              <p className="fc-pos-section-stat-label font-black uppercase">{isAr ? 'الأقسام' : 'Depts'}</p>
              <p className="fc-pos-section-stat-value font-black">{sections.length}</p>
           </div>
           <div className="fc-pos-section-stats-divider" />
           <div className="fc-pos-section-stat text-center">
              <p className="fc-pos-section-stat-label font-black uppercase">{isAr ? 'العمال' : 'Staff'}</p>
              <p className="fc-pos-section-stat-value font-black">
                {Object.values(sectionStats).reduce((sum: number, s: any) => sum + s.activeWorkers, 0)}
              </p>
           </div>
        </div>

        <SubHeaderAddButton
          type="button"
          onClick={() => { setEditingSection({ icon: 'LayoutGrid' }); setShowSectionModal(true); soundService.playActive(); }}
          className="fc-filter-add-button neu-button rounded-xl text-blue-600 transition-all hover:scale-105 active:scale-95 shrink-0"
          title={isAr ? 'إضافة قسم' : 'Add Section'}
          aria-label={isAr ? 'إضافة قسم' : 'Add Section'}
        >
          <Plus size={16} />
        </SubHeaderAddButton>
      </div>
    );
  }, [isAr, sections, sectionStats, view, searchTerm, isSearchExpanded, dateRange, sectionStatusFilter, isSectionFilterOpen, sectionFilterPosition, selectedSectionForOrders, sectionOrdersToolbar]);

  useEffect(() => {
    setSubHeaderContent(subHeaderContent);
  }, [subHeaderContent, setSubHeaderContent]);

  useEffect(() => {
    return () => setSubHeaderContent(null);
  }, [setSubHeaderContent]);
  
  // Completed maintenance for sections
  const completedMaintenancePerSection = useMemo(() => {
    const map: Record<string, MaintenanceRequest[]> = {};
    maintenanceRequests.forEach(req => {
      if (req.status === 'fixed' && !req.isSeenBySection) {
        if (!map[req.department]) map[req.department] = [];
        map[req.department].push(req);
      }
    });
    return map;
  }, [maintenanceRequests]);

  const markMaintenanceAsSeen = async (sectionName: string) => {
    const requests = completedMaintenancePerSection[sectionName];
    if (requests && requests.length > 0) {
      for (const req of requests) {
        await saveMaintenanceRequest({ ...req, isSeenBySection: true });
      }
    }
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSection?.nameAr && !editingSection?.nameEn) return;

    try {
      const sectionData: Section = {
        id: editingSection.id || generateId(),
        name: editingSection.nameAr || editingSection.nameEn || '',
        nameAr: editingSection.nameAr || '',
        nameEn: editingSection.nameEn || '',
        icon: editingSection.icon || 'LayoutGrid',
        machines: editingSection.machines || [],
        operatingCostPerHour: editingSection.operatingCostPerHour || 0,
        managerEmail: editingSection.managerEmail || '',
        managerName: editingSection.managerName || '',
        ...editingSection
      } as Section;

      await saveSection(sectionData);
      if (selectedSectionForInfo?.id === sectionData.id) {
        setSelectedSectionForInfo(sectionData);
      }
      setShowSectionModal(false);
      setEditingSection(null);
      toast.success(isAr ? 'تم حفظ القسم بنجاح' : 'Section saved successfully');
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
    } catch (error) {
      console.error('Error saving section:', error);
      toast.error(isAr ? 'حدث خطأ أثناء حفظ القسم' : 'Error saving section');
    }
  };

  const handleAddMachine = async () => {
    if (
      !selectedSectionForInfo ||
      !newMachineForm.name?.trim() ||
      !newMachineForm.type?.trim() ||
      !newMachineForm.productionCapacity?.trim()
    ) return;

    const newMachine = {
      id: generateId(),
      name: newMachineForm.name.trim(),
      type: newMachineForm.type.trim(),
      productionCapacity: newMachineForm.productionCapacity.trim(),
      operatingCostPerHour: Number.isFinite(newMachineForm.operatingCostPerHour)
        ? newMachineForm.operatingCostPerHour
        : 0,
      status: newMachineForm.status,
      image: newMachineForm.image,
      receiptDate: new Date().toISOString().split('T')[0],
      operationDate: new Date().toISOString().split('T')[0],
      stoppedDate: null
    };

    const updatedMachines = [...(selectedSectionForInfo.machines || []), newMachine];
    const updatedSection = {
      ...selectedSectionForInfo,
      machines: updatedMachines,
      operatingCostPerHour: updatedMachines.reduce((sum, m) => sum + (m.operatingCostPerHour || 0), 0)
    };

    try {
      await saveSection(updatedSection);
      setSelectedSectionForInfo(updatedSection);
      setShowAddMachineModal(false);
      setNewMachineForm({
        name: '',
        type: '',
        productionCapacity: '',
        operatingCostPerHour: 0,
        status: 'working',
        image: ''
      });
      toast.success(isAr ? 'تم إضافة الماكينة بنجاح' : 'Machine added successfully');
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
    } catch (error) {
      console.error('Error adding machine:', error);
      toast.error(isAr ? 'حدث خطأ أثناء إضافة الماكينة' : 'Error adding machine');
    }
  };

  const handleDeleteMachine = async (machineId: string) => {
    if (!selectedSectionForInfo) return;

    const confirmed = await confirm({
      title: isAr ? 'حذف الماكينة' : 'Delete Machine',
      message: isAr ? 'هل أنت متأكد من حذف هذه الماكينة؟' : 'Are you sure you want to delete this machine?',
      type: 'danger'
    });

    if (!confirmed) return;

    const updatedMachines = (selectedSectionForInfo.machines || []).filter(m => m.id !== machineId);
    const updatedSection = {
      ...selectedSectionForInfo,
      machines: updatedMachines,
      operatingCostPerHour: updatedMachines.reduce((sum, m) => sum + (m.operatingCostPerHour || 0), 0)
    };

    try {
      await saveSection(updatedSection);
      setSelectedSectionForInfo(updatedSection);
      toast.success(isAr ? 'تم حذف الماكينة بنجاح' : 'Machine deleted successfully');
    } catch (error) {
      console.error('Error deleting machine:', error);
      toast.error(isAr ? 'حدث خطأ أثناء حذف الماكينة' : 'Error deleting machine');
    }
  };

  const handleEditMachine = (machine: any) => {
    setNewMachineForm({
      name: machine.name,
      type: machine.type,
      productionCapacity: machine.productionCapacity,
      operatingCostPerHour: machine.operatingCostPerHour || 0,
      status: machine.status,
      image: machine.image || ''
    });
    setEditingMachine({ sectionId: selectedSectionForInfo!.id, machineId: machine.id });
    setShowAddMachineModal(true);
  };

  const handleUpdateMachine = async () => {
    if (
      !selectedSectionForInfo ||
      !editingMachine ||
      !newMachineForm.name?.trim() ||
      !newMachineForm.type?.trim() ||
      !newMachineForm.productionCapacity?.trim()
    ) return;

    const updatedMachines = (selectedSectionForInfo.machines || []).map(m =>
      m.id === editingMachine.machineId
        ? {
            ...m,
            name: newMachineForm.name.trim(),
            type: newMachineForm.type.trim(),
            productionCapacity: newMachineForm.productionCapacity.trim(),
            operatingCostPerHour: Number.isFinite(newMachineForm.operatingCostPerHour)
              ? newMachineForm.operatingCostPerHour
              : 0,
            status: newMachineForm.status,
            image: newMachineForm.image
          }
        : m
    );
    
    const updatedSection = {
      ...selectedSectionForInfo,
      machines: updatedMachines,
      operatingCostPerHour: updatedMachines.reduce((sum, m) => sum + (m.operatingCostPerHour || 0), 0)
    };

    try {
      await saveSection(updatedSection);
      setSelectedSectionForInfo(updatedSection);
      setShowAddMachineModal(false);
      setEditingMachine(null);
      setNewMachineForm({
        name: '',
        type: '',
        productionCapacity: '',
        operatingCostPerHour: 0,
        status: 'working',
        image: ''
      });
      toast.success(isAr ? 'تم تحديث الماكينة بنجاح' : 'Machine updated successfully');
    } catch (error) {
      console.error('Error updating machine:', error);
      toast.error(isAr ? 'حدث خطأ أثناء تحديث الماكينة' : 'Error updating machine');
    }
  };

  const handleMoveEmployee = async (employeeId: string, targetSectionId: string) => {
    const today = new Date().toISOString().split('T')[0];
    const existingRecord = attendance.find(a => a.employeeId === employeeId && a.date === today);
    
    if (existingRecord) {
      try {
        const updatedRecord = {
          ...existingRecord,
          assignedSectionId: targetSectionId
        };
        await saveAttendance([updatedRecord]);
        soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
      } catch (error) {
        console.error('Could not assign employee to production section:', error);
        toast.error(isAr ? 'تعذر تحديث تعيين العامل' : 'Could not update worker assignment');
      }
    }
  };

  const navigateToOrders = (sectionName: string) => {
    const sectionCandidates = sectionOrderIndex.get(sectionName) || [];
    let bestCandidate: (typeof sectionCandidates)[number] | undefined;
    sectionCandidates.forEach(candidate => {
      if (!bestCandidate) {
        bestCandidate = candidate;
        return;
      }
      if (candidate.hasRunning !== bestCandidate.hasRunning) {
        if (candidate.hasRunning) bestCandidate = candidate;
        return;
      }
      const candidateDate = candidate.registrationTime;
      const bestDate = bestCandidate.registrationTime;
      if (candidateDate > bestDate) bestCandidate = candidate;
    });

    setReturnToTabOnClose('pos');
    setSectionFilter(sectionName);
    setOrderFilter(bestCandidate?.order.id || null);
    setActiveTab('orders');
  };

  const openSectionOrders = (section: Section) => {
    setSelectedSectionForOrders(section);
    setSectionOrderStatusFilter('active');
    setSectionOrderDateRange({ from: '', to: '' });
    setSectionOrderDateMode('registration');
    setSectionOrderClientFilter(null);
    setSectionOrderRepFilter(null);
    setOrderFilter(null);
    soundService.playActive();
  };

  const isSectionRuntimeAllowed = (sectionName: string, employeeId?: string) => {
    const section = sections.find(candidate => candidate.name === sectionName || candidate.id === sectionName);
    const sectionIds = new Set([sectionName, section?.id, section?.name].filter((value): value is string => Boolean(value)));
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const currentTime = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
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
      if (withinRegularShift && sectionIds.has(record.assignedSectionId || '')) return true;
      if (withinRegularShift) return false;
      const overtimeSection = record.overtimeSectionId || record.assignedSectionId;
      if (!sectionIds.has(overtimeSection || '')) return false;
      if (!record.overtimeStartTime) return false;
      return record.overtimeEndTime
        ? isTimeInRange(currentTime, record.overtimeStartTime, record.overtimeEndTime)
        : Boolean(settings.overtimeSession?.isActive);
    });
  };

  const getAutomaticOrderStatus = (items: OperationOrder['items']): OperationOrder['status'] => {
    const sectionStatuses = items.flatMap(item =>
      (item.sections || []).map(section => item.statusPerSection?.[section] || 'pending')
    );
    if (sectionStatuses.length > 0 && sectionStatuses.every(sectionStatus => sectionStatus === 'completed')) return 'completed';
    if (sectionStatuses.some(sectionStatus => sectionStatus !== 'pending')) return 'in_progress';
    return 'pending';
  };

  const updateSectionItemStatus = async (orderId: string, itemId: string, status: SectionItemStatus) => {
    const sectionName = selectedSectionForOrders?.name;
    const order = operationOrders.find(candidate => candidate.id === orderId);
    if (!sectionName || !order) return;

    const now = Date.now();
    const updatedOrder: OperationOrder = {
      ...order,
      items: order.items.map(item => {
        if (item.id !== itemId) return item;
        const currentStatus = item.statusPerSection?.[sectionName] || 'pending';
        const lastStart = item.lastStartTimestampPerSection?.[sectionName] || 0;
        const workMinutes = (item.workMinutesPerSection?.[sectionName] || 0) +
          (currentStatus === 'running' && lastStart > 0 && status !== 'running' ? (now - lastStart) / 60000 : 0);
        const isFinishing = status === 'completed';
        const technicianWork = { ...item.technicianWorkPerSection?.[sectionName] };
        if (status === 'paused' || isFinishing) {
          Object.entries(technicianWork).forEach(([technicianId, work]) => {
            if (!work.lastStartTimestamp) return;
            technicianWork[technicianId] = closeTechnicianWorkSession(work, now);
          });
        }
        const machineAssignments = { ...item.machineAssignmentsPerSection?.[sectionName] };
        if (status === 'paused' || isFinishing) {
          Object.entries(machineAssignments).forEach(([machineId, assignment]) => {
            if (assignment.status !== 'running') return;
            machineAssignments[machineId] = {
              ...assignment,
              status: 'paused',
              lastStartTimestamp: 0,
              workMinutes: (assignment.workMinutes || 0) +
                (assignment.lastStartTimestamp ? (now - assignment.lastStartTimestamp) / 60000 : 0)
            };
          });
        }

        return {
          ...item,
          statusPerSection: { ...item.statusPerSection, [sectionName]: status },
          statusUpdatedAtPerSection: { ...item.statusUpdatedAtPerSection, [sectionName]: now },
          workMinutesPerSection: { ...item.workMinutesPerSection, [sectionName]: workMinutes },
          lastStartTimestampPerSection: { ...item.lastStartTimestampPerSection, [sectionName]: status === 'running' ? now : 0 },
          actualStartTimestampPerSection: {
            ...item.actualStartTimestampPerSection,
            ...(status === 'running' && !item.actualStartTimestampPerSection?.[sectionName] ? { [sectionName]: now } : {})
          },
          actualEndTimestampPerSection: {
            ...item.actualEndTimestampPerSection,
            ...(isFinishing ? { [sectionName]: now } : {})
          },
          technicianWorkPerSection: { ...item.technicianWorkPerSection, [sectionName]: technicianWork },
          machineAssignmentsPerSection: { ...item.machineAssignmentsPerSection, [sectionName]: machineAssignments }
        };
      })
    };
    if (status === 'running' && (updatedOrder.status === 'pending' || updatedOrder.status === 'completed')) {
      updatedOrder.status = 'in_progress';
    }
    updatedOrder.manualStatusOverride = false;
    updatedOrder.status = getAutomaticOrderStatus(updatedOrder.items);

    try {
      await saveOperationOrder(updatedOrder);
    } catch (error) {
      console.error('Could not update production section order status:', error);
      toast.error(isAr ? 'تعذر تحديث حالة أمر التشغيل' : 'Could not update operation order status');
    }
  };

  const handleStartSectionItem = async (orderId: string, itemId: string) => {
    const sectionName = selectedSectionForOrders?.name;
    if (!sectionName) return;

    const presentEmployees = employees.filter(employee => isSectionRuntimeAllowed(sectionName, employee.id));
    if (presentEmployees.length === 0) {
      toast.error(isAr ? 'لا يمكن التشغيل خارج وقت الدوام أو الإضافي المعتمد، أو دون فني حاضر بالقسم' : 'A present technician and an active shift or overtime session are required');
      return;
    }
    const order = operationOrders.find(candidate => candidate.id === orderId);
    const item = order?.items.find(candidate => candidate.id === itemId);
    const runningTechnician = order?.items.some(candidate =>
      Object.entries(candidate.technicianWorkPerSection?.[sectionName] || {}).some(([employeeId, work]) =>
        Boolean(work.lastStartTimestamp) && isSectionRuntimeAllowed(sectionName, employeeId)
      )
    );
    if (!runningTechnician) {
      toast.error(isAr ? 'يرجى تشغيل فني حاضر بالقسم أولاً' : 'Start an attending technician before starting the section');
      return;
    }
    const assignedTechnicians = new Set(order?.items.flatMap(item => item.technicianIdsPerSection?.[sectionName] || []) || []);
    if (presentEmployees.length > 1 && assignedTechnicians.size === 0) {
      toast.info(isAr ? 'يرجى تحديد الفني أولاً' : 'Select a technician first');
      return;
    }
    const section = sections.find(candidate => candidate.name === sectionName);
    const runningMachine = Object.values(item?.machineAssignmentsPerSection?.[sectionName] || {}).some(machine => machine.status === 'running');
    if (section?.machines?.length && !runningMachine) {
      toast.error(isAr ? 'يرجى تشغيل ماكينة واحدة على الأقل أولاً' : 'Start at least one machine first');
      return;
    }
    await updateSectionItemStatus(orderId, itemId, 'running');
  };

  const handleToggleSectionTechnician = async (order: OperationOrder, employeeId: string) => {
    const sectionName = selectedSectionForOrders?.name;
    if (!sectionName) return;
    const now = Date.now();
    const isRunning = order.items.some(item => Boolean(item.technicianWorkPerSection?.[sectionName]?.[employeeId]?.lastStartTimestamp));
    if (!isRunning && !isSectionRuntimeAllowed(sectionName, employeeId)) {
      toast.error(isAr ? 'لا يمكن تشغيل الفني خارج وقت دوامه أو الإضافي المعتمد' : 'This technician cannot be started outside their scheduled shift or overtime');
      return;
    }
    const updatedOrder: OperationOrder = {
      ...order,
      items: order.items.map(item => {
        const work = item.technicianWorkPerSection?.[sectionName]?.[employeeId] || { workMinutes: 0 };
        const nextWork = isRunning
          ? closeTechnicianWorkSession(work, now)
          : { ...work, workMinutes: work.workMinutes || 0, lastStartTimestamp: now };
        return {
          ...item,
          technicianIdsPerSection: {
            ...item.technicianIdsPerSection,
            [sectionName]: isRunning
              ? (item.technicianIdsPerSection?.[sectionName] || []).filter(id => id !== employeeId)
              : Array.from(new Set([...(item.technicianIdsPerSection?.[sectionName] || []), employeeId]))
          },
          technicianWorkPerSection: {
            ...item.technicianWorkPerSection,
            [sectionName]: { ...item.technicianWorkPerSection?.[sectionName], [employeeId]: nextWork }
          },
          ...(!isRunning ? {
            statusPerSection: { ...item.statusPerSection, [sectionName]: 'running' as const },
            statusUpdatedAtPerSection: { ...item.statusUpdatedAtPerSection, [sectionName]: now },
            lastStartTimestampPerSection: { ...item.lastStartTimestampPerSection, [sectionName]: item.lastStartTimestampPerSection?.[sectionName] || now }
          } : {})
        };
      })
    };
    updatedOrder.manualStatusOverride = false;
    updatedOrder.status = getAutomaticOrderStatus(updatedOrder.items);
    const hasRunningTechnician = updatedOrder.items.some(item =>
      Object.values(item.technicianWorkPerSection?.[sectionName] || {}).some(work => Boolean(work.lastStartTimestamp))
    );
    if (isRunning && !hasRunningTechnician) {
      updatedOrder.items = updatedOrder.items.map(item => {
        const currentStatus = item.statusPerSection?.[sectionName] || 'pending';
        const sectionLastStart = item.lastStartTimestampPerSection?.[sectionName] || 0;
        const sectionWorkMinutes = (item.workMinutesPerSection?.[sectionName] || 0) +
          (currentStatus === 'running' && sectionLastStart ? (now - sectionLastStart) / 60000 : 0);
        const assignments = { ...item.machineAssignmentsPerSection?.[sectionName] };
        Object.entries(assignments).forEach(([machineId, assignment]) => {
          if (assignment.status !== 'running') return;
          assignments[machineId] = {
            ...assignment,
            status: 'paused',
            lastStartTimestamp: 0,
            workMinutes: (assignment.workMinutes || 0) +
              (assignment.lastStartTimestamp ? (now - assignment.lastStartTimestamp) / 60000 : 0)
          };
        });
        const pauseLog = { ...item.pauseLogPerSection };
        pauseLog[sectionName] = [...(pauseLog[sectionName] || []), { timestamp: now, reason: 'توقف آخر فني بالقسم' }];
        return {
          ...item,
          statusPerSection: {
            ...item.statusPerSection,
            ...(currentStatus !== 'completed' ? { [sectionName]: 'paused' as const } : {})
          },
          statusUpdatedAtPerSection: {
            ...item.statusUpdatedAtPerSection,
            ...(currentStatus !== 'completed' ? { [sectionName]: now } : {})
          },
          workMinutesPerSection: { ...item.workMinutesPerSection, [sectionName]: sectionWorkMinutes },
          lastStartTimestampPerSection: { ...item.lastStartTimestampPerSection, [sectionName]: 0 },
          lastPauseTimestampPerSection: { ...item.lastPauseTimestampPerSection, [sectionName]: now },
          machineAssignmentsPerSection: { ...item.machineAssignmentsPerSection, [sectionName]: assignments },
          pauseLogPerSection: pauseLog
        };
      });
    }
    if (!isRunning && (updatedOrder.status === 'pending' || updatedOrder.status === 'completed')) {
      updatedOrder.status = 'in_progress';
    }
    try {
      await saveOperationOrder(updatedOrder);
    } catch (error) {
      console.error('Could not update section technician timer:', error);
      toast.error(isAr ? 'تعذر تحديث مؤقت الفني' : 'Could not update technician timer');
    }
  };

  const handleSectionMachineStatusChange = async (
    orderId: string,
    itemId: string,
    machineId: string,
    machineName: string,
    status: SectionItemStatus
  ) => {
    const sectionName = selectedSectionForOrders?.name;
    const order = operationOrders.find(candidate => candidate.id === orderId);
    if (!sectionName || !order) return;
    if (status === 'running') {
      const hasRunningTechnician = order.items.some(item =>
        Object.entries(item.technicianWorkPerSection?.[sectionName] || {}).some(([employeeId, work]) =>
          Boolean(work.lastStartTimestamp) && isSectionRuntimeAllowed(sectionName, employeeId)
        )
      );
      if (!hasRunningTechnician || !isSectionRuntimeAllowed(sectionName)) {
        toast.error(isAr ? 'يجب وجود فني حاضر ومشغّل ضمن وقت الدوام أو الإضافي لتشغيل الماكينة' : 'An attending, running technician and an active shift or overtime session are required');
        return;
      }
    }
    const now = Date.now();
    const updatedOrder: OperationOrder = {
      ...order,
      items: order.items.map(item => {
        if (item.id !== itemId) return item;
        const assignments = { ...item.machineAssignmentsPerSection?.[sectionName] };
        const key = assignments[machineId] ? machineId : assignments[machineName] ? machineName : machineId;
        const current = assignments[key] || { status: 'pending' as SectionItemStatus, workMinutes: 0 };
        const updatedAssignment = {
          ...current,
          status,
          lastStartTimestamp: status === 'running' ? now : 0,
          workMinutes: (current.workMinutes || 0) +
            (current.status === 'running' && current.lastStartTimestamp ? (now - current.lastStartTimestamp) / 60000 : 0)
        };
        if (key !== machineId) delete assignments[key];
        assignments[machineId] = updatedAssignment;
        const anyRunningMachine = Object.values(assignments).some(assignment => assignment.status === 'running');
        const currentStatus = item.statusPerSection?.[sectionName] || 'pending';
        const shouldPauseSection = status !== 'running' && !anyRunningMachine && currentStatus === 'running';
        const technicianWork = { ...item.technicianWorkPerSection?.[sectionName] };
        if (shouldPauseSection) {
          Object.entries(technicianWork).forEach(([technicianId, work]) => {
            if (!work.lastStartTimestamp) return;
            technicianWork[technicianId] = closeTechnicianWorkSession(work, now);
          });
        }
        const sectionLastStart = item.lastStartTimestampPerSection?.[sectionName] || 0;
        const sectionWorkMinutes = (item.workMinutesPerSection?.[sectionName] || 0) +
          (shouldPauseSection && sectionLastStart ? (now - sectionLastStart) / 60000 : 0);
        return {
          ...item,
          machineAssignmentsPerSection: { ...item.machineAssignmentsPerSection, [sectionName]: assignments },
          ...(shouldPauseSection ? {
            statusPerSection: { ...item.statusPerSection, [sectionName]: 'paused' as const },
            statusUpdatedAtPerSection: { ...item.statusUpdatedAtPerSection, [sectionName]: now },
            workMinutesPerSection: { ...item.workMinutesPerSection, [sectionName]: sectionWorkMinutes },
            lastStartTimestampPerSection: { ...item.lastStartTimestampPerSection, [sectionName]: 0 },
            lastPauseTimestampPerSection: { ...item.lastPauseTimestampPerSection, [sectionName]: now },
            technicianWorkPerSection: { ...item.technicianWorkPerSection, [sectionName]: technicianWork }
          } : {}),
          ...(status === 'running' ? {
            statusPerSection: { ...item.statusPerSection, [sectionName]: 'running' as const },
            statusUpdatedAtPerSection: { ...item.statusUpdatedAtPerSection, [sectionName]: now },
            lastStartTimestampPerSection: { ...item.lastStartTimestampPerSection, [sectionName]: item.lastStartTimestampPerSection?.[sectionName] || now }
          } : {})
        };
      })
    };
    updatedOrder.manualStatusOverride = false;
    updatedOrder.status = getAutomaticOrderStatus(updatedOrder.items);
    try {
      await saveOperationOrder(updatedOrder);
    } catch (error) {
      console.error('Could not update section machine status:', error);
      toast.error(isAr ? 'تعذر تحديث حالة الماكينة' : 'Could not update machine status');
    }
  };

  const handleSetSectionSuggestedTime = async (orderId: string, itemId: string) => {
    const sectionName = selectedSectionForOrders?.name;
    const order = operationOrders.find(candidate => candidate.id === orderId);
    const item = order?.items.find(candidate => candidate.id === itemId);
    if (!sectionName || !order || !item) return;
    const currentMinutes = item.suggestedMinutesPerSection?.[sectionName] || 0;
    const value = await prompt({
      title: isAr ? 'الوقت المقترح' : 'Suggested time',
      message: isAr ? 'أدخل الوقت المقترح بالدقائق' : 'Enter the suggested time in minutes',
      inputType: 'number',
      initialValue: String(currentMinutes),
      required: true
    });
    if (value === null) return;
    const minutes = Number(value);
    if (!Number.isFinite(minutes) || minutes < 0) {
      toast.error(isAr ? 'أدخل وقتاً صحيحاً' : 'Enter a valid time');
      return;
    }
    try {
      await saveOperationOrder({
        ...order,
        items: order.items.map(currentItem => currentItem.id === itemId ? {
          ...currentItem,
          suggestedMinutesPerSection: { ...currentItem.suggestedMinutesPerSection, [sectionName]: minutes },
          notifiedExceededPerSection: { ...currentItem.notifiedExceededPerSection, [sectionName]: false }
        } : currentItem)
      });
    } catch (error) {
      console.error('Could not save suggested section time:', error);
      toast.error(isAr ? 'تعذر حفظ الوقت المقترح' : 'Could not save suggested time');
    }
  };

  const handleOpenMaintenance = (e: React.MouseEvent, sectionName: string) => {
    e.stopPropagation();
    setSelectedSectionForMaintenance(sectionName);
    setShowMaintenanceModal(true);
  };

  const handleOpenInfo = (e: React.MouseEvent, section: Section) => {
    e.stopPropagation();
    setSelectedSectionForInfo(section);
    setView('section-info');
    if (section && section.name) {
      markMaintenanceAsSeen(section.name);
    }
  };

  const handleSubmitMaintenance = async () => {
    if (!selectedSectionForMaintenance || !maintenanceForm.machineName || !maintenanceForm.issue) return;
    
    setIsSubmitting(true);
    try {
      const newRequest: MaintenanceRequest = {
        id: generateId(),
        department: selectedSectionForMaintenance,
        machineName: maintenanceForm.machineName,
        issue: maintenanceForm.issue,
        priority: maintenanceForm.priority,
        status: 'pending',
        date: new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US'),
        isSeenBySection: true
      };

      await saveMaintenanceRequest(newRequest);
      
      addNotification({
        commandId: 'maintenance_request',
        title: { ar: 'تم تقديم طلب صيانة', en: 'Maintenance Request Submitted' },
        message: { 
          ar: `تم إرسال طلب صيانة لـ ${maintenanceForm.machineName} في قسم ${selectedSectionForMaintenance}`, 
          en: `Maintenance request sent for ${maintenanceForm.machineName} in ${selectedSectionForMaintenance}` 
        },
        type: 'success',
        link: 'maintenance'
      });

      setShowMaintenanceModal(false);
      setMaintenanceForm({ machineName: '', issue: '', priority: 'medium' });
      
      // Stay on the same page as requested by user
    } catch (error) {
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getIcon = (iconName: string, isCompact: boolean) => {
    const iconSize = settings.iconSize || (isCompact ? 20 : 28);
    switch (iconName) {
      case 'Box': return <Box size={iconSize} />;
      case 'Hammer': return <Hammer size={iconSize} />;
      case 'Truck': return <Truck size={iconSize} />;
      case 'Cpu': return <Cpu size={iconSize} />;
      case 'Users': return <Users size={iconSize} />;
      case 'Activity': return <Activity size={iconSize} />;
      case 'ImageIcon': return <ImageIcon size={iconSize} />;
      case 'FileText': return <FileText size={iconSize} />;
      case 'Clock': return <Clock size={iconSize} />;
      default: return <LayoutGrid size={iconSize} />;
    }
  };

  const getGridClass = () => {
    switch (viewMode) {
      case 'compact': 
        return "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6 gap-3";
      case 'standard': 
        return "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6";
      case 'list': 
        return "flex flex-col gap-4";
      case 'icon':
        return "grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4";
      case 'table':
        return "block overflow-x-auto";
      default: 
        return "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-10";
    }
  };


  if (view === 'section-info' && selectedSectionForInfo) {
    return (
      <div className="h-full flex flex-col bg-[#f0f2f5]">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex-1 w-full p-6 md:p-10 relative overflow-y-auto custom-scrollbar"
        >
          {/* Header */}
          <div className="flex items-start justify-between mb-10">
            <div className="flex gap-3">
              <button 
                onClick={() => setView('sections')}
                className="w-12 h-12 rounded-2xl neu-button flex items-center justify-center text-gray-700 hover:text-blue-500 transition-all"
              >
                <ChevronRight size={20} className={isAr ? "" : "rotate-180"} />
              </button>
              <button className="w-12 h-12 rounded-2xl neu-button flex items-center justify-center text-gray-700 hover:text-blue-500 transition-all">
                <FileText size={20} />
              </button>
              {user?.role === 'hassan' && (
                <button 
                  onClick={() => {
                    setEditingSection(selectedSectionForInfo);
                    setShowSectionModal(true);
                    soundService.playActive();
                  }}
                  className="w-12 h-12 rounded-2xl neu-button flex items-center justify-center text-blue-600 hover:text-blue-700 transition-all"
                  title={isAr ? 'إعدادات القسم' : 'Section Settings'}
                >
                  <Settings size={20} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-4 text-right">
              <div className="flex flex-col items-end">
                <h2 className="text-3xl md:text-5xl font-black text-[#2d3748] leading-tight">
                  {getSectionDisplayName(selectedSectionForInfo)}
                </h2>
                <p className="text-sm md:text-lg font-bold text-gray-400">
                  {isAr ? 'معلومات القسم والماكينات' : 'Section and Machine Information'}
                </p>
              </div>
              <div className="w-16 h-16 md:w-24 md:h-24 rounded-3xl neu-button text-blue-600 flex items-center justify-center shadow-lg">
                {getIcon(selectedSectionForInfo.icon, false)}
              </div>
            </div>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            <div className="neu-inset p-6 rounded-[30px] flex flex-col items-end justify-center">
              <span className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-2">
                {isAr ? 'تكلفة التشغيل' : 'Operating Cost'}
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-[10px] font-black text-gray-400">{settings.currency}/hr</span>
                <span className="text-3xl font-black text-[#2d3748]">
                  {selectedSectionForInfo.operatingCostPerHour || 0}
                </span>
              </div>
            </div>

            <div className="neu-inset p-6 rounded-[30px] flex flex-col items-end justify-center">
              <span className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-2">
                {isAr ? 'القوة العاملة الحالية' : 'Current Workforce'}
              </span>
              <div className="flex items-center gap-3">
                <Users size={20} className="text-blue-500" />
                <span className="text-3xl font-black text-[#2d3748]">
                  {selectedSectionForInfo && selectedSectionForInfo.name && attendance.filter(a => a.date === new Date().toISOString().split('T')[0] && a.assignedSectionId === selectedSectionForInfo.name).length}
                </span>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center justify-center gap-2 mb-8 p-1.5 neu-inset rounded-2xl bg-white/20 max-w-md mx-auto">
            <button
              onClick={() => { setActiveInfoTab('machines'); soundService.playActive(); }}
              className={`flex-1 py-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${activeInfoTab === 'machines' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
            >
              <Cpu size={16} />
              {isAr ? 'الماكينات' : 'Machines'}
            </button>
            <button
              onClick={() => { setActiveInfoTab('workers'); soundService.playActive(); }}
              className={`flex-1 py-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${activeInfoTab === 'workers' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
            >
              <Users size={16} />
              {isAr ? 'العمال' : 'Workers'}
            </button>
          </div>

          {/* Machines List */}
          {activeInfoTab === 'machines' ? (
            <div className="space-y-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-3">
                  <h3 className="text-2xl font-black text-[#2d3748]">
                    {isAr ? 'قائمة الماكينات' : 'Machines List'}
                  </h3>
                  <div className="p-2 rounded-lg bg-purple-100 text-purple-600">
                    <Cpu size={20} />
                  </div>
                </div>
                <button
                  onClick={() => {
                    setEditingMachine(null);
                    setNewMachineForm({
                      name: '',
                      type: '',
                      productionCapacity: '',
                      operatingCostPerHour: 0,
                      status: 'working',
                      image: ''
                    });
                    setShowAddMachineModal(true);
                    soundService.playActive();
                  }}
                  className="self-start md:self-auto neu-button rounded-2xl px-5 py-3 text-sm font-black text-white bg-blue-600 hover:bg-blue-700 transition-all"
                >
                  <Plus size={16} />
                  <span>{isAr ? 'إضافة ماكينة' : 'Add Machine'}</span>
                </button>
              </div>

              {showAddMachineModal ? (
                <div className="neu-flat rounded-[35px] bg-white p-8 shadow-lg">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
                    <div>
                      <h4 className="text-3xl font-black text-[#2d3748]">
                        {editingMachine ? (isAr ? 'تعديل الماكينة' : 'Edit Machine') : (isAr ? 'إضافة ماكينة جديدة' : 'Add New Machine')}
                      </h4>
                      <p className="text-sm text-gray-500 mt-2">
                        {isAr ? 'سجل تفاصيل الماكينة داخل نفس الصفحة للاستفادة من مساحة أكبر.' : 'Enter machine details in full page mode for a larger view.'}
                      </p>
                    </div>
                    <button
                      onClick={editingMachine ? handleUpdateMachine : handleAddMachine}
                      disabled={!isMachineFormValid}
                      className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3 text-sm font-black text-white shadow-lg shadow-emerald-500/20 transition-all hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Save size={18} />
                      <span>{editingMachine ? (isAr ? 'حفظ التعديلات' : 'Save Changes') : (isAr ? 'حفظ الماكينة' : 'Save Machine')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-6">
                      <div>
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                          {isAr ? 'اسم الماكينة' : 'Machine Name'}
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
                          {isAr ? 'النوع' : 'Type'}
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
                          {isAr ? 'القوة الإنتاجية' : 'Production Capacity'}
                        </label>
                        <input
                          type="text"
                          value={newMachineForm.productionCapacity}
                          onChange={(e) => setNewMachineForm({ ...newMachineForm, productionCapacity: e.target.value })}
                          className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder={isAr ? 'مثال: 100 قطعة/ساعة' : 'e.g. 100 pcs/hr'}
                        />
                      </div>
                    </div>

                    <div className="space-y-6">
                      <div>
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                          {isAr ? 'تكلفة التشغيل بالساعة' : 'Operating Cost Per Hour'}
                        </label>
                        <input
                          type="number"
                          value={newMachineForm.operatingCostPerHour}
                          onChange={(e) => setNewMachineForm({ ...newMachineForm, operatingCostPerHour: Number(e.target.value) || 0 })}
                          className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="0.00"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                          {isAr ? 'الحالة الأولية' : 'Initial Status'}
                        </label>
                        <div className="grid grid-cols-2 gap-4">
                          <button
                            onClick={() => setNewMachineForm({ ...newMachineForm, status: 'working' })}
                            type="button"
                            className={`p-4 rounded-2xl text-[10px] font-black uppercase transition-all ${newMachineForm.status === 'working' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'neu-button text-gray-400 hover:text-gray-600'}`}
                          >
                            <CheckCircle2 size={16} />
                            {isAr ? 'تعمل' : 'Working'}
                          </button>
                          <button
                            onClick={() => setNewMachineForm({ ...newMachineForm, status: 'not_working' })}
                            type="button"
                            className={`p-4 rounded-2xl text-[10px] font-black uppercase transition-all ${newMachineForm.status === 'not_working' ? 'bg-red-500 text-white shadow-lg shadow-red-500/20' : 'neu-button text-gray-400 hover:text-gray-600'}`}
                          >
                            <AlertTriangle size={16} />
                            {isAr ? 'معطلة' : 'Down'}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                          {isAr ? 'صورة الماكينة' : 'Machine Image'}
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
                                type="button"
                                onClick={() => setNewMachineForm({ ...newMachineForm, image: '' })}
                                className="text-red-500 text-[10px] font-black uppercase tracking-widest ml-4 hover:underline"
                              >
                                {isAr ? 'إزالة' : 'Remove'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="neu-inset rounded-[35px] overflow-hidden bg-white/30">
                <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
                  <thead>
                    <tr className="bg-white/50">
                      <th className="p-4 text-[11px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100/50">{isAr ? 'الصورة' : 'Image'}</th>
                      <th className="p-4 text-[11px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100/50">{isAr ? 'الماكينة' : 'Machine'}</th>
                      <th className="p-4 text-[11px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100/50">{isAr ? 'النوع' : 'Type'}</th>
                      <th className="p-4 text-[11px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100/50">{isAr ? 'الحالة' : 'Status'}</th>
                      <th className="p-4 text-[11px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100/50">{isAr ? 'القوة الإنتاجية' : 'Capacity'}</th>
                      <th className="p-4 text-[11px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100/50">{isAr ? 'إجراء' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedSectionForInfo.machines && selectedSectionForInfo.machines.length > 0 ? (
                      selectedSectionForInfo.machines.map((machine) => (
                        <tr key={machine.id} className="hover:bg-white/40 transition-colors">
                          <td className="p-4">
                            {machine.image ? (
                              <img src={machine.image} alt={machine.name} className="w-10 h-10 rounded-lg object-cover neu-inset" referrerPolicy="no-referrer" />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-gray-300 neu-inset">
                                <ImageIcon size={16} />
                              </div>
                            )}
                          </td>
                          <td className="p-4 text-sm font-black text-gray-700">{machine?.name}</td>
                          <td className="p-4 text-sm font-bold text-gray-500">{machine.type}</td>
                          <td className="p-4">
                            <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase ${
                              machine.status === 'working' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'
                            }`}>
                              {machine.status === 'working' ? (isAr ? 'تعمل' : 'Working') : (isAr ? 'معطلة' : 'Down')}
                            </span>
                          </td>
                          <td className="p-4 text-sm font-black text-gray-600">{machine.productionCapacity || '---'}</td>
                          <td className="p-4">
                            <div className="flex items-center gap-2 justify-center">
                              <button 
                                onClick={() => handleEditMachine(machine)}
                                className="p-2 rounded-lg neu-button text-blue-500 hover:bg-blue-50 transition-all"
                                title={isAr ? 'تعديل' : 'Edit'}
                              >
                                <FileText size={14} />
                              </button>
                              <button 
                                onClick={() => handleDeleteMachine(machine.id)}
                                className="p-2 rounded-lg neu-button text-red-500 hover:bg-red-50 transition-all"
                                title={isAr ? 'حذف' : 'Delete'}
                              >
                                <X size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="p-12 text-center text-sm font-bold text-gray-400 italic">
                          {isAr ? 'لا توجد ماكينات مسجلة في هذا القسم' : 'No machines registered in this section'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 max-w-xs">
                  <select 
                    className="w-full p-3 rounded-xl neu-inset bg-white/50 text-xs font-black text-gray-700 outline-none"
                    onChange={(e) => {
                      if (e.target.value) {
                        selectedSectionForInfo && selectedSectionForInfo.name && handleMoveEmployee(e.target.value, selectedSectionForInfo.name);
                        e.target.value = '';
                      }
                    }}
                  >
                    <option value="">{isAr ? 'نقل موظف إلى هذا القسم...' : 'Move employee to this section...'}</option>
                    {employees
                      .filter(emp => {
                        const today = new Date().toISOString().split('T')[0];
                        const att = attendance.find(a => a.employeeId === emp.id && a.date === today);
                        return att && att.status === 'present' && selectedSectionForInfo && selectedSectionForInfo.name && att.assignedSectionId !== selectedSectionForInfo.name;
                      })
                      .map((emp, idx) => (
                        <option key={emp?.id || `emp-${idx}`} value={emp?.id}>{emp?.name}</option>
                      ))
                    }
                  </select>
                </div>
                <div className="flex items-center gap-3">
                  <h3 className="text-2xl font-black text-[#2d3748]">
                    {isAr ? 'العمال الحاليين' : 'Current Workers'}
                  </h3>
                  <div className="p-2 rounded-lg bg-blue-100 text-blue-600">
                    <Users size={20} />
                  </div>
                </div>
              </div>

              <div className="neu-inset rounded-[35px] overflow-hidden bg-white/30 max-h-[400px] overflow-y-auto custom-scrollbar">
                <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
                  <thead>
                    <tr className="bg-white/50 sticky top-0 z-10">
                      <th className="p-4 text-[11px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100/50">{isAr ? 'الموظف' : 'Employee'}</th>
                      <th className="p-4 text-[11px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100/50">{isAr ? 'القسم الأصلي' : 'Original Section'}</th>
                      <th className="p-4 text-[11px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100/50">{isAr ? 'إجراء' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees
                      .filter(emp => {
                        const today = new Date().toISOString().split('T')[0];
                        const att = attendance.find(a => a.employeeId === emp.id && a.date === today);
                        return att && selectedSectionForInfo && att.assignedSectionId === selectedSectionForInfo.name;
                      })
                      .map((emp) => (
                        <tr key={emp.id} className="hover:bg-white/40 transition-colors">
                          <td className="p-4 text-sm font-black text-gray-700">{emp?.name}</td>
                          <td className="p-4 text-xs font-bold text-gray-400">{emp.sectionId}</td>
                          <td className="p-4">
                            <button 
                              onClick={() => handleMoveEmployee(emp.id, '')}
                              className="p-2 rounded-lg neu-button text-red-500 hover:bg-red-50 transition-all"
                              title={isAr ? 'إزالة من القسم' : 'Remove from section'}
                            >
                              <X size={14} />
                            </button>
                          </td>
                        </tr>
                      ))
                    }
                    {employees.filter(emp => {
                      const today = new Date().toISOString().split('T')[0];
                      const att = attendance.find(a => a.employeeId === emp.id && a.date === today);
                      return att && selectedSectionForInfo && att.assignedSectionId === selectedSectionForInfo.name;
                    }).length === 0 && (
                      <tr>
                        <td colSpan={3} className="p-12 text-center text-sm font-bold text-gray-400 italic">
                          {isAr ? 'لا يوجد عمال في هذا القسم حالياً' : 'No workers in this section currently'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  if (selectedSectionForOrders) {
    return (
      <div className="h-full flex flex-col bg-[#f0f2f5] px-2 py-1 min-h-0">
        <div className="flex min-h-12 shrink-0 items-center justify-between gap-3 rounded-xl border border-blue-100 bg-white/80 px-3 py-1.5 shadow-sm mb-2">
          <button
            onClick={() => setSelectedSectionForOrders(null)}
            className="w-9 h-9 rounded-xl neu-button flex items-center justify-center text-gray-700 hover:text-blue-500 transition-all shrink-0"
            title={isAr ? 'العودة إلى أقسام الإنتاج' : 'Back to production sections'}
          >
            <ChevronRight size={16} className={isAr ? '' : 'rotate-180'} />
          </button>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-3 text-right">
            <div className="min-w-0">
              <h2 className="truncate text-base md:text-lg font-black text-blue-800">
                {getSectionDisplayName(selectedSectionForOrders)}
              </h2>
              <p className="text-[11px] leading-tight font-bold text-gray-500">
                {isAr ? 'أوامر التشغيل بالقسم' : 'Operation orders in this section'}
              </p>
            </div>
          </div>
        </div>
        <div id="production-section-orders-export" className="fixed left-[-10000px] top-0 w-[1100px] bg-white p-8 text-gray-900">
          <h1 className="mb-4 text-2xl font-bold">
            {isAr ? `أوامر التشغيل بقسم ${getSectionDisplayName(selectedSectionForOrders)}` : `Operation orders - ${getSectionDisplayName(selectedSectionForOrders)}`}
          </h1>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {[isAr ? 'رقم الأمر' : 'Order #', isAr ? 'العميل' : 'Client', isAr ? 'تاريخ التسجيل' : 'Registration date', isAr ? 'الحالة' : 'Status'].map(header => (
                  <th key={header} className="border border-gray-400 bg-gray-100 p-2 text-start">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sectionOrders.map(order => (
                <tr key={order.id}>
                  <td className="border border-gray-400 p-2">{order.orderNumber}</td>
                  <td className="border border-gray-400 p-2">{order.clientName}</td>
                  <td className="border border-gray-400 p-2">{order.registrationDate}</td>
                  <td className="border border-gray-400 p-2">{order.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {showSectionWorkersMenu && sectionWorkersMenuPosition && createPortal(
          <div
            ref={sectionWorkersMenuRef}
            role="dialog"
            aria-label={t('orders.manageStaff')}
            onClick={event => event.stopPropagation()}
            className="fixed z-[20000] flex h-[calc(100dvh-16px)] max-h-[calc(100dvh-16px)] w-[min(360px,calc(100vw-16px))] flex-col overflow-hidden rounded-2xl border border-white/80 bg-[#e8edf4] p-2.5 text-gray-800 shadow-[0_18px_48px_rgba(15,23,42,0.24)]"
            style={{ ...sectionWorkersMenuPosition, top: 8, height: 'calc(100dvh - 16px)' }}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/80 pb-2">
              <button
                type="button"
                onClick={() => setShowSectionWorkersMenu(false)}
                className="neu-button flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gray-600"
                aria-label={isAr ? 'إغلاق' : 'Close'}
              >
                <X size={14} />
              </button>
              <div className="min-w-0 text-end">
                <h2 className="truncate text-xs font-black text-blue-700">
                  {t('orders.manageStaffInSection', { section: getSectionDisplayName(selectedSectionForOrders) })}
                </h2>
                <p className="text-[9px] font-bold text-gray-500">
                  {t('orders.totalPresentInCompany', { count: presentEmployees.length })}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 rounded-xl border border-white/80 bg-white/70 px-2.5 py-1.5" dir={isAr ? 'rtl' : 'ltr'}>
              <Search size={14} className="shrink-0 text-gray-400" />
              <input
                type="search"
                value={sectionWorkersSearchTerm}
                onChange={event => setSectionWorkersSearchTerm(event.target.value)}
                placeholder={t('orders.searchEmployee')}
                aria-label={t('orders.searchEmployee')}
                className="min-w-0 flex-1 border-0 bg-transparent text-xs font-bold text-gray-700 outline-none placeholder:text-gray-400"
              />
            </div>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto py-1">
              {filteredSectionWorkers.length === 0 ? (
                <div className="p-5 text-center text-xs font-bold text-gray-400">
                  {sectionWorkersSearchTerm.trim() ? t('orders.noWorkersMatchSearch') : t('orders.noEmployeesPresent')}
                </div>
              ) : filteredSectionWorkers.map(employee => {
                const record = attendanceByEmployeeToday.get(employee.id);
                const isAssignedHere = record?.assignedSectionId === selectedSectionForOrders.name;
                const isAssignedElsewhere = Boolean(record?.assignedSectionId && !isAssignedHere);
                return (
                  <div key={employee.id} className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 transition-colors ${isAssignedHere ? 'border-emerald-300 bg-emerald-50 shadow-[inset_3px_0_0_rgba(16,185,129,0.5)]' : isAssignedElsewhere ? 'border-amber-200 bg-amber-50/70' : 'border-white/80 bg-white/70'} ${isAr ? 'flex-row-reverse' : ''}`}>
                    <button
                      type="button"
                      onClick={() => void handleMoveEmployee(
                        employee.id,
                        isAssignedHere ? '' : selectedSectionForOrders.name
                      )}
                      className={`neu-button flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-1 text-[8px] font-black transition-all ${isAssignedHere ? 'border-emerald-300 bg-emerald-100 text-emerald-800 shadow-[inset_2px_2px_4px_rgba(16,185,129,0.15)]' : isAssignedElsewhere ? 'border-amber-200 bg-amber-100 text-amber-800' : 'border-white/80 text-gray-700'}`}
                      aria-pressed={isAssignedHere}
                    >
                      {!isAssignedHere && isAssignedElsewhere && <Users2 size={12} />}
                      {isAssignedHere ? (isAr ? 'معين هنا' : 'Assigned') : isAssignedElsewhere ? t('orders.transfer') : t('orders.assign')}
                    </button>
                    <div className={`min-w-0 flex-1 ${isAr ? 'text-right' : 'text-left'}`}>
                      <p className="truncate text-[9px] font-black leading-tight text-gray-800">{employee.name}</p>
                      <p className={`truncate text-[8px] font-bold leading-tight ${isAssignedElsewhere ? 'text-orange-600' : 'text-emerald-700'}`}>
                        {isAssignedElsewhere
                          ? `${isAr ? 'يعمل حالياً في' : 'Working in'} ${getSectionDisplayName(record?.assignedSectionId || '')}`
                          : employee.position}
                      </p>
                    </div>
                    <UserCheck size={15} className={`shrink-0 ${isAssignedHere ? 'text-blue-500' : 'text-emerald-600'}`} />
                  </div>
                );
              })}
            </div>
          </div>,
          document.body
        )}
        <SectionView
          isAr={isAr}
          sectionFilter={selectedSectionForOrders.name}
          handleGoBackToSections={() => setSelectedSectionForOrders(null)}
          setShowWorkersModal={() => undefined}
          refreshSections={refreshSections}
          filteredOrders={sectionOrders}
          handleStartItem={handleStartSectionItem}
          handleTechnicianToggle={handleToggleSectionTechnician}
          handlePauseItem={(orderId, itemId) => updateSectionItemStatus(orderId, itemId, 'paused')}
          handleCompleteItem={(orderId, itemId) => updateSectionItemStatus(orderId, itemId, 'completed')}
          handleMachineStatusChange={handleSectionMachineStatusChange}
          handleSetSuggestedTime={handleSetSectionSuggestedTime}
          formatOperationTime={(minutes) => `${Math.floor(minutes / 60).toString().padStart(2, '0')}:${Math.floor(minutes % 60).toString().padStart(2, '0')}`}
          statusFilter={sectionOrderStatusFilter}
          setStatusFilter={setSectionOrderStatusFilter}
          filterCounts={sectionOrderFilterCounts}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          orderViewMode="table"
          setOrderViewMode={() => undefined}
          sortBy={sectionOrderSortBy}
          setSortBy={setSectionOrderSortBy}
          sortOrder={sectionOrderSortOrder}
          setSortOrder={setSectionOrderSortOrder}
          dateRange={sectionOrderDateRange}
          setDateRange={setSectionOrderDateRange}
          getSectionDisplayName={getSectionDisplayName}
          hideOrderFilterBanner
          productionSectionHeaderStyle
        />
      </div>
    );
  }

  if (view === 'distribution') {
    return (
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
        onBack={() => {
          setSelectedSectionForOrders(null);
          setSelectedSectionForInfo(null);
          setView('sections');
        }}
        onNavigateToSection={navigateToOrders}
        searchTerm={deferredSearchTerm}
        sectionFilter={null}
        getSectionDisplayName={getSectionDisplayName}
      />
    );
  }

  return (
    <div className="space-y-10 h-full pb-20">
      
      {viewMode === 'table' ? (
        <div className="neu-flat rounded-[35px] p-2 overflow-x-auto bg-white border border-white/20 shadow-xl">
          <table className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
            <thead>
              <tr className="bg-gray-50">
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100">{isAr ? 'القسم' : 'Section'}</th>
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100">{isAr ? 'العمال' : 'Staff'}</th>
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100">{isAr ? 'المهام' : 'Tasks'}</th>
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100">{isAr ? 'قيد التنفيذ' : 'Active'}</th>
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100">{isAr ? 'مكتمل ولم يسلم' : 'Completed / Not Delivered'}</th>
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100">{isAr ? 'الإنجاز' : 'Progress'}</th>
              </tr>
            </thead>
            <tbody>
              {visibleSections.map(section => {
                const stats = (section && section.name) ? (sectionStats[section.name] || { totalOrders: 0, activeOrders: 0, totalActive: 0, activeRunning: 0, waiting: 0, completed: 0, progressPercent: 0, activeWorkers: 0, registeredWorkers: 0, presentWorkers: 0, absentWorkers: 0 }) : { totalOrders: 0, activeOrders: 0, totalActive: 0, activeRunning: 0, waiting: 0, completed: 0, progressPercent: 0, activeWorkers: 0, registeredWorkers: 0, presentWorkers: 0, absentWorkers: 0 };
                return (
                  <motion.tr
                    key={section.id} 
                    onClick={() => section?.name && openSectionOrders(section)}
                    style={{ height: 'var(--list-item-height)' }}
                    className="hover:bg-blue-50/30 transition-colors cursor-pointer border-b border-gray-50 last:border-0"
                  >
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 neu-button rounded-lg flex items-center justify-center text-blue-500">
                          {getIcon(section.icon, true)}
                        </div>
                        <div className="flex-1 h-6 overflow-hidden">
                          <AutoFontSize 
                            text={getSectionDisplayName(section)} 
                            maxFontSize={14}
                            className="!justify-start"
                          />
                        </div>
                        <button 
                          onClick={(e) => handleOpenInfo(e, section)}
                          className="p-1 text-blue-400 hover:text-blue-600 transition-colors"
                          title={isAr ? 'معلومات القسم' : 'Section Info'}
                        >
                          <Info size={14} />
                        </button>
                      </div>
                    </td>
                    <td className="p-2">
                      <div className="flex min-w-[150px] items-center justify-center gap-2 text-[9px] font-black">
                        <span className="text-slate-600">{isAr ? 'مسجل' : 'Registered'}: {stats.registeredWorkers}</span>
                        <span className="text-emerald-700">{isAr ? 'حاضر' : 'Present'}: {stats.presentWorkers}</span>
                        <span className="text-red-600">{isAr ? 'غائب' : 'Absent'}: {stats.absentWorkers}</span>
                      </div>
                    </td>
                    <td className="p-4 text-center font-black text-amber-600">{stats.totalOrders}</td>
                    <td className="p-4 text-center font-black text-blue-600">{stats.activeRunning}</td>
                    <td className="p-4 text-center font-black text-emerald-600">{stats.completed}</td>
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-500" style={{ width: `${stats.progressPercent}%` }} />
                        </div>
                        <span className="text-[10px] font-black text-gray-500">{Math.round(stats.progressPercent)}%</span>
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={getGridClass()}>
          <AnimatePresence mode="popLayout">
            {visibleSections.map((section) => {
                const stats = (section && section.name) ? (sectionStats[section.name] || { 
                totalOrders: 0, 
                activeOrders: 0,
                totalActive: 0, 
                activeRunning: 0, 
                waiting: 0, 
                completed: 0, 
                progressPercent: 0, 
                activeWorkers: 0,
                registeredWorkers: 0,
                presentWorkers: 0,
                absentWorkers: 0
              }) : { 
                totalOrders: 0, 
                activeOrders: 0,
                totalActive: 0, 
                activeRunning: 0, 
                waiting: 0, 
                completed: 0, 
                progressPercent: 0, 
                activeWorkers: 0,
                registeredWorkers: 0,
                presentWorkers: 0,
                absentWorkers: 0
              };
              const isCompact = viewMode === 'compact';
              const isList = viewMode === 'list';
              const isIcon = viewMode === 'icon';
              const workers = stats.activeWorkers;
              const sectionStatusInfo = getSectionStatusInfo(stats);
              
              if (isIcon) {
                return (
                  <motion.div
                    layout
                    key={section.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileHover={{ y: -5, scale: 1.05 }}
                    onClick={() => section?.name && openSectionOrders(section)}
                    className={`neu-flat p-3 rounded-2xl flex flex-col items-center gap-2 cursor-pointer group relative border ${workers > 0 ? 'border-green-400 shadow-[0_10px_30px_rgba(34,197,94,0.06)]' : 'border-red-400 shadow-[0_10px_30px_rgba(239,68,68,0.06)]'}`}
                  >
                    <div className={`w-10 h-10 neu-button rounded-xl flex items-center justify-center transition-all ${
                      stats.activeRunning > 0 ? 'bg-green-500 text-white' : 'text-blue-500'
                    }`}>
                      {getIcon(section.icon, true)}
                    </div>
                    <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-md ${getSectionStatusInfo(stats).bg} ${getSectionStatusInfo(stats).color} border border-current/10 whitespace-nowrap`}>
                      {getSectionStatusInfo(stats).text}
                    </span>
                    <div className="w-full h-4 overflow-hidden flex items-center justify-center">
                      <AutoFontSize 
                        text={getSectionDisplayName(section)} 
                        maxFontSize={9}
                        className="!justify-center"
                      />
                    </div>
                    <div className="flex items-center gap-1 mt-1">
                      <button 
                        onClick={(e) => handleOpenInfo(e, section)}
                        className="p-1 text-blue-400 hover:text-blue-600 transition-colors"
                      >
                        <Info size={10} />
                      </button>
                    </div>
                    {stats.activeRunning > 0 && (
                      <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-white animate-pulse shadow-sm" />
                    )}
                  </motion.div>
                );
              }

              const sectionIdentity = (
                <div className={`relative flex ${isList ? 'flex-col items-center' : 'shrink-0 flex-row items-center gap-1.5'}`}>
                  <div className={`${isCompact ? 'w-10 h-10' : isList ? 'w-10 h-10' : 'w-14 h-14'} neu-button rounded-xl flex items-center justify-center transition-all ${
                    stats.activeRunning > 0
                      ? 'bg-green-500 text-white shadow-[0_0_15px_rgba(34,197,94,0.4)] border-green-400'
                      : stats.waiting > 0
                        ? 'bg-yellow-500 text-white shadow-[0_0_15px_rgba(234,179,8,0.4)] border-yellow-400'
                        : 'text-blue-500 group-hover:text-blue-600'
                  } relative overflow-hidden`}>
                    {getIcon(section.icon, isCompact || isList)}
                    {section.image && (
                      <img
                        src={section.image}
                        alt={getSectionDisplayName(section)}
                        className="absolute inset-0 h-full w-full rounded-xl object-cover"
                      />
                    )}
                  </div>
                  <span className={`shrink-0 rounded-full border border-current/10 px-2 py-0.5 text-[9px] font-black shadow-sm ${sectionStatusInfo.bg} ${sectionStatusInfo.color}`}>
                    {sectionStatusInfo.text}
                  </span>
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className={`absolute -top-2 ${isAr ? '-left-2' : '-right-2'} z-10 flex min-w-[22px] h-[22px] items-center justify-center rounded-lg px-1.5 ${workers > 0 ? 'bg-green-500 text-white shadow-[2px_2px_10px_rgba(34,197,94,0.4)] border border-green-400' : 'bg-red-500 text-white shadow-[2px_2px_10px_rgba(239,68,68,0.4)] border border-red-400'}`}
                  >
                    <span className="text-[10px] font-black">{workers}</span>
                  </motion.div>
                </div>
              );

              const sectionDetails = (
                <div className={`${isList ? 'w-full' : 'min-w-0 flex-1'} flex flex-col items-end text-right`}>
                  {section.managerName && (
                    <div className={`flex items-center ${isList ? 'justify-start' : 'justify-end'} gap-1.5 mt-1`}>
                      <Users2 size={10} className="text-blue-500" />
                      <span className="text-[9px] font-black text-blue-600 truncate max-w-[150px]">
                        {section.managerName}
                      </span>
                    </div>
                  )}
                  <div className={`flex items-center justify-end gap-1.5 mt-0.5`}>
                    <div className={`w-1.5 h-1.5 rounded-full ${workers > 0 ? 'bg-green-500 shadow-[0_0_5px_#22c55e]' : 'bg-gray-400'} transition-colors`} />
                    <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">
                      {workers > 0 ? (isAr ? 'عامل متاح' : 'Workers Available') : (isAr ? 'خالٍ' : 'Empty')}
                    </span>
                  </div>
                  <div className={`flex items-center gap-1 mt-1 ${isList ? 'justify-start' : 'justify-end'}`}>
                    {user?.permissions.pos === 'full' && (
                      <>
                        <motion.button
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          onClick={(e) => section && section.name && handleOpenMaintenance(e, section.name)}
                          className="w-6 h-6 rounded-lg neu-button flex items-center justify-center text-orange-500 hover:text-orange-600 shadow-sm"
                          title={isAr ? 'تقديم طلب صيانة' : 'Request Maintenance'}
                        >
                          <Wrench size={14} />
                        </motion.button>
                        {user?.role === 'hassan' && (
                          <div className="flex items-center gap-1">
                            <ManagerEmailToggle size={12} className="w-6 h-6 flex items-center justify-center" />
                            <motion.button
                              whileHover={{ scale: 1.1 }}
                              whileTap={{ scale: 0.9 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingSection(section);
                                setShowSectionModal(true);
                                soundService.playActive();
                              }}
                              className="w-6 h-6 rounded-lg neu-button flex items-center justify-center text-gray-500 hover:text-blue-600 shadow-sm"
                              title={isAr ? 'إعدادات القسم' : 'Section Settings'}
                            >
                              <Settings size={14} />
                            </motion.button>
                          </div>
                        )}
                      </>
                    )}
                    <motion.button
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={(e) => handleOpenInfo(e, section)}
                      className="w-6 h-6 rounded-lg neu-button flex items-center justify-center text-blue-500 hover:text-blue-600 shadow-sm"
                      title={isAr ? 'معلومات القسم' : 'Section Info'}
                    >
                      <Info size={14} />
                    </motion.button>
                  </div>
                </div>
              );

              return (
                <motion.div
                  layout
                  key={section.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  whileHover={!isList ? { y: -5, scale: 1.02 } : { x: isAr ? -5 : 5 }}
                  onClick={() => section?.name && openSectionOrders(section)}
                  style={{ height: isList ? 'var(--list-item-height)' : undefined }}
                  className={`neu-flat ${isCompact ? 'p-3 rounded-[24px] gap-2' : isList ? 'p-4 rounded-[25px] flex-row items-center gap-8' : 'p-5 rounded-[35px] gap-4'} flex flex-col group cursor-pointer relative overflow-hidden transition-all duration-300 border ${workers > 0 ? 'border-green-400 shadow-[0_10px_30px_rgba(34,197,94,0.06)]' : 'border-red-400 shadow-[0_10px_30px_rgba(239,68,68,0.06)]'}`}
                >
                <div className={`flex ${isList ? 'flex-row items-center flex-1' : 'w-full flex-col items-stretch gap-2'}`}>
                  {isList && sectionIdentity}
                  <div className={`${isList ? 'mr-4 ml-4 flex-1 min-w-0' : 'w-full min-w-0 text-right flex flex-col items-end'}`}>
                    <div className={`flex items-center ${isList ? 'justify-start' : 'justify-end'} w-full ${isCompact ? 'min-h-8 px-2 py-1' : 'min-h-9 px-2.5 py-1.5'} rounded-xl neu-inset border border-blue-200 ${isAr ? 'border-r-4' : 'border-l-4'} overflow-hidden`}>
                      <AutoFontSize
                        text={getSectionDisplayName(section)}
                        maxFontSize={12}
                        minFontSize={6}
                        className={`text-blue-900 ${isList ? '!justify-start' : ''}`}
                      />
                    </div>
                    {isList && sectionDetails}
                  </div>
                  {!isList && (
                    <div className="flex w-full min-w-0 items-center justify-between gap-2">
                      {sectionIdentity}
                      {sectionDetails}
                    </div>
                  )}
                </div>

                  {/* Maintenance Status Indicator */}
                  {(section && section.name && completedMaintenancePerSection[section.name]) && (
                    <div className="absolute top-4 left-4 z-20 flex flex-col gap-2 items-center">
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="w-8 h-8 rounded-lg bg-green-500 text-white flex items-center justify-center shadow-lg shadow-green-200 animate-bounce"
                        title={isAr ? 'تمت الصيانة' : 'Maintenance Completed'}
                      >
                        <CheckCircle2 size={16} />
                      </motion.div>
                      <span className="bg-emerald-500 text-white text-[7px] font-black px-1.5 py-0.5 rounded shadow-sm animate-pulse whitespace-nowrap">
                        {isAr ? 'جديد' : 'NEW'}
                      </span>
                    </div>
                  )}

                <div className={`${isList ? 'flex flex-row flex-wrap items-center justify-end gap-2 ml-auto mr-2' : `grid grid-cols-3 ${isCompact ? 'gap-1.5' : 'gap-2'}`}`}>
                  <StatBox 
                    label={isAr ? 'إجمالي أوامر التشغيل' : 'Total Operation Orders'} 
                    value={stats.totalOrders} 
                    icon={<List size={10} />} 
                    isCompact={isCompact} 
                    isList={isList} 
                    color={stats.totalOrders > 0 ? 'yellow' : 'gray'} 
                  />
                  <StatBox 
                    label={isAr ? 'نشط' : 'Active'} 
                    value={stats.activeOrders} 
                    icon={<Activity size={10} />} 
                    isCompact={isCompact} 
                    isList={isList} 
                    color={stats.activeOrders > 0 ? 'orange' : 'gray'} 
                  />
                  <StatBox 
                    label={isAr ? 'قيد التنفيذ' : 'In Progress'} 
                    value={stats.activeRunning} 
                    icon={<Activity size={10} />} 
                    isCompact={isCompact} 
                    isList={isList} 
                    color={stats.activeRunning > 0 ? 'green' : 'blue'} 
                  />
                  <StatBox
                    label={isAr ? 'مكتمل ولم يسلم' : 'Completed / Not Delivered'}
                    value={stats.completed}
                    icon={<CheckCircle2 size={10} />}
                    isCompact={isCompact}
                    isList={isList}
                    color="green"
                  />
                  <WorkerStatBox
                    label={isAr ? 'العمال' : 'Workers'}
                    registered={stats.registeredWorkers}
                    present={stats.presentWorkers}
                    absent={stats.absentWorkers}
                    isCompact={isCompact}
                    isList={isList}
                    isAr={isAr}
                    employees={registeredEmployeesBySection[section.name] || []}
                    attendanceByEmployeeToday={attendanceByEmployeeToday}
                    sectionName={section.name}
                    getSectionDisplayName={getSectionDisplayName}
                    className={isList ? undefined : 'col-span-2'}
                  />
                </div>
                
                {!isList && (
                  <div className="w-full h-1 neu-inset rounded-full bg-gray-200 overflow-hidden relative">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${stats.progressPercent}%` }}
                      transition={{ duration: 1, type: 'spring' }}
                      className="h-full rounded-full bg-green-500 shadow-[0_0_8px_#22c55e]"
                    />
                  </div>
                )}

                {isList && (
                  <button className="neu-button p-2 rounded-lg text-blue-500">
                    <ChevronLeft size={16} className={isAr ? "" : "rotate-180"} />
                  </button>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      )}

      {/* Maintenance Request Modal */}
      <AnimatePresence>
        {showMaintenanceModal && (
          <div className="fixed inset-0 z-[9999] flex items-start justify-center p-4 bg-black/40 backdrop-blur-sm overflow-y-auto pt-10">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: -20 }}
              className="w-full max-w-md neu-flat rounded-[35px] p-8 relative overflow-hidden bg-white mb-10"
            >
              <div className="absolute top-0 left-0 w-full h-1.5 bg-orange-500" />
              
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                  <Wrench size={20} />
                </div>
                <div>
                  <h2 className="text-xl font-black text-gray-800">{isAr ? 'تقديم طلب صيانة' : 'Request Maintenance'}</h2>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{isAr ? 'قسم:' : 'Section:'} {getSectionDisplayName(sections.find(s => s.name === selectedSectionForMaintenance))}</p>
                </div>
              </div>

              <div className="space-y-5">
                <div>
                  <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                    {isAr ? 'اسم الماكينة / المعدة' : 'Machine / Equipment Name'}
                  </label>
                  <input
                    type="text"
                    value={maintenanceForm.machineName || ''}
                    onChange={(e) => setMaintenanceForm({ ...maintenanceForm, machineName: e.target.value })}
                    className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    placeholder={isAr ? 'مثال: ماكينة التقطيع الرئيسية' : 'e.g. Main Cutting Machine'}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                    {isAr ? 'وصف المشكلة' : 'Issue Description'}
                  </label>
                  <textarea
                    rows={3}
                    value={maintenanceForm.issue || ''}
                    onChange={(e) => setMaintenanceForm({ ...maintenanceForm, issue: e.target.value })}
                    className="w-full p-4 rounded-2xl neu-inset bg-transparent text-sm font-bold focus:outline-none focus:ring-2 focus:ring-orange-500/20 resize-none"
                    placeholder={isAr ? 'اشرح العطل بالتفصيل...' : 'Describe the problem...'}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">
                    {isAr ? 'الأولوية' : 'Priority'}
                  </label>
                  <div className="grid grid-cols-3 gap-3">
                    {(['low', 'medium', 'high'] as const).map((p) => (
                      <button
                        key={p}
                        onClick={() => setMaintenanceForm({ ...maintenanceForm, priority: p })}
                        className={`p-3 rounded-xl text-[10px] font-black uppercase transition-all ${
                          maintenanceForm.priority === p
                            ? p === 'high' ? 'bg-red-500 text-white shadow-lg' : p === 'medium' ? 'bg-orange-500 text-white shadow-lg' : 'bg-blue-500 text-white shadow-lg'
                            : 'neu-button text-gray-400'
                        }`}
                      >
                        {isAr ? (p === 'low' ? 'منخفضة' : p === 'medium' ? 'متوسطة' : 'عالية') : p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex gap-4 mt-8">
                <button
                  onClick={() => setShowMaintenanceModal(false)}
                  className="flex-1 p-4 rounded-2xl neu-button text-sm font-black text-gray-500 hover:text-gray-700"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  disabled={isSubmitting || !maintenanceForm.machineName || !maintenanceForm.issue}
                  onClick={handleSubmitMaintenance}
                  className="flex-[2] p-4 rounded-2xl bg-orange-500 text-white text-sm font-black shadow-lg shadow-orange-500/30 flex items-center justify-center gap-2 disabled:opacity-50 disabled:shadow-none"
                >
                  {isSubmitting ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Send size={18} />
                      <span>{isAr ? 'إرسال الطلب' : 'Submit Request'}</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>


      <AnimatePresence>
        {showSectionModal && (
          <div className="fixed inset-0 bg-white z-[9999] overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="w-full min-h-full p-10 bg-[#f0f2f5]"
            >
              <div className="max-w-5xl mx-auto">
                <div className="flex items-center justify-between mb-10">
                  <h2 className="text-4xl font-black text-gray-700">{isAr ? 'إعدادات القسم' : 'Section Settings'}</h2>
                  <button 
                    type="button" 
                    onClick={() => setShowSectionModal(false)}
                    className="w-12 h-12 rounded-2xl neu-button flex items-center justify-center text-gray-400 hover:text-red-500 transition-all"
                  >
                    <X size={24} />
                  </button>
                </div>

                <form onSubmit={handleSaveSection} className="space-y-10">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'اسم القسم (عربي)' : 'Section Name (AR)'}</label>
                      <input
                        autoFocus
                        className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
                        value={editingSection?.nameAr || ''}
                        onChange={(e) => setEditingSection({...editingSection, nameAr: e.target.value})}
                        placeholder={isAr ? 'اسم القسم (عربي)' : 'Section Name (AR)'}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'اسم القسم (إنجليزي)' : 'Section Name (EN)'}</label>
                      <input
                        className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
                        value={editingSection?.nameEn || ''}
                        onChange={(e) => setEditingSection({...editingSection, nameEn: e.target.value})}
                        placeholder={isAr ? 'اسم القسم (إنجليزي)' : 'Section Name (EN)'}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'اسم مدير القسم (اختياري)' : 'Department Manager Name (Optional)'}</label>
                      <input
                        type="text"
                        className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
                        value={editingSection?.managerName || ''}
                        onChange={(e) => setEditingSection({...editingSection, managerName: e.target.value})}
                        placeholder={isAr ? 'اسم المدير' : 'Manager Name'}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'إيميل مدير القسم (اختياري)' : 'Department Manager Email (Optional)'}</label>
                      <input
                        type="email"
                        className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
                        value={editingSection?.managerEmail || ''}
                        onChange={(e) => setEditingSection({...editingSection, managerEmail: e.target.value})}
                        placeholder={isAr ? 'zanounsystems@gmail.com' : 'zanounsystems@gmail.com'}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-2xl bg-blue-50/50 border border-blue-100/50">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg transition-all ${editingSection?.notifyManager ? 'bg-blue-500 text-white shadow-lg shadow-blue-200' : 'bg-gray-100 text-gray-400 border border-gray-200'}`}>
                        {editingSection?.notifyManager ? (
                          <CheckCircle2 size={14} />
                        ) : (
                          <BellOff size={14} />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-black text-gray-700">{isAr ? 'تفعيل الإشعارات للمدير' : 'Enable Manager Notifications'}</p>
                        <p className="text-[9px] text-gray-400 font-bold">{isAr ? 'إرسال إشعارات تلقائية لمدير القسم' : 'Send automated notifications to section manager'}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingSection(prev => prev ? ({ ...prev, notifyManager: !prev.notifyManager }) : null)}
                      className={`w-10 h-5 rounded-full transition-all relative ${editingSection?.notifyManager ? 'bg-blue-500' : 'bg-gray-300'}`}
                    >
                      <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${isAr ? (editingSection?.notifyManager ? 'left-1' : 'right-1') : (editingSection?.notifyManager ? 'right-1' : 'left-1')}`} />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'أيقونة' : 'Icon'}</label>
                    <div className="grid grid-cols-6 gap-2">
                      {[
                        { name: 'LayoutGrid', icon: <LayoutGrid size={16} /> },
                        { name: 'Box', icon: <Box size={16} /> },
                        { name: 'Hammer', icon: <Hammer size={16} /> },
                        { name: 'Truck', icon: <Truck size={16} /> },
                        { name: 'Cpu', icon: <Cpu size={16} /> },
                        { name: 'Wrench', icon: <Wrench size={16} /> },
                        { name: 'Users', icon: <Users size={16} /> },
                        { name: 'Activity', icon: <Activity size={16} /> },
                        { name: 'ImageIcon', icon: <ImageIcon size={16} /> },
                        { name: 'FileText', icon: <FileText size={16} /> },
                        { name: 'Clock', icon: <Clock size={16} /> }
                      ].map(i => (
                        <button
                          key={i.name}
                          type="button"
                          onClick={() => setEditingSection({...editingSection, icon: i.name})}
                          className={`p-2.5 rounded-xl flex items-center justify-center transition-all ${
                            editingSection?.icon === i.name ? 'neu-inset text-blue-500 scale-95' : 'neu-button text-gray-400'
                          }`}
                        >
                          {i.icon}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex gap-6 pt-10 border-t border-gray-200">
                  <button type="submit" className="flex-1 p-6 neu-button rounded-3xl text-blue-600 font-black text-2xl flex items-center justify-center gap-3 active:scale-95 transition-all">
                    <CheckCircle2 size={24} /> {isAr ? 'حفظ البيانات' : 'Save Section'}
                  </button>
                  <button type="button" onClick={() => setShowSectionModal(false)} className="flex-1 p-6 neu-button rounded-3xl text-gray-400 font-black text-2xl active:scale-95 transition-all">
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
    </div>
  );
});

interface StatBoxProps {
  label: string;
  value: number;
  icon: ReactNode;
  isCompact: boolean;
  isList: boolean;
  color: 'gray' | 'blue' | 'orange' | 'green' | 'yellow';
}

const StatBox: FC<StatBoxProps> = memo(({ label, value, icon, isCompact, isList, color }) => {
  const colorClasses = {
    gray: 'text-gray-600',
    blue: 'text-blue-600',
    orange: 'text-orange-600',
    green: 'text-emerald-700',
    yellow: 'text-amber-700'
  };

  const iconContainerClasses = {
    gray: 'text-gray-400 bg-transparent',
    blue: 'text-blue-400 bg-transparent',
    orange: 'text-orange-400 bg-transparent',
    green: 'text-emerald-500 bg-transparent',
    yellow: 'text-white bg-amber-500 shadow-sm ring-1 ring-amber-400/50'
  };

  if (isList) {
    return (
      <div className="flex flex-col items-center min-w-[50px]">
        <div className="flex items-center gap-1.5 mb-1">
          <div className={`p-1.5 rounded-lg transition-all ${iconContainerClasses[color]}`}>
            {icon}
          </div>
          <span className="text-[8px] font-black text-gray-400 uppercase tracking-wider">{label}</span>
        </div>
        <span className={`text-base font-black ${colorClasses[color]}`}>{value}</span>
      </div>
    );
  }

  return (
    <div className={`neu-inset ${isCompact ? 'p-1' : 'p-2'} ${isCompact ? 'rounded-xl' : 'rounded-2xl'} flex flex-col items-center justify-center transition-all group/stat`}>
      <div className="flex items-center gap-1.5 mb-1 w-full justify-center">
        <div className={`p-1.5 rounded-lg transition-all transform group-hover/stat:scale-110 ${iconContainerClasses[color]}`}>
          {React.cloneElement(icon as React.ReactElement<{ size?: number }>, { size: 12 })}
        </div>
        <span className="text-[7px] font-black text-gray-400 uppercase tracking-widest">{label}</span>
      </div>
      <span className={`${isCompact ? 'text-sm' : 'text-base'} font-black ${colorClasses[color]}`}>{value}</span>
    </div>
  );
});

interface WorkerStatBoxProps {
  label: string;
  registered: number;
  present: number;
  absent: number;
  isCompact: boolean;
  isList: boolean;
  isAr: boolean;
  employees: Employee[];
  attendanceByEmployeeToday: Map<string, AttendanceRecord>;
  sectionName: string;
  getSectionDisplayName: (sectionName: string) => string;
  className?: string;
}

const WorkerStatBox: FC<WorkerStatBoxProps> = memo(({
  label,
  registered,
  present,
  absent,
  isCompact,
  isList,
  isAr,
  employees,
  attendanceByEmployeeToday,
  sectionName,
  getSectionDisplayName,
  className
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(280, window.innerWidth - 16);
      const height = menuRef.current?.offsetHeight || Math.min(320, window.innerHeight - 16);
      let left = isAr ? rect.right - width : rect.left;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      let top = rect.bottom + 6;
      if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
      setMenuPosition({ top, left });
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!buttonRef.current?.contains(target) && !menuRef.current?.contains(target)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isAr, employees.length]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={event => {
          event.stopPropagation();
          setIsOpen(open => !open);
        }}
        aria-expanded={isOpen}
        aria-label={isAr ? `عرض عمال قسم ${sectionName}` : `Show ${sectionName} workers`}
        className={`neu-inset ${isList ? 'min-w-[170px] px-2 py-1' : `${isCompact ? 'p-1' : 'p-2'} w-full ${isCompact ? 'rounded-xl' : 'rounded-2xl'}`} ${className || ''} flex cursor-pointer flex-col items-center justify-center transition-colors hover:bg-white/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500`}
      >
        <span className="mb-1 flex w-full items-center justify-center gap-1.5">
          <Users size={12} className="text-orange-500" />
          <span className="text-[7px] font-black uppercase tracking-widest text-gray-400">{label}</span>
        </span>
        <span className={`flex w-full items-center justify-center ${isList ? 'gap-2' : 'gap-1.5'}`}>
          <span className="text-center text-[8px] font-black text-slate-600" title={isAr ? 'عدد العمال المسجلين' : 'Registered workers'}>
            {isAr ? 'مسجل' : 'Reg.'} <b className="text-[10px]">{registered}</b>
          </span>
          <span className="text-center text-[8px] font-black text-emerald-700" title={isAr ? 'عدد العمال الحاضرين' : 'Present workers'}>
            {isAr ? 'حاضر' : 'Present'} <b className="text-[10px]">{present}</b>
          </span>
          <span className="text-center text-[8px] font-black text-red-600" title={isAr ? 'عدد العمال الغائبين' : 'Absent workers'}>
            {isAr ? 'غائب' : 'Absent'} <b className="text-[10px]">{absent}</b>
          </span>
        </span>
      </button>
      {isOpen && menuPosition && createPortal(
        <div
          ref={menuRef}
          role="dialog"
          aria-label={isAr ? `عمال قسم ${sectionName}` : `${sectionName} workers`}
          onClick={event => event.stopPropagation()}
          className="fixed z-[20000] flex max-h-[min(60vh,360px)] w-[min(280px,calc(100vw-16px))] flex-col overflow-hidden rounded-xl border border-white/80 bg-[#e8edf4] p-2 shadow-[0_16px_40px_rgba(15,23,42,0.24)]"
          style={menuPosition}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-white/80 px-1 pb-1.5">
            <span className="text-[10px] font-black text-gray-500">
              {isAr ? `الإجمالي: ${employees.length}` : `Registered: ${employees.length}`}
            </span>
            <span className="truncate text-[11px] font-black text-blue-700">{getSectionDisplayName(sectionName)}</span>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pt-1.5">
            {employees.length === 0 ? (
              <p className="p-4 text-center text-[10px] font-bold text-gray-400">
                {isAr ? 'لا يوجد موظفون مسجلون في هذا القسم' : 'No employees registered in this section'}
              </p>
            ) : employees.map(employee => {
              const record = attendanceByEmployeeToday.get(employee.id);
              const isPresent = record?.status === 'present' || record?.status === 'late';
              const hasOtherAssignment = Boolean(record?.assignedSectionId && record.assignedSectionId !== sectionName);
              return (
                <div key={employee.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/70 px-2 py-1.5">
                  <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[8px] font-black ${isPresent ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                    {isPresent ? (isAr ? 'حاضر' : 'Present') : (isAr ? 'غائب' : 'Absent')}
                  </span>
                  <span className="min-w-0 flex-1 text-right">
                    <span className="block truncate text-[10px] font-black text-gray-800">{employee.name}</span>
                    <span className="block truncate text-[8px] font-bold text-gray-500">
                      {hasOtherAssignment
                        ? `${isAr ? 'مكلف بقسم' : 'Assigned to'} ${getSectionDisplayName(record?.assignedSectionId || '')}`
                        : employee.position}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>,
        document.body
      )}
    </>
  );
});

export default FactorySections;
