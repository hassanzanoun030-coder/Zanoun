import React, { useState, useCallback, useMemo, useEffect } from 'react';
// import { motion } from 'framer-motion';
import { ChevronDown, Edit, Trash, CheckCircle, Eye, Mail, Loader2, AlertCircle, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOrdersQuery } from '../hooks/useOrdersQuery';

/**
 * OrderRow Component
 * تم تحسينه باستخدام React.memo لمنع إعادة الرسم غير الضرورية
 */
// تحديد حالة أمر التشغيل بناءً على حالة الأقسام
function getOrderStatus(order: any) {
  // إذا لم يبدأ أي قسم
  if (!order.sections || order.sections.length === 0) return order.status;
  const hasWaiting = order.sections.some((s: any) => s.status === 'waiting' || s.status === 'pending');
  const allWaiting = order.sections.every((s: any) => s.status === 'waiting' || s.status === 'pending');
  const allCompleted = order.sections.every((s: any) => s.status === 'completed');
  if (allWaiting) return 'waiting';
  if (hasWaiting) return 'waiting';
  if (allCompleted) return 'completed';
  // الافتراضي: الحالة الأصلية
  return order.status;
}

const OrderRow = React.memo(({ order, onEdit, onDelete, onView, t, selected, onToggle, completed, onToggleCompleted, rowNumber }: any) => {
  const [showActions, setShowActions] = useState(false);

  // إصلاح الخلل: منطق تبديل الحالة مع منع انتشار الحدث (Propagation)
  const toggleActions = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setShowActions(prev => !prev);
  }, []);

  return (
    <tr className={`border-b hover:bg-slate-50 group ${selected ? 'relative' : ''}`}> 
      <td className="p-4" style={{ position: 'relative' }}>
        {selected && (
          <span style={{
            position: 'absolute',
            left: '-18px',
            top: '50%',
            transform: 'translateY(-50%)',
            display: 'flex',
            alignItems: 'center',
            color: '#22c55e', // tailwind green-500
            fontSize: 22,
            fontWeight: 'bold',
            zIndex: 2
          }}>
            {/* سهم أخضر */}
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M15 10L5 10" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M8 7L5 10L8 13" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </span>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); onToggle(order.id); }}
          aria-pressed={selected}
          className={`w-5 h-5 flex items-center justify-center rounded-sm border transition-colors flex-shrink-0 ${selected ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-transparent'}`}
          title={selected ? t('selected') || 'مُحدَّد' : t('select') || 'تحديد'}
        >
          {selected ? <Check size={14} /> : null}
        </button>
      </td>
      <td className="p-4 text-sm font-medium">#{order.orderNumber}</td>
      <td className="p-4 text-sm font-bold text-slate-700">{order.client}</td>
      <td className="p-4 text-sm">{order.product}</td>
      <td className="p-4 text-sm font-bold text-blue-600">{order.orderType === 'sample' ? (t('sample') || 'عينة') : (t('order') || 'طلبية')}</td>
      <td className="p-4 text-center">
        <button
          onClick={(e) => { e.stopPropagation(); onToggleCompleted(order.id); }}
          aria-pressed={completed}
          className={`w-6 h-6 flex items-center justify-center rounded-sm border transition-colors flex-shrink-0 ${completed ? 'bg-green-500 border-green-500 text-white' : 'bg-white border-slate-200 text-transparent'}`}
          title={completed ? t('completed') || 'مكتمل' : t('markComplete') || 'تحديد كمكتمل'}
        >
          {completed ? <Check size={14} /> : null}
        </button>
      </td>
      <td className="p-4 text-sm">{order.quantity}</td>
      <td className="p-4 text-sm text-center font-bold">{rowNumber ?? ''}</td>
      <td className="p-4 text-sm">
        {(() => {
          const status = getOrderStatus(order);
          return (
            <span className={`px-3 py-1 rounded-full text-xs font-black ${
              status === 'completed' ? 'bg-green-100 text-green-700' : status === 'waiting' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-700'
            }`}>
              {t(`status_${status}`)}
            </span>
          );
        })()}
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

        {showActions && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setShowActions(false)} />
            
            <div 
              className="absolute left-1/2 -translate-x-1/2 mt-2 w-56 bg-white border border-slate-200 rounded-2xl shadow-2xl z-40 overflow-hidden"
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
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const { ordersQuery, deleteMutation } = useOrdersQuery(page, pageSize);
  const [selectedIds, setSelectedIds] = useState<Array<number>>([]);
  const [completedIds, setCompletedIds] = useState<Array<number>>([]);

  useEffect(() => {
    const ids = ordersQuery.data?.orders?.filter((o: any) => o.status === 'completed').map((o: any) => o.id) || [];
    setCompletedIds(ids);
  }, [ordersQuery.data?.orders]);

  const totalOrders = ordersQuery.data?.totalCount ?? ordersQuery.data?.totalItems ?? ordersQuery.data?.total ?? ordersQuery.data?.orders?.length ?? 0;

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
    <div className="space-y-4">
      <div className="bg-white rounded-[2rem] border border-slate-200 shadow-xl overflow-hidden">
      <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-20rem)]">
        <table className="table-sticky w-full text-right border-collapse">
          <thead>
            <tr className="bg-slate-50/50 border-b border-slate-100">
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">
                <button
                  onClick={() => {
                    const ids = ordersQuery.data?.orders?.map((o: any) => o.id) || [];
                    const allSelected = ids.length > 0 && ids.every((id: any) => selectedIds.includes(id));
                    setSelectedIds(allSelected ? [] : ids);
                  }}
                  aria-pressed={false}
                  className={`w-5 h-5 flex items-center justify-center rounded-sm border transition-colors flex-shrink-0 ${ordersQuery.data?.orders && ordersQuery.data.orders.length > 0 && ordersQuery.data.orders.every((o: any) => selectedIds.includes(o.id)) ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-transparent'}`}
                  title={t('selectAll') || 'تحديد الكل'}
                >
                  {ordersQuery.data?.orders && ordersQuery.data.orders.length > 0 && ordersQuery.data.orders.every((o: any) => selectedIds.includes(o.id)) ? <Check size={14} /> : null}
                </button>
              </th>
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">{t('orderNumber')}</th>
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">{t('client')}</th>
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">{t('product')}</th>
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">{t('type') || 'النوع'}</th>
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">{t('completed') || 'مكتمل'}</th>
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">{t('quantity')}</th>
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">
                <div className="flex flex-col items-start gap-1">
                  <span>{t('rowNumber') || 'الرقم'}</span>
                  <span className="text-xs font-bold text-slate-600">{totalOrders}</span>
                </div>
              </th>
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">{t('status')}</th>
              <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-widest align-bottom">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="overflow-visible">
            {ordersQuery.data?.orders?.map((order: any, idx: number) => (
              <OrderRow 
                key={`ordersopt-order-${order.id}`} 
                order={order} 
                onEdit={onEdit} 
                onDelete={(o: any) => deleteMutation.mutate(o.id)} 
                onView={onView} 
                t={t}
                selected={selectedIds.includes(order.id)}
                onToggle={(id: number) => setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])}
                completed={completedIds.includes(order.id)}
                onToggleCompleted={(id: number) => setCompletedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])}
                rowNumber={(page - 1) * pageSize + idx + 1}
              />
            ))}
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