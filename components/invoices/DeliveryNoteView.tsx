import React, { useState } from 'react';
import { useApp } from '../../AppContext';
import { OperationOrder, DeliveryNote } from '../../types';
import { 
  ArrowRight, 
  Download,
  FileText
} from 'lucide-react';
import { generateId } from '../../utils';
import { toast } from 'sonner';
import { reportingService } from '../../services/reportingService';
import { canUserPrint } from '../../src/utils/actionPermissionService';
import DeliveryNoteDocument from './DeliveryNoteDocument';

interface DeliveryNoteViewProps {
  selectedOrderForDelivery: OperationOrder;
  isAr: boolean;
  t: any;
  settings: any;
  setView: (view: 'list' | 'delivery-note') => void;
  onSave: (updatedOrder: OperationOrder, note: DeliveryNote) => Promise<void>;
}

const DeliveryNoteView: React.FC<DeliveryNoteViewProps> = ({
  selectedOrderForDelivery,
  isAr,
  t,
  settings,
  setView,
  onSave
}) => {
  const [deliveryByName, setDeliveryByName] = useState('');
  const [deliveryQuantities, setDeliveryQuantities] = useState<Record<string, number>>({});
  const { user, setPreviewData, activeTab } = useApp();

  const handleExportPDF = async () => {
    await reportingService.exportToPDF(
      'delivery-note-print',
      `${isAr ? 'سند_التسليم' : 'Delivery_Note'}_${selectedOrderForDelivery.orderNumber || selectedOrderForDelivery.id.slice(0, 8)}.pdf`,
      user?.username
    );
  };

  const handleExportExcel = async () => {
    const rows = selectedOrderForDelivery.items.map((item) => ({
      [isAr ? 'الصنف' : 'Item']: item.itemName,
      [isAr ? 'الكمية الإجمالية' : 'Total Quantity']: item.quantity,
      [isAr ? 'المسلم سابقا' : 'Previously Delivered']: item.deliveredQuantity || 0,
      [isAr ? 'الكمية المسلمة الآن' : 'Delivering Now']: deliveryQuantities[item.id] || 0,
      [isAr ? 'المتبقي' : 'Remaining']: item.quantity - (item.deliveredQuantity || 0) - (deliveryQuantities[item.id] || 0)
    }));

    await reportingService.exportGenericToExcel(
      rows,
      isAr ? 'سند_التسليم' : 'Delivery_Note',
      `${isAr ? 'سند_التسليم' : 'Delivery_Note'}_${selectedOrderForDelivery.orderNumber || selectedOrderForDelivery.id.slice(0, 8)}.xlsx`,
      settings.companyName,
      [20, 16, 16, 16, 16],
      isAr,
      user?.username
    );
  };

  const handlePrintPreview = async () => {
    if (!canUserPrint()) {
      toast.error(isAr ? 'ليس لديك صلاحية الطباعة' : 'You do not have permission to print');
      return;
    }

    setPreviewData({
      type: 'delivery-note',
      data: {
        order: selectedOrderForDelivery,
        quantities: deliveryQuantities,
        deliveredBy: deliveryByName,
      },
      title: isAr ? 'سند التسليم' : 'Delivery Note',
      previousTab: activeTab,
    });
  };

  return (
    <div className="delivery-note-page p-4 md:p-8 space-y-6 bg-gray-50/50 min-h-screen" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 no-print gap-4">
          <div>
            <button 
              onClick={() => setView('list')}
              className="flex items-center gap-2 text-gray-500 hover:text-blue-600 transition-colors group"
            >
              <ArrowRight className={`${isAr ? '' : 'rotate-180'} group-hover:-translate-x-1 transition-transform`} size={20} />
              <span className="font-bold">{isAr ? 'العودة للفواتير' : 'Back to Invoices'}</span>
            </button>
            <h1 className="mt-4 text-3xl font-black text-gray-900">{isAr ? 'سند تسليم' : 'Delivery Note'}</h1>
            <p className="text-sm text-gray-500">{isAr ? 'صفحة سند التسليم كاملة مع إمكانيات التصدير' : 'Full delivery note page with export options'}</p>
          </div>
          <div className="flex flex-wrap gap-3 items-center">
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-200 rounded-2xl text-gray-700 font-black hover:bg-gray-50 transition-all"
            >
              <FileText size={16} />
              <span>{isAr ? 'تصدير Excel' : 'Export Excel'}</span>
            </button>
            <button
              onClick={handleExportPDF}
              className="flex items-center gap-2 px-5 py-3 bg-blue-600 text-white rounded-2xl font-black hover:bg-blue-700 transition-all"
            >
              <Download size={16} />
              <span>{isAr ? 'تصدير PDF' : 'Export PDF'}</span>
            </button>
            <button
              onClick={handlePrintPreview}
              className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-200 rounded-2xl text-gray-700 font-black hover:bg-gray-50 transition-all"
            >
              <span>{isAr ? 'معاينة الطباعة' : 'Print Preview'}</span>
            </button>
          </div>
        </div>

        <div id="delivery-note-print">
          <DeliveryNoteDocument
            order={selectedOrderForDelivery}
            settings={settings}
            isAr={isAr}
            quantities={deliveryQuantities}
            deliveredBy={deliveryByName}
            editable
            onQuantityChange={(itemId, quantity) => setDeliveryQuantities(current => ({ ...current, [itemId]: quantity }))}
            onDeliveredByChange={setDeliveryByName}
          />
        </div>

        <div className="mt-6 flex justify-end gap-3 no-print">
          <button
            onClick={() => setView('list')}
            className="px-8 py-3 rounded-2xl border border-gray-200 text-gray-600 font-black hover:bg-gray-50 transition-all"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            onClick={() => {
              if (!deliveryByName) {
                toast.error(isAr ? 'يرجى إدخال اسم المسلم' : 'Please enter delivered by name');
                return;
              }

              const deliveryItems: any[] = [];
              const updatedItems = selectedOrderForDelivery.items.map(item => {
                const currentDelivery = deliveryQuantities[item.id] || 0;
                
                if (currentDelivery > 0) {
                  deliveryItems.push({
                    itemId: item.id,
                    itemName: item.itemName,
                    quantity: currentDelivery
                  });
                }

                return {
                  ...item,
                  deliveredQuantity: (item.deliveredQuantity || 0) + currentDelivery
                };
              });
              
              if (deliveryItems.length === 0) {
                toast.error(isAr ? 'يرجى تحديد كمية للتسليم' : 'Please specify quantity to deliver');
                return;
              }

              const allDelivered = updatedItems.every(item => item.deliveredQuantity === item.quantity);
              
              const note: DeliveryNote = {
                id: generateId(),
                date: new Date().toISOString(),
                recipientName: deliveryByName,
                items: deliveryItems
              };

              onSave({
                ...selectedOrderForDelivery,
                items: updatedItems,
                status: allDelivered ? 'delivered' : selectedOrderForDelivery.status,
                deliveryDate: allDelivered ? new Date().toISOString().split('T')[0] : selectedOrderForDelivery.deliveryDate
              }, note);
            }}
            className="px-8 py-3 rounded-2xl bg-blue-600 text-white font-black hover:bg-blue-700 transition-all shadow-xl shadow-blue-200"
          >
            {isAr ? 'حفظ سند التسليم' : 'Save Delivery Note'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeliveryNoteView;
