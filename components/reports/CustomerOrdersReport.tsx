import ExpandableSearch from '../common/ExpandableSearch';
import React, { useState, useMemo, useEffect } from 'react';
import { useApp, useAppData } from '../../AppContext';
import { Search, ArrowLeft, Calendar, Clock, CheckCircle2, AlertCircle, Package, ListFilter } from 'lucide-react';
import { motion } from 'framer-motion';
import { OperationOrder } from '../../types';
import DisplayFilterSelect from '../common/DisplayFilterSelect';

const CustomerOrdersReport: React.FC = () => {
  const { customerToViewOrders, setCustomerToViewOrders, settings, setPageTitleContent, setSubHeaderContent, isAr } = useApp();
  const { operationOrders } = useAppData();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date' | 'deadline' | 'progress'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Filter orders for the specific customer
  const customerOrders = useMemo(() => {
    if (!customerToViewOrders) return [];
    return operationOrders.filter(order => order.clientName === customerToViewOrders.name);
  }, [operationOrders, customerToViewOrders]);

  const statusFilterOptions = useMemo(() => {
    const statuses = ['pending', 'in_progress', 'completed', 'delivered'] as const;
    const labels = {
      pending: isAr ? 'قيد الانتظار' : 'Pending',
      in_progress: isAr ? 'قيد التنفيذ' : 'In Progress',
      completed: isAr ? 'مكتمل' : 'Completed',
      delivered: isAr ? 'تم التسليم' : 'Delivered'
    };
    const icons = {
      pending: <Clock size={14} />,
      in_progress: <AlertCircle size={14} />,
      completed: <CheckCircle2 size={14} />,
      delivered: <Package size={14} />
    };

    return [
      { value: 'all', label: isAr ? 'جميع الحالات' : 'All Statuses', icon: <ListFilter size={14} />, count: customerOrders.length },
      ...statuses.map(status => ({
        value: status,
        label: labels[status],
        icon: icons[status],
        count: customerOrders.filter(order => order.status === status).length
      }))
    ];
  }, [customerOrders, isAr]);

  // Apply search, status filters and sorting
  const filteredOrders = useMemo(() => {
    let result = customerOrders.filter(order => {
      const matchesSearch = (order.orderNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (order.quotationId || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
      return matchesSearch && matchesStatus;
    });

    result.sort((a, b) => {
      let valA: any = a[sortBy === 'date' ? 'registrationDate' : sortBy];
      let valB: any = b[sortBy === 'date' ? 'registrationDate' : sortBy];

      if (sortBy === 'progress') {
        valA = a.progress || 0;
        valB = b.progress || 0;
      }

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [customerOrders, searchTerm, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    if (!customerToViewOrders) return;

    setPageTitleContent(
      <div className="flex items-center gap-3">
        <button 
          onClick={() => setCustomerToViewOrders(null)}
          className="p-2 neu-button rounded-xl text-gray-500 hover:text-blue-600 transition-all"
        >
          <ArrowLeft size={16} className={isAr ? "rotate-180" : ""} />
        </button>
        <div className="w-1 h-4 bg-blue-500 rounded-full" />
        <h1 className="text-sm font-black text-gray-700 leading-none uppercase tracking-tight">
          {isAr ? `تقرير طلبيات العميل: ${customerToViewOrders.name}` : `Customer Orders Report: ${customerToViewOrders.name}`}
        </h1>
      </div>
    );

    setSubHeaderContent(
      <div className="flex flex-wrap items-center justify-end gap-4 flex-1">
        <div className="flex items-center gap-4">
          <ExpandableSearch value={searchTerm} onChange={setSearchTerm} placeholder={isAr ? 'بحث في الطلبيات...' : 'Search orders...'} />
          <DisplayFilterSelect
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusFilterOptions}
            ariaLabel={isAr ? 'فلتر حالة الطلبيات' : 'Order status filter'}
            isAr={isAr}
          />
          <div className="flex items-center gap-2 neu-inset p-1 rounded-xl">
            <select 
              className="px-2 py-1.5 rounded-lg text-[10px] font-black outline-none border-none text-gray-500 bg-transparent"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
            >
              <option value="date">{isAr ? 'التاريخ' : 'Date'}</option>
              <option value="deadline">{isAr ? 'الاستحقاق' : 'Deadline'}</option>
              <option value="progress">{isAr ? 'التقدم' : 'Progress'}</option>
            </select>
            <button 
              onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
              className="p-1.5 neu-button rounded-lg text-blue-500"
            >
              {sortOrder === 'asc' ? '↑' : '↓'}
            </button>
          </div>
        </div>
      </div>
    );

    return () => {
      setPageTitleContent(null);
      setSubHeaderContent(null);
    };
  }, [customerToViewOrders, isAr, searchTerm, statusFilter, sortBy, sortOrder, statusFilterOptions, setPageTitleContent, setSubHeaderContent, setCustomerToViewOrders]);

  if (!customerToViewOrders) return null;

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
          <span className="text-3xl font-black text-gray-700">{customerOrders.length}</span>
        </div>
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'قيد التنفيذ' : 'In Progress'}</span>
          <span className="text-3xl font-black text-amber-500">{customerOrders.filter(o => o.status === 'in_progress').length}</span>
        </div>
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'مكتملة' : 'Completed'}</span>
          <span className="text-3xl font-black text-green-500">{customerOrders.filter(o => o.status === 'completed').length}</span>
        </div>
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'تم تسليمها' : 'Delivered'}</span>
          <span className="text-3xl font-black text-blue-500">{customerOrders.filter(o => o.status === 'delivered').length}</span>
        </div>
      </div>

      <div className="neu-flat rounded-[40px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse border border-gray-200 [&_th]:border-x-2 [&_th]:border-slate-300 [&_td]:border-x-2 [&_td]:border-slate-300">
            <thead className="bg-blue-600/10 sticky top-0 z-10">
              <tr>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-blue-900 uppercase tracking-widest bg-blue-600/10">{isAr ? 'رقم الطلب / عرض السعر' : 'Order / Quotation'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-blue-900 uppercase tracking-widest bg-blue-600/10">{isAr ? 'المندوب' : 'Representative'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-blue-900 uppercase tracking-widest bg-blue-600/10">{isAr ? 'تاريخ التسجيل' : 'Reg. Date'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-blue-900 uppercase tracking-widest bg-blue-600/10">{isAr ? 'تاريخ الاستحقاق' : 'Deadline'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-blue-900 uppercase tracking-widest bg-blue-600/10">{isAr ? 'تاريخ التسليم' : 'Delivery Date'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-blue-900 uppercase tracking-widest bg-blue-600/10">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-blue-900 uppercase tracking-widest bg-blue-600/10">{isAr ? 'التقدم' : 'Progress'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredOrders.map(order => (
                <tr key={`cust-order-${order.id}`} className="hover:bg-blue-50 transition-colors group">
                  <td className="border border-gray-200 p-4">
                    <div className="flex flex-col">
                      <span className="font-black text-gray-700">{order.orderNumber || `#${order.id.slice(0, 8)}`}</span>
                      <span className="text-[10px] font-bold text-gray-400">{order.quotationId}</span>
                    </div>
                  </td>
                  <td className="border border-gray-200 p-4 text-gray-600 text-[10px]">
                    {order.representative || "-"}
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

export default CustomerOrdersReport;
