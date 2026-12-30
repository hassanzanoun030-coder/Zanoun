import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { 
  X, 
  Calendar, 
  User as UserIcon, 
  Hash, 
  Clock, 
  Layers, 
  ShoppingBag,
  PackageCheck,
  Package,
  CheckCircle2,
  Download,
  Edit3,
  Send,
  Truck,
  ArrowUpToLine,
  FileSpreadsheet,
  File,
  Save,
  History,
  Plus,
  Trash2
} from 'lucide-react';
import { PurchaseRequest, Product } from '../../types';
import { generateId } from '../../utils';
import { useApp, useAppData } from '../../AppContext';
import { reportingService } from '../../services/reportingService';
import { pdfService } from '../../services/pdfService';
import { toast } from 'sonner';
import { getPurchaseRequestRepresentative } from '../../src/lib/orderSupplyRequests';
import { getStatusColorClass } from '../../utils/statusColors';

interface SupplyRequestDetailsViewProps {
  isAr: boolean;
  request: PurchaseRequest;
  onClose: () => void;
  onViewOrder?: (orderId: string) => void;
  onIssueItem?: (reqId: string, itemId: string) => void;
  onIssueAllAvailable?: (reqId: string) => void;
  onOpenReceiveInPurchases?: (reqId: string, itemId: string) => void;
  onSendEmail?: (req: PurchaseRequest) => void;
  products: Product[];
  currency?: string;
  defaultTax?: number;
  isProductionIssue?: boolean;
  exportId?: string;
}

export const SupplyRequestDetailsView: React.FC<SupplyRequestDetailsViewProps> = ({
  isAr,
  request: requestProp,
  onClose,
  onViewOrder,
  onIssueItem,
  onIssueAllAvailable,
  onOpenReceiveInPurchases,
  onSendEmail,
  products,
  currency,
  defaultTax = 0,
  isProductionIssue = false,
  exportId
}) => {
  const { settings, user, savePurchaseRequest } = useApp();
  const { purchaseRequests, operationOrders } = useAppData();
  const currentRequest = purchaseRequests.find(item => item.id === requestProp.id) || requestProp;
  const request = {
    ...currentRequest,
    representative: getPurchaseRequestRepresentative(currentRequest, operationOrders)
  };
  const activeCurrency = currency || settings.currency;
  const isCompleted = request.status === 'received';
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editedItems, setEditedItems] = useState(request.items.map(item => ({ ...item })));
  const [showEditHistory, setShowEditHistory] = useState(false);
  const [selectedHistoryIndex, setSelectedHistoryIndex] = useState<number | null>(null);

  const startEditing = () => {
    setEditedItems(request.items.map(item => ({ ...item })));
    setIsEditing(true);
  };

  const addEditedItem = () => {
    setEditedItems(current => [
      ...current,
      {
        id: generateId(),
        itemName: '',
        quantity: 1,
        unit: '',
        specs: ''
      }
    ]);
  };

  const removeEditedItem = (itemId: string) => {
    setEditedItems(current => current.filter(item => item.id !== itemId));
  };

  const handleSaveEdits = async () => {
    if (editedItems.length === 0) {
      toast.error(isAr ? 'يجب أن يحتوي الطلب على صنف واحد على الأقل' : 'The request must contain at least one item');
      return;
    }

    const invalidItem = editedItems.find(item =>
      !item.itemName.trim() || !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0
    );
    if (invalidItem) {
      toast.error(isAr ? 'يجب إدخال اسم الصنف وكمية صحيحة أكبر من صفر' : 'Enter an item name and a quantity greater than zero');
      return;
    }

    setIsSaving(true);
    try {
      const saved = await savePurchaseRequest({
        ...request,
        items: editedItems.map(item => ({
          ...item,
          itemName: item.itemName.trim(),
          quantity: Number(item.quantity),
          unit: item.unit?.trim(),
          specs: item.specs?.trim() || ''
        }))
      });
      if (saved) {
        setIsEditing(false);
        toast.success(isAr ? 'تم تعديل طلب التوريد' : 'Supply request updated');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      const headers = isAr 
        ? ['الحالة', 'الكمية', 'الوحدة', 'الصنف', 'الملاحظات']
        : ['Status', 'Qty', 'Unit', 'Item', 'Notes'];
      
      const data = request.items.map(item => ({
        [isAr ? 'الحالة' : 'Status']: isProductionIssue
          ? (item.isIssued || (Number(item.issuedQuantity) || 0) >= item.quantity || (item.isReceived && !item.receivedAt && item.issuedAt) ? (isAr ? 'تم الصرف' : 'Issued') : (isAr ? 'منتظر' : 'Wait'))
          : (item.isReceived ? (isAr ? 'تم الاستلام' : 'Received') : (isAr ? 'منتظر' : 'Wait')),
        [isAr ? 'الكمية' : 'Qty']: item.quantity,
        [isAr ? 'الوحدة' : 'Unit']: item.unit || '-',
        [isAr ? 'الصنف' : 'Item']: item.itemName,
        [isAr ? 'الملاحظات' : 'Notes']: item.notes || '-'
      }));

      await reportingService.exportGenericToExcel(
        data,
        isAr ? 'تفاصيل طلب التوريد' : 'Request Details',
        `Request_${request.id}_${new Date().toISOString().split('T')[0]}.xlsx`,
        settings.companyName,
        [20, 12, 15, 35, 25],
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
      const element = document.getElementById(exportId || 'supply-request-details-export');
      if (element) {
        await pdfService.generateFromElement(
          element,
          isAr ? 'تفاصيل طلب التوريد' : 'Request Details',
          false,
          user?.username
        );
        toast.success(isAr ? 'تم تصدير الملف بنجاح' : 'File exported successfully');
      }
    } catch (err) {
      toast.error(isAr ? 'فشل تصدير الملف' : 'Export failed');
    }
  };

  const availableItems = request.items.filter(item => {
    const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
    if (isProductionIssue) {
      const remainingQuantity = Math.max(0, item.quantity - (Number(item.issuedQuantity) || 0));
      const legacyIssued = item.isReceived && !item.receivedAt && item.issuedAt;
      return !item.isIssued && !legacyIssued && remainingQuantity > 0 && Boolean(product && product.stock > 0);
    }
    const receivedQuantity = Math.min(item.quantity, Math.max(0, Number(item.availableQty ?? (item.isReceived ? item.quantity : 0)) || 0));
    return receivedQuantity < item.quantity;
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
      <div className="w-full min-h-full bg-[#E6E7EE] p-0 space-y-4 relative">
        
        {/* Header Section */}
        <div className="flex justify-between items-start px-4 pt-4">
          {/* Left Side: Action Buttons */}
          <div className="flex gap-3">
            <button 
              onClick={onClose}
              className="w-10 h-10 flex items-center justify-center neu-button rounded-xl text-gray-600 hover:text-red-500 transition-all"
            >
              <X size={16} />
            </button>
            {onSendEmail && (
              <button 
                onClick={() => onSendEmail(request)}
                className="w-10 h-10 flex items-center justify-center neu-button rounded-xl text-blue-500 hover:scale-110 transition-all"
                title={isAr ? 'إرسال عبر البريد' : 'Send via Email'}
              >
                <Send size={16} />
              </button>
            )}
            {onIssueAllAvailable && availableItems.length > 1 && (
              <button 
                onClick={() => onIssueAllAvailable(request.id)}
                className="h-10 px-4 flex items-center gap-2 neu-button rounded-xl text-emerald-600 hover:scale-105 transition-all font-black text-xs"
                title={isProductionIssue ? (isAr ? 'صرف الكل للانتاج' : 'Issue All to Production') : (isAr ? 'استلام جميع المتوفر' : 'Receive All Available')}
              >
                <PackageCheck size={18} />
                <span>{isProductionIssue ? (isAr ? 'صرف للانتاج' : 'Issue to Production') : (isAr ? 'استلام المتوفر' : 'Receive Available')}</span>
                <span className="bg-emerald-100 px-1.5 py-0.5 rounded-lg text-[10px] ml-1">
                  {availableItems.length}
                </span>
              </button>
            )}
          </div>

          {/* Right Side: Title and ID */}
          <div className="text-right">
            <div className="flex items-center gap-3 justify-end">
              {request.editHistory?.length ? (
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !showEditHistory;
                    setShowEditHistory(nextOpen);
                    if (nextOpen) setSelectedHistoryIndex(request.editHistory!.length - 1);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-black text-amber-800 hover:bg-amber-200"
                  title={isAr ? 'عرض النسخة السابقة من الطلب' : 'View the previous request version'}
                >
                  <History size={12} />
                  {isAr ? 'تم التعديل' : 'Edited'}
                  <span>{new Date(request.editHistory[request.editHistory.length - 1].editedAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}</span>
                </button>
              ) : null}
              {!isEditing ? (
                <button
                  type="button"
                  onClick={startEditing}
                  className="inline-flex h-9 items-center gap-2 rounded-xl bg-blue-100 px-3 text-xs font-black text-blue-700 hover:bg-blue-200"
                >
                  <Edit3 size={14} />
                  {isAr ? 'تعديل الطلب' : 'Edit request'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSaveEdits}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-emerald-100 px-3 text-xs font-black text-emerald-700 disabled:opacity-50"
                  >
                    <Save size={14} />
                    {isAr ? 'حفظ التعديل' : 'Save changes'}
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setIsEditing(false)}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-gray-100 px-3 text-xs font-black text-gray-600 disabled:opacity-50"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                </>
              )}
              <h1 className="text-xl md:text-2xl font-black text-[#44476A]">
                {isAr ? (isProductionIssue ? 'طلب صرف خامات من المخزن' : 'طلب توريد خامات من المخزن') : (isProductionIssue ? 'Raw Material Issuance Details' : 'Raw Material Purchase Request Details')}
              </h1>
              <div className="p-1.5 neu-inset rounded-xl text-blue-500">
                {isProductionIssue ? <Truck size={18} /> : <ShoppingBag size={18} />}
              </div>
            </div>
            <p className="text-blue-500 font-black text-xs tracking-widest mt-0.5">#{request.id}</p>
          </div>
        </div>

        {showEditHistory && request.editHistory?.length ? (
          <div className="mx-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <strong className="text-sm text-amber-900">{isAr ? 'سجل تعديلات طلب التوريد' : 'Supply request edit history'}</strong>
              {request.editHistory.map((entry, index) => (
                <button
                  key={`${entry.editedAt}-${index}`}
                  type="button"
                  onClick={() => setSelectedHistoryIndex(index)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold ${selectedHistoryIndex === index ? 'bg-amber-700 text-white' : 'bg-white text-amber-800'}`}
                >
                  {new Date(entry.editedAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}
                </button>
              ))}
            </div>
            {selectedHistoryIndex !== null && request.editHistory[selectedHistoryIndex] && (
              <div className="overflow-x-auto rounded-xl bg-white p-3">
                <p className="mb-2 text-xs font-black text-gray-600">
                  {isAr ? 'النسخة السابقة - القسم:' : 'Previous version - Department:'} {request.editHistory[selectedHistoryIndex].previous.department}
                  {' · '}
                  {request.editHistory[selectedHistoryIndex].previous.date}
                </p>
                <table className="w-full text-right text-xs" dir={isAr ? 'rtl' : 'ltr'}>
                  <thead><tr className="text-gray-400">
                    <th className="p-2">{isAr ? 'الصنف قبل التعديل' : 'Previous item name'}</th>
                    <th className="p-2">{isAr ? 'الكمية' : 'Quantity'}</th>
                    <th className="p-2">{isAr ? 'الوحدة' : 'Unit'}</th>
                    <th className="p-2">{isAr ? 'المواصفات' : 'Specifications'}</th>
                  </tr></thead>
                  <tbody>
                    {request.editHistory[selectedHistoryIndex].previous.items.map((item, index) => (
                      <tr key={`${item.id}-${index}`} className="border-t border-gray-100">
                        <td className="p-2 font-bold">{item.itemName}</td>
                        <td className="p-2">{item.quantity}</td>
                        <td className="p-2">{item.unit || '-'}</td>
                        <td className="p-2 whitespace-pre-wrap">{item.specs || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {request.editHistory[selectedHistoryIndex].previous.notes && (
                  <p className="mt-2 text-xs text-gray-600">
                    {isAr ? 'ملاحظات الطلب السابقة:' : 'Previous request notes:'} {request.editHistory[selectedHistoryIndex].previous.notes}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : null}

        {/* Info Bar (White Pill) */}
        <div className="mx-4 bg-white/90 rounded-2xl p-3 shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05)] flex flex-wrap justify-around items-center gap-y-3">
          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Hash size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'رقم أمر التشغيل' : 'Order No.'}</span>
            </div>
            <p 
              className={`text-[10px] font-black ${request.orderId && onViewOrder ? 'text-blue-500 cursor-pointer hover:underline' : 'text-[#44476A]'}`}
              onClick={() => request.orderId && onViewOrder && onViewOrder(request.orderId)}
            >
              {request.orderNumber || '-'}
            </p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Hash size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'رقم عرض السعر' : 'Quotation No.'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">{request.quotationId || '-'}</p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <UserIcon size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'العميل' : 'Client'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">{request.clientName || '-'}</p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Edit3 size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'المندوب' : 'Representative'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">{request.representative || '-'}</p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Clock size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'تاريخ ووقت الطلب' : 'Request Date & Time'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">
              {request.createdAt ? new Date(request.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : request.date}
            </p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4 border-l border-gray-100 last:border-l-0">
            <div className="flex items-center gap-2 text-blue-400">
              <Calendar size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'تاريخ تسليم الطلبية' : 'Delivery Date'}</span>
            </div>
            <p className="text-[10px] font-black text-[#44476A]">{request.date}</p>
          </div>

          <div className="flex flex-col items-center gap-1 px-4">
            <div className="flex items-center gap-2 text-blue-400">
              <CheckCircle2 size={12} />
              <span className="text-[9px] font-black uppercase tracking-tighter">{isAr ? 'حالة الطلب' : 'Order Status'}</span>
            </div>
            <div className={`px-2 py-0.5 rounded-full border text-[9px] font-black ${getStatusColorClass(request.status)}`}>
              {isAr ? (
                request.status === 'sent' ? 'تم الإرسال' :
                request.status === 'received' ? (isProductionIssue ? 'تم الصرف' : 'تم الاستلام') :
                request.status === 'pending' ? 'قيد الانتظار' :
                request.status === 'rejected' ? 'مرفوض' : request.status
              ) : request.status === 'received' ? (isProductionIssue ? 'ISSUED' : 'RECEIVED') : request.status.toUpperCase()}
            </div>
          </div>
        </div>

        {/* Items Table Section */}
        <div className="space-y-3 mx-4">
          {/* Table Header */}
          {isEditing && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={addEditedItem}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-100 px-3 py-2 text-xs font-black text-blue-700 hover:bg-blue-200"
              >
                <Plus size={14} />
                {isAr ? 'إضافة صنف' : 'Add item'}
              </button>
            </div>
          )}
          <div
            className="grid gap-1 px-2 text-[9px] md:text-[10px] font-black text-gray-400 uppercase tracking-wide text-center items-center"
            style={{ gridTemplateColumns: '9% 6% 6% 21% 9% 10% 8% 17% 14%' }}
          >
            <div>{isAr ? 'حالة الصنف' : 'Status'}</div>
            <div>{isAr ? 'الكمية' : 'Qty'}</div>
            <div>{isAr ? 'الوحدة' : 'Unit'}</div>
            <div className="text-right">{isAr ? 'الصنف' : 'Item'}</div>
            <div>{isAr ? 'رقم الفاتورة' : 'Invoice #'}</div>
            <div>{isAr ? 'إجمالي التكلفة' : 'Total Cost'}</div>
            <div>{isAr ? 'المتبقي' : 'Remaining'}</div>
            <div>{isProductionIssue ? (isAr ? 'صرف' : 'Issue') : (isAr ? 'استلام' : 'Receive')}</div>
            <div>{isProductionIssue ? (isAr ? 'تاريخ الصرف' : 'Issue Date') : (isAr ? 'تاريخ الاستلام' : 'Receive Date')}</div>
          </div>

          {/* Table Body */}
          <div className="space-y-1 overflow-y-auto pr-2 custom-scrollbar pb-4"
            style={{ maxHeight: `calc(100vh - var(--top-bar-size) - var(--filter-bar-size) - var(--title-bar-size) - 120px)` }}
          >
            {(isEditing ? editedItems : request.items).map((item, idx) => {
              const product = products.find(p => p.name.toLowerCase() === item.itemName.toLowerCase());
              const receivedQuantity = Math.min(item.quantity, Math.max(0, Number(item.availableQty ?? (item.isReceived ? item.quantity : 0)) || 0));
              const isAvailable = isProductionIssue
                ? Boolean(product && product.stock > 0)
                : receivedQuantity < item.quantity;
              const issuedQuantity = Math.min(item.quantity, Math.max(0, Number(item.issuedQuantity) || 0));
              const isLegacyIssued = isProductionIssue && item.issuedQuantity === undefined && item.isReceived && !item.receivedAt && item.issuedAt;
              const isIssued = Boolean(item.isIssued || issuedQuantity >= item.quantity || isLegacyIssued);
              const isPartiallyIssued = isProductionIssue && issuedQuantity > 0 && !isIssued;
              const isPartial = receivedQuantity > 0 && receivedQuantity < item.quantity;
              const formatDate = (value?: string) => value ? new Date(value).toLocaleString(isAr ? 'ar-EG' : 'en-US', { dateStyle: 'short', timeStyle: 'short' }) : '';
              
              const unitPrice = item.unitPrice ?? (product ? product.cost : 0);
              const taxRate = product ? (product.tax ?? 0) : (item.tax ?? defaultTax ?? 0);
              const taxAmount = item.tax !== undefined ? item.tax : (unitPrice * (taxRate / 100)) * item.quantity;
              const totalCost = item.totalCost ?? (unitPrice * item.quantity) + taxAmount;

              return (
                <div
                  key={item.id || `supply-request-item-${idx}`}
                  className={`grid gap-1 items-center px-2 py-1 rounded-xl transition-all ${item.isReceived ? 'bg-white/60 border border-emerald-100 shadow-sm' : 'neu-inset bg-[#E6E7EE]'}`}
                  style={{ gridTemplateColumns: '9% 6% 6% 21% 9% 10% 8% 17% 14%' }}
                >
                  <div className="min-w-0 flex justify-center">
                    {isIssued ? (
                      <div className="flex flex-wrap items-center justify-center gap-1 text-emerald-600">
                        <span className="text-[10px] font-black">{isAr ? 'تم الصرف' : 'Issued'}</span>
                        {item.issuedAt && <span className="text-[8px] text-slate-500">{formatDate(item.issuedAt)}</span>}
                        <CheckCircle2 size={14} />
                      </div>
                    ) : isPartiallyIssued ? (
                      <div className="flex flex-wrap items-center justify-center gap-1 text-orange-600">
                        <span className="text-[10px] font-black">{isAr ? `صرف جزئي ${issuedQuantity}/${item.quantity}` : `Partial ${issuedQuantity}/${item.quantity}`}</span>
                        <Package size={14} />
                      </div>
                    ) : item.isReceived || isPartial ? (
                      <div className="flex flex-wrap items-center justify-center gap-1 text-blue-600">
                        <span className="text-[10px] font-black">{isPartial ? (isAr ? 'صرف جزئي' : 'Partial issue') : (isAr ? 'متوفر' : 'Available')}</span>
                        {item.receivedAt && <span className="text-[8px] text-slate-500">{formatDate(item.receivedAt)}</span>}
                        <Package size={14} />
                      </div>
                    ) : isAvailable ? (
                      <div className="flex items-center gap-2 text-blue-500">
                        <span className="text-[10px] font-black">{isAr ? 'متوفر' : 'Avail'}</span>
                        <Package size={14} />
                      </div>
                    ) : (() => {
                      const productStock = product ? product.stock : 0;
                      const isPartial = product ? (productStock > 0 && productStock < item.quantity) : false;
                      const label = isPartial ? (isAr ? 'جزئي' : 'Partial') : (isAr ? 'منتظر' : 'Wait');
                      return (
                        <button
                          type="button"
                          onClick={() => onOpenReceiveInPurchases ? onOpenReceiveInPurchases(request.id, item.id) : onIssueItem?.(request.id, item.id)}
                          className="flex items-center gap-2 text-gray-600 hover:text-blue-600 hover:underline transition-all"
                          title={isAr ? 'انقر لاستقبال الصنف' : 'Click to receive item'}
                        >
                          <span className="text-[10px] font-black">{label}</span>
                          <Clock size={14} />
                        </button>
                      );
                    })()}
                  </div>
                  <div className="min-w-0 text-center font-black text-[#702638] text-xs">
                    {isEditing ? (
                      <input
                        type="number"
                        min="0.001"
                        step="any"
                        aria-label={isAr ? `كمية ${item.itemName}` : `${item.itemName} quantity`}
                        value={editedItems[idx]?.quantity ?? item.quantity}
                        onChange={event => setEditedItems(current => current.map((edited, itemIndex) =>
                          itemIndex === idx ? { ...edited, quantity: Number(event.target.value) } : edited
                        ))}
                        className="w-full rounded-lg border border-blue-200 bg-white p-1 text-center font-bold"
                      />
                    ) : item.quantity}
                  </div>
                  <div className="min-w-0 text-center font-bold text-gray-400 text-[11px] break-words">
                    {isEditing ? (
                      <input
                        aria-label={isAr ? `وحدة ${item.itemName}` : `${item.itemName} unit`}
                        value={editedItems[idx]?.unit || ''}
                        onChange={event => setEditedItems(current => current.map((edited, itemIndex) =>
                          itemIndex === idx ? { ...edited, unit: event.target.value } : edited
                        ))}
                        className="w-full rounded-lg border border-blue-200 bg-white p-1 text-center"
                      />
                    ) : item.unit || '-'}
                  </div>
                  <div className="min-w-0 text-right">
                    {isEditing ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1">
                          <input
                            aria-label={isAr ? 'اسم الصنف' : 'Item name'}
                            value={item.itemName}
                            onChange={event => setEditedItems(current => current.map(edited =>
                              edited.id === item.id ? { ...edited, itemName: event.target.value } : edited
                            ))}
                            className="w-full rounded-lg border border-blue-200 bg-white p-1 text-xs font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => removeEditedItem(item.id)}
                            className="shrink-0 rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                            aria-label={isAr ? `حذف الصنف ${item.itemName || idx + 1}` : `Remove item ${item.itemName || idx + 1}`}
                            title={isAr ? 'حذف الصنف' : 'Remove item'}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                        <textarea
                          aria-label={isAr ? 'المواصفات الفنية' : 'Technical specifications'}
                          value={item.specs || ''}
                          onChange={event => setEditedItems(current => current.map(edited =>
                            edited.id === item.id ? { ...edited, specs: event.target.value } : edited
                          ))}
                          rows={2}
                          className="w-full rounded-lg border border-blue-200 bg-white p-1 text-[10px]"
                        />
                      </div>
                    ) : (
                      <>
                        <p className="font-black text-[#2D3748] text-xs truncate">{item.itemName}</p>
                        {item.specs && <p className="mt-0.5 text-[9px] text-gray-500 line-clamp-2">{item.specs}</p>}
                      </>
                    )}
                  </div>
                  <div className="min-w-0 text-center font-black text-gray-500 text-[10px] tabular-nums break-words">
                    {item.invoiceNumber || '-'}
                  </div>
                  <div className="min-w-0 text-center font-black text-[#10B981] text-[11px] tabular-nums break-words">
                    {totalCost.toFixed(2)}
                  </div>
                  <div className="min-w-0 text-center font-black text-blue-600 text-[11px] tabular-nums">
                    {product ? product.stock : 0}
                  </div>
                  <div className="min-w-0 flex justify-center">
                    {isIssued ? (
                      <div className="bg-[#10B981] text-white px-3 py-1 rounded-lg font-black text-[10px] flex items-center gap-2 shadow-[0_4px_10px_rgba(16,185,129,0.2)]">
                        <CheckCircle2 size={12} />{isAr ? 'تم الصرف' : 'Issued'}
                        {item.issuedAt && <span className="text-[8px] opacity-90">{formatDate(item.issuedAt)}</span>}
                      </div>
                    ) : item.isReceived || isPartial ? (
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <span className={`${isPartial ? 'bg-orange-50 text-orange-700' : 'bg-emerald-50 text-emerald-700'} px-2 py-1 rounded-lg font-black text-[10px]`}>{isPartial ? (isAr ? 'صرف جزئي' : 'Partial issue') : (isAr ? 'متوفر' : 'Available')}</span>
                        {item.receivedAt && <span className="text-[8px] text-slate-500">{formatDate(item.receivedAt)}</span>}
                        {isProductionIssue && <button onClick={() => onIssueItem?.(request.id, item.id)} className="bg-orange-50 text-orange-700 border border-orange-200 px-2 py-1 rounded-lg font-black text-[10px] hover:bg-orange-100"><Truck size={12} />{isAr ? 'صرف للانتاج' : 'Issue to Production'}</button>}
                      </div>
                    ) : (
                      <button 
                        onClick={() => onIssueItem?.(request.id, item.id)}
                        disabled={!isAvailable}
                        className={`neu-button px-3 py-1 rounded-lg font-black text-[10px] flex items-center gap-2 transition-all ${
                          !isAvailable 
                            ? 'bg-gray-100 text-gray-400 cursor-not-allowed opacity-60' 
                            : 'bg-white text-[#44476A] hover:scale-105 active:scale-95'
                        }`}
                      >
                        {isProductionIssue ? <ArrowUpToLine size={12} /> : <PackageCheck size={12} />}
                        {isProductionIssue ? (isAr ? 'صرف للانتاج' : 'Issue to Production') : (isAr ? 'استلام' : 'Receive')}
                      </button>
                    )}
                  </div>
                  <div className="min-w-0 text-center">
                    <p className="text-[9px] md:text-[10px] font-black text-gray-500 tabular-nums break-words">
                      {item.issuedAt || '-'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-gray-200/60 flex flex-wrap justify-between items-end gap-4 mx-4 pb-4">
          <div className="flex gap-3">
            <button 
              onClick={handleExportExcel}
              className="px-6 py-2 neu-button rounded-xl text-emerald-600 font-black text-sm active:scale-95 transition-all flex items-center gap-2 hover:bg-emerald-50"
              title={isAr ? 'تصدير إلى Excel' : 'Export to Excel'}
            >
              <FileSpreadsheet size={14} />
              {isAr ? 'Excel' : 'Excel'}
            </button>
            <button 
              onClick={handleExportPDF}
              className="px-6 py-2 neu-button rounded-xl text-red-600 font-black text-sm active:scale-95 transition-all flex items-center gap-2 hover:bg-red-50"
              title={isAr ? 'تصدير إلى PDF' : 'Export to PDF'}
            >
              <File size={14} />
              {isAr ? 'PDF' : 'PDF'}
            </button>
            <button 
              onClick={onClose}
              className="px-6 py-2 neu-button rounded-xl text-[#44476A] font-black text-base active:scale-95 transition-all"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
          </div>

          <div className="neu-flat rounded-xl p-3 bg-white/80 min-w-[150px] text-center border border-white/60 shadow-lg">
            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">{isAr ? 'إجمالي الفاتورة' : 'Invoice Total'}</p>
            <p className="text-2xl font-black text-[#10B981] tabular-nums flex items-center justify-center gap-2">
              <span className="text-xs font-bold text-[#702638]">{activeCurrency}</span>
              {request.items.reduce((sum, i) => {
                const itemUnitPrice = i.unitPrice ?? (products.find(p => p.name.toLowerCase() === i.itemName.toLowerCase())?.cost ?? 0);
                const itemTaxRate = products.find(p => p.name.toLowerCase() === i.itemName.toLowerCase())?.tax ?? (i.tax ?? defaultTax ?? 0);
                const itemTaxAmount = i.tax !== undefined ? i.tax : (itemUnitPrice * (itemTaxRate / 100)) * i.quantity;
                const itemTotal = i.totalCost ?? (itemUnitPrice * i.quantity) + itemTaxAmount;
                return sum + itemTotal;
              }, 0).toFixed(2)}
            </p>
          </div>
        </div>

      </div>
    </motion.div>
  );
};
