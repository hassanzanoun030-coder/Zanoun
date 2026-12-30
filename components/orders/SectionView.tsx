import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { 
  ArrowRight, 
  Users, 
  RefreshCw, 
  Play, 
  Pause, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  AlarmClock,
  FileText,
  Search,
  Filter,
  Calendar,
  SortAsc,
  SortDesc,
  LayoutGrid,
  Grid3X3,
  LayoutList,
  StretchHorizontal,
  RotateCcw,
  Activity,
  X,
  Eye,
  FileSearch,
  Circle
} from 'lucide-react';
import { OperationOrder, OperationOrderItem, Section, SectionItemStatus, OrderFilterStatus } from '../../types';
import { LiveCountdown, LiveElapsedTimer, StatusFilterButtons } from './OrderComponents';
import { useApp, useAppData } from '../../AppContext';
import { useMachineTimer } from '../../hooks/useMachineTimer';
import { useTimer } from '../../hooks/useTimer';
import { MachineButton } from './MachineButton';
import { isTimeInRange } from '../../utils';
import { getDeliveredQuantityFloor } from '../../src/lib/operationOrderProgress';

interface SectionViewProps {
  isAr: boolean;
  sectionFilter: string;
  handleGoBackToSections: () => void;
  setShowWorkersModal: (val: boolean) => void;
  refreshSections: () => void;
  filteredOrders: OperationOrder[];
  handleStartItem: (orderId: string, itemId: string) => void;
  handleTechnicianToggle: (order: OperationOrder, employeeId: string) => void;
  handlePauseItem: (orderId: string, itemId: string) => void;
  handleCompleteItem: (orderId: string, itemId: string) => void;
  handleCompleteItems?: (items: { orderId: string; itemId: string }[]) => Promise<boolean>;
  handleMachineStatusChange?: (orderId: string, itemId: string, machineId: string, machineName: string, status: SectionItemStatus) => void;
  handleSetSuggestedTime: (orderId: string, itemId: string) => void;
  formatOperationTime: (minutes: number) => string;
  statusFilter: OrderFilterStatus;
  setStatusFilter: (filter: OrderFilterStatus) => void;
  filterCounts: Record<string, number>;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  orderViewMode: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'sheet';
  setOrderViewMode: (mode: 'standard' | 'compact' | 'list' | 'table' | 'icon') => void;
  sortBy: 'status' | 'progress' | 'date' | 'registration' | 'deadline' | 'total' | 'client' | 'orderNumber';
  setSortBy: (by: 'status' | 'progress' | 'date' | 'registration' | 'deadline' | 'total' | 'client' | 'orderNumber') => void;
  sortOrder: 'asc' | 'desc' | null;
  setSortOrder: (order: 'asc' | 'desc' | null) => void;
  dateRange: { from: string; to: string };
  setDateRange: (range: { from: string; to: string }) => void;
  getSectionDisplayName: (name: string) => string;
  handlePreviewOrder?: (order: OperationOrder) => void;
  handleFullOrderReport?: (order: OperationOrder) => void;
  embedded?: boolean;
  hideOrderFilterBanner?: boolean;
  productionSectionHeaderStyle?: boolean;
}

type SectionOrderItem = OperationOrderItem & { _orderId: string };

const formatLiveTime = (minutes: number) => {
  const totalSeconds = Math.max(0, Math.floor(minutes * 60));
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const TechnicianElapsedTime: React.FC<{
  items: OperationOrderItem[];
  section: string;
  employeeId: string;
}> = React.memo(({ items, section, employeeId }) => {
  const now = useTimer();
  const minutes = items.reduce((total, item) => {
    const entry = item.technicianWorkPerSection?.[section]?.[employeeId];
    if (!entry) return total;
    return total + entry.workMinutes + (entry.lastStartTimestamp ? (now - entry.lastStartTimestamp) / 60000 : 0);
  }, 0);
  return <>{formatLiveTime(minutes)}</>;
});

const OrderTimeTotals: React.FC<{
  items: SectionOrderItem[];
  section: string;
  machines: Section['machines'];
  selectedTechnicianIds: Set<string>;
  isAr: boolean;
}> = React.memo(({ items, section, machines = [], selectedTechnicianIds, isAr }) => {
  const now = useTimer();
  const machineByKey = React.useMemo(() => {
    const map = new Map<string, string>();
    machines.forEach(machine => {
      map.set(machine.id, machine.id);
      map.set(machine.name, machine.id);
    });
    return map;
  }, [machines]);

  let sectionMinutes = 0;
  const machineMinutesByKey = new Map<string, number>();
  const techniciansWithTime = new Set(selectedTechnicianIds);
  items.forEach(item => {
    const savedSectionMinutes = item.workMinutesPerSection?.[section] || 0;
    const lastStart = item.lastStartTimestampPerSection?.[section];
    sectionMinutes += savedSectionMinutes + (
      item.statusPerSection?.[section] === 'running' && lastStart
        ? (now - lastStart) / 60000
        : 0
    );

    Object.entries(item.machineAssignmentsPerSection?.[section] || {}).forEach(([machineKey, assignment]) => {
      const machineAssignment = assignment as { machineId?: string; workMinutes?: number; status?: string; lastStartTimestamp?: number };
      const machineId = machineByKey.get(machineKey) || machineAssignment.machineId || machineKey;
      const liveMinutes = machineAssignment.status === 'running' && machineAssignment.lastStartTimestamp
        ? (now - machineAssignment.lastStartTimestamp) / 60000
        : 0;
      const currentMinutes = Number(machineAssignment.workMinutes || 0) + liveMinutes;
      machineMinutesByKey.set(machineId, Math.max(machineMinutesByKey.get(machineId) || 0, currentMinutes));
    });

    Object.keys(item.technicianWorkPerSection?.[section] || {}).forEach(id => techniciansWithTime.add(id));
  });

  const machineMinutes = Array.from(machineMinutesByKey.values()).reduce((total, minutes) => total + minutes, 0);
  const technicianMinutes = Array.from(techniciansWithTime).reduce((total, technicianId) => {
    return total + items.reduce((itemTotal, item) => {
      const entry = item.technicianWorkPerSection?.[section]?.[technicianId];
      if (!entry) return itemTotal;
      return itemTotal + entry.workMinutes + (entry.lastStartTimestamp ? (now - entry.lastStartTimestamp) / 60000 : 0);
    }, 0);
  }, 0);
  const cards = [
    { label: isAr ? 'إجمالي تشغيل القسم' : 'Section Total', value: sectionMinutes, className: 'bg-blue-50 text-blue-700 border-blue-100' },
    { label: isAr ? 'إجمالي تشغيل الماكينات' : 'Machines Total', value: machineMinutes, className: 'bg-orange-50 text-orange-700 border-orange-100' },
    { label: isAr ? 'إجمالي تشغيل الفنيين' : 'Technicians Total', value: technicianMinutes, className: 'bg-emerald-50 text-emerald-700 border-emerald-100' }
  ];

  return (
    <div className="flex flex-col items-center gap-1.5">
      {cards.map(card => (
        <div key={card.label} className={`flex w-full min-w-[118px] items-center justify-between gap-2 rounded-lg border px-2 py-1 ${card.className}`}>
          <span className="text-[8px] font-black whitespace-nowrap">{card.label}</span>
          <span className="text-[10px] font-black tabular-nums">{formatLiveTime(card.value)}</span>
        </div>
      ))}
    </div>
  );
});

const SectionViewComponent: React.FC<SectionViewProps> = ({
  isAr,
  sectionFilter,
  handleGoBackToSections,
  setShowWorkersModal,
  refreshSections,
  filteredOrders,
  handleStartItem,
  handleTechnicianToggle,
  handlePauseItem,
  handleCompleteItem,
  handleCompleteItems,
  handleMachineStatusChange,
  handleSetSuggestedTime,
  formatOperationTime,
  statusFilter,
  setStatusFilter,
  filterCounts,
  searchTerm,
  setSearchTerm,
  orderViewMode,
  setOrderViewMode,
  sortBy,
  setSortBy,
  sortOrder,
  setSortOrder,
  dateRange,
  setDateRange,
  getSectionDisplayName,
  handlePreviewOrder,
  handleFullOrderReport,
  embedded = false,
  hideOrderFilterBanner = false,
  productionSectionHeaderStyle = false
}) => {
  const { toggleSectionTask, orderFilter, setOrderFilter, settings, updateProducedQuantity, saveOperationOrder } = useApp();
  const { employees, attendance, sections } = useAppData();
  const getSectionFinishedQuantity = (item: OperationOrderItem) => Math.max(
    Number(item.producedQuantityPerSection?.[sectionFilter]) || 0,
    getDeliveredQuantityFloor(item.deliveredQuantity, item.quantity)
  );

  useEffect(() => {
    if (productionSectionHeaderStyle) {
      document.dispatchEvent(new Event('clearAppTableSelection'));
    }
  }, [productionSectionHeaderStyle, sectionFilter]);

  const today = new Date().toISOString().split('T')[0];
  const [sectionQuantities, setSectionQuantities] = useState<Record<string, number>>({});
  const employeesById = React.useMemo(
    () => new Map((employees || []).map(employee => [employee.id, employee])),
    [employees]
  );

  const groupedOrders = React.useMemo(() => {
    const groups: Record<string, { order: OperationOrder; items: (OperationOrderItem & { _orderId: string })[] }> = {};

    const normalize = (value: string) => value.trim().toLocaleLowerCase();
    const itemMatchesSectionSelection = (selectedTasks: string[], item: OperationOrderItem) => {
      // The item is already assigned to this section. Section task labels are
      // optional, so they should refine the list only when they exist.
      if (selectedTasks.length === 0) return true;

      const itemValues = [item.itemName, ...(item.technicalSpecs || '').split('\n')]
        .flatMap(value => {
          const parts = value.split(' | ');
          return parts.length > 1 ? [value, parts.slice(1).join(' | ')] : [value];
        })
        .map(normalize)
        .filter(Boolean);

      return selectedTasks.some(task => itemValues.includes(task));
    };
    
    filteredOrders.forEach(order => {
      const key = order.quotationId || order.id;
      const selectedTasks = (order.sectionTasks?.[sectionFilter] || [])
        .map(task => normalize(String(task.task || '')))
        .filter(Boolean);
      if (!groups[key]) {
        groups[key] = { 
          order, 
          items: [] 
        };
      }
      
      const sectionItems = order.items
        .filter(item => item.sections && item.sections.includes(sectionFilter) && itemMatchesSectionSelection(selectedTasks, item));
      
      groups[key].items.push(...sectionItems.map(item => ({ ...item, _orderId: order.id })));
    });
    
    return Object.values(groups).filter(group => group.items.length > 0);
  }, [filteredOrders, sectionFilter]);

  useEffect(() => {
    const quantities: Record<string, number> = {};
    groupedOrders.forEach(({ items }) => {
      items.forEach(item => {
        quantities[item.id] = getSectionFinishedQuantity(item);
      });
    });
    setSectionQuantities(quantities);
  }, [groupedOrders, sectionFilter]);

  const handleQuantityInputChange = (itemId: string, value: number) => {
    setSectionQuantities(prev => ({
      ...prev,
      [itemId]: value
    }));
  };

  const handleQuantityInputBlur = async (orderId: string, item: OperationOrderItem) => {
    const rawValue = sectionQuantities[item.id] ?? getSectionFinishedQuantity(item);
    const minimumQuantity = getDeliveredQuantityFloor(item.deliveredQuantity, item.quantity);
    const clamped = Math.max(minimumQuantity, Math.min(rawValue, item.quantity));
    if (clamped !== (item.producedQuantityPerSection?.[sectionFilter] ?? 0)) {
      await updateProducedQuantity(orderId, item.id, sectionFilter, clamped);
    }
  };

  const handleToggleSectionItemCompletion = async (orderId: string, item: OperationOrderItem) => {
    const currentQty = getSectionFinishedQuantity(item);
    const isCurrentlyComplete = item.statusPerSection?.[sectionFilter] === 'completed' || currentQty >= item.quantity;
    const newQty = isCurrentlyComplete
      ? getDeliveredQuantityFloor(item.deliveredQuantity, item.quantity)
      : item.quantity;
    setSectionQuantities(prev => ({ ...prev, [item.id]: newQty }));
    await updateProducedQuantity(orderId, item.id, sectionFilter, newQty);
  };

  const sectionTechnicians = React.useMemo(() => {
    const currentDate = new Date();
    const today = currentDate.toISOString().split('T')[0];
    const currentTime = currentDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const shiftStart = settings.globalShiftStart || '08:00';
    const shiftEnd = settings.globalShiftEnd || '17:00';
    const breakStart = settings.globalBreakStart || '';
    const breakEnd = settings.globalBreakEnd || '';
    const withinRegularShift = isTimeInRange(currentTime, shiftStart, shiftEnd)
      && !(breakStart && breakEnd && isTimeInRange(currentTime, breakStart, breakEnd));
    const section = (sections || []).find(item => item.id === sectionFilter || item.name === sectionFilter);
    const normalizeSection = (value?: string) => value?.trim().toLocaleLowerCase() || '';
    const sectionIdentifiers = new Set(
      [sectionFilter, section?.id, section?.name]
        .map(value => normalizeSection(value))
        .filter(Boolean)
    );
    const sectionMatches = (value?: string) => sectionIdentifiers.has(normalizeSection(value));
    const technicians = new Map<string, { id: string; name: string; overtime: boolean }>();

    (attendance || [])
      .filter(record => record.date?.slice(0, 10) === today && (record.status === 'present' || record.status === 'late'))
      .forEach(record => {
        const overtimeStart = record.overtimeStartTime || '';
        const overtimeEnd = record.overtimeEndTime || '';
        const overtimeIsActive = Boolean(overtimeStart) && (
          overtimeEnd
            ? isTimeInRange(currentTime, overtimeStart, overtimeEnd)
            : Boolean(settings.overtimeSession?.isActive)
        );
        const employee = employeesById.get(record.employeeId);
        if (!employee) return;
        const assignedSection = record.assignedSectionId || employee.sectionId;
        const overtimeSection = record.overtimeSectionId || assignedSection;
        const isOvertime = !withinRegularShift && sectionMatches(overtimeSection) && overtimeIsActive;
        const isRegular = sectionMatches(assignedSection);
        if (!isRegular && !isOvertime) return;

        const existing = technicians.get(employee.id);
        technicians.set(employee.id, {
          id: employee.id,
          name: employee.name,
          overtime: Boolean(existing?.overtime || isOvertime)
        });
      });

    return Array.from(technicians.values());
  }, [attendance, employeesById, sectionFilter, settings]);

  const selectedTechnicianIds = React.useMemo(() => {
    const ids = new Set<string>();
    groupedOrders.forEach(({ items }) => {
      (items || []).forEach(item => {
        (item.technicianIdsPerSection?.[sectionFilter] || []).forEach(id => ids.add(id));
      });
    });
    return ids;
  }, [groupedOrders, sectionFilter]);

  const getLatestSectionStatusTimestamp = (items: (OperationOrderItem & { _orderId: string })[]) => {
    const timestamps = items.flatMap(item => [
      item.statusUpdatedAtPerSection?.[sectionFilter] || 0,
      item.actualStartTimestampPerSection?.[sectionFilter] || 0,
      item.actualEndTimestampPerSection?.[sectionFilter] || 0,
      item.lastPauseTimestampPerSection?.[sectionFilter] || 0,
      ...(item.completionLogPerSection?.[sectionFilter] || []).map(entry => entry.timestamp),
      ...(item.pauseLogPerSection?.[sectionFilter] || []).map(entry => entry.timestamp)
    ]);
    const latestTimestamp = Math.max(0, ...timestamps.filter(Number.isFinite));
    return latestTimestamp > 0 ? latestTimestamp : null;
  };

  const handleStartAll = async (order: OperationOrder, items: (OperationOrderItem & { _orderId: string })[]) => {
    const soleTechnician = sectionTechnicians.length === 1 ? sectionTechnicians[0] : null;

    if (soleTechnician) {
      const now = Date.now();
      const updatedOrder: OperationOrder = {
        ...order,
        status: order.status === 'pending' || order.status === 'completed' ? 'in_progress' : order.status,
        items: order.items.map(item => {
          const currentEntry = item.technicianWorkPerSection?.[sectionFilter]?.[soleTechnician.id] || { workMinutes: 0 };
          return {
            ...item,
            statusPerSection: { ...item.statusPerSection, [sectionFilter]: 'running' },
            statusUpdatedAtPerSection: { ...item.statusUpdatedAtPerSection, [sectionFilter]: now },
            lastStartTimestampPerSection: { ...item.lastStartTimestampPerSection, [sectionFilter]: item.lastStartTimestampPerSection?.[sectionFilter] || now },
            technicianIdsPerSection: {
              ...item.technicianIdsPerSection,
              [sectionFilter]: Array.from(new Set([...(item.technicianIdsPerSection?.[sectionFilter] || []), soleTechnician.id]))
            },
            technicianWorkPerSection: {
              ...item.technicianWorkPerSection,
              [sectionFilter]: {
                ...item.technicianWorkPerSection?.[sectionFilter],
                [soleTechnician.id]: { ...currentEntry, lastStartTimestamp: now }
              }
            }
          };
        })
      };
      await saveOperationOrder(updatedOrder);
      return;
    }

    await Promise.all(items.map(item => handleStartItem(item._orderId, item.id)));
  };

  const handleCompleteAll = async (items: SectionOrderItem[]) => {
    const itemsToComplete = items.filter(item => item.statusPerSection?.[sectionFilter] !== 'completed');
    if (itemsToComplete.length === 0) return;

    if (!handleCompleteItems) {
      itemsToComplete.forEach(item => handleCompleteItem(item._orderId, item.id));
      return;
    }

    if (await handleCompleteItems(itemsToComplete.map(item => ({ orderId: item._orderId, itemId: item.id })))) {
      handleGoBackToSections();
    }
  };

  const getGridClass = () => {
    switch (orderViewMode) {
      case 'compact': return 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4';
      case 'list': return 'flex flex-col gap-4';
      case 'table': return 'block';
      case 'icon': return 'grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-3';
      default: return 'grid grid-cols-1 lg:grid-cols-2 gap-6';
    }
  };

  const renderTableView = () => {
    const sectionMachines = ((sections || []).find(s => s && s.name === sectionFilter)?.machines || []).filter(machine => machine.status !== 'not_working');

    return (
      <div className={`${embedded || orderViewMode === 'table' ? 'flex-1 min-h-0 w-full p-0 mt-1 bg-transparent shadow-none border-0 rounded-none overflow-auto custom-scrollbar' : 'neu-flat rounded-[35px] p-2 bg-white/80 backdrop-blur-sm shadow-xl mt-4 transition-all duration-500 overflow-auto custom-scrollbar border border-white/40'}`}>
        {groupedOrders.map(({ order, items }, orderIndex) => {
          const isRunning = items.some(item => item.statusPerSection?.[sectionFilter] === 'running');
          const isCompleted = items.every(item => item.statusPerSection?.[sectionFilter] === 'completed');
          const isPaused = !isRunning && items.some(item => item.statusPerSection?.[sectionFilter] === 'paused');
          const isWaiting = !isRunning && !isPaused && items.some(item => item.statusPerSection?.[sectionFilter] === 'waiting_purchases');
          const isOvertime = items.some(item => item.isOvertimePerSection?.[sectionFilter]);
          const latestStatusTimestamp = getLatestSectionStatusTimestamp(items);
          const localizedOrderStatus = {
            pending: isAr ? 'قيد الانتظار' : 'Pending',
            in_progress: isAr ? 'قيد التنفيذ' : 'In progress',
            completed: isAr ? 'مكتمل' : 'Completed',
            delayed: isAr ? 'متأخر' : 'Delayed',
            delivered: isAr ? 'تم التسليم' : 'Delivered'
          }[order.status];
          const canCompleteAll = !isCompleted && (isRunning || isPaused || isWaiting);
          const sectionTasks = order.sectionTasks?.[sectionFilter] || [];
          const completedTasks = order.completedSectionTasks?.[sectionFilter] || [];
          const orderTechnicianIds = new Set(
            order.items.flatMap(item => item.technicianIdsPerSection?.[sectionFilter] || [])
          );

          return (
            <div
              key={`section-order-${order.id}`}
              data-app-table-selection-ignore={productionSectionHeaderStyle ? 'true' : undefined}
              data-app-table-selection-ignore-descendants={productionSectionHeaderStyle ? 'true' : undefined}
              className={productionSectionHeaderStyle ? 'mb-3 overflow-visible rounded-xl border border-blue-200 bg-white shadow-sm' : embedded || orderViewMode === 'table' ? 'mb-1 overflow-visible rounded-none border border-black bg-transparent shadow-none' : 'mb-5 overflow-hidden rounded-[30px] border border-blue-100 bg-white shadow-sm'}
            >
              <table
                className={`section-task-table w-full text-right border-collapse ${productionSectionHeaderStyle ? 'min-w-[1120px]' : ''}`}
                data-production-section-orders={productionSectionHeaderStyle ? 'true' : undefined}
                data-app-table-selection-ignore="true"
                dir={isAr ? 'rtl' : 'ltr'}
              >
                {productionSectionHeaderStyle && (
                  <colgroup>
                    <col style={{ width: '3%' }} />
                    <col style={{ width: '5%' }} />
                    <col style={{ width: '39%' }} />
                    <col style={{ width: '17%' }} />
                    <col style={{ width: '19%' }} />
                    <col style={{ width: '17%' }} />
                  </colgroup>
                )}
                <thead className={productionSectionHeaderStyle ? 'bg-transparent text-slate-700' : 'bg-blue-700 text-white'}>
                  {!embedded && <tr className="section-order-meta-row" data-app-table-selection-ignore={productionSectionHeaderStyle ? 'true' : undefined}>
                    <th colSpan={5} className={`section-order-meta-cell text-right ${productionSectionHeaderStyle ? 'border border-blue-700 bg-blue-700 p-0 text-white' : 'border-b border-blue-600/50'}`}>
                      {productionSectionHeaderStyle ? (
                        <div className="w-full overflow-x-auto">
                          <div className="flex min-w-max flex-nowrap divide-x divide-x-reverse divide-blue-400/70" dir={isAr ? 'rtl' : 'ltr'}>
                            {[
                            { label: '', value: String(orderIndex + 1) },
                            { label: isAr ? 'التسجيل' : 'Registration', value: order.registrationDate || '-' },
                            { label: isAr ? 'التسليم' : 'Delivery', value: order.deadline || '-' },
                            { label: isAr ? 'الحالة' : 'Status', value: localizedOrderStatus },
                            { label: isAr ? 'أمر التشغيل' : 'Work order', value: `#${order.orderNumber || order.id}` },
                            { label: isAr ? 'رقم عرض السعر' : 'Quote number', value: order.quotationId || '-' },
                            { label: isAr ? 'النوع' : 'Type', value: order.orderType === 'sample' ? (isAr ? 'عينة' : 'Sample') : (isAr ? 'طلبية' : 'Order') },
                            {
                              label: '',
                              value: (
                                <span className="flex w-full flex-col items-center gap-0.5 leading-tight">
                                  <span className="flex w-full items-center justify-center gap-1">
                                    <span className="font-bold text-blue-100">{isAr ? 'العميل:' : 'Client:'}</span>
                                    <span>{order.clientName || '-'}</span>
                                  </span>
                                  <span className="flex w-full items-center justify-center gap-1 text-[8px]">
                                    <span className="font-bold text-blue-100">{isAr ? 'المندوب:' : 'Rep:'}</span>
                                    <span>{order.representative || '-'}</span>
                                  </span>
                                </span>
                              )
                            },
                            { label: isAr ? 'التسليم الفعلي' : 'Actual delivery', value: order.deliveryDate || '-' }
                          ].map(({ label, value }, metadataIndex) => (
                            <div
                              key={`${metadataIndex}-${label}`}
                              className={`flex h-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap px-2 ${metadataIndex === 0 ? 'w-14 bg-blue-800/70' : metadataIndex === 7 ? 'w-48' : metadataIndex === 6 ? 'w-24' : 'w-32'}`}
                            >
                              {label && <span className="text-[9px] font-bold text-blue-100">{label}:</span>}
                              <span className={`text-[10px] font-black ${metadataIndex === 3 && order.status !== 'completed' && order.status !== 'delivered' ? 'text-amber-200' : 'text-white'}`}>{value}</span>
                            </div>
                          ))}
                          </div>
                        </div>
                      ) : (
                      <div className="flex items-start gap-3">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center border border-white/80 bg-white text-[13px] font-black tabular-nums text-blue-700"
                          title={isAr ? `ترتيب الأمر داخل القسم: ${orderIndex + 1}` : `Order position in section: ${orderIndex + 1}`}
                          aria-label={isAr ? `الأمر رقم ${orderIndex + 1} داخل القسم` : `Section order ${orderIndex + 1}`}
                        >
                          {orderIndex + 1}
                        </span>
                        <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-5">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'اسم العميل:' : 'Client:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-white">{order.clientName}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'المندوب:' : 'Rep:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-white">{order.representative}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'عرض السعر:' : 'Quote:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-white">{order.quotationId}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'أمر التشغيل:' : 'Work Order:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-white">#{order.orderNumber || order.id}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'التسجيل:' : 'Reg:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-white">{order.registrationDate}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'الموعد النهائي:' : 'Deadline:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-red-100">{order.deadline}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'طلب التوريد:' : 'Supply Req:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-white">{order.supplyRequestNumber || '-'}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'طلب الشراء:' : 'Purchase Req:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-white">{order.purchaseRequestNumber || '-'}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'التسليم الفعلي:' : 'Delivery:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-white">{order.deliveryDate || '-'}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="whitespace-nowrap text-[11px] text-blue-100 font-bold">{isAr ? 'الفاتورة:' : 'Invoice:'}</span>
                          <span className="min-w-0 break-words text-[12px] leading-5 font-black text-white">{order.invoiceNumber || '-'}</span>
                        </div>
                        </div>
                      </div>
                      )}
                    </th>
                  </tr>}
                  <tr className="bg-blue-700 text-white h-8">
                    <th className={`px-1 py-1 text-right font-black uppercase text-[10px] tracking-widest ${productionSectionHeaderStyle ? 'w-[5%]' : 'w-[12%]'}`}>{isAr ? 'الحالة' : 'Status'}</th>
                    <th className={`px-1 py-1 text-right font-black uppercase text-[10px] tracking-widest ${productionSectionHeaderStyle ? 'w-[39%]' : 'w-[30%]'}`}>{isAr ? 'الأصناف' : 'Items'}</th>
                    <th className={`px-2 py-1 text-center font-black uppercase text-[10px] tracking-widest ${productionSectionHeaderStyle ? 'w-[17%]' : 'w-[18%]'}`}>{isAr ? 'الفنيين' : 'Technicians'}</th>
                    <th className={`px-2 py-1 text-center font-black uppercase text-[10px] tracking-widest ${productionSectionHeaderStyle ? 'w-[19%]' : 'w-[20%]'}`}>{isAr ? 'الماكينات' : 'Machines'}</th>
                    <th className={`px-1 py-1 text-center font-black uppercase text-[10px] tracking-widest ${productionSectionHeaderStyle ? 'w-[17%]' : 'w-[20%]'}`}>{isAr ? 'الوقت والإجراءات' : 'Time & Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr 
                    className={`group transition-all duration-300 ${
                      isRunning ? 'bg-blue-50/60 shadow-sm ring-1 ring-blue-100' : 
                      isCompleted ? 'bg-emerald-50/40 opacity-80' : 
                      isPaused ? 'bg-orange-50/60' :
                      'bg-gray-50/50 hover:bg-white hover:shadow-md'
                    } rounded-b-2xl overflow-hidden`}
                  >
                    <td className={`px-2 py-1 ${isAr ? 'first:rounded-r-2xl last:rounded-l-2xl' : 'first:rounded-l-2xl last:rounded-r-2xl'}`}>
                      <div className="flex flex-col gap-0.5 items-start">
                        <span className={`px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-wider shadow-sm ${
                          isCompleted ? 'bg-emerald-500 text-white' : 
                          isRunning ? 'bg-blue-500 text-white' : 
                          isPaused ? 'bg-orange-500 text-white' :
                          'bg-gray-200 text-gray-500'
                        }`}>
                          {isCompleted ? (isAr ? 'مكتمل' : 'Done') : isRunning ? (isAr ? 'تشغيل' : 'Run') : isPaused ? (isAr ? 'مؤقت' : 'Pause') : (isAr ? 'انتظار' : 'Wait')}
                        </span>
                        {latestStatusTimestamp && (
                          <span className="text-[8px] font-bold leading-tight text-gray-500" dir="auto">
                            {new Date(latestStatusTimestamp).toLocaleDateString(isAr ? 'ar-EG' : 'en-GB')}
                          </span>
                        )}
                        {isOvertime && (
                          <span className="px-1.5 py-0.5 rounded-md text-[7px] font-black uppercase bg-purple-500 text-white shadow-sm flex items-center gap-1">
                            <Clock size={7} />
                            {isAr ? 'إضافي' : 'OT'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-1 text-right">
                      <div className={`flex flex-col ${productionSectionHeaderStyle ? 'gap-1' : 'gap-2'}`}>
                        {items.map((item, idx) => {
                          const currentQty = getSectionFinishedQuantity(item);
                          const isCompleted = item.statusPerSection?.[sectionFilter] === 'completed' || currentQty >= item.quantity;
                          return (
                            <div
                              key={item.id || `section-item-${idx}`}
                              className={`min-w-0 border border-slate-100 bg-slate-50/90 ${
                                productionSectionHeaderStyle ? 'flex items-center gap-1 rounded-lg px-1 py-1' : 'flex w-full flex-col gap-1 rounded-2xl p-2'
                              }`}
                            >
                              <div className={`flex min-w-0 items-center ${productionSectionHeaderStyle ? 'flex-1 gap-1' : 'w-full justify-between gap-2'}`}>
                                <div className={`flex min-w-0 items-center ${productionSectionHeaderStyle ? 'flex-1 gap-1' : 'gap-2'}`}>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleSectionItemCompletion(item._orderId, item)}
                                    className={`flex shrink-0 items-center justify-center rounded-md border transition-colors ${productionSectionHeaderStyle ? 'h-4 w-4' : 'h-5 w-5 rounded-lg'} ${isCompleted ? 'bg-emerald-500 border-emerald-600 text-white' : currentQty > 0 ? 'bg-blue-100 border-blue-300 text-blue-700' : 'bg-white border-gray-300 text-gray-400'}`}
                                    title={isCompleted ? (isAr ? 'تم الانتهاء' : 'Completed') : (currentQty > 0 ? (isAr ? 'قيد الإكمال' : 'Partial') : (isAr ? 'غير مكتمل' : 'Not completed'))}
                                  >
                                    {isCompleted ? <CheckCircle2 size={productionSectionHeaderStyle ? 11 : 14} /> : currentQty > 0 ? '•' : ''}
                                  </button>
                                  <div className={`flex min-w-0 ${productionSectionHeaderStyle ? 'flex-1 flex-row items-center gap-1' : 'flex-col'}`}>
                                    <span className={`font-black text-gray-800 ${productionSectionHeaderStyle ? 'truncate text-[9px]' : 'text-[10px]'}`} title={item.itemName}>{item.itemName}</span>
                                    <span className={`text-gray-400 font-bold uppercase tracking-tighter ${productionSectionHeaderStyle ? 'hidden text-[7px] sm:inline' : 'text-[8px]'}`}>{order.quotationId || ''}</span>
                                  </div>
                                </div>
                                <span className={`shrink-0 text-right font-black tabular-nums text-gray-600 ${productionSectionHeaderStyle ? 'text-[11px]' : 'text-[10px]'}`} title={`${isAr ? 'الكمية / المنجز' : 'Quantity / done'}: ${item.quantity} / ${currentQty}`}>
                                  {productionSectionHeaderStyle ? `${item.quantity}/${currentQty}` : <>{isAr ? 'الكمية:' : 'Qty:'} {item.quantity}<span className="block text-[9px] font-bold text-gray-500">{isAr ? 'منجز:' : 'Done:'} {currentQty}</span></>}
                                </span>
                              </div>
                              <div className={`flex items-center ${productionSectionHeaderStyle ? 'shrink-0 gap-1' : 'w-full gap-2'}`}>
                                {!productionSectionHeaderStyle && <label className="whitespace-nowrap text-[9px] font-black text-gray-500">{isAr ? 'الكمية المنتهية' : 'Finished Qty'}</label>}
                                <input
                                  type="number"
                                  min={getDeliveredQuantityFloor(item.deliveredQuantity, item.quantity)}
                                  max={item.quantity}
                                  value={sectionQuantities[item.id] ?? currentQty}
                                  onChange={e => handleQuantityInputChange(item.id, Number(e.target.value || 0))}
                                  onBlur={() => handleQuantityInputBlur(item._orderId, item)}
                                  aria-label={isAr ? `الكمية المنتهية: ${item.itemName}` : `Finished quantity: ${item.itemName}`}
                                  className={`rounded-md border border-gray-200 text-right text-[10px] ${productionSectionHeaderStyle ? 'h-6 w-11 px-1' : 'w-20 rounded-xl px-2 py-1'}`}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleToggleSectionItemCompletion(item._orderId, item)}
                                  className={`whitespace-nowrap font-black transition-all ${productionSectionHeaderStyle ? 'rounded-md px-1.5 py-1 text-[8px]' : 'rounded-xl px-2 py-1 text-[10px]'} ${isCompleted ? 'bg-emerald-500 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
                                >
                                  {isCompleted ? (isAr ? 'إلغاء' : 'Reset') : (isAr ? 'اكتمال' : 'Complete')}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-2 py-1 text-center">
                      <div className="mx-auto grid w-full max-w-[270px] grid-cols-1 gap-2">
                        {sectionTechnicians.length > 0 ? sectionTechnicians.map((technician) => {
                          const technicianIsRunning = order.items.some(item => Boolean(item.technicianWorkPerSection?.[sectionFilter]?.[technician.id]?.lastStartTimestamp));
                          const technicianIsHighlighted = technicianIsRunning || orderTechnicianIds.has(technician.id);
                          return (
                          <button
                            key={technician.name}
                            type="button"
                            onClick={() => handleTechnicianToggle(order, technician.id)}
                            className={`flex h-9 w-full min-w-0 items-center gap-2 rounded-xl border px-2.5 text-[10px] font-black shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${technicianIsRunning ? 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-200' : orderTechnicianIds.has(technician.id) ? 'bg-blue-600 text-white border-blue-700' : technician.overtime ? 'bg-orange-50 text-orange-700 border-orange-200' : 'bg-white text-slate-700 border-slate-200'}`}
                            title={technicianIsRunning ? (isAr ? 'إيقاف مؤقت' : 'Pause timer') : (isAr ? 'بدء/استكمال مؤقت الفني' : 'Start/resume technician timer')}
                          >
                            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-black/5 ${technicianIsHighlighted ? 'text-white' : ''}`}>
                              <Users size={12} />
                            </span>
                            <span className={`min-w-0 flex-1 truncate text-right ${technicianIsHighlighted ? 'text-white' : ''}`} title={technician.name}>{technician.name}</span>
                            <span className={`flex h-6 w-[58px] shrink-0 items-center justify-center gap-1 rounded-lg tabular-nums ${technicianIsRunning ? 'bg-emerald-700/70 text-white' : `bg-black/5 ${technicianIsHighlighted ? 'text-white' : ''}`}`}>
                              <Clock size={11} />
                              <span className="text-[9px]">
                                <TechnicianElapsedTime items={order.items} section={sectionFilter} employeeId={technician.id} />
                              </span>
                            </span>
                            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-black/5 ${technicianIsHighlighted ? 'text-white' : ''}`}>
                              {technicianIsRunning ? <Pause size={11} /> : <Play size={11} />}
                            </span>
                            {technician.overtime && <Clock size={11} className={`shrink-0 ${technicianIsHighlighted ? 'text-white' : 'text-orange-500'}`} />}
                          </button>
                          );
                        }) : (
                          <span className="text-[8px] text-gray-400">{isAr ? 'لا يوجد فنيون حاضرون' : 'No technicians present'}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-1 text-center">
                    <div className="mx-auto grid w-full max-w-[270px] grid-cols-1 gap-2">
                      {sectionMachines.map(m => {
                        const assignedItem = items.find(item => item.machineAssignmentsPerSection?.[sectionFilter]?.[m.id] || item.machineAssignmentsPerSection?.[sectionFilter]?.[m.name]);
                        const targetItem = assignedItem || items[0];
                        const mAssignment = assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[m.id] || assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[m.name];
                        const mStatus = mAssignment?.status || 'pending';

                        return (
                          <MachineButton
                            key={m.id}
                            machineId={m.id}
                            machineName={m.name}
                            machineImage={m.image}
                            machineStatus={mStatus}
                            machineObjStatus={m.status}
                            lastStartTimestamp={mAssignment?.lastStartTimestamp}
                            fallbackStartTimestamp={targetItem?.lastStartTimestampPerSection?.[sectionFilter]}
                            workMinutes={mAssignment?.workMinutes}
                            assignedItemName={targetItem?.itemName}
                            onClick={() => targetItem && handleMachineStatusChange?.(targetItem._orderId, targetItem.id, m.id, m.name, mStatus === 'running' ? 'paused' : 'running')}
                            isAr={isAr}
                          />
                        );
                      })}
                    </div>
                  </td>
                  <td className={`px-2 py-1 text-center ${isAr ? 'first:rounded-l-2xl' : 'last:rounded-r-2xl'}`}>
                    <div className="flex flex-col items-center gap-1.5">
                      <OrderTimeTotals
                        items={items}
                        section={sectionFilter}
                        machines={(sections || []).find(section => section?.name === sectionFilter)?.machines}
                        selectedTechnicianIds={selectedTechnicianIds}
                        isAr={isAr}
                      />

                      <div className="flex justify-center gap-1.5 pt-1 border-t border-gray-100 w-full">
                        {!isCompleted && !isRunning && !isPaused && (
                          <button onClick={() => void handleStartAll(order, items)} className="p-1.5 bg-blue-500 text-white rounded-lg shadow-lg shadow-blue-200 hover:scale-110 transition-all" title={isAr ? 'بدء الكل' : 'Start All'}><Play size={12} fill="currentColor" /></button>
                        )}
                        {isRunning && (
                          <button onClick={() => items.filter(i => i.statusPerSection?.[sectionFilter] === 'running').forEach(item => handlePauseItem(item._orderId, item.id))} className="p-1.5 bg-orange-500 text-white rounded-lg shadow-lg shadow-orange-200 hover:scale-110 transition-all" title={isAr ? 'إيقاف الكل' : 'Pause All'}><Pause size={12} fill="currentColor" /></button>
                        )}
                        {isPaused && (
                          <button onClick={() => items.filter(i => i.statusPerSection?.[sectionFilter] === 'paused').forEach(item => handleStartItem(item._orderId, item.id))} className="p-1.5 bg-blue-500 text-white rounded-lg shadow-lg shadow-blue-200 hover:scale-110 transition-all" title={isAr ? 'استئناف الكل' : 'Resume All'}><Play size={12} fill="currentColor" /></button>
                        )}
                        {canCompleteAll && (
                          <button onClick={() => void handleCompleteAll(items)} className="p-1.5 bg-emerald-500 text-white rounded-lg shadow-lg shadow-emerald-200 hover:scale-110 transition-all" title={isAr ? 'إكمال الكل' : 'Complete All'}><CheckCircle2 size={12} /></button>
                        )}
                        {isCompleted && (
                          <button onClick={() => items.forEach(item => handleStartItem(item._orderId, item.id))} className="p-1.5 bg-blue-500 text-white rounded-lg shadow-lg shadow-blue-200 hover:scale-110 transition-all" title={isAr ? 'رجوع للتشغيل للكل' : 'Return to Running for All'}><RotateCcw size={12} /></button>
                        )}
                        <button 
                          onClick={() => items.forEach(item => handleSetSuggestedTime(item._orderId, item.id))} 
                          className="p-1.5 bg-purple-500 text-white rounded-lg shadow-lg shadow-purple-200 hover:scale-110 transition-all" 
                          title={isAr ? 'تحديد وقت للكل' : 'Set Time for All'}
                        >
                          <AlarmClock size={12} />
                        </button>
                        {order.quotationId && handleFullOrderReport && (
                          <button 
                            onClick={() => handleFullOrderReport(order)} 
                            className="p-1.5 bg-purple-500 text-white rounded-lg shadow-lg shadow-purple-200 hover:scale-110 transition-all" 
                            title={isAr ? 'التقرير الشامل' : 'Full Report'}
                          >
                            <FileSearch size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className={`flex flex-col h-full min-h-0 mx-2 transition-all duration-500 ${orderViewMode === 'table' ? 'bg-blue-50/20' : ''}`}>
      {!embedded && !hideOrderFilterBanner && orderFilter && orderFilter !== 'all' && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 flex items-center justify-between p-3 bg-blue-50 border border-blue-100 rounded-2xl shadow-sm"
        >
          <div className="flex items-center gap-2 text-blue-600">
            <Filter size={16} />
            <span className="text-xs font-black">
              {isAr ? `عرض نتائج أمر التشغيل المحدد فقط` : `Showing results for selected order only`}
            </span>
          </div>
          <button 
            onClick={() => setOrderFilter(null)}
            className="neu-button px-3 py-1.5 rounded-xl flex items-center gap-1 text-[10px] font-black text-blue-600 hover:text-blue-700 transition-all bg-white shadow-sm"
          >
            <X size={14} />
            {isAr ? 'إلغاء التصفية' : 'Clear Filter'}
          </button>
        </motion.div>
      )}
      {orderViewMode === 'table' ? renderTableView() : (
        <div className={`${getGridClass()} mt-6 pb-20`}>
          {groupedOrders.map(({ order, items }) => {
            const isRunning = items.some(item => item.statusPerSection?.[sectionFilter] === 'running');
            const isCompleted = items.every(item => item.statusPerSection?.[sectionFilter] === 'completed');
            const isPaused = !isRunning && items.some(item => item.statusPerSection?.[sectionFilter] === 'paused');
            const isWaiting = !isRunning && !isPaused && items.some(item => item.statusPerSection?.[sectionFilter] === 'waiting_purchases');
            const canCompleteAll = !isCompleted && (isRunning || isPaused || isWaiting);
            const isOvertime = items.some(item => item.isOvertimePerSection?.[sectionFilter]);
            const isDelayed = order.status === 'delayed';
            const isIcon = orderViewMode === 'icon';
            const sectionTasks = order.sectionTasks?.[sectionFilter] || [];
            const completedTasks = order.completedSectionTasks?.[sectionFilter] || [];
            
            if (isIcon) {
              return (
                <motion.div
                  key={`section-order-icon-${order.id}`}
                  whileHover={{ scale: 1.1, y: -2 }}
                  onClick={() => handlePreviewOrder?.(order)}
                  className="neu-flat p-2 rounded-xl flex flex-col items-center gap-1 cursor-pointer relative group border border-white/40"
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all ${
                    isRunning ? 'bg-blue-500 text-white animate-pulse' : 
                    isCompleted ? 'bg-emerald-500 text-white' : 
                    isPaused ? 'bg-orange-500 text-white' :
                    'neu-button text-blue-600'
                  }`}>
                    <FileText size={20} />
                  </div>
                  <span className="text-[8px] font-black text-gray-700 text-center truncate w-full">
                    {order.quotationId || order.clientName.split(' ')[0]}
                  </span>
                  <div className="absolute -top-1 -right-1 flex gap-0.5">
                     <div className={`w-2.5 h-2.5 rounded-full border-2 border-white ${
                       isCompleted ? 'bg-emerald-500' : isRunning ? 'bg-blue-500' : isPaused ? 'bg-orange-500' : 'bg-gray-300'
                     }`} />
                  </div>
                </motion.div>
              );
            }

            return (
              <motion.div 
                key={`section-order-${order.id}`} 
                layout 
                className={`neu-flat ${orderViewMode === 'compact' ? 'p-4 rounded-[25px]' : 'p-6 rounded-[35px]'} border border-white/20 relative overflow-hidden transition-all group ${
                  isRunning ? 'ring-2 ring-blue-400/30 bg-blue-50/10' : 
                  isCompleted ? 'opacity-70 grayscale-[0.5]' : 
                  'hover:bg-white/40'
                }`}
              >
                {/* Delayed Indicator */}
                {isDelayed && (
                  <div className="absolute top-0 right-0 left-0 h-1.5 bg-gradient-to-r from-red-500 via-orange-500 to-red-500 z-10" />
                )}

                <div className={`flex justify-between items-start ${orderViewMode === 'compact' ? 'mb-3' : 'mb-6'}`}>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider shadow-sm ${
                        isCompleted ? 'bg-emerald-100 text-emerald-600' : 
                        isRunning ? 'bg-blue-100 text-blue-600' : 
                        isPaused ? 'bg-orange-100 text-orange-600' : 
                        'bg-gray-100 text-gray-400'
                      }`}>
                        {isCompleted ? (isAr ? 'مكتمل' : 'Completed') : 
                        isRunning ? (isAr ? 'قيد التشغيل' : 'Running') : 
                        isPaused ? (isAr ? 'متوقف مؤقتاً' : 'Paused') : 
                        (isAr ? 'بانتظار البدء' : 'Pending')}
                      </span>
                      {isOvertime && (
                        <span className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider shadow-sm bg-purple-100 text-purple-600 flex items-center gap-1">
                          <Clock size={10} />
                          {isAr ? 'وقت إضافي' : 'Overtime'}
                        </span>
                      )}
                      <span className="text-[10px] font-black text-blue-500 bg-blue-50/50 px-2.5 py-1 rounded-lg border border-blue-100/50 shadow-sm">
                        #{order.orderNumber || order.id}
                      </span>
                    </div>
                    {orderViewMode !== 'compact' && (
                      <div className="flex flex-col gap-1 mb-4">
                        <div className="flex items-center gap-2">
                          <div className="w-1 h-1 rounded-full bg-gray-300" />
                          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">
                            {isAr ? 'العميل:' : 'Client:'} <span className="text-gray-600">{order.clientName}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-1 h-1 rounded-full bg-gray-300" />
                          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">
                            {isAr ? 'المندوب:' : 'Rep:'} <span className="text-gray-600">{order.representative}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="flex items-center gap-2">
                            <div className="w-1 h-1 rounded-full bg-gray-300" />
                            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">
                              {isAr ? 'تسجيل:' : 'Reg:'} <span className="text-gray-600">{order.registrationDate}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-1 h-1 rounded-full bg-gray-300" />
                            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">
                              {isAr ? 'تسليم:' : 'Deadline:'} <span className="text-red-500">{order.deadline}</span>
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {orderViewMode !== 'compact' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
                        <div className="neu-inset p-4 rounded-[25px] bg-gray-50/30 border border-white/40">
                          <div className="flex items-center gap-2 mb-3">
                            <FileText size={12} className="text-gray-400" />
                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-wider">{isAr ? 'مهام القسم المطلوبة' : 'Required Section Tasks'}</p>
                          </div>
                          <div className="space-y-2">
                            {sectionTasks.length > 0 ? (
                              sectionTasks.map((taskObj, idx) => (
                                <div 
                                  key={`${taskObj.task}-${idx}`} 
                                  className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/50 transition-colors cursor-pointer group/task"
                                  onClick={() => toggleSectionTask(order.id, sectionFilter, taskObj.task)}
                                >
                                  <div className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center transition-all ${
                                    completedTasks.includes(taskObj.task) 
                                      ? 'bg-emerald-500 border-emerald-500 text-white' 
                                      : 'border-gray-300 bg-white group-hover/task:border-blue-400'
                                  }`}>
                                    {completedTasks.includes(taskObj.task) && <CheckCircle2 size={14} />}
                                  </div>
                                  <span className={`text-[11px] font-bold transition-all ${
                                    completedTasks.includes(taskObj.task) ? 'text-gray-400 line-through' : 'text-gray-700'
                                  }`}>
                                    {idx + 1}. <span className="text-blue-500 font-black mx-1">[{isAr ? 'الكمية:' : 'Qty:'} {taskObj.quantity}]</span> {taskObj.task}
                                  </span>
                                </div>
                              ))
                            ) : (
                              <p className="text-[11px] font-bold text-gray-400 italic p-2">
                                {isAr ? 'لا توجد مهام مسجلة لهذا القسم' : 'No tasks recorded for this section'}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="neu-inset p-4 rounded-[25px] bg-blue-50/20 border border-blue-100/20 flex flex-col gap-3">
                          <div className="flex items-center gap-2 mb-1">
                            <Activity size={12} className="text-blue-400" />
                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-wider">{isAr ? 'الماكينات المتاحة' : 'Available Machines'}</p>
                          </div>
                          <div className="grid grid-cols-1 gap-2">
                            {(sections || []).find(s => s && s.name === sectionFilter)?.machines?.filter(machine => machine.status !== 'not_working')?.map(machine => {
                              const assignedItem = items.find(item => item.machineAssignmentsPerSection?.[sectionFilter]?.[machine.id] || item.machineAssignmentsPerSection?.[sectionFilter]?.[machine.name]);
                              const machineAssignment = assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[machine.id] || assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[machine.name];
                              const mStatus = machineAssignment?.status || 'pending';
                              const mIsRunning = mStatus === 'running';
                              const mIsPaused = mStatus === 'paused';
                              const mIsCompleted = mStatus === 'completed';

                              return (
                                <div 
                                  key={machine.id}
                                  onClick={(e) => {
                                    if ((e.target as HTMLElement).closest('button')) return;
                                    if (!assignedItem || mIsCompleted || mIsRunning) return;
                                    handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'running');
                                  }}
                                  className={`p-2 rounded-xl border transition-all flex flex-col gap-1 ${
                                    mIsRunning ? 'bg-emerald-50 border-emerald-200 ring-1 ring-emerald-200' :
                                    mIsCompleted ? 'bg-slate-50 border-slate-200 opacity-80' :
                                    mIsPaused ? 'bg-orange-50 border-orange-200 cursor-pointer' :
                                    'bg-white border-gray-100 hover:border-blue-200 cursor-pointer'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[10px] font-black text-gray-700 break-words" title={`${machine.name}${assignedItem ? ` - ${assignedItem.itemName}` : ''}`}>
                                      {machine.name}
                                    </span>
                                    <div className={`w-1.5 h-1.5 rounded-full ${
                                      mIsRunning ? 'bg-emerald-500 animate-pulse' :
                                      mIsCompleted ? 'bg-slate-400' :
                                      mIsPaused ? 'bg-orange-500' :
                                      'bg-gray-300'
                                    }`} />
                                  </div>
                                  
                                  <div className="flex items-center justify-center gap-1 mt-1">
                                    {!mIsCompleted && !mIsRunning && assignedItem && (
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'running');
                                        }}
                                        className="p-1.5 rounded-lg bg-white shadow-sm text-emerald-600 hover:scale-110 transition-all border border-emerald-100"
                                      >
                                        <Play size={10} fill="currentColor" />
                                      </button>
                                    )}
                                    {mIsRunning && assignedItem && (
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'paused');
                                        }}
                                        className="p-1.5 rounded-lg bg-white shadow-sm text-orange-500 hover:scale-110 transition-all border border-orange-100"
                                      >
                                        <Pause size={10} fill="currentColor" />
                                      </button>
                                    )}
                                    {!mIsCompleted && (mIsRunning || mIsPaused) && assignedItem && (
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'completed');
                                        }}
                                        className="p-1.5 rounded-lg bg-white shadow-sm text-emerald-600 hover:scale-110 transition-all border border-emerald-100"
                                      >
                                        <CheckCircle2 size={10} />
                                      </button>
                                    )}
                                    {mIsCompleted && assignedItem && (
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'running');
                                        }}
                                        className="p-1.5 rounded-lg bg-white shadow-sm text-blue-500 hover:scale-110 transition-all border border-blue-100"
                                      >
                                        <RotateCcw size={10} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                            {(!(sections || []).find(s => s && s.name === sectionFilter)?.machines || (sections || []).find(s => s && s.name === sectionFilter)?.machines?.filter(machine => machine.status !== 'not_working')?.length === 0) && (
                              <p className="text-[10px] font-bold text-gray-400 italic col-span-full text-center py-2">
                                {isAr ? 'لا توجد ماكينات مسجلة' : 'No machines registered'}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      {items.map((item, idx) => {
                        const currentQty = getSectionFinishedQuantity(item);
                        const isCompleted = item.statusPerSection?.[sectionFilter] === 'completed' || currentQty >= item.quantity;
                        return (
                          <div key={item.id || `section-summary-item-${idx}`} className="p-3 rounded-3xl bg-slate-50/90 border border-slate-100 shadow-sm">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <h3 className={`${orderViewMode === 'compact' ? 'text-sm' : 'text-lg'} font-black text-gray-800 leading-tight group-hover:text-blue-600 transition-colors`}>
                                  {item.itemName}
                                </h3>
                                <div className="text-[10px] text-gray-500 mt-1">
                                  {isAr ? 'الكمية:' : 'Qty:'} <span className="font-black text-gray-800">{item.quantity}</span>
                                  {' • '}
                                  {isAr ? 'منجز:' : 'Done:'} <span className="font-black text-gray-800">{currentQty}</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleToggleSectionItemCompletion(item._orderId, item)}
                                className={`px-3 py-1 rounded-2xl text-[10px] font-black transition-all ${isCompleted ? 'bg-emerald-500 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
                              >
                                {isCompleted ? (isAr ? 'مكتمل' : 'Completed') : (isAr ? 'اكتمال' : 'Complete')}
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-3">
                              <label className="text-[10px] font-black text-gray-500 whitespace-nowrap">{isAr ? 'الكمية المنتهية' : 'Finished Qty'}</label>
                              <input
                                type="number"
                                min={getDeliveredQuantityFloor(item.deliveredQuantity, item.quantity)}
                                max={item.quantity}
                                value={sectionQuantities[item.id] ?? currentQty}
                                onChange={e => handleQuantityInputChange(item.id, Number(e.target.value || 0))}
                                onBlur={() => handleQuantityInputBlur(item._orderId, item)}
                                className="w-20 px-2 py-1 rounded-xl border border-gray-200 text-[10px] text-right"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-3">
                    <div className="flex gap-2.5">
                      {!isCompleted && !isRunning && !isPaused && (
                        <button 
                          onClick={() => void handleStartAll(order, items)}
                          className={`${orderViewMode === 'compact' ? 'p-2' : 'p-3.5'} neu-button rounded-2xl text-blue-600 hover:scale-110 active:scale-95 transition-all shadow-lg bg-blue-50/30`} 
                          title={isAr ? 'بدء الكل' : 'Start All'}
                        >
                          <Play size={orderViewMode === 'compact' ? 16 : 22} fill="currentColor" />
                        </button>
                      )}
                      {isRunning && (
                        <button 
                          onClick={() => items.filter(i => i.statusPerSection?.[sectionFilter] === 'running').forEach(item => handlePauseItem(item._orderId, item.id))} 
                          className={`${orderViewMode === 'compact' ? 'p-2' : 'p-3.5'} neu-button rounded-2xl text-orange-500 hover:scale-110 active:scale-95 transition-all shadow-lg bg-orange-50/30`} 
                          title={isAr ? 'توقف مؤقت للكل' : 'Pause All'}
                        >
                          <Pause size={orderViewMode === 'compact' ? 16 : 22} fill="currentColor" />
                        </button>
                      )}
                      {isPaused && (
                        <button 
                          onClick={() => items.filter(i => i.statusPerSection?.[sectionFilter] === 'paused').forEach(item => handleStartItem(item._orderId, item.id))} 
                          className={`${orderViewMode === 'compact' ? 'p-2' : 'p-3.5'} neu-button rounded-2xl text-blue-500 hover:scale-110 active:scale-95 transition-all shadow-lg bg-blue-50/30`} 
                          title={isAr ? 'استئناف الكل' : 'Resume All'}
                        >
                          <Play size={orderViewMode === 'compact' ? 16 : 22} fill="currentColor" />
                        </button>
                      )}
                      {canCompleteAll && (
                        <button 
                          onClick={() => void handleCompleteAll(items)} 
                          className={`${orderViewMode === 'compact' ? 'p-2' : 'p-3.5'} neu-button rounded-2xl text-emerald-600 hover:scale-110 active:scale-95 transition-all shadow-lg bg-emerald-50/30`} 
                          title={isAr ? 'إنهاء الكل' : 'Complete All'}
                        >
                          <CheckCircle2 size={orderViewMode === 'compact' ? 16 : 22} />
                        </button>
                      )}
                      {isCompleted && (
                        <button 
                          onClick={() => items.forEach(item => handleStartItem(item._orderId, item.id))} 
                          className={`${orderViewMode === 'compact' ? 'p-2' : 'p-3.5'} neu-button rounded-2xl text-blue-500 hover:scale-110 active:scale-95 transition-all shadow-lg bg-blue-50/30`} 
                          title={isAr ? 'رجوع للتشغيل للكل' : 'Return to Running for All'}
                        >
                          <RotateCcw size={orderViewMode === 'compact' ? 16 : 22} />
                        </button>
                      )}
                      {handlePreviewOrder && (
                        <button 
                          onClick={() => handlePreviewOrder(order)} 
                          className={`${orderViewMode === 'compact' ? 'p-2' : 'p-3.5'} neu-button rounded-2xl text-blue-600 hover:scale-110 active:scale-95 transition-all shadow-lg bg-blue-50/30`} 
                          title={isAr ? 'معاينة' : 'Preview'}
                        >
                          <Eye size={orderViewMode === 'compact' ? 16 : 22} />
                        </button>
                      )}
                      {order.quotationId && handleFullOrderReport && (
                        <button 
                          onClick={() => handleFullOrderReport(order)} 
                          className={`${orderViewMode === 'compact' ? 'p-2' : 'p-3.5'} neu-button rounded-2xl text-purple-600 hover:scale-110 active:scale-95 transition-all shadow-lg bg-purple-50/30`} 
                          title={isAr ? 'التقرير الشامل' : 'Full Report'}
                        >
                          <FileSearch size={orderViewMode === 'compact' ? 16 : 22} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {orderViewMode !== 'compact' && (
                  <div className={`grid grid-cols-1 ${orderViewMode === 'list' ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-5 mb-6`}>
                    <div className={`${orderViewMode === 'list' ? 'md:col-span-2' : ''} neu-inset p-4 rounded-[25px] bg-gray-50/30 border border-white/40`}>
                      <div className="flex items-center gap-2 mb-3">
                        <FileText size={12} className="text-gray-400" />
                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-wider">{isAr ? 'مهام القسم المطلوبة' : 'Required Section Tasks'}</p>
                      </div>
                      <div className="space-y-2">
                        {sectionTasks.length > 0 ? (
                          sectionTasks.map((taskObj, idx) => (
                            <div 
                              key={`${taskObj.task}-${idx}`} 
                              className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/50 transition-colors cursor-pointer group/task"
                              onClick={() => toggleSectionTask(order.id, sectionFilter, taskObj.task)}
                            >
                              <div className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center transition-all ${
                                completedTasks.includes(taskObj.task) 
                                  ? 'bg-emerald-500 border-emerald-500 text-white' 
                                  : 'border-gray-300 bg-white group-hover/task:border-blue-400'
                              }`}>
                                {completedTasks.includes(taskObj.task) && <CheckCircle2 size={14} />}
                              </div>
                              <span className={`text-[11px] font-bold transition-all ${
                                completedTasks.includes(taskObj.task) ? 'text-gray-400 line-through' : 'text-gray-700'
                              }`}>
                                {idx + 1}. <span className="text-blue-500 font-black mx-1">[{isAr ? 'الكمية:' : 'Qty:'} {taskObj.quantity}]</span> {taskObj.task}
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="text-[11px] font-bold text-gray-400 italic p-2">
                            {isAr ? 'لا توجد مهام مسجلة لهذا القسم' : 'No tasks recorded for this section'}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="neu-inset p-4 rounded-[25px] bg-blue-50/20 border border-blue-100/20 flex flex-col gap-3">
                      <div className="flex items-center gap-2 mb-1">
                        <Activity size={12} className="text-blue-400" />
                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-wider">{isAr ? 'الماكينات المتاحة' : 'Available Machines'}</p>
                      </div>
                          <div className="grid grid-cols-1 gap-2">
                        {(sections || []).find(s => s && s.name === sectionFilter)?.machines?.filter(machine => machine.status !== 'not_working')?.map(machine => {
                          const assignedItem = items.find(item => item.machineAssignmentsPerSection?.[sectionFilter]?.[machine.id] || item.machineAssignmentsPerSection?.[sectionFilter]?.[machine.name]);
                          const machineAssignment = assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[machine.id] || assignedItem?.machineAssignmentsPerSection?.[sectionFilter]?.[machine.name];
                          const mStatus = machineAssignment?.status || 'pending';
                          const mIsRunning = mStatus === 'running';
                          const mIsPaused = mStatus === 'paused';
                          const mIsCompleted = mStatus === 'completed';

                          return (
                            <div 
                              key={machine.id}
                              onClick={(e) => {
                                if ((e.target as HTMLElement).closest('button')) return;
                                if (!assignedItem || mIsCompleted || mIsRunning) return;
                                handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'running');
                              }}
                              className={`p-2 rounded-xl border transition-all flex flex-col gap-1 ${
                                mIsRunning ? 'bg-emerald-50 border-emerald-200 ring-1 ring-emerald-200' :
                                mIsCompleted ? 'bg-slate-50 border-slate-200 opacity-80' :
                                mIsPaused ? 'bg-orange-50 border-orange-200 cursor-pointer' :
                                'bg-white border-gray-100 hover:border-blue-200 cursor-pointer'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] font-black text-gray-700 break-words" title={`${machine.name}${assignedItem ? ` - ${assignedItem.itemName}` : ''}`}>
                                  {machine.name}
                                </span>
                                <div className={`w-1.5 h-1.5 rounded-full ${
                                  mIsRunning ? 'bg-emerald-500 animate-pulse' :
                                  mIsCompleted ? 'bg-slate-400' :
                                  mIsPaused ? 'bg-orange-500' :
                                  'bg-gray-300'
                                }`} />
                              </div>
                              
                              <div className="flex items-center justify-center gap-1 mt-1">
                                {!mIsCompleted && !mIsRunning && assignedItem && (
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'running');
                                    }}
                                    className="p-1.5 rounded-lg bg-white shadow-sm text-emerald-600 hover:scale-110 transition-all border border-emerald-100"
                                  >
                                    <Play size={10} fill="currentColor" />
                                  </button>
                                )}
                                {mIsRunning && assignedItem && (
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'paused');
                                    }}
                                    className="p-1.5 rounded-lg bg-white shadow-sm text-orange-500 hover:scale-110 transition-all border border-orange-100"
                                  >
                                    <Pause size={10} fill="currentColor" />
                                  </button>
                                )}
                                {!mIsCompleted && (mIsRunning || mIsPaused) && assignedItem && (
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'completed');
                                    }}
                                    className="p-1.5 rounded-lg bg-white shadow-sm text-emerald-600 hover:scale-110 transition-all border border-emerald-100"
                                  >
                                    <CheckCircle2 size={10} />
                                  </button>
                                )}
                                {mIsCompleted && assignedItem && (
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleMachineStatusChange?.(assignedItem._orderId, assignedItem.id, machine.id, machine.name, 'running');
                                    }}
                                    className="p-1.5 rounded-lg bg-white shadow-sm text-blue-500 hover:scale-110 transition-all border border-blue-100"
                                  >
                                    <RotateCcw size={10} />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {(!(sections || []).find(s => s && s.name === sectionFilter)?.machines || (sections || []).find(s => s && s.name === sectionFilter)?.machines?.filter(machine => machine.status !== 'not_working')?.length === 0) && (
                          <p className="text-[10px] font-bold text-gray-400 italic col-span-full text-center py-2">
                            {isAr ? 'لا توجد ماكينات مسجلة' : 'No machines registered'}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className={`flex flex-wrap items-center justify-between gap-4 ${orderViewMode === 'compact' ? 'pt-3' : 'pt-5'} border-t border-white/40`}>
                  <div className="flex items-center gap-6">
                    <div className="flex flex-col">
                      <span className="text-[9px] font-black text-gray-400 uppercase tracking-wider mb-1">{isAr ? 'الوقت المنقضي' : 'Time Elapsed'}</span>
                      <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-lg flex items-center gap-2 ${isRunning ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-400'}`}>
                          <Clock size={14} className={isRunning ? "" : ""} />
                          {items.length > 0 ? (
                            <LiveElapsedTimer item={items[0]} section={sectionFilter} />
                          ) : (
                            <span className="text-[10px] text-gray-400">--:--:--</span>
                          )}
                        </div>
                        <div className="text-sm font-black text-gray-700 tabular-nums">
                          {items.length > 0 && (
                            <LiveCountdown 
                              item={items[0]} 
                              section={sectionFilter} 
                            />
                          )}
                        </div>
                      </div>
                    </div>
                    
                    {items.length > 0 && items[0].suggestedMinutesPerSection?.[sectionFilter] && (
                      <div className="flex flex-col border-r border-gray-100/50 pr-6">
                        <span className="text-[9px] font-black text-gray-400 uppercase tracking-wider mb-1">{isAr ? 'الوقت المقترح' : 'Suggested'}</span>
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 rounded-lg bg-purple-100 text-purple-600">
                            <AlarmClock size={14} />
                          </div>
                          <span className="text-sm font-black text-gray-700 tabular-nums">
                            {formatOperationTime(items[0].suggestedMinutesPerSection[sectionFilter])}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {!isCompleted && orderViewMode !== 'compact' && (
                    <button 
                      onClick={() => items.forEach(item => handleSetSuggestedTime(item._orderId, item.id))} 
                      className="neu-button px-4 py-2 rounded-2xl text-[10px] font-black text-purple-600 flex items-center gap-2 hover:scale-105 active:scale-95 transition-all bg-purple-50/30"
                    >
                      <AlarmClock size={16} />
                      {isAr ? 'تحديد وقت للكل' : 'Set Time for All'}
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
      {groupedOrders.length === 0 && (
        <div className="col-span-full py-20 text-center space-y-4">
          <div className="w-20 h-20 neu-inset rounded-full flex items-center justify-center mx-auto text-gray-300"><AlertCircle size={40} /></div>
          <p className="text-gray-400 font-bold">{isAr ? 'لا توجد مهام نشطة حالياً في هذا القسم' : 'No active tasks in this section'}</p>
        </div>
      )}
    </div>
  );
};

export const SectionView = React.memo(SectionViewComponent);
