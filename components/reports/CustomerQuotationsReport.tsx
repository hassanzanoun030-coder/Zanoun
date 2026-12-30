import ExpandableSearch from '../common/ExpandableSearch';
import React, { useState, useMemo, useEffect } from 'react';
import { useApp, useAppData } from '../../AppContext';
import { Search, ArrowLeft, Calendar, Clock, CheckCircle2, AlertCircle, FileText, DollarSign, XCircle, Send, ListFilter } from 'lucide-react';
import { motion } from 'framer-motion';
import { Quotation } from '../../types';
import DisplayFilterSelect from '../common/DisplayFilterSelect';

const CustomerQuotationsReport: React.FC = () => {
  const { customerToViewQuotations, setCustomerToViewQuotations, settings, setPageTitleContent, setSubHeaderContent, isAr } = useApp();
  const { quotations } = useAppData();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date' | 'total' | 'validUntil'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Filter quotations for the specific customer
  const customerQuotations = useMemo(() => {
    if (!customerToViewQuotations) return [];
    return quotations.filter(q => q.clientName === customerToViewQuotations.name);
  }, [quotations, customerToViewQuotations]);

  const statusFilterOptions = useMemo(() => {
    const statuses = ['pending', 'sent', 'accepted', 'rejected', 'expired'] as const;
    const labels = {
      pending: isAr ? 'قيد الانتظار' : 'Pending',
      sent: isAr ? 'تم الإرسال' : 'Sent',
      accepted: isAr ? 'مقبول' : 'Accepted',
      rejected: isAr ? 'مرفوض' : 'Rejected',
      expired: isAr ? 'منتهي' : 'Expired'
    };
    const icons = {
      pending: <Clock size={14} />,
      sent: <Send size={14} />,
      accepted: <CheckCircle2 size={14} />,
      rejected: <XCircle size={14} />,
      expired: <AlertCircle size={14} />
    };

    return [
      { value: 'all', label: isAr ? 'جميع الحالات' : 'All Statuses', icon: <ListFilter size={14} />, count: customerQuotations.length },
      ...statuses.map(status => ({
        value: status,
        label: labels[status],
        icon: icons[status],
        count: customerQuotations.filter(quotation => quotation.status === status).length
      }))
    ];
  }, [customerQuotations, isAr]);

  // Apply search, status filters and sorting
  const filteredQuotations = useMemo(() => {
    let result = customerQuotations.filter(q => {
      const matchesSearch = (q.quotationNumber || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === 'all' || q.status === statusFilter;
      return matchesSearch && matchesStatus;
    });

    result.sort((a, b) => {
      let valA: any = a[sortBy];
      let valB: any = b[sortBy];

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [customerQuotations, searchTerm, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    if (!customerToViewQuotations) return;

    setPageTitleContent(
      <div className="flex items-center gap-3">
        <button 
          onClick={() => setCustomerToViewQuotations(null)}
          className="p-2 neu-button rounded-xl text-gray-500 hover:text-blue-600 transition-all"
        >
          <ArrowLeft size={16} className={isAr ? "rotate-180" : ""} />
        </button>
        <div className="w-1 h-4 bg-orange-500 rounded-full" />
        <h1 className="text-sm font-black text-gray-700 leading-none uppercase tracking-tight">
          {isAr ? `تقرير عروض أسعار العميل: ${customerToViewQuotations.name}` : `Customer Quotations Report: ${customerToViewQuotations.name}`}
        </h1>
      </div>
    );

    setSubHeaderContent(
      <div className="flex flex-wrap items-center justify-end gap-4 flex-1">
        <div className="flex items-center gap-4">
          <ExpandableSearch value={searchTerm} onChange={setSearchTerm} placeholder={isAr ? 'بحث في العروض...' : 'Search quotations...'} />
          <DisplayFilterSelect
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusFilterOptions}
            ariaLabel={isAr ? 'فلتر حالة عروض الأسعار' : 'Quotation status filter'}
            isAr={isAr}
          />
          <div className="flex items-center gap-2 neu-inset p-1 rounded-xl">
            <select 
              className="px-2 py-1.5 rounded-lg text-[10px] font-black outline-none border-none text-gray-500 bg-transparent"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
            >
              <option value="date">{isAr ? 'التاريخ' : 'Date'}</option>
              <option value="total">{isAr ? 'الإجمالي' : 'Total'}</option>
              <option value="validUntil">{isAr ? 'الصلاحية' : 'Validity'}</option>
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
  }, [customerToViewQuotations, isAr, searchTerm, statusFilter, sortBy, sortOrder, statusFilterOptions, setPageTitleContent, setSubHeaderContent, setCustomerToViewQuotations]);

  if (!customerToViewQuotations) return null;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'accepted':
      case 'approved':
        return <span className="px-3 py-1 bg-green-100 text-green-600 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><CheckCircle2 size={10} /> {isAr ? 'مقبول' : 'Accepted'}</span>;
      case 'sent':
        return <span className="px-3 py-1 bg-blue-100 text-blue-600 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><Send size={10} /> {isAr ? 'تم الإرسال' : 'Sent'}</span>;
      case 'pending':
      case 'draft':
        return <span className="px-3 py-1 bg-amber-100 text-amber-600 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><Clock size={10} /> {isAr ? 'قيد الانتظار' : 'Pending'}</span>;
      case 'rejected':
        return <span className="px-3 py-1 bg-red-100 text-red-600 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><XCircle size={10} /> {isAr ? 'مرفوض' : 'Rejected'}</span>;
      case 'expired':
        return <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><AlertCircle size={10} /> {isAr ? 'منتهي' : 'Expired'}</span>;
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
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'إجمالي العروض' : 'Total Quotations'}</span>
          <span className="text-3xl font-black text-gray-700">{customerQuotations.length}</span>
        </div>
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'مقبولة' : 'Accepted'}</span>
          <span className="text-3xl font-black text-green-500">{customerQuotations.filter(q => q.status === 'accepted' || q.status === 'approved').length}</span>
        </div>
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'قيد الانتظار' : 'Pending'}</span>
          <span className="text-3xl font-black text-amber-500">{customerQuotations.filter(q => q.status === 'pending' || q.status === 'draft').length}</span>
        </div>
        <div className="neu-flat p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-2">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'إجمالي القيمة' : 'Total Value'}</span>
          <span className="text-xl font-black text-blue-500">
            {customerQuotations.reduce((sum, q) => sum + q.total, 0).toLocaleString()} {settings.currency}
          </span>
        </div>
      </div>

      <div className="neu-flat rounded-[40px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse border border-gray-200 [&_th]:border-x-2 [&_th]:border-slate-300 [&_td]:border-x-2 [&_td]:border-slate-300">
            <thead className="bg-orange-600/10 sticky top-0 z-10">
              <tr>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-orange-900 uppercase tracking-widest bg-orange-600/10">{isAr ? 'رقم عرض السعر' : 'Quotation #'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-orange-900 uppercase tracking-widest bg-orange-600/10">{isAr ? 'المندوب' : 'Representative'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-orange-900 uppercase tracking-widest bg-orange-600/10">{isAr ? 'التاريخ' : 'Date'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-orange-900 uppercase tracking-widest bg-orange-600/10">{isAr ? 'صالح حتى' : 'Valid Until'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-orange-900 uppercase tracking-widest bg-orange-600/10">{isAr ? 'الإجمالي' : 'Total'}</th>
                <th className="border border-gray-200 p-4 text-[10px] font-black text-orange-900 uppercase tracking-widest bg-orange-600/10">{isAr ? 'الحالة' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredQuotations.map(q => (
                <tr key={q.id} className="hover:bg-orange-50 transition-colors group">
                  <td className="border border-gray-200 p-4">
                    <div className="flex items-center gap-2">
                      <FileText size={14} className="text-orange-400" />
                      <span className="font-black text-gray-700">{q.quotationNumber}</span>
                    </div>
                  </td>
                  <td className="border border-gray-200 p-4 text-gray-600 text-[10px]">
                    {q.representative || "-"}
                  </td>
                  <td className="border border-gray-200 p-4">
                    <div className="flex items-center gap-2 text-gray-500 font-bold text-sm">
                      <Calendar size={14} className="text-gray-300" />
                      {q.date}
                    </div>
                  </td>
                  <td className="border border-gray-200 p-4">
                    <div className="flex items-center gap-2 text-gray-500 font-bold text-sm">
                      <Clock size={14} className="text-gray-300" />
                      {q.validUntil}
                    </div>
                  </td>
                  <td className="border border-gray-200 p-4">
                    <div className="flex items-center gap-2 text-blue-600 font-black text-sm">
                      <DollarSign size={14} className="text-blue-300" />
                      {q.total.toLocaleString()} {settings.currency}
                    </div>
                  </td>
                  <td className="border border-gray-200 p-4">
                    {getStatusBadge(q.status)}
                  </td>
                </tr>
              ))}
              {filteredQuotations.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-20 text-center">
                    <div className="flex flex-col items-center space-y-4">
                      <div className="w-20 h-20 neu-inset rounded-full flex items-center justify-center text-gray-200">
                        <Search size={40} />
                      </div>
                      <p className="text-gray-400 font-bold italic">
                        {isAr ? 'لا توجد عروض أسعار مطابقة للبحث' : 'No quotations matching your search'}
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

export default CustomerQuotationsReport;
