import React from 'react';
import { motion } from 'framer-motion';
import { 
  X, 
  Calendar, 
  User as UserIcon, 
  Hash, 
  Clock, 
  ShoppingCart,
  PackageCheck,
  Package,
  CheckCircle2,
  ArrowDownToLine,
  Edit3,
  CheckCircle,
  Download,
  FileSpreadsheet,
  File
} from 'lucide-react';
import { PurchaseOrder, PurchaseOrderItem, Product, PurchaseRequest } from '../../types';
import { useApp } from '../../AppContext';
import { reportingService } from '../../services/reportingService';
import { pdfService } from '../../services/pdfService';
import { toast } from 'sonner';
import { getStatusColorClass } from '../../utils/statusColors';

interface PurchaseOrderDetailsViewProps {
  isAr: boolean;
  order: PurchaseOrder;
  purchaseRequests: PurchaseRequest[];
  onClose: () => void;
  onViewRequest?: (requestId: string) => void;
  onIssueItem: (order: PurchaseOrder, item: PurchaseOrderItem) => void;
  onIssueAllAvailable?: (order: PurchaseOrder) => void;
  onReceiveItem: (orderId: string, item: PurchaseOrderItem) => void;
  products: Product[];
  currency?: string;
  exportId?: string;
}

export const PurchaseOrderDetailsView: React.FC<PurchaseOrderDetailsViewProps> = ({
  isAr,
  order,
  purchaseRequests,
  onClose,
  onViewRequest,
  onIssueItem,
  onIssueAllAvailable,
  onReceiveItem,
  products,
  currency,
  exportId
}) => {
  const { settings, user } = useApp();
  const activeCurrency = currency || settings.currency;
  const relatedRequest = purchaseRequests.find(pr => pr.id === order.requestId);

  const handleExportExcel = async () => {
    try {
      const headers = isAr 
        ? ['حالة الصنف', 'الكمية', 'الوحدة', 'الصنف', 'تاريخ الاستلام']
        : ['Status', 'Qty', 'Unit', 'Item', 'Received Date'];
      
      const data = order.items.map(item => ({
        [isAr ? 'حالة الصنف' : 'Status']: item.isIssued ? (isAr ? 'تم' : 'Done') : (isAr ? 'منتظر' : 'Wait'),
        [isAr ? 'الكمية' : 'Qty']: item.quantity,
        [isAr ? 'الوحدة' : 'Unit']: item.unit || '-',
        [isAr ? 'الصنف' : 'Item']: item.itemName,
        [isAr ? 'تاريخ الاستلام' : 'Received Date']: item.issuedAt || '-'
      }));

      await reportingService.exportGenericToExcel(
        data,
        isAr ? 'تفاصيل أمر الشراء' : 'Order Details',
        `Order_${order.id}_${new Date().toISOString().split('T')[0]}.xlsx`,
        settings.companyName,
        [25, 12, 15, 35, 20],
        isAr,
        user?.username
      );
      toast.success(isAr ? 'تم تصدير الملف بنجاح' : 'File exported successfully');
    } catch (err) {
      toast.error(isAr ? 'فشل تصدير الملف' : 'Export failed');
    }
  };

  const handleExportPDF = async () => {
    try {
      const element = document.getElementById(exportId || 'purchase-order-details-export');
      if (element) {
        await pdfService.generateFromElement(
          element,
          isAr ? 'تفاصيل أمر الشراء' : 'Order Details',
          false,
          user?.username
        );
        toast.success(isAr ? 'تم تصدير الملف بنجاح' : 'File exported successfully');
      }
    } catch (err) {
      toast.error(isAr ? 'فشل تصدير الملف' : 'Export failed');
    }
  };

  const availableItems = order.items.filter(item => {
    return !item.isIssued && (item.availableQty || 0) > 0;
  });

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="fixed inset-0 z-[100] bg-[#E6E7EE] font-['Tajawal'] overflow-y-auto"
      id={exportId}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="w-full min-h-full bg-[#E6E7EE] p-4 md:p-6 space-y-6 relative">
        
        {/* Header Section */}
        <div className="flex justify-between items-start">
          <div className="flex gap-3">
            <button 
              onClick={onClose}
              className="px-4 py-2 flex items-center gap-2 neu-button rounded-xl text-gray-600 hover:text-blue-500 transition-all font-black text-xs"
            >
              <X size={16} />
              {isAr ? 'رجوع' : 'Back'}
            </button>
            {onIssueAllAvailable && availableItems.length > 1 && (
              <button 
                onClick={() => onIssueAllAvailable(order)}
                className="px-4 py-2 flex items-center gap-2 neu-button rounded-xl text-emerald-600 hover:scale-105 transition-all font-black text-xs"
                title={isAr ? 'استلام جميع المتوفر' : 'Receive All Available'}
              >
                <PackageCheck size={16} />
                <span>{isAr ? 'استلام المتوفر' : 'Receive Available'}</span>
                <span className="bg-emerald-100 px-1.5 py-0.5 rounded-lg text-[10px] ml-1">
                  {availableItems.length}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Info Bar */}
        <div className="bg-white/90 rounded-2xl p-4 shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05)] flex flex-wrap justify-around items-center gap-y-4">
          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Hash size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'رقم أمر التشغيل' : 'Order No.'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">{order.orderNumber || '-'}</p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Hash size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'رقم عرض السعر' : 'Quotation No.'}</span>
            </div>
            <p 
              className={`text-[10px] font-black ${order.requestId && onViewRequest ? 'text-blue-500 cursor-pointer hover:underline' : 'text-[#44476A]'}`}
              onClick={() => order.requestId && onViewRequest && onViewRequest(order.requestId)}
            >
              {relatedRequest?.quotationId || '-'}
            </p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <UserIcon size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'العميل' : 'Client'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">{order.clientName || '-'}</p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Edit3 size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'المندوب' : 'Representative'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">{relatedRequest?.representative || '-'}</p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Clock size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'تاريخ ووقت الطلب' : 'Request Date & Time'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">
              {relatedRequest?.createdAt ? new Date(relatedRequest.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : '-'}
            </p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Calendar size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'تاريخ تسليم الطلبية' : 'Delivery Date'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">{order.date?.replace('T', ' ') || '-'}</p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4">
            <div className="flex items-center gap-2 text-blue-400">
              <CheckCircle2 size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'حالة الطلب' : 'Order Status'}</span>
            </div>
            <div className={`px-2 py-0.5 rounded-full text-[9px] font-black ${
              getStatusColorClass(order.status)
            }`}>
              {isAr ? (order.status === 'completed' ? 'مكتمل' : 'قيد المعالجة') : order.status.toUpperCase()}
            </div>
          </div>
        </div>

        {/* Items Table Section */}
        <div className="space-y-4">
          <div className="grid grid-cols-12 gap-4 px-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center items-center">
            <div className="col-span-1">{isAr ? 'حالة الصنف' : 'Status'}</div>
            <div className="col-span-1">{isAr ? 'الكمية' : 'Qty'}</div>
            <div className="col-span-1">{isAr ? 'الوحدة' : 'Unit'}</div>
            <div className="col-span-2 text-right">{isAr ? 'الصنف' : 'Item'}</div>
            <div className="col-span-2">{isAr ? 'رقم الفاتورة' : 'Invoice #'}</div>
            <div className="col-span-3">{isAr ? 'استلام' : 'Receive'}</div>
            <div className="col-span-2">{isAr ? 'تاريخ الاستلام' : 'Received Date'}</div>
          </div>

          <div className="space-y-1.5 overflow-y-auto pr-2 custom-scrollbar pb-4"
            style={{ maxHeight: `calc(100vh - var(--top-bar-size) - var(--filter-bar-size) - var(--title-bar-size) - 120px)` }}
          >
            {order.items.map((item, idx) => {
              const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
              const isAvailable = product ? product.stock >= item.quantity : false;

              return (
                <div key={item.id || `purchase-order-detail-item-${idx}`} className={`grid grid-cols-12 gap-4 items-center p-1 py-1.5 rounded-xl transition-all ${item.isIssued ? 'bg-white/60 border border-emerald-100 shadow-sm' : 'neu-inset bg-[#E6E7EE]'}`}>
                  <div className="col-span-1 flex justify-center">
                    {item.isIssued ? (
                      <div className="flex items-center gap-2 text-emerald-600">
                        <span className="text-[10px] font-black">{isAr ? 'تم' : 'Done'}</span>
                        <CheckCircle2 size={14} />
                      </div>
                    ) : isAvailable ? (
                      <div className="flex items-center gap-2 text-blue-500">
                        <span className="text-[10px] font-black">{isAr ? 'متوفر' : 'Avail'}</span>
                        <Package size={14} />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-orange-400">
                        <span className="text-[10px] font-black">{isAr ? 'غير متوفر' : 'N/A'}</span>
                        <Clock size={14} />
                      </div>
                    )}
                  </div>
                  <div className="col-span-1 text-center font-black text-[#702638] text-base">
                    {item.quantity}
                  </div>
                  <div className="col-span-1 text-center font-bold text-gray-400 text-xs">
                    {item.unit || '-'}
                  </div>
                  <div className="col-span-2 text-right">
                    <p className="font-black text-[#2D3748] text-sm truncate">{item.itemName}</p>
                    <p className="text-[9px] text-gray-400 font-bold">{product?.category || '-'}</p>
                  </div>
                  <div className="col-span-2 text-center font-black text-gray-500 text-[10px] tabular-nums">
                    {item.invoiceNumber || '-'}
                  </div>
                  <div className="col-span-3 flex justify-center gap-2">
                    {item.isIssued ? (
                      <div className="bg-[#10B981] text-white px-4 py-1.5 rounded-lg font-black text-xs flex items-center gap-2 shadow-[0_4px_10px_rgba(16,185,129,0.2)]">
                        <CheckCircle size={16} />
                        {isAr ? 'تم الاستلام' : 'Received'}
                      </div>
                    ) : (
                      <div className="flex justify-center">
                        <button 
                          onClick={() => onReceiveItem(order.id, item)}
                          className="neu-button bg-white text-emerald-500 px-3 py-1.5 rounded-lg font-black text-[10px] flex items-center gap-1.5 hover:scale-105 active:scale-95 transition-all"
                        >
                          <ArrowDownToLine size={14} />
                          {isAr ? 'استلام' : 'Receive'}
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="col-span-2 text-center">
                    <p className="text-[10px] font-black text-gray-500 tabular-nums">
                      {item.issuedAt || '-'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-6 border-t border-gray-200/60 flex flex-wrap justify-between items-center gap-4">
          <div className="flex gap-3">
            <button 
              onClick={handleExportExcel}
              className="px-6 py-3 neu-button rounded-xl text-emerald-600 font-black text-sm active:scale-95 transition-all flex items-center gap-2 hover:bg-emerald-50"
              title={isAr ? 'تصدير إلى Excel' : 'Export to Excel'}
            >
              <FileSpreadsheet size={16} />
              {isAr ? 'Excel' : 'Excel'}
            </button>
            <button 
              onClick={handleExportPDF}
              className="px-6 py-3 neu-button rounded-xl text-red-600 font-black text-sm active:scale-95 transition-all flex items-center gap-2 hover:bg-red-50"
              title={isAr ? 'تصدير إلى PDF' : 'Export to PDF'}
            >
              <File size={16} />
              {isAr ? 'PDF' : 'PDF'}
            </button>
          </div>
          <button 
            onClick={onClose}
            className="px-8 py-3 neu-button rounded-xl text-[#44476A] font-black text-lg active:scale-95 transition-all"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>

      </div>
    </motion.div>
  );
};
