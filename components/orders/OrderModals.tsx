import React, { useRef, useMemo, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp, useAppData } from '../../AppContext';
import { 
  X, 
  ClipboardList, 
  Trash2, 
  FileText, 
  Truck, 
  Users, 
  UserCheck, 
  AlertCircle, 
  ArrowLeftRight, 
  AlarmClock, 
  CheckCircle, 
  ShoppingBag, 
  Calendar, 
  Send, 
  Mail,
  Hash, 
  User as UserIcon, 
  Edit3, 
  Clock, 
  Layers, 
  PackageCheck, 
  Package, 
  Activity,
  RefreshCw,
  Plus,
  Search,
  CheckSquare,
  Square,
  Download,
  Save
} from 'lucide-react';
import { OperationOrder, Employee, AttendanceRecord, PurchaseRequest, Product } from '../../types';
import { AutocompleteInput } from './OrderInputs';
import { FullPageModal } from '../common/FullPageModal';
import { reportingService } from '../../services/reportingService';
import { getEmployeeWorkPeriodState } from '../../src/utils/employeeUtils';
import { getStatusColorClass } from '../../utils/statusColors';

interface OrderModalsProps {
  isAr: boolean;
  showSectionTasksModal?: string | null;
  setShowSectionTasksModal?: (val: string | null) => void;
  orderForm?: Partial<OperationOrder>;
  setOrderForm?: (form: Partial<OperationOrder>) => void;
  showInvoiceModal?: OperationOrder | null;
  setShowInvoiceModal?: (val: OperationOrder | null) => void;
  invoiceNumberInput?: string;
  setInvoiceNumberInput?: (val: string) => void;
  confirmDeliveryWithInvoice?: () => void;
  onIssueInvoice?: () => void;
  invoiceIssued?: boolean;
  invoiceProcessing?: boolean;
  editingDeliveryTs?: { orderId: string; timestamp: number } | null;
  setEditingDeliveryTs?: (val: { orderId: string; timestamp: number } | null) => void;
  handleUpdateDeliveryDate?: () => void;
  showWorkersModal?: boolean;
  setShowWorkersModal?: (val: boolean) => void;
  sectionFilter?: string | null;
  employees?: Employee[];
  attendance?: AttendanceRecord[];
  handleAssignWorker?: (empId: string) => void;
  showTimeModal?: { orderId: string; itemId: string; sectionName: string } | null;
  setShowTimeModal?: (val: { orderId: string; itemId: string; sectionName: string } | null) => void;
  suggestedHours?: number;
  setSuggestedHours?: (val: number) => void;
  suggestedMinutes?: number;
  setSuggestedMinutes?: (val: number) => void;
  handleSaveSuggestedTime?: () => void;
  showPurchaseDetailsModal?: boolean;
  setShowPurchaseDetailsModal?: (val: boolean) => void;
  selectedOrderForPurchases?: OperationOrder | null;
  purchaseRequests?: PurchaseRequest[];
  products?: Product[];
  handleToggleReceivedInOrder?: (reqId: string, itemId: string) => void;
  onViewRequest?: (req: PurchaseRequest) => void;
  handleEmailRequest?: (req: PurchaseRequest) => void;
  showOrderStatusDetails: OperationOrder | null;
  setShowOrderStatusDetails: (val: OperationOrder | null) => void;
  costDetailsOrder?: OperationOrder | null;
  setCostDetailsOrder?: (val: OperationOrder | null) => void;
  formatDateTime: (ts?: number) => string;
  getSectionDisplayName: (name: string) => string;
}

export const OrderModals: React.FC<OrderModalsProps> = ({
  isAr,
  showSectionTasksModal,
  setShowSectionTasksModal,
  orderForm,
  setOrderForm,
  showInvoiceModal,
  setShowInvoiceModal,
  invoiceNumberInput,
  setInvoiceNumberInput,
  confirmDeliveryWithInvoice,
  onIssueInvoice,
  invoiceIssued,
  invoiceProcessing = false,
  editingDeliveryTs,
  setEditingDeliveryTs,
  handleUpdateDeliveryDate,
  showWorkersModal,
  setShowWorkersModal,
  sectionFilter,
  employees,
  attendance,
  handleAssignWorker,
  showTimeModal,
  setShowTimeModal,
  suggestedHours,
  setSuggestedHours,
  suggestedMinutes,
  setSuggestedMinutes,
  handleSaveSuggestedTime,
  showPurchaseDetailsModal,
  setShowPurchaseDetailsModal,
  selectedOrderForPurchases,
  purchaseRequests,
  products,
  handleToggleReceivedInOrder,
  onViewRequest,
  handleEmailRequest,
  showOrderStatusDetails,
  setShowOrderStatusDetails,
  costDetailsOrder,
  setCostDetailsOrder,
  formatDateTime,
  getSectionDisplayName
}) => {
  const { t } = useTranslation();
  const { settings, saveOperationOrder, calculateOrderCosts, soundService, user } = useApp();
  const { operationOrders } = useAppData();
  const taskInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const workersDropdownRef = useRef<HTMLDivElement>(null);
  const [workersDropdownPosition, setWorkersDropdownPosition] = useState<{ left: number } | null>(null);
  const [workerSearchTerm, setWorkerSearchTerm] = useState('');
  const costDetailsCosts = useMemo(
    () => costDetailsOrder ? calculateOrderCosts(costDetailsOrder) : null,
    [costDetailsOrder, calculateOrderCosts]
  );
  const today = new Date().toISOString().split('T')[0];
  const workersForDropdown = useMemo(() => {
    const attendanceByEmployee = new Map(
      (attendance || [])
        .filter(record => record.date === today)
        .map(record => [record.employeeId, record])
    );
    const presentEmployees = (employees || [])
      .filter(employee => {
        const status = attendanceByEmployee.get(employee.id)?.status;
        return getEmployeeWorkPeriodState(employee).isActive && (status === 'present' || status === 'late');
      })
      .sort((first, second) => {
        const firstSection = attendanceByEmployee.get(first.id)?.assignedSectionId;
        const secondSection = attendanceByEmployee.get(second.id)?.assignedSectionId;
        return Number(secondSection === sectionFilter) - Number(firstSection === sectionFilter);
      });

    return { attendanceByEmployee, presentEmployees };
  }, [attendance, employees, sectionFilter, today]);
  const filteredWorkers = useMemo(() => {
    const query = workerSearchTerm.trim().toLocaleLowerCase();
    if (!query) return workersForDropdown.presentEmployees;
    return workersForDropdown.presentEmployees.filter(employee =>
      employee.name.toLocaleLowerCase().includes(query)
    );
  }, [workerSearchTerm, workersForDropdown.presentEmployees]);

  useEffect(() => {
    if (!showWorkersModal) {
      setWorkersDropdownPosition(null);
      setWorkerSearchTerm('');
      return;
    }

    const updatePosition = () => {
      const trigger = document.querySelector<HTMLElement>('[data-orders-section-workers-trigger="true"]');
      const rect = trigger?.getBoundingClientRect();
      if (!rect) return;

      const width = Math.min(360, window.innerWidth - 16);
      let left = isAr ? rect.right - width : rect.left;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      setWorkersDropdownPosition(current => current?.left === left ? current : { left });
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const trigger = document.querySelector('[data-orders-section-workers-trigger="true"]');
      if (!workersDropdownRef.current?.contains(target) && !trigger?.contains(target)) {
        setShowWorkersModal?.(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowWorkersModal?.(false);
    };

    updatePosition();
    const positionFrame = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(positionFrame);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showWorkersModal, sectionFilter, isAr, employees?.length, setShowWorkersModal]);

  const [hasUnsavedCostDetails, setHasUnsavedCostDetails] = useState(false);

  const hasSavedManualValues = !!costDetailsOrder && !hasUnsavedCostDetails && (
    costDetailsOrder.manualMaterialCost != null ||
    costDetailsOrder.manualLaborCost != null ||
    costDetailsOrder.manualOperationCost != null
  );

  const taskSuggestions = useMemo(() => {
    const tasks = new Set<string>();
    operationOrders.forEach(order => {
      if (order.sectionTasks) {
        Object.values(order.sectionTasks).forEach((sectionTasks: any) => {
          if (Array.isArray(sectionTasks)) {
            sectionTasks.forEach((t: any) => {
              if (t.task && t.task.trim()) {
                tasks.add(t.task.trim());
              }
            });
          }
        });
      }
    });
    return Array.from(tasks);
  }, [operationOrders]);

  useEffect(() => {
    setHasUnsavedCostDetails(false);
  }, [costDetailsOrder?.id]);

  const getSectionStatus = (order: OperationOrder, sectionName: string) => {
    const sectionItems = order.items.filter(item => item.sections.includes(sectionName));
    if (sectionItems.length === 0) return 'pending';

    const statuses = sectionItems.map(item => item.statusPerSection?.[sectionName] || 'pending');
    
    if (statuses.every(s => s === 'completed')) return 'completed';
    if (statuses.some(s => s === 'running')) return 'running';
    if (statuses.some(s => s === 'paused')) return 'paused';
    if (statuses.some(s => s === 'waiting_purchases')) return 'waiting_purchases';
    return 'pending';
  };

  const getSectionCompletionDate = (order: OperationOrder, sectionName: string) => {
    const sectionItems = order.items.filter(item => item.sections.includes(sectionName));
    const completionTimes = sectionItems
      .map(item => item.actualEndTimestampPerSection?.[sectionName])
      .filter((t): t is number => !!t);
    
    if (completionTimes.length === 0 || completionTimes.length < sectionItems.length) return null;
    
    return Math.max(...completionTimes);
  };

  return (
    <>
      <AnimatePresence>
        {showOrderStatusDetails && (
          <FullPageModal
            isOpen={!!showOrderStatusDetails}
            onClose={() => setShowOrderStatusDetails(null)}
            wrapperClassName="items-start justify-center z-[200]"
            backdropClassName="bg-gray-900/60 p-4 backdrop-blur-md overflow-y-auto pt-10"
            contentClassName="max-w-2xl overflow-hidden"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: -20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.9, opacity: 0, y: -20 }} 
              className="neu-flat w-full rounded-[40px] p-8 space-y-6 bg-white mb-10"
            >
              <div className="flex justify-between items-center border-b border-gray-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 neu-inset rounded-2xl text-blue-500"><Activity size={24} /></div>
                  <div>
                    <h2 className="text-xl font-black text-gray-700">
                      {t('orders.departmentStatusDetails')}
                    </h2>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                      {t('orders.orderNumberLabel')}: {showOrderStatusDetails.orderNumber || showOrderStatusDetails.quotationId || showOrderStatusDetails.id}
                    </p>
                  </div>
                </div>
                <button onClick={() => setShowOrderStatusDetails(null)} className="p-2 neu-button rounded-xl text-gray-400 hover:text-red-500 transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                {(() => {
                  const allSections: string[] = Array.from(new Set(showOrderStatusDetails.items.flatMap(item => item.sections)));
                  return allSections.map((sectionName, idx) => {
                    const status = getSectionStatus(showOrderStatusDetails, sectionName);
                    const completionDate = getSectionCompletionDate(showOrderStatusDetails, sectionName);
                    
                    let statusColor = getStatusColorClass(status);
                    let statusLabel = sectionName;
                    
                    if (status === 'completed') {
                      statusLabel = t('orders.status_completed');
                    } else if (status === 'running') {
                      statusColor = `${getStatusColorClass(status)} animate-pulse`;
                      statusLabel = t('orders.running');
                    } else if (status === 'paused') {
                      statusLabel = t('orders.status_paused');
                    } else if (status === 'waiting_purchases') {
                      statusColor = getStatusColorClass('pending');
                      statusLabel = t('orders.waitingPurchase');
                    } else {
                      statusLabel = t('orders.status_pending');
                    }

                    return (
                      <div key={`status-section-${showOrderStatusDetails?.id ?? 'global'}-${sectionName}-${idx}`} className="neu-flat p-4 rounded-3xl flex items-center justify-between border border-white/40">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 neu-inset rounded-2xl flex items-center justify-center text-blue-500 font-black text-xs uppercase">
                            {sectionName.substring(0, 2)}
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-gray-700 uppercase">{getSectionDisplayName(sectionName)}</h4>
                            <p className="text-[10px] font-bold text-gray-400">
                              {completionDate 
                                ? t('orders.finishedAt', { time: formatDateTime(completionDate) })
                                : t('orders.notFinishedYet')}
                            </p>
                          </div>
                        </div>
                        <div className={`px-4 py-1.5 rounded-xl text-[10px] font-black uppercase shadow-sm ${statusColor}`}>
                          {statusLabel}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

              <div className="pt-4 flex justify-end">
                <button 
                  onClick={() => setShowOrderStatusDetails(null)} 
                  className="px-10 py-3 neu-button rounded-2xl text-blue-600 font-black text-sm active:scale-95 transition-all shadow-lg"
                >
                  {t('orders.close')}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {costDetailsOrder && (
          <FullPageModal
            isOpen={!!costDetailsOrder}
            onClose={() => setCostDetailsOrder?.(null)}
            wrapperClassName="items-start justify-center z-[220]"
            backdropClassName="bg-gray-900/70 p-4 backdrop-blur-md overflow-y-auto pt-10"
            contentClassName="max-w-3xl overflow-hidden"
          >
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.96 }}
              className="neu-flat w-full rounded-[36px] p-6 bg-white shadow-2xl mb-10"
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-gray-200 pb-4 mb-4">
                <div>
                  <h2 className="text-2xl font-black text-slate-800">
                    {t('orders.costDetailsTitle')}
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    {t('orders.costDetailsDescription')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {hasUnsavedCostDetails && (
                    <div className="flex items-center gap-2 rounded-2xl bg-orange-100 px-4 py-2 text-xs font-black text-orange-700">
                      <span>{t('orders.unsavedChanges')}</span>
                    </div>
                  )}
                  {hasSavedManualValues && (
                    <div className="flex items-center gap-2 rounded-2xl bg-emerald-100 px-4 py-2 text-xs font-black text-emerald-800">
                      <CheckCircle size={14} />
                      <span>{t('orders.savedManualValuesLoaded')}</span>
                    </div>
                  )}
                  {hasUnsavedCostDetails && (
                    <button
                      onClick={async () => {
                        if (!costDetailsOrder) return;
                        await saveOperationOrder?.({ ...costDetailsOrder } as OperationOrder);
                        setHasUnsavedCostDetails(false);
                      }}
                      className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-4 py-2 text-sm font-black text-white hover:bg-blue-700"
                    >
                      <Save size={16} />
                      {t('orders.save')}
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      if (!costDetailsOrder || !costDetailsCosts) return;
                      const effectiveCost = costDetailsOrder.manualOperationCost != null ? costDetailsOrder.manualOperationCost : costDetailsCosts.totalCost;
                      const rows = [
                        { [t('orders.costType')]: t('orders.rawMaterialsTotal'), [t('orders.amount')]: `${costDetailsCosts.materialCost.toLocaleString()} ${settings.currency}` },
                        { [t('orders.costType')]: t('orders.laborCostTotal'), [t('orders.amount')]: `${costDetailsCosts.laborCost.toLocaleString()} ${settings.currency}` },
                        { [t('orders.costType')]: t('orders.fixedManagementFee'), [t('orders.amount')]: `${costDetailsCosts.overheadFixed.toLocaleString()} ${settings.currency}` },
                        { [t('orders.costType')]: t('orders.adjustmentsCostTotal'), [t('orders.amount')]: `${costDetailsCosts.adjustmentsCost.toLocaleString()} ${settings.currency}` },
                        { [t('orders.costType')]: t('orders.autoCalculatedCost'), [t('orders.amount')]: `${costDetailsCosts.totalCost.toLocaleString()} ${settings.currency}` },
                        { [t('orders.costType')]: t('orders.manualOperatingCost'), [t('orders.amount')]: `${(costDetailsOrder.manualOperationCost ?? 0).toLocaleString()} ${settings.currency}` },
                        { [t('orders.costType')]: t('orders.effectiveCost'), [t('orders.amount')]: `${effectiveCost.toLocaleString()} ${settings.currency}` }
                      ];
                      await reportingService.exportGenericToExcel(
                        rows,
                        t('orders.costDetailsExportSheetName'),
                        `${isAr ? 'تفاصيل_التكلفة' : 'Cost_Details'}_${costDetailsOrder.orderNumber || costDetailsOrder.id}_${new Date().toISOString().split('T')[0]}.xlsx`,
                        settings.companyName || '',
                        [30, 20],
                        isAr,
                        user?.username
                      );
                    }}
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-black text-slate-700 hover:bg-slate-100"
                  >
                    <Download size={16} />
                    {t('orders.exportExcel')}
                  </button>
                  <button
                    onClick={() => setCostDetailsOrder?.(null)}
                    className="neu-button rounded-2xl px-3 py-2 text-gray-500 hover:text-red-600"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-3xl border border-slate-200 p-4 bg-slate-50">
                    <p className="text-xs font-black uppercase text-slate-400">{t('orders.orderNumberLabel')}</p>
                    <p className="mt-2 text-lg font-black text-slate-800">
                      {costDetailsOrder.orderNumber || costDetailsOrder.quotationId || costDetailsOrder.id}
                    </p>
                  </div>
                  <div className="rounded-3xl border border-slate-200 p-4 bg-slate-50">
                    <p className="text-xs font-black uppercase text-slate-400">{t('orders.client')}</p>
                    <p className="mt-2 text-lg font-black text-slate-800">{costDetailsOrder.clientName}</p>
                  </div>
                </div>

                <div className="rounded-3xl border border-slate-200 p-4 bg-white">
                  <h3 className="text-sm font-black uppercase text-slate-500 mb-3">{t('orders.operatingCostsTableTitle')}</h3>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-600 uppercase text-[10px] tracking-[0.2em]">
                          <th className="px-3 py-3 border border-slate-200">{t('orders.costType')}</th>
                          <th className="px-3 py-3 border border-slate-200">{t('orders.amount')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-slate-200">
                          <td className="px-3 py-3 font-black text-slate-800">{t('orders.rawMaterialsTotal')}</td>
                          <td className="px-3 py-3 text-slate-700">
                            <input
                              type="number"
                              value={costDetailsOrder.manualMaterialCost ?? ''}
                              onChange={(e) => {
                                const value = e.target.value === '' ? undefined : Number(e.target.value);
                                const updatedOrder = { ...costDetailsOrder, manualMaterialCost: value } as OperationOrder;
                                setCostDetailsOrder?.(updatedOrder);
                                setHasUnsavedCostDetails(true);
                              }}
                              className="w-full rounded-2xl border border-slate-300 px-3 py-2 text-sm text-slate-800"
                              placeholder={`${costDetailsCosts!.materialCost.toLocaleString()} ${settings.currency}`}
                            />
                            {costDetailsOrder.manualMaterialCost == null ? (
                              <p className="text-[10px] text-slate-400 mt-1">{t('orders.usingBaseAmount', { amount: `${costDetailsCosts!.materialCost.toLocaleString()} ${settings.currency}` })}</p>
                            ) : (
                              <p className="text-[10px] text-orange-600 mt-1 font-black">{t('orders.savedManually')}</p>
                            )}
                          </td>
                        </tr>
                        <tr className="border-b border-slate-200">
                          <td className="px-3 py-3 font-black text-slate-800">{t('orders.laborCostTotal')}</td>
                          <td className="px-3 py-3 text-slate-700">
                            <input
                              type="number"
                              value={costDetailsOrder.manualLaborCost ?? ''}
                              onChange={(e) => {
                                const value = e.target.value === '' ? undefined : Number(e.target.value);
                                const updatedOrder = { ...costDetailsOrder, manualLaborCost: value } as OperationOrder;
                                setCostDetailsOrder?.(updatedOrder);
                                setHasUnsavedCostDetails(true);
                              }}
                              className="w-full rounded-2xl border border-slate-300 px-3 py-2 text-sm text-slate-800"
                              placeholder={`${costDetailsCosts!.laborCost.toLocaleString()} ${settings.currency}`}
                            />
                            {costDetailsOrder.manualLaborCost == null ? (
                              <p className="text-[10px] text-slate-400 mt-1">{t('orders.usingBaseAmount', { amount: `${costDetailsCosts!.laborCost.toLocaleString()} ${settings.currency}` })}</p>
                            ) : (
                              <p className="text-[10px] text-orange-600 mt-1 font-black">{t('orders.savedManually')}</p>
                            )}
                          </td>
                        </tr>
                        <tr className="border-b border-slate-200">
                          <td className="px-3 py-3 font-black text-slate-800">{t('orders.fixedManagementFee')}</td>
                          <td className="px-3 py-3 text-slate-700">{costDetailsCosts!.overheadFixed.toLocaleString()} {settings.currency}</td>
                        </tr>
                        <tr className="border-b border-slate-200">
                          <td className="px-3 py-3 font-black text-slate-800">{t('orders.adjustmentsCostTotal')}</td>
                          <td className="px-3 py-3 text-slate-700">{costDetailsCosts!.adjustmentsCost.toLocaleString()} {settings.currency}</td>
                        </tr>
                        <tr className="border-b border-slate-200">
                          <td className="px-3 py-3 font-black text-slate-800">{t('orders.autoCalculatedCost')}</td>
                          <td className="px-3 py-3 text-slate-700">{costDetailsCosts!.totalCost.toLocaleString()} {settings.currency}</td>
                        </tr>
                        <tr className="border-b border-slate-200">
                          <td className="px-3 py-3 font-black text-slate-800">{t('orders.manualOperatingCost')}</td>
                          <td className="px-3 py-3 text-slate-700">
                            <input
                              type="number"
                              value={costDetailsOrder.manualOperationCost ?? ''}
                              onChange={(e) => {
                                const value = e.target.value === '' ? undefined : Number(e.target.value);
                                const updatedOrder = { ...costDetailsOrder, manualOperationCost: value } as OperationOrder;
                                setCostDetailsOrder?.(updatedOrder);
                                setHasUnsavedCostDetails(true);
                                if (value != null && costDetailsCosts && value === costDetailsCosts.totalCost) {
                                  soundService.playActive();
                                }
                              }}
                              className="w-full rounded-2xl border border-slate-300 px-3 py-2 text-sm text-slate-800"
                              placeholder={t('orders.manualOperatingCostPlaceholder')}
                            />
                            {costDetailsOrder.manualOperationCost == null ? (
                              <p className="text-[10px] text-slate-400 mt-1">{t('orders.usingBaseAmount', { amount: `${costDetailsCosts!.totalCost.toLocaleString()} ${settings.currency}` })}</p>
                            ) : (
                              <p className="text-[10px] text-orange-600 mt-1 font-black">{t('orders.savedManually')}</p>
                            )}
                          </td>
                        </tr>
                        <tr className="border-b border-slate-200">
                          <td className="px-3 py-3 font-black text-slate-800">{t('orders.effectiveCost')}</td>
                          <td className="px-3 py-3 text-slate-700">
                            {(costDetailsOrder.manualOperationCost != null ? costDetailsOrder.manualOperationCost : costDetailsCosts!.totalCost).toLocaleString()} {settings.currency}
                          </td>
                        </tr>
                        <tr className="border-b border-slate-200">
                          <td className="px-3 py-3 font-black text-slate-800">{t('orders.costPercentage')}</td>
                          <td className="px-3 py-3 text-slate-700">
                            {costDetailsOrder.quotationTotal
                              ? Math.round(((costDetailsOrder.manualOperationCost != null ? costDetailsOrder.manualOperationCost : costDetailsCosts!.totalCost) / costDetailsOrder.quotationTotal) * 100)
                              : 0}%
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {(costDetailsCosts?.activeSheet?.details?.production || []).length > 0 && (
                  <div className="rounded-3xl border border-slate-200 p-4 bg-white">
                    <h3 className="text-sm font-black uppercase text-slate-500 mb-3">{t('orders.sectionCostDetailsTitle')}</h3>
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-sm text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-100 text-slate-600 uppercase text-[10px] tracking-[0.2em]">
                            <th className="px-3 py-3 border border-slate-200">{t('orders.section')}</th>
                            <th className="px-3 py-3 border border-slate-200">{t('orders.amount')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {costDetailsCosts!.activeSheet.details.production.map((section, idx) => (
                            <tr key={`prod-detail-${idx}`} className="border-b border-slate-200">
                              <td className="px-3 py-3 font-black text-slate-800">{section.sectionName}</td>
                              <td className="px-3 py-3 text-slate-700">{section.cost.toLocaleString()} {settings.currency}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-black uppercase text-slate-400">{t('orders.manualOperatingCost')}</p>
                  <p className="mt-2 text-2xl font-black text-slate-800">{(costDetailsOrder.manualOperationCost != null ? costDetailsOrder.manualOperationCost : 0).toLocaleString()} {settings.currency}</p>
                </div>
                <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-black uppercase text-slate-400">{t('orders.effectiveCost')}</p>
                  <p className="mt-2 text-2xl font-black text-slate-800">{((costDetailsOrder.manualOperationCost != null ? costDetailsOrder.manualOperationCost : costDetailsCosts!.totalCost)).toLocaleString()} {settings.currency}</p>
                </div>
                <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-black uppercase text-slate-400">{t('orders.costPercentage')}</p>
                  <p className="mt-2 text-2xl font-black text-slate-800">{costDetailsOrder.quotationTotal ? Math.round(((costDetailsOrder.manualOperationCost != null ? costDetailsOrder.manualOperationCost : costDetailsCosts!.totalCost) / costDetailsOrder.quotationTotal) * 100) : 0}%</p>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => setCostDetailsOrder?.(null)}
                  className="px-6 py-3 rounded-2xl bg-slate-100 text-slate-700 font-black hover:bg-slate-200"
                >
                  {t('orders.close')}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}
        {showSectionTasksModal && (
          <FullPageModal
            isOpen={!!showSectionTasksModal}
            onClose={() => setShowSectionTasksModal(null)}
            wrapperClassName="items-start justify-center z-[150] p-4 backdrop-blur-md overflow-y-auto pt-10"
            backdropClassName="bg-gray-900/60 backdrop-blur-md"
            contentClassName="neu-flat w-full max-w-5xl rounded-[40px] p-10 space-y-6 bg-white mb-10"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: -20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.9, opacity: 0, y: -20 }} 
              className="neu-flat w-full max-w-5xl rounded-[40px] p-10 space-y-6 bg-white mb-10"
            >
              <div className="flex justify-between items-center border-b border-gray-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 neu-inset rounded-2xl text-blue-500"><ClipboardList size={24} /></div>
                  <div>
                    <h2 className="text-xl font-black text-gray-700">{t('orders.tasksFor', { section: getSectionDisplayName(showSectionTasksModal || '') })}</h2>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{t('orders.tasksDescription')}</p>
                  </div>
                </div>
                <button onClick={() => setShowSectionTasksModal(null)} className="p-2 neu-button rounded-xl text-gray-400 hover:text-red-500 transition-colors"><X size={20} /></button>
              </div>

              <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-2 custom-scrollbar scrollbar-right">
                {(() => {
                  const tasks = orderForm.sectionTasks?.[showSectionTasksModal] || [{ task: '', quantity: 1 }];
                  
                  const itemsWithSpecs = orderForm.items?.map(item => {
                    const specs = item.technicalSpecs ? item.technicalSpecs.split('\n').filter(s => s.trim() !== '') : [];
                    const parsedSpecs = specs.map(spec => {
                      const parts = spec.split(' | ');
                      const qty = parts.length > 1 ? parseInt(parts[0]) || 1 : 1;
                      const text = parts.length > 1 ? parts.slice(1).join(' | ') : spec;
                      return { text, quantity: qty };
                    });
                    return { ...item, parsedSpecs };
                  }) || [];

                  const allParsedSpecs = itemsWithSpecs.flatMap(item => 
                    item.parsedSpecs.map(spec => ({ ...spec, itemName: item.itemName }))
                  );

                  const toggleSpecAsTask = (spec: { text: string, quantity: number, itemName: string }) => {
                    const currentTasks = orderForm.sectionTasks?.[showSectionTasksModal] || [];
                    const taskText = `${spec.text} (${spec.itemName})`;
                    const exists = currentTasks.some(t => t.task === taskText);
                    
                    let newTasks;
                    if (exists) {
                      newTasks = currentTasks.filter(t => t.task !== taskText);
                    } else {
                      const filtered = currentTasks.filter(t => t.task.trim() !== '');
                      newTasks = [...filtered, { task: taskText, quantity: spec.quantity }];
                      newTasks.push({ task: '', quantity: 1 });
                    }

                    setOrderForm({
                      ...orderForm,
                      sectionTasks: {
                        ...orderForm.sectionTasks,
                        [showSectionTasksModal]: newTasks
                      }
                    });
                  };

                  const toggleAllSpecs = () => {
                    const currentTasks = orderForm.sectionTasks?.[showSectionTasksModal] || [];
                    const allSpecTexts = allParsedSpecs.map(s => `${s.text} (${s.itemName})`);
                    const allExist = allSpecTexts.every(text => currentTasks.some(t => t.task === text));

                    let newTasks;
                    if (allExist) {
                      newTasks = currentTasks.filter(t => !allSpecTexts.includes(t.task));
                    } else {
                      const filtered = currentTasks.filter(t => t.task.trim() !== '');
                      const missing = allParsedSpecs
                        .filter(s => !currentTasks.some(t => t.task === `${s.text} (${s.itemName})`))
                        .map(s => ({ task: `${s.text} (${s.itemName})`, quantity: s.quantity }));
                      newTasks = [...filtered, ...missing];
                      newTasks.push({ task: '', quantity: 1 });
                    }

                    setOrderForm({
                      ...orderForm,
                      sectionTasks: {
                        ...orderForm.sectionTasks,
                        [showSectionTasksModal]: newTasks
                      }
                    });
                  };

                  const allSpecsSelected = allParsedSpecs.length > 0 && allParsedSpecs.every(s => tasks.some(t => t.task === `${s.text} (${s.itemName})`));

                  return (
                    <div className="space-y-6">
                      <div className="flex justify-start">
                        <button 
                          onClick={toggleAllSpecs}
                          className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-black text-[11px] uppercase ${
                            allSpecsSelected ? 'text-blue-600' : 'text-gray-500 hover:text-blue-500'
                          }`}
                        >
                          {allSpecsSelected ? <CheckSquare size={18} /> : <Square size={18} />}
                          {t('orders.selectAll')}
                        </button>
                      </div>

                      {itemsWithSpecs.length > 0 && (
                        <div className="space-y-4">
                          <div className="flex items-center gap-2 px-2">
                            <Layers size={14} className="text-blue-500" />
                            <p className="text-[10px] font-black text-blue-500 uppercase tracking-widest">
                              {t('orders.selectFromItemsSpecs')}
                            </p>
                          </div>
                          
                          <div className="space-y-4">
                            {itemsWithSpecs.map((item, iIdx) => {
                              const isItemSelected = tasks.some(t => t.task === item.itemName);
                              return (
                                <div key={`item-${item.id ?? item.itemName?.replace(/\s+/g,'-')}-${iIdx}`} className="neu-flat p-4 rounded-[30px] border border-gray-100/50 space-y-3">
                                  <div className="flex items-center justify-between border-b border-gray-50 pb-2">
                                    <div className="flex items-center gap-2 text-gray-700">
                                      <Layers size={14} className="text-blue-400" />
                                      <span className="text-xs font-black uppercase">{item.itemName}</span>
                                    </div>
                                    <span className="text-[9px] font-black text-gray-400 uppercase">
                                      {t('orders.quantityLabel')} {item.quantity}
                                    </span>
                                  </div>

                                  {item.parsedSpecs.length > 0 && (
                                    <div className="grid grid-cols-1 gap-1.5 pl-4">
                                      {item.parsedSpecs.map((spec, sIdx) => {
                                        const taskText = `${spec.text} (${item.itemName})`;
                                        const isSpecSelected = tasks.some(t => t.task === taskText);
                                        return (
                                          <button 
                                            key={`spec-${item.id ?? item.itemName?.replace(/\s+/g,'-')}-${sIdx}`} 
                                            onClick={() => toggleSpecAsTask({ ...spec, itemName: item.itemName })}
                                            className={`flex items-start gap-3 p-2 rounded-xl transition-all text-right ${
                                              isSpecSelected ? 'bg-blue-50/50 text-blue-600' : 'hover:bg-gray-50 text-gray-500'
                                            }`}
                                          >
                                            <div className={`mt-0.5 shrink-0 ${isSpecSelected ? 'text-blue-500' : 'text-gray-300'}`}>
                                              {isSpecSelected ? <CheckSquare size={14} /> : <Square size={14} />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                              <p className="text-[11px] font-bold leading-tight">{spec.text}</p>
                                              <p className="text-[8px] font-black text-gray-400 uppercase mt-0.5">
                                                {t('orders.quantityLabel')} {spec.quantity}
                                              </p>
                                            </div>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="space-y-3">
                        <div className="flex items-center gap-2 px-2">
                          <Plus size={14} className="text-gray-400" />
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                            {t('orders.addManualTasks')}
                          </p>
                        </div>
                        {tasks.map((taskObj, idx) => (
                          <div key={`task-${showSectionTasksModal ?? 'section'}-${idx}`} className="flex items-center gap-3 group">
                            <div className="w-8 h-8 rounded-xl neu-inset flex items-center justify-center text-xs font-black text-blue-500 flex-shrink-0">
                              {idx + 1}
                            </div>
                            <div className="flex-1 flex gap-2">
                              <AutocompleteInput 
                                suggestions={taskSuggestions}
                                placeholder={t('orders.taskPlaceholder', { index: idx + 1 })}
                                value={taskObj.task}
                                inputRef={el => taskInputRefs.current[idx] = el}
                                className="flex-1 p-2.5 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-sm focus:ring-2 focus:ring-blue-400/10 transition-all"
                                onChange={(val) => {
                                  const newTasks = [...tasks];
                                  newTasks[idx] = { ...taskObj, task: val };
                                  
                                  // If typing in the last line and it's not empty, add a new empty line
                                  if (idx === tasks.length - 1 && val.trim() !== '') {
                                    newTasks.push({ task: '', quantity: 1 });
                                  }

                                  setOrderForm({
                                    ...orderForm,
                                    sectionTasks: {
                                      ...orderForm.sectionTasks,
                                      [showSectionTasksModal]: newTasks
                                    }
                                  });
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    // Enter is handled by AutocompleteInput for selection, 
                                    // but if no selection is active, we might want it to move to next line.
                                    // However, AutocompleteInput's Enter logic might conflict.
                                    // Let's see if we can pass a custom onKeyDown that runs if not selecting.
                                    
                                    // Actually, let's just let AutocompleteInput handle selection.
                                    // If we want to move to next line on Enter when NO suggestion is selected,
                                    // we might need to modify AutocompleteInput to allow this.
                                    
                                    // For now, let's just use it as is.
                                  }
                                }}
                              />
                              <div className="w-24 flex flex-col">
                                <label className="text-[8px] font-black text-gray-400 uppercase px-2 mb-1">{t('orders.quantity')}</label>
                                <input 
                                  type="number"
                                  min="1"
                                  className="w-full p-2.5 neu-inset rounded-2xl outline-none border-none font-black text-blue-600 text-center text-sm"
                                  value={taskObj.quantity}
                                  onChange={(e) => {
                                    const newTasks = [...tasks];
                                    newTasks[idx] = { ...taskObj, quantity: parseInt(e.target.value) || 1 };
                                    setOrderForm({
                                      ...orderForm,
                                      sectionTasks: {
                                        ...orderForm.sectionTasks,
                                        [showSectionTasksModal]: newTasks
                                      }
                                    });
                                  }}
                                />
                              </div>
                            </div>
                            {tasks.length > 1 && (
                              <button 
                                onClick={() => {
                                  const newTasks = tasks.filter((_, i) => i !== idx);
                                  setOrderForm({
                                    ...orderForm,
                                    sectionTasks: {
                                      ...orderForm.sectionTasks,
                                      [showSectionTasksModal]: newTasks.length > 0 ? newTasks : [{ task: '', quantity: 1 }]
                                    }
                                  });
                                }}
                                className="p-2 text-red-400 opacity-0 group-hover:opacity-100 transition-opacity self-end mb-2"
                              >
                                <Trash2 size={16} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="pt-4 flex gap-4">
                <button onClick={() => setShowSectionTasksModal(null)} className="flex-1 p-4 neu-button rounded-2xl text-blue-600 font-black text-lg active:scale-95 transition-all shadow-xl">
                  {t('orders.saveTasks')}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showInvoiceModal && (
          <FullPageModal
            isOpen={!!showInvoiceModal}
            onClose={() => setShowInvoiceModal?.(null)}
            closeOnBackdropClick={!invoiceProcessing}
            wrapperClassName="items-start justify-center z-[140] p-4 backdrop-blur-md overflow-y-auto pt-10"
            backdropClassName="bg-gray-900/60 backdrop-blur-md"
            contentClassName="neu-flat w-full max-w-md rounded-[40px] p-10 space-y-6 bg-white mb-10"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: -20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.9, opacity: 0, y: -20 }} 
              className="neu-flat w-full max-w-md rounded-[40px] p-10 space-y-6 bg-white mb-10"
            >
              <div className="text-center">
                <FileText size={48} className="mx-auto text-blue-500 mb-4" />
                <h2 className="text-2xl font-black text-gray-700">{t('orders.registerInvoiceNumber')}</h2>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{t('orders.registerInvoiceDescription')}</p>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between items-center px-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase">{t('orders.invoiceNumberLabel')}</label>
                  <button 
                    onClick={invoiceIssued ? undefined : onIssueInvoice}
                    disabled={invoiceIssued || invoiceProcessing}
                    title={invoiceIssued ? (isAr ? 'تم إصدار فاتورة لهذه الطلبية بالفعل' : 'An invoice has already been issued for this order') : undefined}
                    className={`text-[10px] font-black uppercase flex items-center gap-1 ${invoiceIssued || invoiceProcessing ? 'text-gray-300 cursor-not-allowed' : 'text-blue-600 hover:underline'}`}
                  >
                    <Plus size={12} />
                    {invoiceProcessing && !invoiceIssued
                      ? (isAr ? 'جارٍ إصدار الفاتورة...' : 'Issuing invoice...')
                      : (isAr ? 'إصدار فاتورة' : 'Issue Invoice')}
                  </button>
                </div>
                <input 
                  type="text" 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-black text-blue-600 text-center text-xl" 
                  placeholder="88100100"
                  value={invoiceNumberInput}
                  onChange={(e) => setInvoiceNumberInput && setInvoiceNumberInput(e.target.value)}
                  disabled={invoiceProcessing}
                  autoFocus
                />
              </div>
              <div className="flex gap-4 pt-4">
                <button
                  onClick={confirmDeliveryWithInvoice}
                  disabled={invoiceProcessing}
                  className="flex-1 p-4 neu-button rounded-2xl text-emerald-600 font-black text-lg active:scale-95 transition-all disabled:cursor-wait disabled:opacity-60"
                >
                  {invoiceProcessing
                    ? (isAr ? 'جارٍ تأكيد التسليم...' : 'Confirming delivery...')
                    : t('orders.confirmDelivery')}
                </button>
                <button
                  onClick={() => setShowInvoiceModal(null)}
                  disabled={invoiceProcessing}
                  className="flex-1 p-4 neu-button rounded-2xl text-gray-400 font-black text-lg disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {t('orders.cancel')}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editingDeliveryTs && (
          <FullPageModal
            isOpen={!!editingDeliveryTs}
            onClose={() => setEditingDeliveryTs?.(null)}
            wrapperClassName="items-start justify-center z-[130] p-4 backdrop-blur-md overflow-y-auto pt-10"
            backdropClassName="bg-gray-900/60 backdrop-blur-md"
            contentClassName="neu-flat w-full max-sm rounded-[40px] p-10 space-y-6 bg-white mb-10"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: -20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.9, opacity: 0, y: -20 }} 
              className="neu-flat w-full max-sm rounded-[40px] p-10 space-y-6 bg-white mb-10"
            >
              <div className="text-center"><Truck size={40} className="mx-auto text-purple-500 mb-4" /><h2 className="text-xl font-black text-gray-700">{t('orders.editDeliveryData')}</h2></div>
              <div className="space-y-4"><div className="space-y-1"><label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('orders.dateTime')}</label><input type="datetime-local" className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" defaultValue={new Date(editingDeliveryTs.timestamp).toISOString().slice(0, 16)} onChange={(e) => setEditingDeliveryTs({ ...editingDeliveryTs, timestamp: new Date(e.target.value).getTime() })} /></div></div>
              <div className="flex gap-4 pt-4"><button onClick={handleUpdateDeliveryDate} className="flex-1 p-4 neu-button rounded-2xl text-emerald-600 font-black text-sm active:scale-95">{t('orders.save')}</button><button onClick={() => setEditingDeliveryTs(null)} className="flex-1 p-4 neu-button rounded-2xl text-gray-400 font-black text-sm">{t('orders.cancel')}</button></div>
            </motion.div>
          </FullPageModal>
        )}
      </AnimatePresence>

      {showWorkersModal && workersDropdownPosition && createPortal(
          <div
            ref={workersDropdownRef}
            role="dialog"
            aria-label={t('orders.manageStaff')}
            onClick={event => event.stopPropagation()}
            dir="ltr"
            className="fixed z-[20000] flex h-[calc(100dvh-16px)] max-h-[calc(100dvh-16px)] w-[min(360px,calc(100vw-16px))] flex-col overflow-hidden rounded-xl border border-white/80 bg-[#e8edf4] p-2.5 text-gray-800 shadow-[0_18px_48px_rgba(15,23,42,0.24)]"
            style={{
              position: 'fixed',
              top: 8,
              height: 'calc(100dvh - 16px)',
              zIndex: 2147483647,
              pointerEvents: 'auto',
              ...workersDropdownPosition,
            }}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/80 pb-2">
              <button
                type="button"
                onClick={() => setShowWorkersModal?.(false)}
                className="neu-button flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gray-600"
                aria-label={isAr ? 'إغلاق' : 'Close'}
              >
                <X size={14} />
              </button>
              <div className="min-w-0 flex-1 text-right" dir={isAr ? 'rtl' : 'ltr'}>
                <h2 className="truncate text-base font-black text-blue-600">
                  {t('orders.manageStaffInSection', { section: getSectionDisplayName(sectionFilter || '') })}
                </h2>
                <p className="mt-0.5 text-[9px] font-bold text-gray-600">
                  {t('orders.totalPresentInCompany', { count: workersForDropdown.presentEmployees.length })}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 rounded-xl border border-white/80 bg-white/70 px-2.5 py-1.5" dir={isAr ? 'rtl' : 'ltr'}>
              <Search size={14} className="shrink-0 text-gray-400" />
              <input
                type="search"
                value={workerSearchTerm}
                onChange={event => setWorkerSearchTerm(event.target.value)}
                placeholder={t('orders.searchEmployee')}
                aria-label={t('orders.searchEmployee')}
                className="min-w-0 flex-1 border-0 bg-transparent text-xs font-bold text-gray-700 outline-none placeholder:text-gray-400"
              />
            </div>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto py-1">
              {filteredWorkers.length === 0 ? (
                <div className="p-5 text-center" dir={isAr ? 'rtl' : 'ltr'}>
                  <AlertCircle size={24} className="mx-auto mb-2 text-orange-300" />
                  <p className="text-xs font-bold text-gray-400">
                    {workerSearchTerm.trim() ? t('orders.noWorkersMatchSearch') : t('orders.noEmployeesPresent')}
                  </p>
                  {!workerSearchTerm.trim() && (
                    <p className="mt-1 text-[9px] font-bold text-gray-400">{t('orders.checkStaffDailyLog')}</p>
                  )}
                </div>
              ) : filteredWorkers.map(employee => {
                const record = workersForDropdown.attendanceByEmployee.get(employee.id);
                const isAssignedHere = record?.assignedSectionId === sectionFilter;
                const isAssignedElsewhere = Boolean(record?.assignedSectionId && !isAssignedHere);
                return (
                  <div key={employee.id} dir="ltr" className="flex items-center justify-between gap-1.5 rounded-lg border border-white/80 bg-white/70 px-2 py-1">
                    <UserCheck size={14} className="shrink-0 text-emerald-600" />
                    <div className="min-w-0 flex-1 text-right" dir={isAr ? 'rtl' : 'ltr'}>
                      <p className="truncate text-[9px] font-black leading-tight text-gray-800">{employee.name}</p>
                      <p className="truncate text-[8px] font-bold leading-tight text-orange-600">
                        {t('orders.workingIn')} {getSectionDisplayName(record?.assignedSectionId || employee.sectionId)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAssignWorker?.(employee.id)}
                      className={`neu-button flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-[8px] font-black transition-all ${isAssignedHere ? 'text-blue-600' : isAssignedElsewhere ? 'text-orange-500' : 'text-gray-700'}`}
                      title={isAssignedElsewhere ? t('orders.transferToThisSection') : undefined}
                    >
                      {isAssignedElsewhere && <ArrowLeftRight size={12} />}
                      {isAssignedHere ? t('orders.assignedHere') : isAssignedElsewhere ? t('orders.transfer') : t('orders.assign')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>,
          document.body
      )}

      <AnimatePresence>
        {showTimeModal && (
          <FullPageModal
            isOpen={!!showTimeModal}
            onClose={() => setShowTimeModal?.(null)}
            wrapperClassName="items-start justify-center z-[110] p-4 backdrop-blur-md overflow-y-auto scrollbar-right pt-10"
            backdropClassName="bg-gray-900/60 backdrop-blur-md"
            contentClassName="neu-flat w-full max-w-md rounded-[40px] p-10 space-y-8 bg-white mb-10"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: -20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.9, opacity: 0, y: -20 }} 
              className="neu-flat w-full max-w-md rounded-[40px] p-10 space-y-8 bg-white mb-10"
            >
              <div className="text-center space-y-2"><AlarmClock size={48} className="mx-auto text-purple-500" /><h2 className="text-2xl font-black text-gray-700">{t('orders.suggestedCompletionTime')}</h2><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{t('orders.suggestedTimeDescription')}</p></div>
              <div className="flex justify-center gap-6"><div className="space-y-2 text-center"><label className="text-[10px] font-black text-gray-400 uppercase">{t('orders.hours')}</label><input type="number" min="0" className="w-20 p-4 neu-inset rounded-2xl text-center text-xl font-black text-blue-600 outline-none border-none" value={suggestedHours} onChange={e => setSuggestedHours(Math.max(0, parseInt(e.target.value) || 0))} /></div><div className="flex items-end pb-4 font-black text-gray-300 text-2xl">:</div><div className="space-y-2 text-center"><label className="text-[10px] font-black text-gray-400 uppercase">{t('orders.minutes')}</label><input type="number" min="0" max="59" className="w-20 p-4 neu-inset rounded-2xl text-center text-xl font-black text-blue-600 outline-none border-none" value={suggestedMinutes} onChange={e => setSuggestedMinutes(Math.min(59, Math.max(0, parseInt(e.target.value) || 0)))} /></div></div>
              <div className="flex gap-4"><button onClick={handleSaveSuggestedTime} className="flex-1 p-4 neu-button rounded-2xl text-emerald-600 font-black text-lg flex items-center justify-center gap-2 active:scale-95 transition-all"><CheckCircle size={20} /> {t('orders.confirm')}</button><button onClick={() => setShowTimeModal(null)} className="flex-1 p-4 neu-button rounded-2xl text-gray-400 font-black text-lg active:scale-95 transition-all">{t('orders.cancel')}</button></div>
            </motion.div>
          </FullPageModal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPurchaseDetailsModal && selectedOrderForPurchases && (
          <FullPageModal
            isOpen={showPurchaseDetailsModal}
            onClose={() => setShowPurchaseDetailsModal?.(false)}
            wrapperClassName="items-start justify-center z-[130] p-4 backdrop-blur-md overflow-y-auto scrollbar-right pt-10"
            backdropClassName="bg-gray-900/60 backdrop-blur-md"
            contentClassName="neu-flat w-full max-w-4xl rounded-[50px] p-10 my-8 relative bg-white mb-10"
          >
            {(() => {
              const relatedRequests = purchaseRequests.filter(pr => pr.orderId === selectedOrderForPurchases.id);
              const mainRequest = relatedRequests[0];
              const isProductionIssue = mainRequest?.department !== (isAr ? 'المشتريات الخارجية' : 'External Purchasing');
              return (
                <motion.div 
                  initial={{ y: -20, opacity: 0 }} 
                  animate={{ y: 0, opacity: 1 }} 
                  exit={{ y: -20, opacity: 0 }} 
                  className="neu-flat w-full max-w-4xl rounded-[50px] p-10 my-8 relative bg-white mb-10"
                >
                  <div className="flex justify-between items-center mb-8 border-b border-gray-100 pb-6">
                    <div className="flex items-center gap-6">
                      <div>
                        <h2 className="text-2xl font-black text-gray-700 flex items-center gap-3">
                          <ShoppingBag className="text-orange-500" />
                          {t('orders.rawMaterialsSupplyDetails')}
                          {mainRequest && (
                            <div className="flex items-center gap-2 bg-blue-50 px-3 py-1 rounded-2xl border border-blue-100">
                              <span className="text-sm font-black text-blue-600">#{mainRequest.id}</span>
                              {handleEmailRequest && (
                                <button 
                                  onClick={() => handleEmailRequest(mainRequest)}
                                  className="p-1 hover:bg-blue-100 rounded-full text-blue-500 transition-all"
                                  title={isAr ? 'إعادة إرسال بالايميل' : 'Resend via Email'}
                                >
                                  {mainRequest.status === 'sent' ? <RefreshCw size={14} /> : <Mail size={14} />}
                                </button>
                              )}
                            </div>
                          )}
                        </h2>
                        <p className="text-blue-500 font-black text-xs uppercase mt-1">#{selectedOrderForPurchases.id} - {selectedOrderForPurchases.clientName}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <button onClick={() => setShowPurchaseDetailsModal(false)} className="neu-button p-3 rounded-xl text-gray-400 hover:text-red-500"><X size={24} /></button>
                    </div>
                  </div>

                  <div className="mb-8 p-6 bg-gray-50/80 rounded-[35px] border border-white/40 shadow-inner grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-blue-400">
                        <Hash size={12} />
                        <span className="text-[9px] font-black uppercase tracking-widest">{t('orders.quotationNo')}</span>
                      </div>
                      <p className="text-xs font-black text-gray-700 px-1">{mainRequest?.quotationId || selectedOrderForPurchases.quotationId || '-'}</p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-blue-400">
                        <UserIcon size={12} />
                        <span className="text-[9px] font-black uppercase tracking-widest">{t('orders.client')}</span>
                      </div>
                      <p className="text-xs font-black text-gray-700 px-1">{mainRequest?.clientName || selectedOrderForPurchases.clientName || '-'}</p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-blue-400">
                        <Edit3 size={12} />
                        <span className="text-[9px] font-black uppercase tracking-widest">{t('orders.representative')}</span>
                      </div>
                      <p className="text-xs font-black text-gray-700 px-1">{mainRequest?.representative || selectedOrderForPurchases.representative || '-'}</p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-blue-400">
                        <Clock size={12} />
                        <span className="text-[9px] font-black uppercase tracking-widest">{t('orders.requestDateTime')}</span>
                      </div>
                      <p className="text-xs font-black text-gray-700 px-1">
                        {mainRequest?.createdAt ? new Date(mainRequest.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : (mainRequest?.date || '-')}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-blue-400">
                        <Calendar size={12} />
                        <span className="text-[9px] font-black uppercase tracking-widest">{t('orders.deliveryDate')}</span>
                      </div>
                      <p className="text-xs font-black text-gray-700 px-1">{mainRequest?.date || '-'}</p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-blue-400">
                        <CheckCircle size={12} className={mainRequest?.status === 'received' ? 'text-emerald-500' : mainRequest?.status === 'rejected' ? 'text-red-500' : 'text-orange-500'} />
                        <span className="text-[9px] font-black uppercase tracking-widest">{t('orders.orderStatus')}</span>
                      </div>
                      <p className={`text-xs font-black px-1 ${
                        mainRequest?.status === 'received' ? 'text-emerald-600' : 
                        mainRequest?.status === 'rejected' ? 'text-red-600' : 'text-orange-600'
                      }`}>
                        {mainRequest ? (
                          mainRequest.status === 'pending' ? t('orders.status_pending') :
                          mainRequest.status === 'received' ? (isProductionIssue ? (isAr ? 'تم الصرف' : 'Issued') : t('orders.status_received')) :
                          mainRequest.status === 'rejected' ? t('orders.status_rejected') : mainRequest.status
                        ) : '-'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-12 gap-4 px-6 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center items-center">
                      <div className="col-span-1">{t('orders.itemStatus')}</div>
                      <div className="col-span-1">{t('orders.quantity')}</div>
                      <div className="col-span-1">{t('orders.unit')}</div>
                      <div className="col-span-3 text-right">{t('orders.item')}</div>
                      <div className="col-span-2">{t('orders.totalCost')}</div>
                      <div className="col-span-2">{t('orders.action')}</div>
                      <div className="col-span-2 flex items-center justify-center gap-1">
                        <Calendar size={12} className="text-blue-400" />
                        {t('orders.issuedDate')}
                      </div>
                    </div>

                    <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar scrollbar-right">
                      {relatedRequests.length === 0 ? (
                        <div className="text-center py-10 text-gray-400 font-bold">{t('orders.noSupplyRequests')}</div>
                      ) : (
                        relatedRequests.map(request => (
                          <div key={request.id} className="space-y-2">
                            <div className="flex items-center justify-between px-2">
                              <div className="flex items-center gap-2">
                                <button 
                                  onClick={() => onViewRequest(request)}
                                  className="text-[9px] font-black text-blue-500 bg-blue-50 px-2 py-0.5 rounded-md hover:bg-blue-100 transition-colors"
                                >
                                  {t('orders.viewDetails')}
                                </button>
                              </div>
                              {request.status === 'received' && (
                                <span className="text-[8px] font-black text-emerald-500 uppercase tracking-widest">{t('orders.status_completed')}</span>
                              )}
                            </div>
                            {request.items.map((item, idx) => {
                              const issuedQuantity = Math.min(item.quantity, Math.max(0, Number(item.issuedQuantity) || 0));
                              const isProductionRequest = request.department !== (isAr ? 'المشتريات الخارجية' : 'External Purchasing');
                              const isLegacyIssued = isProductionRequest && item.isReceived && !item.receivedAt && item.issuedAt;
                              const isIssued = Boolean(item.isIssued || (item.quantity > 0 && issuedQuantity >= item.quantity) || isLegacyIssued);
                              const product = products?.find(entry => entry.name.trim().toLowerCase() === item.itemName.trim().toLowerCase());
                              const remainingQuantity = Math.max(0, item.quantity - issuedQuantity);
                              const liveStatus = isIssued ? 'available' : isProductionRequest && product
                                ? (product.stock >= remainingQuantity ? 'available' : product.stock > 0 ? 'partial' : 'not_available')
                                : item.status;
                              return (
                              <div key={item.id || `request-item-${idx}`} className={`grid grid-cols-12 gap-4 items-center p-3 rounded-2xl transition-all ${isIssued ? 'bg-green-50/50' : 'neu-inset bg-white'}`}>
                                <div className="col-span-1 flex justify-center">
                                  <span className={`px-2 py-1 rounded-lg text-[8px] font-black uppercase text-center w-full ${getStatusColorClass(isIssued ? 'received' : liveStatus)}`}>
                                    {isIssued ? (isAr ? 'تم الصرف' : 'Issued') : liveStatus === 'available' ? t('orders.available') : 
                                     liveStatus === 'partial' ? t('orders.partial') :
                                     liveStatus === 'not_available' ? t('orders.notAvailable') :
                                     t('orders.unknown')}
                                  </span>
                                </div>
                                <div className="col-span-1 text-center font-black text-gray-600">
                                  {item.quantity}
                                </div>
                                <div className="col-span-1 text-center font-black text-blue-500 text-[10px]">
                                  {item.unit || '-'}
                                </div>
                                <div className="col-span-3 text-right">
                                  <p className="font-black text-gray-700 text-sm truncate">{item.itemName}</p>
                                  <p className="text-[9px] text-gray-400 font-bold italic line-clamp-1">{item.specs}</p>
                                </div>
                                <div className="col-span-2">
                                  <div className="p-2 neu-flat rounded-xl bg-white/60 text-center font-black text-emerald-600 tabular-nums">
                                    {(item.totalCost || 0).toFixed(2)}
                                  </div>
                                </div>
                                <div className="col-span-2 flex justify-center">
                                  <button 
                                    onClick={() => handleToggleReceivedInOrder(request.id, item.id)} 
                                    disabled={isIssued || (isProductionRequest && (!product || product.stock <= 0))}
                                    className={`px-4 py-2 rounded-xl font-black text-[10px] transition-all flex items-center gap-2 ${
                                      isIssued
                                        ? 'bg-emerald-500 text-white cursor-default shadow-[0_0_10px_rgba(16,185,129,0.3)]' : 
                                      (liveStatus === 'available' || liveStatus === 'partial') 
                                        ? 'neu-button text-blue-600 hover:scale-105 active:scale-95' 
                                        : 'neu-button text-gray-400 cursor-default'
                                    }`}
                                  >
                                    {isIssued ? (
                                      <>
                                        <PackageCheck size={14} />
                                        {t('orders.issued')}
                                      </>
                                    ) : (liveStatus === 'available' || liveStatus === 'partial') ? (
                                      <>
                                        <Package size={14} />
                                        {t('orders.issue')}
                                      </>
                                    ) : (
                                      <>
                                        <Clock size={14} />
                                        {t('orders.waiting')}
                                      </>
                                    )}
                                  </button>
                                </div>
                                <div className="col-span-2 text-center">
                                  {isIssued && item.issuedAt ? (
                                    <span className="text-[9px] font-black text-blue-500 bg-blue-50 px-2 py-1 rounded-md">{item.issuedAt}</span>
                                  ) : (
                                    <span className="text-[9px] text-gray-300 italic font-bold">{t('orders.notIssued')}</span>
                                  )}
                                </div>
                              </div>
                              );
                            })}
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="mt-10 pt-6 border-t border-gray-100 flex flex-wrap gap-4 justify-end items-center">
                    <button onClick={() => setShowPurchaseDetailsModal(false)} className="px-10 py-4 neu-button rounded-2xl text-gray-500 font-black">{t('orders.close')}</button>
                  </div>
                </motion.div>
              );
            })()}
          </FullPageModal>
        )}
      </AnimatePresence>
    </>
  );
};
