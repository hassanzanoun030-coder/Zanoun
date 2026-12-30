import React, { useState, useMemo, useEffect } from 'react';
import { useApp, useAppData, useAppFilters} from '../../AppContext';
import { Search, ArrowLeft, Calendar, Clock, CheckCircle2, AlertCircle, Package, User, CalendarRange, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { OperationOrder } from '../../types';

const RepresentativeOrdersReport: React.FC = () => {
  const { repToViewOrders, setRepToViewOrders, settings, setPageTitleContent, setSubHeaderContent, isAr, setRepFilter, setDateRange, setShowDateFilter, setSortBy, setSortOrder, t } = useApp();
  const { operationOrders } = useAppData();
  const { searchTerm, statusFilter, clientFilter, repFilter, dateRange, showDateFilter, sortBy, sortOrder } = useAppFilters();

  const isWithinRange = (dateStr: string) => {
    if (!dateRange.from && !dateRange.to) return true;
    if (!dateStr) return true;
    const date = dateStr.split('T')[0];
    const from = dateRange.from;
    const to = dateRange.to;
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  };

  // Sync repToViewOrders with global repFilter
  useEffect(() => {
    if (repToViewOrders && repFilter !== repToViewOrders.name) {
      setRepFilter(repToViewOrders.name);
    }
  }, [repToViewOrders, repFilter, setRepFilter]);

  // Filter orders for the specific representative
  const repOrders = useMemo(() => {
    const targetRep = repFilter || repToViewOrders?.name;
    if (!targetRep) return [];
    return operationOrders.filter(order => order.representative === targetRep);
  }, [operationOrders, repToViewOrders, repFilter]);

  const subHeaderContent = useMemo(() => (
    <div className="flex flex-nowrap items-center justify-between gap-4 flex-1 overflow-hidden">
      <div className="flex items-center gap-2">
        <button 
          onClick={() => setRepToViewOrders(null)}
          className="neu-button p-2 rounded-xl text-gray-400 hover:text-blue-500 transition-all flex items-center gap-2"
          title={isAr ? 'رجوع' : 'Back'}
        >
          <ArrowLeft size={14} className={isAr ? 'rotate-180' : ''} />
          <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline">
            {isAr ? 'رجوع' : 'Back'}
          </span>
        </button>
      </div>

      <div className="flex items-center gap-2 relative">
        <button 
          onClick={() => setShowDateFilter(!showDateFilter)}
          className={`neu-button p-2 rounded-xl flex items-center gap-2 transition-all ${showDateFilter || dateRange.from || dateRange.to ? 'text-blue-600 bg-blue-50/50' : 'text-gray-400 hover:text-blue-500'}`}
          title={t('dashboard.dashboard_filter_by_date')}
        >
          <CalendarRange size={14} />
          <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline">
            {t('dashboard.dashboard_filter_by_date')}
          </span>
          <ChevronDown size={10} className={`transition-transform duration-200 ${showDateFilter ? 'rotate-180' : ''}`} />
        </button>

        <AnimatePresence>
          {showDateFilter && (
            <motion.div 
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className={`absolute top-full mt-2 ${isAr ? 'left-0' : 'right-0'} z-[9999] bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/40 p-4 w-64 flex flex-col gap-4`}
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
                    setShowDateFilter(false);
                  }}
                  className="flex-1 py-1.5 rounded-lg text-[10px] font-black text-red-500 hover:bg-red-50 transition-all"
                >
                  {t('dashboard.dashboard_reset')}
                </button>
                <button 
                  onClick={() => setShowDateFilter(false)}
                  className="flex-1 py-1.5 rounded-lg bg-blue-50 text-blue-600 text-[10px] font-black active:scale-95 transition-all"
                >
                  {t('dashboard.dashboard_apply')}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  ), [t, isAr, showDateFilter, dateRange, setDateRange, setShowDateFilter, setRepToViewOrders]);

  useEffect(() => {
    setSubHeaderContent(subHeaderContent);
    return () => setSubHeaderContent(null);
  }, [subHeaderContent, setSubHeaderContent]);

  // Apply search, status filters and sorting
  const filteredOrders = useMemo(() => {
    let result = repOrders.filter(order => isWithinRange(order.registrationDate));

    // Apply Status Filter
    if (statusFilter !== 'all') {
      if (statusFilter === 'running') {
        result = result.filter(order => 
          order.items.some(item => 
            Object.values(item.statusPerSection || {}).includes('running')
          )
        );
      } else if (statusFilter === 'active') {
        result = result.filter(o => o.status === 'in_progress' || o.status === 'delayed');
      } else {
        result = result.filter(o => o.status === statusFilter);
      }
    }

    // Apply Search Filter
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      result = result.filter(o => 
        (o.orderNumber || '').toLowerCase().includes(lowerSearch) ||
        (o.quotationId || '').toLowerCase().includes(lowerSearch) ||
        (o.clientName || '').toLowerCase().includes(lowerSearch) ||
        (o.id || '').toLowerCase().includes(lowerSearch)
      );
    }

    // Apply Client Filter
    if (clientFilter) {
      result = result.filter(o => o.clientName === clientFilter);
    }

    // Apply Sorting
    result.sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'registration') {
        comparison = new Date(a.registrationDate).getTime() - new Date(b.registrationDate).getTime();
      } else if (sortBy === 'deadline') {
        comparison = new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      } else if (sortBy === 'total') {
        comparison = ((a as any).totalPrice || 0) - ((b as any).totalPrice || 0);
      } else if (sortBy === 'client') {
        comparison = (a.clientName || '').localeCompare(b.clientName || '');
      } else if (sortBy === 'status') {
        comparison = (a.status || '').localeCompare(b.status || '');
      } else if (sortBy === 'progress') {
        comparison = (a.progress || 0) - (b.progress || 0);
      }

      if (sortOrder === 'desc') return -comparison;
      if (sortOrder === 'asc') return comparison;
      return 0;
    });

    return result;
  }, [repOrders, searchTerm, statusFilter, clientFilter, sortBy, sortOrder, dateRange]);

  useEffect(() => {
    if (!repToViewOrders) return;

    const currentRepName = repFilter || repToViewOrders.name;

    setPageTitleContent(
      <div className="flex items-center gap-3">
        <button 
          onClick={() => setRepToViewOrders(null)}
          className="p-2 neu-button rounded-xl text-gray-500 hover:text-blue-600 transition-all"
        >
          <ArrowLeft size={16} className={isAr ? "rotate-180" : ""} />
        </button>
        <div className="w-1 h-4 bg-emerald-500 rounded-full" />
        <h1 className="text-sm font-black text-gray-700 leading-none uppercase tracking-tight">
          {isAr ? `تقرير طلبيات المندوب: ${currentRepName}` : `Representative Orders Report: ${currentRepName}`}
        </h1>
      </div>
    );

    setSubHeaderContent(
      <div className="flex flex-wrap items-center justify-end gap-4 flex-1">
      </div>
    );

    return () => {
      setPageTitleContent(null);
      setSubHeaderContent(null);
    };
  }, [repToViewOrders, isAr, searchTerm, statusFilter, clientFilter, repFilter, sortBy, sortOrder, dateRange, setPageTitleContent, setSubHeaderContent, setRepToViewOrders]);

  if (!repToViewOrders) return null;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return <span className="px-3 py-1 bg-green-100 text-green-600 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><CheckCircle2 size={10} /> {isAr ? 'مكتمل' : 'Completed'}</span>;
      case 'delivered':
        return <span className="px-3 py-1 bg-blue-100 text-blue-600 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><Package size={10} /> {isAr ? 'تم التسليم' : 'Delivered'}</span>;
      case 'in_progress':
        return <span className="px-3 py-1 bg-amber-100 text-amber-600 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><Clock size={10} /> {isAr ? 'قيد التنفيذ' : 'In Progress'}</span>;
      case 'pending':
        return <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><AlertCircle size={10} /> {isAr ? 'قيد الانتظار' : 'Pending'}</span>;
      default:
        return <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-[10px] font-black uppercase tracking-widest">{status}</span>;
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex-1 flex flex-col space-y-6"
    >
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'إجمالي الطلبيات' : 'Total Orders'}</span>
          <span className="text-3xl font-black text-gray-700">{repOrders.length}</span>
        </div>
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'قيد التنفيذ' : 'In Progress'}</span>
          <span className="text-3xl font-black text-amber-500">{repOrders.filter(o => o.status === 'in_progress').length}</span>
        </div>
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'مكتملة' : 'Completed'}</span>
          <span className="text-3xl font-black text-green-500">{repOrders.filter(o => o.status === 'completed').length}</span>
        </div>
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'تم تسليمها' : 'Delivered'}</span>
          <span className="text-3xl font-black text-blue-500">{repOrders.filter(o => o.status === 'delivered').length}</span>
        </div>
      </div>

      <div className="neu-flat rounded-[40px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse border border-gray-200 [&_th]:border-x-2 [&_th]:border-slate-300 [&_td]:border-x-2 [&_td]:border-slate-300">
            <thead className="bg-emerald-600/10 sticky top-0 z-10">
              <tr>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-emerald-900 uppercase tracking-widest bg-emerald-600/10">{isAr ? 'رقم الطلب / العميل' : 'Order / Client'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-emerald-900 uppercase tracking-widest bg-emerald-600/10">{isAr ? 'تاريخ التسجيل' : 'Reg. Date'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-emerald-900 uppercase tracking-widest bg-emerald-600/10">{isAr ? 'تاريخ الاستحقاق' : 'Deadline'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-emerald-900 uppercase tracking-widest bg-emerald-600/10">{isAr ? 'تاريخ التسليم' : 'Delivery Date'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-emerald-900 uppercase tracking-widest bg-emerald-600/10">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-emerald-900 uppercase tracking-widest bg-emerald-600/10">{isAr ? 'التقدم' : 'Progress'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredOrders.map(order => (
                <tr key={`rep-order-${order.id}`} className="hover:bg-emerald-50 transition-colors group">
                  <td className="border border-gray-200 p-4">
                    <div className="flex flex-col">
                      <span className="font-black text-gray-700">{order.orderNumber || `#${order.id.slice(0, 8)}`}</span>
                      <span className="text-[10px] font-bold text-gray-400">{order.clientName}</span>
                    </div>
                  </td>
                  <td className="border border-gray-200 p-4">
                    <div className="flex items-center gap-2 text-gray-500 font-bold text-sm">
                      <Calendar size={14} className="text-gray-300" />
                      {order.registrationDate}
                    </div>
                  </td>
                  <td className="border border-gray-200 p-4">
                    <div className="flex items-center gap-2 text-gray-500 font-bold text-sm">
                      <Clock size={14} className="text-gray-300" />
                      {order.deadline}
                    </div>
                  </td>
                  <td className="border border-gray-200 p-4">
                    <div className="flex items-center gap-2 text-gray-500 font-bold text-sm">
                      {order.deliveryDate ? (
                        <>
                          <CheckCircle2 size={14} className="text-green-400" />
                          {order.deliveryDate}
                        </>
                      ) : (
                        <span className="text-gray-300 italic">--</span>
                      )}
                    </div>
                  </td>
                  <td className="border border-gray-200 p-4">
                    {getStatusBadge(order.status)}
                  </td>
                  <td className="border border-gray-200 p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 neu-inset rounded-full overflow-hidden">
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: `${order.progress}%` }}
                          className={`h-full rounded-full ${order.progress === 100 ? 'bg-green-500' : 'bg-blue-500'}`}
                        />
                      </div>
                      <span className="text-[10px] font-black text-gray-700">{order.progress}%</span>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-20 text-center">
                    <div className="flex flex-col items-center space-y-4">
                      <div className="w-20 h-20 neu-inset rounded-full flex items-center justify-center text-gray-200">
                        <Search size={40} />
                      </div>
                      <p className="text-gray-400 font-bold italic">
                        {isAr ? 'لا توجد طلبيات مطابقة للبحث' : 'No orders matching your search'}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
};

export default RepresentativeOrdersReport;
