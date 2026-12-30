
import React from 'react';
import { 
  X, 
  Send, 
  Play, 
  CheckCircle2, 
  Clock,
  Factory,
  Package,
  Calendar,
  Info
} from 'lucide-react';
import { OperationOrder } from '../../types';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { arSA } from 'date-fns/locale';
import { FullPageModal } from '../common/FullPageModal';
import { getStatusColorClass } from '../../utils/statusColors';

interface QuotationStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAr: boolean;
  order: OperationOrder | null;
  title: string;
}

export const QuotationStatusModal: React.FC<QuotationStatusModalProps> = ({
  isOpen,
  onClose,
  isAr,
  order,
  title
}) => {
  if (!isOpen) return null;

  const formatDate = (dateStr?: string | number) => {
    if (!dateStr) return isAr ? 'غير محدد' : 'Not specified';
    try {
      const date = typeof dateStr === 'number' ? new Date(dateStr) : new Date(dateStr);
      return format(date, 'yyyy-MM-dd HH:mm', { locale: isAr ? arSA : undefined });
    } catch (e) {
      return dateStr.toString();
    }
  };

  return (
    <AnimatePresence>
      <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-w-md overflow-hidden">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-white rounded-3xl shadow-2xl w-full h-full overflow-hidden border border-gray-100"
        >
          {/* Header */}
          <div className="bg-blue-600 p-6 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/20 rounded-xl">
                <Info size={24} />
              </div>
              <div>
                <h3 className="text-lg font-black">{title}</h3>
                <p className="text-xs font-bold text-blue-100 uppercase tracking-wider">
                  {isAr ? 'تفاصيل حالة التشغيل' : 'Operation Status Details'}
                </p>
              </div>
            </div>
            <button 
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-xl transition-all"
            >
              <X size={20} />
            </button>
          </div>

          {/* Content */}
          <div className="p-6 space-y-6">
            {!order ? (
              <div className="text-center py-8 space-y-3">
                <div className="inline-flex p-4 bg-amber-50 text-amber-500 rounded-full">
                  <Clock size={32} />
                </div>
                <p className="text-sm font-bold text-gray-500">
                  {isAr ? 'لم يتم بدء التشغيل بعد' : 'Operation has not started yet'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Status Badge */}
                <div className="flex justify-center mb-6">
                  <div className={`px-4 py-2 rounded-2xl border text-xs font-black flex items-center gap-2 ${getStatusColorClass(order.status)}`}>
                    {order.status === 'completed' || order.status === 'delivered' ? <CheckCircle2 size={16} /> :
                     order.status === 'in_progress' ? <Play size={16} /> : <Clock size={16} />}
                    {isAr ? (
                      order.status === 'pending' ? 'قيد الانتظار' :
                      order.status === 'in_progress' ? 'قيد التنفيذ' :
                      order.status === 'completed' ? 'تم الانتهاء' :
                      order.status === 'delivered' ? 'تم التسليم' :
                      order.status === 'delayed' ? 'متأخر' : order.status
                    ) : order.status}
                  </div>
                </div>

                {/* Dates Grid */}
                <div className="grid grid-cols-1 gap-4">
                  {/* Send Date */}
                  <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 flex items-center gap-4">
                    <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
                      <Send size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                        {isAr ? 'تاريخ الإرسال' : 'Send Date'}
                      </p>
                      <p className="text-sm font-black text-gray-700">
                        {formatDate(order.registrationTimestamp || order.registrationDate)}
                      </p>
                    </div>
                  </div>

                  {/* Start Date */}
                  <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 flex items-center gap-4">
                    <div className="p-3 bg-emerald-100 text-emerald-600 rounded-xl">
                      <Play size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                        {isAr ? 'تاريخ البدء' : 'Start Date'}
                      </p>
                      <p className="text-sm font-black text-gray-700">
                        {formatDate(order.startDate)}
                      </p>
                    </div>
                  </div>

                  {/* End Date */}
                  <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 flex items-center gap-4">
                    <div className="p-3 bg-purple-100 text-purple-600 rounded-xl">
                      <CheckCircle2 size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                        {isAr ? 'تاريخ الانتهاء' : 'End Date'}
                      </p>
                      <p className="text-sm font-black text-gray-700">
                        {formatDate(order.endDate)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Additional Info */}
                <div className="mt-6 p-4 bg-blue-50 rounded-2xl border border-blue-100">
                  <div className="flex items-center gap-2 text-blue-600 mb-2">
                    <Factory size={16} />
                    <span className="text-[10px] font-black uppercase tracking-widest">
                      {isAr ? 'معلومات الإنتاج' : 'Production Info'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[9px] font-bold text-blue-400 uppercase">{isAr ? 'رقم الأمر' : 'Order #'}</p>
                      <p className="text-xs font-black text-blue-700">#{order.orderNumber}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-bold text-blue-400 uppercase">{isAr ? 'التقدم' : 'Progress'}</p>
                      <p className="text-xs font-black text-blue-700">{order.progress}%</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end">
            <button
              onClick={onClose}
              className="px-6 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-gray-50 transition-all active:scale-95"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
          </div>
        </motion.div>
      </FullPageModal>
    </AnimatePresence>
  );
};
