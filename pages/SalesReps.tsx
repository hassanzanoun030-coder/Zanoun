import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useApp, useAppData, useAppFilters} from '../AppContext';
import { compressImageToDataUrl } from '../utils/imageCompression';
import { Plus, UserPlus, Phone, Mail, Filter, Edit3, Trash2, UserCheck, Users, Search, FileSpreadsheet, ClipboardList, FileText, ArrowUpDown, ChevronLeft, Calendar, X, RefreshCw, CheckSquare, Square, Truck, CalendarRange, ChevronDown, Clock } from 'lucide-react';
import { getStatusColorClass } from '../utils/statusColors';
import { SalesRep, OperationOrder, SalesRepWorkPeriod } from '../types';
import { dbService } from '../dbService';
import { generateId } from '../utils';
import { reportingService } from '../services/reportingService';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
// removed unused xlsx import — using reportingService (exceljs) instead
import { pdfService } from '../services/pdfService';
import { useClickOutside } from '../hooks/useClickOutside';

type ViewMode = 'standard' | 'compact' | 'list' | 'table' | 'icon';

const SalesReps: React.FC = () => {
  const { refreshSalesReps, settings, confirm, emitDataUpdated, setRepToViewOrders, setRepToViewQuotations, setCustomerToViewOrders, user, setSearchTerm, setStatusFilter, setDateRange, setSortBy, setSortOrder, setRepFilter, isAr, setSubHeaderContent, setSubHeaderActions, setPageTitleContent, t } = useApp();
  const { salesReps, operationOrders, quotations, clients } = useAppData();
  const { searchTerm, statusFilter, dateRange, sortBy, sortOrder, repFilter } = useAppFilters();
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [showModal, setShowModal] = useState(false);
  const [editingRep, setEditingRep] = useState<Partial<SalesRep> | null>(null);
  const viewMode = 'icon' as ViewMode;
  const [reportRep, setReportRep] = useState<SalesRep | null>(null);
  
  const [showReportFilters, setShowReportFilters] = useState(false);
  const reportFiltersRef = useRef<HTMLDivElement>(null);

  useClickOutside(reportFiltersRef, () => setShowReportFilters(false));

  useEffect(() => {
    if (reportRep) {
      setPageTitleContent(
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setReportRep(null)}
            className="p-2 neu-button rounded-xl text-gray-500 hover:text-blue-500 transition-colors"
          >
            <ChevronLeft size={20} className={isAr ? 'rotate-180' : ''} />
          </button>
          <div className="flex flex-col">
            <h1 className="text-xl font-black text-gray-700">
              {isAr ? 'تقرير طلبيات المندوب' : 'Representative Orders Report'} - {reportRep.name}
            </h1>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              {isAr ? 'عرض وتحليل أداء المندوب' : 'View and analyze representative performance'}
            </p>
          </div>
        </div>
      );
    } else {
      setPageTitleContent(null);
    }
    return () => setPageTitleContent(null);
  }, [setPageTitleContent, reportRep, isAr]);

  const filteredReps = useMemo(() => salesReps.filter(r => {
    const searchLower = deferredSearchTerm.toLowerCase();
    return (
      r.name.toLowerCase().includes(searchLower) ||
      (r.phone1 && r.phone1.includes(deferredSearchTerm)) ||
      (r.phone2 && r.phone2.includes(deferredSearchTerm)) ||
      (r.email && r.email.toLowerCase().includes(searchLower))
    );
  }), [salesReps, deferredSearchTerm]);

  const orderCountsByRep = useMemo(() => {
    const counts = new Map<string, number>();
    operationOrders.forEach(order => {
      if (order.representative) counts.set(order.representative, (counts.get(order.representative) || 0) + 1);
    });
    return counts;
  }, [operationOrders]);

  const quotationCountsByRep = useMemo(() => {
    const counts = new Map<string, number>();
    quotations.forEach(quotation => {
      if (quotation.representative) counts.set(quotation.representative, (counts.get(quotation.representative) || 0) + 1);
    });
    return counts;
  }, [quotations]);

  const getOrderCount = (repName: string) => orderCountsByRep.get(repName) || 0;
  const getQuotationCount = (repName: string) => quotationCountsByRep.get(repName) || 0;

  const reportFilteredOrders = useMemo(() => {
    if (!reportRep) return [];
    
    return operationOrders
      .filter(order => {
        // Filter by representative name
        if (order.representative !== reportRep.name) return false;
        
        // Filter by search term
        const searchLower = searchTerm.toLowerCase();
        const matchesSearch = !searchTerm || 
          (order.orderNumber && order.orderNumber.toLowerCase().includes(searchLower)) ||
          (order.clientName && order.clientName.toLowerCase().includes(searchLower));
        
        if (!matchesSearch) return false;
        
        // Filter by status
        if (statusFilter !== 'all') {
          if (statusFilter === 'running') {
            const isRunning = order.items.some(item => 
              Object.values(item.statusPerSection || {}).includes('running')
            );
            if (!isRunning) return false;
          } else if (statusFilter === 'active') {
            if (order.status !== 'in_progress' && order.status !== 'delayed') return false;
          } else {
            if (order.status !== statusFilter) return false;
          }
        }
        
        // Filter by date range
        if (dateRange.from && order.registrationDate < dateRange.from) return false;
        if (dateRange.to && order.registrationDate > dateRange.to) return false;
        
        return true;
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'registration') {
          comparison = a.registrationDate.localeCompare(b.registrationDate);
        } else if (sortBy === 'deadline') {
          comparison = a.deadline.localeCompare(b.deadline);
        } else if (sortBy === 'status') {
          comparison = a.status.localeCompare(b.status);
        } else if (sortBy === 'total') {
          comparison = ((a as any).totalPrice || 0) - ((b as any).totalPrice || 0);
        } else if (sortBy === 'client') {
          comparison = (a.clientName || '').localeCompare(b.clientName || '');
        }
        if (sortOrder === null) return 0;
        return sortOrder === 'asc' ? comparison : -comparison;
      });
  }, [operationOrders, reportRep, searchTerm, statusFilter, dateRange, sortBy, sortOrder]);

  const handleExportExcel = useCallback(() => {
    if (reportRep) {
      const data = reportFilteredOrders.map(o => ({
        [isAr ? 'رقم الطلب' : 'Order No.']: o.orderNumber || o.id.slice(0, 8),
        [isAr ? 'العميل' : 'Client']: o.clientName,
        [isAr ? 'تاريخ التسجيل' : 'Reg. Date']: o.registrationDate,
        [isAr ? 'تاريخ التسليم' : 'Deadline']: o.deadline,
        [isAr ? 'الحالة' : 'Status']: isAr ? (
          o.status === 'pending' ? 'قيد الانتظار' :
          o.status === 'in_progress' ? 'قيد التنفيذ' :
          o.status === 'completed' ? 'مكتمل' :
          o.status === 'delivered' ? 'تم التسليم' :
          o.status === 'delayed' ? 'متأخر' : o.status
        ) : o.status,
        [isAr ? 'التقدم' : 'Progress']: `${Math.round(o.progress || 0)}%`
      }));

      reportingService.exportGenericToExcel(
        data, 
        "Report", 
        `Report_${reportRep.name}_${new Date().toISOString().split('T')[0]}.xlsx`, 
        settings.companyName, 
        [15, 25, 20, 20, 15, 10], 
        isAr,
        user?.username
      );
    } else {
      const data = filteredReps.map(r => ({
        [isAr ? 'اسم المندوب' : 'Representative Name']: r.name,
        [isAr ? 'رقم الهاتف 1' : 'Phone 1']: r.phone1 || '-',
        [isAr ? 'رقم الهاتف 2' : 'Phone 2']: r.phone2 || '-',
        [isAr ? 'البريد الإلكتروني' : 'Email']: r.email || '-'
      }));

      reportingService.exportGenericToExcel(
        data, 
        "SalesReps", 
        `SalesReps_${new Date().toISOString().split('T')[0]}.xlsx`, 
        settings.companyName, 
        [30, 20, 20, 30], 
        isAr,
        user?.username
      );
    }
  }, [filteredReps, reportFilteredOrders, reportRep, isAr, settings.companyName, user?.username]);

  const handleExportPDF = useCallback(async () => {
    const element = document.getElementById('sales-reps-content');
    if (element) {
      const title = reportRep 
        ? (isAr ? `تقرير طلبيات المندوب - ${reportRep.name}` : `Sales Rep Orders Report - ${reportRep.name}`)
        : (isAr ? 'مناديب المبيعات' : 'Sales Representatives');
      await pdfService.generateFromElement(element, title, false, user?.username);
    }
  }, [isAr, reportRep, user?.username]);

  const subHeaderActions = useMemo(() => ({
    onExportExcel: handleExportExcel,
    onExportPDF: handleExportPDF,
    sortFilter: {
      options: [
        { value: 'registration', label: isAr ? 'تاريخ التسجيل' : 'Registration date' },
        { value: 'deadline', label: isAr ? 'موعد التسليم' : 'Delivery date' },
        { value: 'status', label: isAr ? 'الحالة' : 'Status' },
        { value: 'total', label: isAr ? 'الإجمالي' : 'Total' },
        { value: 'client', label: isAr ? 'العميل' : 'Client' }
      ],
      value: sortBy === 'registration' || sortBy === 'deadline' || sortBy === 'status' || sortBy === 'total' || sortBy === 'client' ? sortBy : 'registration',
      order: sortOrder,
      onValueChange: (value: string) => {
        if (value === 'registration' || value === 'deadline' || value === 'status' || value === 'total' || value === 'client') setSortBy(value);
      },
      onOrderChange: setSortOrder
    }
  }), [handleExportExcel, handleExportPDF, isAr, sortBy, sortOrder, setSortBy, setSortOrder]);

  useEffect(() => {
    if (sortBy !== 'registration' && sortBy !== 'deadline' && sortBy !== 'status' && sortBy !== 'total' && sortBy !== 'client') setSortBy('registration');
  }, [sortBy, setSortBy]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActions);
  }, [subHeaderActions, setSubHeaderActions]);

  useEffect(() => {
    setPageTitleContent(null);
    return () => setPageTitleContent(null);
  }, [setPageTitleContent]);

  useEffect(() => {
    if (reportRep) {
      setPageTitleContent(
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setReportRep(null)}
            className="p-2 neu-button rounded-xl text-gray-500 hover:text-blue-500 transition-colors"
          >
            <ChevronLeft size={20} className={isAr ? 'rotate-180' : ''} />
          </button>
          <div className="flex flex-col">
            <h1 className="text-xl font-black text-gray-700">
              {isAr ? `تقرير طلبيات: ${reportRep.name}` : `Orders Report: ${reportRep.name}`}
            </h1>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              {isAr ? 'عرض وتحليل طلبيات المندوب' : 'View and analyze representative orders'}
            </p>
          </div>
        </div>
      );
    } else {
      setPageTitleContent(null);
    }
    return () => setPageTitleContent(null);
  }, [setPageTitleContent, reportRep, isAr]);

  const subHeaderContent = useMemo(() => {
    return (
      <div className="flex flex-wrap items-center gap-3 flex-1 justify-end">
        {/* Search Bar */}
        <ExpandableSearch
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder={reportRep 
            ? (isAr ? 'بحث في الطلبيات...' : 'Search in orders...')
            : (isAr ? 'بحث عن مندوب...' : 'Search representative...')}
        />

        {!reportRep && (
          <div className="flex shrink-0 items-center gap-1.5 rounded-xl neu-inset px-2.5 py-1.5 text-[10px] font-black text-gray-500" aria-live="polite">
            <span>{isAr ? 'الإجمالي' : 'Total'}</span>
            <span className="min-w-5 rounded-lg bg-white px-1.5 py-0.5 text-center text-blue-600 shadow-sm">{filteredReps.length}</span>
          </div>
        )}

        {reportRep && (
          <div className="relative" ref={reportFiltersRef}>
            <button 
              onClick={() => setShowReportFilters(!showReportFilters)}
              className={`neu-button p-2 rounded-xl flex items-center gap-2 transition-all ${showReportFilters || dateRange.from || dateRange.to ? 'text-blue-600 bg-blue-50/50' : 'text-gray-400 hover:text-blue-500'}`}
              title={t('dashboard.dashboard_filter_by_date')}
            >
              <CalendarRange size={14} />
              <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline">
                {t('dashboard.dashboard_filter_by_date')}
              </span>
              <ChevronDown size={10} className={`transition-transform duration-200 ${showReportFilters ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {showReportFilters && (
                <motion.div 
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className={`absolute top-full mt-2 ${isAr ? 'left-0' : 'right-0'} z-[100] bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/40 p-4 w-64 flex flex-col gap-4`}
                >
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-gray-400 uppercase px-1">{t('dashboard.dashboard_from_date')}</label>
                      <input 
                        type="date"
                        value={dateRange.from || ''}
                        onChange={(e) => setDateRange({ ...dateRange, from: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-100 rounded-xl px-3 py-2 text-xs font-bold text-gray-700 outline-none focus:border-blue-500 transition-all"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-gray-400 uppercase px-1">{t('dashboard.dashboard_to_date')}</label>
                      <input 
                        type="date"
                        value={dateRange.to || ''}
                        onChange={(e) => setDateRange({ ...dateRange, to: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-100 rounded-xl px-3 py-2 text-xs font-bold text-gray-700 outline-none focus:border-blue-500 transition-all"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2 border-t border-gray-100">
                    <button 
                      onClick={() => {
                        setDateRange({ from: '', to: '' });
                        setShowReportFilters(false);
                      }}
                      className="flex-1 py-1.5 rounded-lg text-[10px] font-black text-red-500 hover:bg-red-50 transition-all"
                    >
                      {t('dashboard.dashboard_reset')}
                    </button>
                    <button 
                      onClick={() => setShowReportFilters(false)}
                      className="flex-1 py-1.5 rounded-lg bg-blue-50 text-blue-600 text-[10px] font-black active:scale-95 transition-all"
                    >
                      {t('dashboard.dashboard_apply')}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
        <SubHeaderAddButton
          type="button"
          onClick={() => { setEditingRep({}); setShowModal(true); }}
          className="fc-filter-add-button neu-button rounded-xl text-blue-500 font-bold"
          title={isAr ? 'إضافة مندوب' : 'Add Representative'}
          aria-label={isAr ? 'إضافة مندوب' : 'Add Representative'}
        >
          <Plus size={14} />
        </SubHeaderAddButton>
      </div>
    );
  }, [isAr, reportRep, showReportFilters, dateRange, setDateRange, t, searchTerm, setSearchTerm, viewMode]);

  useEffect(() => {
    setSubHeaderContent(subHeaderContent);
    return () => setSubHeaderContent(null);
  }, [subHeaderContent, setSubHeaderContent]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActions);
    return () => setSubHeaderActions(undefined);
  }, [subHeaderActions, setSubHeaderActions]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRep?.name) return;

    await dbService.saveSalesRep({
      id: editingRep.id || generateId(),
      name: editingRep.name!,
      phone1: editingRep.phone1 || '',
      phone2: editingRep.phone2 || '',
      email: editingRep.email || '',
      photo: editingRep.photo,
      hireDate: editingRep.hireDate,
      stopDate: editingRep.stopDate,
      workPeriods: editingRep.workPeriods || []
    });
    
    await refreshSalesReps();
    emitDataUpdated('salesReps');
    setShowModal(false);
    setEditingRep(null);
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: isAr ? 'حذف مندوب' : 'Delete Representative',
      message: isAr ? 'هل أنت متأكد من حذف هذا المندوب؟' : 'Are you sure you want to delete this representative?',
      type: 'danger'
    });

    if (confirmed) {
      await dbService.deleteSalesRep(id);
      await refreshSalesReps();
      emitDataUpdated('salesReps');
    }
  };

  const renderReps = () => {
    if (filteredReps.length === 0) {
      return (
        <div className="col-span-full py-20 text-center space-y-4">
          <div className="w-20 h-20 neu-inset rounded-full flex items-center justify-center mx-auto text-gray-300">
            <Users size={40} />
          </div>
          <p className="text-gray-400 font-bold">
            {searchTerm 
              ? (isAr ? 'لا توجد نتائج تطابق بحثك' : 'No results matching your search')
              : (isAr ? 'لا يوجد مناديب مسجلين حالياً' : 'No representatives registered yet')}
          </p>
        </div>
      );
    }

    if (viewMode === 'table') {
      return (
        <div className="col-span-full overflow-x-auto neu-flat rounded-3xl p-4">
          <table className="w-full text-right">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'المندوب' : 'Representative'}</th>
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'الهاتف 1' : 'Phone 1'}</th>
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'عروض الأسعار' : 'Quotations'}</th>
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'الطلبيات' : 'Orders'}</th>
                <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-left">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {filteredReps.map(rep => (
                <tr 
                  key={rep.id} 
                  className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors group"
                  style={{ height: 'var(--list-item-height)' }}
                >
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 neu-inset rounded-lg flex items-center justify-center text-blue-500 overflow-hidden">
                        {rep.photo ? (
                          <img loading="lazy" decoding="async" src={rep.photo} alt={rep.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <UserCheck size={14} />
                        )}
                      </div>
                      <button 
                        onClick={() => setRepToViewOrders(rep)}
                        className="font-bold text-gray-700 hover:text-blue-500 transition-colors text-right"
                      >
                        {rep.name}
                      </button>
                      <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider ${!rep.stopDate ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                        {isAr ? (!rep.stopDate ? 'متاح' : 'غير متاح') : (!rep.stopDate ? 'Available' : 'Unavailable')}
                      </span>
                    </div>
                  </td>
                  <td className="p-4 text-sm font-bold text-gray-500">{rep.phone1 || '-'}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 neu-inset rounded-lg flex items-center justify-center text-blue-500">
                        <FileText size={12} />
                      </div>
                      <span className="text-sm font-black text-gray-700">{getQuotationCount(rep.name)}</span>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 neu-inset rounded-lg flex items-center justify-center text-emerald-500">
                        <ClipboardList size={12} />
                      </div>
                      <span className="text-sm font-black text-gray-700">{getOrderCount(rep.name)}</span>
                    </div>
                  </td>
                  <td className="p-4">
                      <div className="flex gap-2 justify-end">
                        <button 
                          onClick={() => setRepToViewQuotations(rep)}
                          className="p-1.5 neu-button rounded-lg text-orange-500 hover:scale-110 transition-transform"
                          title={isAr ? 'تقرير عروض الأسعار' : 'Quotations Report'}
                        >
                          <FileText size={12} />
                        </button>
                        <button 
                          onClick={() => setRepToViewOrders(rep)}
                          className="p-1.5 neu-button rounded-lg text-emerald-500 hover:scale-110 transition-transform"
                          title={isAr ? 'تقرير الطلبيات' : 'Orders Report'}
                        >
                          <ClipboardList size={12} />
                        </button>
                        <button 
                          onClick={() => { setEditingRep(rep); setShowModal(true); }}
                          className="p-1.5 neu-button rounded-lg text-blue-500 hover:scale-110 transition-transform"
                        >
                          <Edit3 size={12} />
                        </button>
                        <button 
                          onClick={() => handleDelete(rep.id)}
                          className="p-1.5 neu-button rounded-lg text-red-500 hover:scale-110 transition-transform"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (viewMode === 'list') {
      return (
        <div className="col-span-full space-y-4">
          {filteredReps.map(rep => (
            <motion.div 
              layout
              key={rep.id} 
              style={{ height: 'var(--list-item-height)' }}
              className="neu-flat p-4 rounded-2xl flex items-center justify-between group"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 neu-inset rounded-xl flex items-center justify-center text-blue-500 overflow-hidden">
                  {rep.photo ? (
                    <img loading="lazy" decoding="async" src={rep.photo} alt={rep.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <UserCheck size={20} />
                  )}
                </div>
                <button 
                  onClick={() => setRepToViewOrders(rep)}
                  className="text-right"
                >
                  <h3 className="font-black text-gray-700 hover:text-blue-500 transition-colors">{rep.name}</h3>
                  <div className="flex gap-4 mt-1">
                    <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1"><Phone size={10} /> {rep.phone1 || '-'}</span>
                    <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1"><FileText size={10} className="text-blue-500" /> {getQuotationCount(rep.name)} {isAr ? 'عرض سعر' : 'Quotations'}</span>
                    <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1"><ClipboardList size={10} className="text-emerald-500" /> {getOrderCount(rep.name)} {isAr ? 'طلبية' : 'Orders'}</span>
                  </div>
                </button>
              </div>
              <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button 
                  onClick={() => setRepToViewQuotations(rep)}
                  className="p-2 neu-button rounded-lg text-orange-500"
                  title={isAr ? 'تقرير عروض الأسعار' : 'Quotations Report'}
                >
                  <FileText size={14} />
                </button>
                <button 
                  onClick={() => setRepToViewOrders(rep)}
                  className="p-2 neu-button rounded-lg text-emerald-500"
                  title={isAr ? 'تقرير الطلبيات' : 'Orders Report'}
                >
                  <ClipboardList size={14} />
                </button>
                <button 
                  onClick={() => { setEditingRep(rep); setShowModal(true); }}
                  className="p-2 neu-button rounded-lg text-blue-500"
                >
                  <Edit3 size={14} />
                </button>
                <button 
                  onClick={() => handleDelete(rep.id)}
                  className="p-2 neu-button rounded-lg text-red-500"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      );
    }

    if (viewMode === 'icon') {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4 col-span-full">
          {filteredReps.map(rep => (
            <motion.div 
              layout
              key={rep.id} 
              className="neu-flat p-4 rounded-2xl flex flex-col items-center gap-3 group relative text-center"
            >
              <div className="w-12 h-12 neu-inset rounded-full flex items-center justify-center text-blue-500 overflow-hidden">
                {rep.photo ? (
                  <img loading="lazy" decoding="async" src={rep.photo} alt={rep.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <UserCheck size={24} />
                )}
              </div>
              <button 
                onClick={() => setRepToViewOrders(rep)}
                className="text-[10px] font-black text-gray-700 truncate w-full hover:text-blue-500 transition-colors"
              >
                {rep.name}
              </button>
              <div className="flex items-center gap-1 text-[8px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                <FileText size={8} />
                {getQuotationCount(rep.name)}
              </div>
              <div className="flex items-center gap-1 text-[8px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                <ClipboardList size={8} />
                {getOrderCount(rep.name)}
              </div>
              <div className="absolute top-1 right-1 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button 
                  onClick={() => setRepToViewQuotations(rep)}
                  className="p-1 neu-button rounded-md text-orange-500"
                  title={isAr ? 'تقرير عروض الأسعار' : 'Quotations Report'}
                >
                  <FileText size={10} />
                </button>
                <button 
                  onClick={() => setRepToViewOrders(rep)}
                  className="p-1 neu-button rounded-md text-emerald-500"
                  title={isAr ? 'تقرير الطلبيات' : 'Orders Report'}
                >
                  <ClipboardList size={10} />
                </button>
                <button 
                  onClick={() => { setEditingRep(rep); setShowModal(true); }}
                  className="p-1 neu-button rounded-md text-blue-500"
                >
                  <Edit3 size={10} />
                </button>
                <button 
                  onClick={() => handleDelete(rep.id)}
                  className="p-1 neu-button rounded-md text-red-500"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      );
    }

    return (
      <div className={`grid gap-8 col-span-full ${viewMode === 'compact' ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
        <AnimatePresence>
          {filteredReps.map(rep => (
            <motion.div 
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              key={rep.id} 
              className={`neu-flat rounded-3xl group relative ${viewMode === 'compact' ? 'p-4 space-y-2' : 'p-6 space-y-4'}`}
            >
              <div className="flex justify-between items-start">
                <div className={`neu-button rounded-2xl text-blue-500 overflow-hidden ${viewMode === 'compact' ? 'p-2 w-10 h-10' : 'p-4 w-16 h-16'}`}>
                  {rep.photo ? (
                    <img loading="lazy" decoding="async" src={rep.photo} alt={rep.name} className="w-full h-full object-cover rounded-xl" referrerPolicy="no-referrer" />
                  ) : (
                    <UserCheck size={viewMode === 'compact' ? 16 : 24} />
                  )}
                </div>
                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button 
                    onClick={() => setRepToViewQuotations(rep)}
                    className="p-2 neu-button rounded-lg text-orange-500 hover:scale-110 transition-transform"
                    title={isAr ? 'تقرير عروض الأسعار' : 'Quotations Report'}
                  >
                    <FileText size={16} />
                  </button>
                  <button 
                    onClick={() => setRepToViewOrders(rep)}
                    className="p-2 neu-button rounded-lg text-emerald-500 hover:scale-110 transition-transform"
                    title={isAr ? 'تقرير الطلبيات' : 'Orders Report'}
                  >
                    <ClipboardList size={16} />
                  </button>
                  <button 
                    onClick={() => { setEditingRep(rep); setShowModal(true); }}
                    className="p-2 neu-button rounded-lg text-blue-500 hover:scale-110 transition-transform"
                  >
                    <Edit3 size={16} />
                  </button>
                  <button 
                    onClick={() => handleDelete(rep.id)}
                    className="p-2 neu-button rounded-lg text-red-500 hover:scale-110 transition-transform"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              <button 
                onClick={() => setRepToViewOrders(rep)}
                className="text-right"
              >
                <div className="flex items-center gap-2 justify-end">
                  <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider ${!rep.stopDate ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                    {isAr ? (!rep.stopDate ? 'متاح' : 'غير متاح') : (!rep.stopDate ? 'Available' : 'Unavailable')}
                  </span>
                  <h3 className={`${viewMode === 'compact' ? 'text-sm' : 'text-xl'} font-black text-gray-700 truncate hover:text-blue-500 transition-colors`}>{rep.name}</h3>
                </div>
                <p className="text-gray-400 text-[8px] font-bold uppercase tracking-widest">ID: {rep.id}</p>
              </button>
              <div className={`space-y-3 border-t border-gray-100 ${viewMode === 'compact' ? 'pt-2' : 'pt-4'}`}>
                <div className="flex items-center gap-3 text-gray-500">
                  <div className={`${viewMode === 'compact' ? 'w-6 h-6' : 'w-8 h-8'} neu-inset rounded-full flex items-center justify-center text-blue-400`}>
                    <Phone size={viewMode === 'compact' ? 10 : 14} />
                  </div>
                  <span className={`${viewMode === 'compact' ? 'text-[10px]' : 'text-sm'} font-bold`}>{rep.phone1 || (isAr ? 'غير مسجل' : 'Not registered')}</span>
                </div>
                <div className="flex items-center gap-3 text-gray-500">
                  <div className={`${viewMode === 'compact' ? 'w-6 h-6' : 'w-8 h-8'} neu-inset rounded-full flex items-center justify-center text-blue-500`}>
                    <FileText size={viewMode === 'compact' ? 10 : 14} />
                  </div>
                  <div className="flex flex-col">
                    <span className={`${viewMode === 'compact' ? 'text-[10px]' : 'text-sm'} font-black text-gray-700`}>{getQuotationCount(rep.name)}</span>
                    <span className="text-[8px] font-bold text-gray-400 uppercase tracking-widest">{isAr ? 'إجمالي عروض الأسعار' : 'Total Quotations'}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-gray-500">
                  <div className={`${viewMode === 'compact' ? 'w-6 h-6' : 'w-8 h-8'} neu-inset rounded-full flex items-center justify-center text-emerald-500`}>
                    <ClipboardList size={viewMode === 'compact' ? 10 : 14} />
                  </div>
                  <div className="flex flex-col">
                    <span className={`${viewMode === 'compact' ? 'text-[10px]' : 'text-sm'} font-black text-gray-700`}>{getOrderCount(rep.name)}</span>
                    <span className="text-[8px] font-bold text-gray-400 uppercase tracking-widest">{isAr ? 'إجمالي الطلبيات' : 'Total Orders'}</span>
                  </div>
                </div>
                {viewMode !== 'compact' && (
                  <div className="flex items-center gap-3 text-gray-500">
                    <div className="w-8 h-8 neu-inset rounded-full flex items-center justify-center text-blue-400">
                      <Mail size={14} />
                    </div>
                    <span className="text-sm font-bold truncate">{rep.email || (isAr ? 'غير مسجل' : 'Not registered')}</span>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    );
  };

  const renderReport = () => {
    if (!reportRep) return null;

    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-6">
          <div className="neu-flat p-6 rounded-3xl flex items-center gap-4">
            <div className="w-12 h-12 neu-inset rounded-2xl flex items-center justify-center text-blue-500">
              <ClipboardList size={24} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'إجمالي الطلبيات' : 'Total Orders'}</p>
              <h3 className="text-2xl font-black text-gray-700">{reportFilteredOrders.length}</h3>
            </div>
          </div>
          <div className="neu-flat p-6 rounded-3xl flex items-center gap-4">
            <div className="w-12 h-12 neu-inset rounded-2xl flex items-center justify-center text-orange-500">
              <Clock size={24} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'قيد الانتظار' : 'Pending'}</p>
              <h3 className="text-2xl font-black text-gray-700">
                {reportFilteredOrders.filter(o => o.status === 'pending').length}
              </h3>
            </div>
          </div>
          <div className="neu-flat p-6 rounded-3xl flex items-center gap-4">
            <div className="w-12 h-12 neu-inset rounded-2xl flex items-center justify-center text-emerald-500">
              <UserCheck size={24} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'مكتملة' : 'Completed'}</p>
              <h3 className="text-2xl font-black text-gray-700">
                {reportFilteredOrders.filter(o => o.status === 'completed').length}
              </h3>
            </div>
          </div>
          <div className="neu-flat p-6 rounded-3xl flex items-center gap-4">
            <div className="w-12 h-12 neu-inset rounded-2xl flex items-center justify-center text-amber-500">
              <RefreshCw size={24} className="animate-spin-slow" />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'قيد التنفيذ' : 'In Progress'}</p>
              <h3 className="text-2xl font-black text-gray-700">
                {reportFilteredOrders.filter(o => o.status === 'in_progress').length}
              </h3>
            </div>
          </div>
          <div className="neu-flat p-6 rounded-3xl flex items-center gap-4">
            <div className="w-12 h-12 neu-inset rounded-2xl flex items-center justify-center text-orange-600">
              <Calendar size={24} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'متأخرة' : 'Delayed'}</p>
              <h3 className="text-2xl font-black text-gray-700">
                {reportFilteredOrders.filter(o => o.status === 'delayed').length}
              </h3>
            </div>
          </div>
          <div className="neu-flat p-6 rounded-3xl flex items-center gap-4">
            <div className="w-12 h-12 neu-inset rounded-2xl flex items-center justify-center text-purple-500">
              <Truck size={24} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'تم التسليم' : 'Delivered'}</p>
              <h3 className="text-2xl font-black text-gray-700">
                {reportFilteredOrders.filter(o => o.status === 'delivered').length}
              </h3>
            </div>
          </div>
        </div>

        <div className="neu-flat rounded-[40px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right">
              <thead>
                <tr className="bg-gray-50/50 border-b border-gray-100">
                  <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'رقم الطلب' : 'Order No.'}</th>
                  <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'العميل' : 'Client'}</th>
                  <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'تاريخ التسجيل' : 'Reg. Date'}</th>
                  <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'تاريخ التسليم' : 'Deadline'}</th>
                  <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="p-6 text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'التقدم' : 'Progress'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {reportFilteredOrders.length > 0 ? (
                  reportFilteredOrders.map(order => (
                    <tr key={`salesrep-order-${order.id}`} className="hover:bg-gray-50/30 transition-colors group">
                      <td className="p-6">
                        <span className="font-black text-gray-700">#{order.orderNumber || order.id.slice(0, 8)}</span>
                      </td>
                      <td className="p-6">
                        <button 
                          onClick={() => {
                            const client = clients.find(c => c.name === order.clientName);
                            if (client) {
                              setCustomerToViewOrders(client);
                            } else {
                              toast.error(isAr ? 'لم يتم العثور على بيانات العميل' : 'Customer data not found');
                            }
                          }}
                          className="font-bold text-gray-600 hover:text-blue-500 transition-colors text-right"
                        >
                          {order.clientName}
                        </button>
                      </td>
                      <td className="p-6">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-gray-500">{order.registrationDate}</span>
                          <span className="text-[8px] text-gray-400 font-medium">{new Date(order.registrationTimestamp || 0).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US')}</span>
                        </div>
                      </td>
                      <td className="p-6">
                        <span className={`text-xs font-black ${new Date(order.deadline) < new Date() && order.status !== 'completed' ? 'text-red-500' : 'text-sky-600'}`}>
                          {order.deadline}
                        </span>
                      </td>
                      <td className="p-6">
                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${getStatusColorClass(order.status)}`}>
                          {isAr ? (
                            order.status === 'pending' ? 'قيد الانتظار' :
                            order.status === 'in_progress' ? 'قيد التنفيذ' :
                            order.status === 'completed' ? 'مكتمل' :
                            order.status === 'delivered' ? 'تم التسليم' :
                            order.status === 'delayed' ? 'متأخر' : order.status
                          ) : order.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="p-6">
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-1.5 neu-inset rounded-full overflow-hidden">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${order.progress || 0}%` }}
                              className={`h-full rounded-full ${
                                (order.progress || 0) >= 100 ? 'bg-emerald-500' : 'bg-blue-500'
                              }`}
                            />
                          </div>
                          <span className="text-[10px] font-black text-gray-500">{Math.round(order.progress || 0)}%</span>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="p-20 text-center">
                      <div className="w-16 h-16 neu-inset rounded-full flex items-center justify-center mx-auto text-gray-300 mb-4">
                        <ClipboardList size={32} />
                      </div>
                      <p className="text-gray-400 font-bold">{isAr ? 'لا توجد طلبيات مطابقة للبحث' : 'No orders matching your search'}</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8" id="sales-reps-content">
      {reportRep ? renderReport() : renderReps()}

      {showModal && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-start justify-center z-50 p-4 overflow-y-auto pt-10">
          <motion.div 
        initial={{ opacity: 0, y: -20, scale: 0.95 }} role="dialog" aria-modal="true"
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="neu-flat w-full max-w-md rounded-[40px] p-10 bg-white mb-10"
          >
            <h2 className="text-2xl font-black text-gray-700 mb-8">
              {editingRep?.id ? (isAr ? 'تعديل بيانات مندوب' : 'Edit Representative Data') : (isAr ? 'إضافة مندوب جديد' : 'Add New Representative')}
            </h2>
            <form onSubmit={handleSave} className="space-y-6">
              {/* Photo Upload */}
              <div className="flex flex-col items-center gap-4 mb-2">
                <div 
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'image/*';
                    input.onchange = (e) => {
                      const file = (e.target as HTMLInputElement).files?.[0];
                      if (file) {
                        compressImageToDataUrl(file, { maxSize: 600 })
                          .then(photo => setEditingRep({ ...editingRep, photo }))
                          .catch(() => undefined);
                      }
                    };
                    input.click();
                  }}
                  className="w-24 h-24 neu-button rounded-full overflow-hidden p-1 cursor-pointer relative group border-2 border-white/50"
                >
                  {editingRep?.photo ? (
                    <img loading="lazy" decoding="async" src={editingRep.photo} alt="Representative" className="w-full h-full object-cover rounded-full" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300">
                      <UserCheck size={32} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <UserPlus className="text-white" size={20} />
                  </div>
                </div>
                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'صورة المندوب' : 'Representative Photo'}</p>
              </div>

              <div className="space-y-2">
                <input 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={editingRep?.name || ''} 
                  onChange={e => setEditingRep({...editingRep, name: e.target.value})}
                  placeholder={isAr ? "أدخل اسم المندوب..." : "Enter representative name..."}
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">{isAr ? 'رقم الهاتف 1' : 'Phone Number 1'}</label>
                <input 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={editingRep?.phone1 || ''} 
                  onChange={e => setEditingRep({...editingRep, phone1: e.target.value})}
                  placeholder="01xxxxxxxxx"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">{isAr ? 'رقم الهاتف 2' : 'Phone Number 2'}</label>
                <input 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={editingRep?.phone2 || ''} 
                  onChange={e => setEditingRep({...editingRep, phone2: e.target.value})}
                  placeholder="01xxxxxxxxx"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">{isAr ? 'البريد الإلكتروني' : 'Email Address'}</label>
                <input 
                  type="email"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={editingRep?.email || ''} 
                  onChange={e => setEditingRep({...editingRep, email: e.target.value})}
                  placeholder="zanounsystems@gmail.com"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">{isAr ? 'تاريخ التعيين' : 'Hire Date'}</label>
                  <input 
                    type="date"
                    className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                    value={editingRep?.hireDate || ''} 
                    onChange={e => setEditingRep({...editingRep, hireDate: e.target.value})}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">{isAr ? 'تاريخ التوقف' : 'Stop Date'}</label>
                  <input 
                    type="date"
                    className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                    value={editingRep?.stopDate || ''} 
                    onChange={e => setEditingRep({...editingRep, stopDate: e.target.value})}
                  />
                </div>
              </div>
              
              {editingRep?.stopDate && (
                <button
                  type="button"
                  onClick={() => {
                    const newPeriod: SalesRepWorkPeriod = {
                      start: editingRep.hireDate || new Date().toISOString().split('T')[0],
                      end: editingRep.stopDate
                    };
                    const updatedPeriods = [...(editingRep.workPeriods || []), newPeriod];
                    setEditingRep({
                      ...editingRep,
                      stopDate: undefined,
                      hireDate: new Date().toISOString().split('T')[0],
                      workPeriods: updatedPeriods
                    });
                    toast.success(isAr ? 'تم تسجيل فترة العودة للعمل بنجاح' : 'Return to work period recorded successfully');
                  }}
                  className="w-full p-3 neu-button rounded-2xl text-emerald-600 font-black text-xs active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <RefreshCw size={14} />
                  {isAr ? 'تسجيل عودة للعمل (فترة جديدة)' : 'Record Return to Work (New Period)'}
                </button>
              )}
              
              <div className="flex gap-4 pt-6">
                <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-blue-600 font-black text-lg active:scale-95 transition-all">
                  {isAr ? 'حفظ البيانات' : 'Save Data'}
                </button>
                <button 
                  type="button" 
                  onClick={() => { setShowModal(false); setEditingRep(null); }} 
                  className="flex-1 p-4 neu-button rounded-2xl text-gray-500 font-black text-lg active:scale-95 transition-all"
                >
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

export default SalesReps;
