import React from 'react';
import { motion } from 'framer-motion';
import { History as HistoryIcon, X, ClipboardCheck } from 'lucide-react';
import { OperationOrder } from '@/types';
import { FullPageModal } from '../common/FullPageModal';

interface DeliveryRecordsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedOrderForNotes: OperationOrder;
  isAr: boolean;
}

const DeliveryRecordsModal: React.FC<DeliveryRecordsModalProps> = ({
  isOpen,
  onClose,
  selectedOrderForNotes,
  isAr
}) => {
  if (!isOpen) return null;

  return (
    <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-w-2xl overflow-hidden">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[32px] shadow-2xl w-full max-w-2xl overflow-hidden"
      >
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center">
              <HistoryIcon size={20} />
            </div>
            <div>
              <h3 className="text-lg font-black text-gray-800">{isAr ? 'سجلات التسليم' : 'Delivery Records'}</h3>
              <p className="text-xs text-gray-500 font-bold">{isAr ? 'أمر تشغيل رقم:' : 'Order #:'} {selectedOrderForNotes.orderNumber || selectedOrderForNotes.id.slice(0, 8)}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white rounded-xl transition-colors text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>
        
        <div className="p-6 max-h-[60vh] overflow-y-auto custom-scrollbar">
          {!selectedOrderForNotes.deliveryNotes || selectedOrderForNotes.deliveryNotes.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 rounded-full bg-gray-50 flex items-center justify-center mx-auto mb-4 text-gray-300">
                <ClipboardCheck size={32} />
              </div>
              <p className="text-gray-400 font-bold">{isAr ? 'لا توجد سجلات تسليم بعد' : 'No delivery records yet'}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {selectedOrderForNotes.deliveryNotes.map((note, idx) => (
                <div key={note.id} className="p-4 rounded-2xl border border-gray-100 bg-gray-50/30 hover:bg-white hover:shadow-md transition-all">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-[10px] font-black">{idx + 1}</span>
                      <span className="text-sm font-black text-gray-800">{note.recipientName}</span>
                    </div>
                    <span className="text-[10px] font-black text-gray-400 bg-white px-2 py-1 rounded-lg border border-gray-100">
                      {new Date(note.date).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {note.items.map(item => (
                      <div key={item.itemId} className="flex items-center justify-between text-xs font-bold text-gray-600">
                        <span>{item.itemName}</span>
                        <span className="text-blue-600">{item.quantity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div className="p-6 bg-gray-50/50 border-t border-gray-100 flex justify-end">
          <button
            onClick={onClose}
            className="px-8 py-3 rounded-2xl bg-white border border-gray-200 text-gray-600 font-black hover:bg-gray-100 transition-all shadow-sm"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default DeliveryRecordsModal;
