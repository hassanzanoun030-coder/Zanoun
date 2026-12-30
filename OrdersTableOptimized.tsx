import React, { useState, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Edit, Trash, CheckCircle, Eye, Mail, Loader2, AlertCircle, ChevronLeft, ChevronRight, Search, ArrowUp, ArrowDown } from 'lucide-react';
import debounce from 'lodash/debounce';
import { useTranslation } from 'react-i18next';
import { useOrdersQuery } from './hooks/useOrdersQuery';

/**
 * OrderRow Component
 * تم تحسينه باستخدام React.memo لمنع إعادة الرسم غير الضرورية
 */
const OrderRow = React.memo(({ order, onEdit, onDelete, onView, t }: any) => {
  const [showActions, setShowActions] = useState(false);

  // إصلاح الخلل: منطق تبديل الحالة مع منع انتشار الحدث (Propagation)
  const toggleActions = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setShowActions(prev => !prev);
  }, []);

  return (
    <tr className="border-b hover:bg-slate-50 transition-colors group">
      <td className="p-4 text-sm font-medium">#{order.orderNumber}</td>
      <td className="p-4 text-sm font-bold text-slate-700">{order.client}</td>
      <td className="p-4 text-sm">{order.product}</td>
      <td className="p-4 text-sm">{order.quantity}</td>
      <td className="p-4 text-sm">
        <span className={`px-3 py-1 rounded-full text-xs font-black ${
          order.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'
        }`}>
          {t(`status_${order.status}`)}
        </span>
      </td>
      <td className="p-4 text-sm relative">
        {/* زر السهم / القائمة */}
        <button 
          onClick={toggleActions}
          className={`p-2 rounded-xl transition-all outline-none border ${
            showActions ? 'bg-blue-600 text-white shadow-lg border-blue-600' : 'hover:bg-slate-100 text-slate-500 border-slate-200'
          }`}
          title={t('actions')}
        >
          <ChevronDown size={18} className={`transition-transform duration-200 ${showActions ? 'rotate-180' : ''}`} />
        </button>

        {/* ظهور فوري للقائمة مع z-index مرتفع لضمان عدم الاختفاء تحت الصفوف الأخرى */}
        {showActions && (
          <>
            {/* طبقة شفافة لإغلاق القائمة عند النقر في أي مكان خارجها */}
            <div className="fixed inset-0 z-30" onClick={() => setShowActions(false)} />
            
            <div 
              className="absolute left-0 mt-2 w-56 bg-white border border-slate-200 rounded-2xl shadow-2xl z-40 overflow-hidden"
              style={{ filter: 'drop-shadow(0 20px 13px rgb(0 0 0 / 0.03)) drop-shadow(0 8px 5px rgb(0 0 0 / 0.08))' }}
            >
              <div className="p-2 space-y-1">
                <ActionButton icon={<Eye size={16}/>} label={t('viewDetails')} onClick={() => onView(order)} color="text-slate-700 hover:bg-slate-100" />
                <ActionButton icon={<Edit size={16}/>} label={t('editOrder')} onClick={() => onEdit(order)} color="text-blue-600 hover:bg-blue-50" />
                <ActionButton icon={<CheckCircle size={16}/>} label={t('complete')} onClick={() => {}} color="text-green-600 hover:bg-green-50" />
                <div className="h-px bg-slate-100 my-1" />
                <ActionButton icon={<Mail size={16}/>} label={t('sendEmail')} onClick={() => {}} color="text-slate-600 hover:bg-slate-50" />
                <div className="h-px bg-slate-100 my-1" />
                <ActionButton icon={<Trash size={16}/>} label={t('deleteOrder')} onClick={() => onDelete(order)} color="text-red-600 hover:bg-red-50" />
              </div>
            </div>
          </>
        )}
      </td>
    </tr>
  );
});

const ActionButton = ({ icon, label, onClick, color }: any) => (
  <button 
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-black rounded-xl transition-colors ${color}`}
  >
    {icon}
    <span>{label}</span>
  </button>
);

/**
 * جدول أوامر التشغيل المطور
 */
export const OrdersTableOptimized = ({ onEdit, onView }: any) => {
  const { t } = useTranslation('orders');
  // State for pagination
  const [page, setPage] = useState(1);
  const pageSize = 10;
  // State for search and sort
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('creationDate');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const { ordersQuery, deleteMutation } = useOrdersQuery({ page, limit: pageSize, searchTerm, sortBy, sortOrder });

  // Debounced search term handler
  const handleSearchChange = useMemo(
    () =>
      debounce((value: string) => {
        setSearchTerm(value);
        setPage(1); // Reset to first page on new search
      }, 300),
    []
  );

  const handleSortChange = useCallback((column: string) => {
    setSortBy(column);
    setSortOrder(prevOrder => (prevOrder === 'asc' ? 'desc' : 'asc'));
    setPage(1); // Reset to first page on new sort
  }, []);

  // التعامل مع حالة التحميل
  if (ordersQuery.isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-20 bg-white rounded-[2rem] border border-slate-200 shadow-xl">
        <Loader2 className="w-10 h-10 text-blue-500 animate-spin mb-4" />
        <p className="text-slate-500 font-black">{t('loadingOrders') || 'جاري تحميل الأوامر...'}</p>
      </div>
    );
  }

  // التعامل مع حالة الخطأ
  if (ordersQuery.isError) {
    return (
      <div className="p-8 bg-red-50 rounded-[2rem] border border-red-200 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
        <p className="text-red-700 font-black">{t('errorLoadingOrders') || 'حدث خطأ أثناء جلب البيانات'}</p>
        <button 
          onClick={() => ordersQuery.refetch()} 
          className="px-6 py-2 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all"
        >
          {t('retry') || 'إعادة المحاولة'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4" dir="rtl"> {/* Added dir="rtl" for proper layout in Arabic context */}
      {/* Search and Sort Controls */}
      <div className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
        <div className="relative flex-grow">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} /> {/* Adjusted icon position for RTL */}
          <input
            type="text"
            placeholder={t('searchOrdersPlaceholder') || 'بحث برقم الأمر، العميل، أو المنتج...'}
            className="w-full pr-10 pl-4 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
            onChange={(e) => handleSearchChange(e.target.value)}
            defaultValue={searchTerm} // Use defaultValue for debounced input
          />
        </div>

        {/* Sort Dropdown/Buttons */}
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-slate-500">{t('sortBy') || 'فرز حسب:'}</span>
          <select
            value={sortBy}
            onChange={(e) => handleSortChange(e.target.value)}
            className="p-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
          >
            <option value="creationDate">{t('creationDate') || 'تاريخ الإنشاء'}</option>
            <option value="orderNumber">{t('orderNumber') || 'رقم الأمر'}</option>
            <option value="client">{t('client') || 'العميل'}</option>
            <option value="status">{t('status') || 'الحالة'}</option>
            {/* Add more sortable columns as needed */}
          </select>
          <button
            onClick={() => setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
            className="p-2 rounded-xl border border-slate-300 hover:bg-slate-50 transition-all"
            title={sortOrder === 'asc' ? (t('sortAscending') || 'فرز تصاعدي') : (t('sortDescending') || 'فرز تنازلي')}
          >
            {sortOrder === 'asc' ? <ArrowUp size={18} /> : <ArrowDown size={18} />}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-[2rem] border border-slate-200 shadow-xl overflow-visible">
      <div className="overflow-x-auto overflow-y-visible">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="bg-slate-50/50 border-b border-slate-100">
              {['orderNumber', 'client', 'product', 'quantity', 'status', 'actions'].map((header, idx) => (
                <th key={`header-${idx}`} className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest">
                  {t(header)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="overflow-visible">
            {ordersQuery.data?.orders?.length > 0 ? (
              ordersQuery.data.orders.map((order: any) => (
              <OrderRow 
                key={`opt-order-${order.id}`} 
                order={order} 
                onEdit={onEdit} 
                onDelete={(o: any) => deleteMutation.mutate(o.id)} 
                onView={onView} 
                t={t} 
              />
              ))
            ) : (
              <tr>
                <td colSpan={6} className="p-10 text-center text-slate-400 font-bold">
                  {ordersQuery.isFetching ? t('loading') : t('noOrdersFound')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      </div>

      {/* أدوات التحكم في الصفحات */}
      <div className="flex items-center justify-between px-6 py-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
        <div className="text-sm font-bold text-slate-500">
          {t('page')} {page} {t('of')} {ordersQuery.data?.totalPages || 1}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setPage(prev => Math.max(prev - 1, 1))}
            disabled={page === 1}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            <ChevronRight size={20} />
          </button>
          <button
            onClick={() => setPage(prev => prev + 1)}
            disabled={page >= (ordersQuery.data?.totalPages || 1)}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            <ChevronLeft size={20} />
          </button>
        </div>
      </div>
    </div>
  );
};