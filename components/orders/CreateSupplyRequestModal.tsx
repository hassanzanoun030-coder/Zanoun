import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Plus, 
  Trash2, 
  Send,
  Calendar,
  User as UserIcon,
  Hash,
  ShoppingCart
} from 'lucide-react';
import { OperationOrder, PurchaseRequest, PurchaseRequestItem, MaterialPrice } from '../../types';
import { useApp, useAppData } from '../../AppContext';
import { generateId } from '../../utils';
import { FullPageModal } from '../common/FullPageModal';
import { AutocompleteInput } from './OrderInputs';

interface CreateSupplyRequestModalProps {
  isAr: boolean;
  isOpen: boolean;
  onClose: () => void;
  order: OperationOrder | null;
  onSend: (request: PurchaseRequest) => void;
  settings: any;
  materialPrices: MaterialPrice[];
  asPage?: boolean;
  embedded?: boolean;
}

export const CreateSupplyRequestModal: React.FC<CreateSupplyRequestModalProps> = ({
  isAr,
  isOpen,
  onClose,
  order,
  onSend,
  settings,
  materialPrices,
  asPage = false,
  embedded = false
}) => {
  const [items, setItems] = useState<PurchaseRequestItem[]>([]);
  const [quotationId, setQuotationId] = useState('');
  const [clientName, setClientName] = useState('');
  const [date, setDate] = useState(new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'));

  const { products, operationOrders } = useAppData();

  const itemNameSuggestions = useMemo(() => {
    const names = new Map<string, string>();

    const addName = (name?: string) => {
      if (!name || !name.trim()) return;
      const normalized = name.trim().toLowerCase();
      if (!names.has(normalized)) names.set(normalized, name.trim());
    };

    order?.items.forEach((item) => addName(item.itemName));
    operationOrders.forEach((o) => o.items.forEach((item) => addName(item.itemName)));
    materialPrices.forEach((mp) => addName(mp.materialName));
    products.forEach((product) => addName(product.name));

    return Array.from(names.values());
  }, [order?.items, materialPrices, products, operationOrders]);

  useEffect(() => {
    if (order && isOpen) {
      setQuotationId(order.quotationId || '');
      setClientName(order.clientName || '');
      
      // Extract items from technical specs or use main items
      const extractedItems: PurchaseRequestItem[] = [];
      order.items.forEach(orderItem => {
        if (orderItem.technicalSpecs) {
          const lines = orderItem.technicalSpecs.split('\n');
          lines.forEach(line => {
            if (line.trim()) {
              const parts = line.split(' | ');
              let qty = 1;
              let name = line.trim();
              let specs = '';
              
              if (parts.length > 1) {
                qty = parseFloat(parts[0]) || 1;
                name = parts.slice(1).join(' | ').trim();
              }
              
              const materialPrice = materialPrices.find(p => p.materialName.toLowerCase() === name.toLowerCase());
              const unitPrice = materialPrice ? materialPrice.price : 0;
              
              extractedItems.push({
                id: generateId(),
                itemName: name,
                quantity: qty,
                unit: '',
                specs: specs,
                isReceived: false,
                unitPrice: unitPrice,
                tax: unitPrice * (settings.defaultTax / 100),
                totalCost: (qty * unitPrice) * (1 + settings.defaultTax / 100)
              });
            }
          });
        }
      });

      if (extractedItems.length === 0) {
        const baseItems = order.items.map(i => {
          const materialPrice = materialPrices.find(p => p.materialName.toLowerCase() === i.itemName.toLowerCase());
          const unitPrice = materialPrice ? materialPrice.price : 0;
          
          return {
            id: generateId(),
            itemName: i.itemName,
            quantity: i.quantity,
            unit: i.unit || '',
            specs: '',
            isReceived: false,
            unitPrice: unitPrice,
            tax: unitPrice * (settings.defaultTax / 100),
            totalCost: (i.quantity * unitPrice) * (1 + settings.defaultTax / 100)
          };
        });
        setItems([...baseItems, {
          id: generateId(),
          itemName: '',
          quantity: 1,
          unit: '',
          specs: '',
          isReceived: false,
          unitPrice: 0,
          tax: 0,
          totalCost: 0
        }]);
      } else {
        setItems([...extractedItems, {
          id: generateId(),
          itemName: '',
          quantity: 1,
          unit: '',
          specs: '',
          isReceived: false,
          unitPrice: 0,
          tax: 0,
          totalCost: 0
        }]);
      }
    }
  }, [order, isOpen]);

  const addItem = () => {
    setItems([...items, {
      id: generateId(),
      itemName: '',
      quantity: 1,
      unit: '',
      specs: '',
      isReceived: false,
      unitPrice: 0,
      tax: 0,
      totalCost: 0
    }]);
  };

  const removeItem = (id: string) => {
    setItems(items.filter(i => i.id !== id));
  };

  const updateItem = (id: string, field: keyof PurchaseRequestItem, value: any) => {
    let updatedItems = items.map(i => i.id === id ? { ...i, [field]: value } : i);
    
    // Auto-fill price and unit if name changed
    if (field === 'itemName') {
      const mp = materialPrices.find(p => p.materialName.toLowerCase() === value.toLowerCase());
      if (mp) {
        updatedItems = updatedItems.map(i => i.id === id ? { 
          ...i, 
          unitPrice: mp.price,
          unit: mp.unit || i.unit,
          tax: (i.quantity * mp.price) * (settings.defaultTax / 100),
          totalCost: (i.quantity * mp.price) * (1 + settings.defaultTax / 100)
        } : i);
      }
    }

    if (field === 'quantity' || field === 'unitPrice') {
       updatedItems = updatedItems.map(i => {
         if (i.id === id) {
           const qty = i.quantity || 0;
           const price = i.unitPrice || 0;
           const tax = (qty * price) * (settings.defaultTax / 100);
           return { ...i, tax, totalCost: (qty * price) + tax };
         }
         return i;
       });
    }
    
    // Auto-add new row if typing in the last item's name
    const itemIndex = items.findIndex(i => i.id === id);
    const isLastItem = itemIndex === items.length - 1;
    
    if (isLastItem && field === 'itemName' && value.trim() !== '') {
      updatedItems.push({
        id: generateId(),
        itemName: '',
        quantity: 1,
        unit: '',
        specs: '',
        isReceived: false,
        unitPrice: 0,
        tax: 0,
        totalCost: 0
      });
    }
    
    setItems(updatedItems);
  };

  const handleSend = () => {
    if (!order) return;
    
    const rawItems = items.filter(item => item.itemName.trim() !== '');
    const mergedItems: PurchaseRequestItem[] = [];
    
    rawItems.forEach(item => {
      const existing = mergedItems.find(v => 
        v.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase() && 
        (v.unit || '').trim().toLowerCase() === (item.unit || '').trim().toLowerCase()
      );
      if (existing) {
        existing.quantity += item.quantity;
        if (item.specs && !existing.specs.includes(item.specs)) {
          existing.specs = existing.specs ? `${existing.specs} | ${item.specs}` : item.specs;
        }
      } else {
        mergedItems.push({ ...item });
      }
    });

    const request: PurchaseRequest = {
      id: generateId(), // This will be replaced by numeric ID in Orders.tsx if needed, but we can pass it
      department: '', // Will be set in Orders.tsx
      items: mergedItems.map(item => ({
        ...item,
        tax: (item.quantity * (item.unitPrice || 0)) * (settings.defaultTax / 100),
        totalCost: (item.quantity * (item.unitPrice || 0)) * (1 + settings.defaultTax / 100)
      })),
      status: 'sent',
      date: date,
      representative: order.representative,
      orderId: order.id,
      orderNumber: order.orderNumber,
      quotationId: quotationId,
      clientName: clientName
    };
    
    onSend(request);
  };

  const content = (
    <motion.div 
      initial={asPage ? { opacity: 0, x: 20 } : { scale: 0.9, opacity: 0, y: -20 }} 
      animate={asPage ? { opacity: 1, x: 0 } : { scale: 1, opacity: 1, y: 0 }} 
      exit={asPage ? { opacity: 0, x: -20 } : { scale: 0.9, opacity: 0, y: -20 }} 
      className={`${asPage ? 'flex w-full flex-1 min-h-0 flex-col gap-3 overflow-hidden bg-[#E6E7EE]' : embedded ? 'w-full p-3 md:p-4 space-y-4 bg-[#E6E7EE]' : 'neu-flat w-full max-w-4xl rounded-[50px] p-12 space-y-8 bg-[#E6E7EE] mb-10'}`}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Header - Only show if not asPage (asPage has its own header in Orders.tsx) */}
      {!asPage && (
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className={`${embedded ? 'p-2 rounded-xl' : 'p-3 rounded-2xl'} neu-inset text-blue-500`}>
              <ShoppingCart size={embedded ? 18 : 28} />
            </div>
            <h2 className={`${embedded ? 'text-lg' : 'text-3xl'} font-black text-gray-700`}>
              {isAr ? 'طلب توريد جديد' : 'New Supply Request'}
            </h2>
          </div>
          <button 
            onClick={onClose} 
            className={`${embedded ? 'p-2 rounded-xl' : 'p-3 rounded-2xl'} neu-button text-gray-400 hover:text-red-500 transition-colors`}
          >
            <X size={embedded ? 18 : 24} />
          </button>
        </div>
      )}

      {/* Top Fields */}
      {!embedded && <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 shrink-0 ${asPage ? 'px-4 pt-3' : 'gap-8'}`}>
        <div className="space-y-2">
          <label className="text-[10px] font-black text-gray-400 uppercase px-4 flex justify-between">
            <span>{isAr ? 'رقم عرض السعر' : 'Quotation Number'}</span>
            <Hash size={12} />
          </label>
          <input 
            type="text"
            className={`w-full ${embedded ? 'p-2.5 rounded-xl text-sm' : 'p-5 rounded-[25px]'} neu-inset outline-none border-none font-black text-blue-600 text-center bg-gray-100/50 cursor-not-allowed`}
            placeholder="...-QT"
            value={quotationId}
            readOnly
          />
        </div>
        <div className="space-y-2">
          <label className="text-[10px] font-black text-gray-400 uppercase px-4 flex justify-between">
            <span>{isAr ? 'اسم العميل' : 'Client Name'}</span>
            <UserIcon size={12} />
          </label>
          <input 
            type="text"
            className={`w-full ${embedded ? 'p-2.5 rounded-xl text-sm' : 'p-5 rounded-[25px]'} neu-inset outline-none border-none font-black text-gray-700 text-center bg-gray-100/50 cursor-not-allowed`}
            placeholder="||||"
            value={clientName}
            readOnly
          />
        </div>
        <div className="space-y-2">
          <label className="text-[10px] font-black text-gray-400 uppercase px-4 flex justify-between">
            <span>{isAr ? 'التاريخ' : 'Date'}</span>
            <Calendar size={12} />
          </label>
          <input 
            type="datetime-local"
            className={`w-full ${embedded ? 'p-2.5 rounded-xl text-sm' : 'p-5 rounded-[25px]'} neu-inset outline-none border-none font-black text-gray-700 text-center bg-gray-100/50 cursor-not-allowed`}
            value={date}
            readOnly
          />
        </div>
      </div>}

      {/* Items Section */}
      <div className={`${embedded ? 'space-y-3 px-1' : 'space-y-6'} ${asPage ? 'flex flex-1 min-h-0 flex-col gap-2 px-4' : ''}`}>
        {!embedded && (
          <div className="flex shrink-0 justify-between items-center px-4">
            <h3 className={`${asPage ? 'text-lg' : 'text-2xl'} font-black text-gray-700`}>
              {isAr ? 'الأصناف المطلوبة' : 'Required Items'}
            </h3>
            <button
              onClick={addItem}
              className="p-2 neu-button rounded-xl text-blue-500 hover:scale-110 transition-transform"
            >
              <Plus size={20} />
            </button>
          </div>
        )}

        <div className={`overflow-x-auto ${embedded ? 'max-h-[320px] overflow-y-auto pr-2 custom-scrollbar scrollbar-right' : asPage ? 'flex-1 min-h-0 overflow-y-auto overscroll-y-contain custom-scrollbar scrollbar-right' : 'max-h-[400px] overflow-y-auto pr-2 custom-scrollbar scrollbar-right'}`}>
          <table className="w-full border-collapse bg-white rounded-2xl overflow-hidden shadow-sm">
            <thead>
              <tr className="sticky top-0 z-10 bg-blue-600 text-white">
                <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-16">#</th>
                <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-24">{isAr ? 'الكمية' : 'Qty'}</th>
                <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-24">{isAr ? 'الوحدة' : 'Unit'}</th>
                <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-right">{isAr ? 'اسم الصنف' : 'Item Name'}</th>
                <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-right">{isAr ? 'المواصفات' : 'Specs'}</th>
                <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-24">{isAr ? 'السعر' : 'Price'}</th>
                <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-24">{isAr ? 'الضريبة' : 'Tax'}</th>
                <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-32">{isAr ? 'الإجمالي' : 'Total'}</th>
                <th className="p-3 text-xs font-black uppercase tracking-wider border border-blue-500/30 text-center w-16"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id || `supply-request-item-${idx}`} className="hover:bg-blue-50/30 transition-colors">
                  <td className="p-2 border border-gray-100 text-center font-bold text-gray-400 text-xs">
                    {idx + 1}
                  </td>
                  <td className="p-1 border border-gray-100">
                    <input 
                      type="number"
                      className="w-full p-2 bg-transparent font-black text-blue-600 border-none outline-none text-center"
                      value={item.quantity}
                      onChange={(e) => updateItem(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                    />
                  </td>
                  <td className="p-1 border border-gray-100">
                    <input 
                      className="w-full p-2 bg-transparent font-black text-gray-500 border-none outline-none text-center"
                      placeholder="..."
                      value={item.unit}
                      onChange={(e) => updateItem(item.id, 'unit', e.target.value)}
                    />
                  </td>
                  <td className="p-1 border border-gray-100">
                    <AutocompleteInput
                      data-row={idx}
                      data-col="itemName"
                      contextName="item"
                      className="w-full p-2 bg-transparent font-black text-gray-700 border-none outline-none text-right"
                      value={item.itemName || ''}
                      onChange={(val) => updateItem(item.id, 'itemName', val)}
                      placeholder={isAr ? 'اسم الصنف...' : 'Item Name...'}
                      suggestions={itemNameSuggestions}
                      isAr={isAr}
                    />
                  </td>
                  <td className="p-1 border border-gray-100">
                    <input 
                      className="w-full p-2 bg-transparent font-bold text-gray-500 border-none outline-none text-right italic"
                      placeholder={isAr ? 'المواصفات...' : 'Specs...'}
                      value={item.specs}
                      onChange={(e) => updateItem(item.id, 'specs', e.target.value)}
                    />
                  </td>
                  <td className="p-1 border border-gray-100">
                    <input 
                      type="number"
                      className="w-full p-2 bg-transparent font-black text-gray-700 border-none outline-none text-center"
                      value={item.unitPrice}
                      onChange={(e) => updateItem(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                    />
                  </td>
                  <td className="p-1 border border-gray-100 text-center font-bold text-gray-400 text-xs">
                    {(item.tax || 0).toLocaleString()}
                  </td>
                  <td className="p-1 border border-gray-100 text-center font-black text-emerald-600 text-xs">
                    {(item.totalCost || 0).toLocaleString()}
                  </td>
                  <td className="p-1 border border-gray-100 text-center">
                    <button 
                      onClick={() => removeItem(item.id)}
                      className="p-2 text-red-400 hover:text-red-600 transition-colors hover:scale-110"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Total Amount Display */}
          <div className={`flex shrink-0 justify-end ${embedded ? 'px-1' : 'px-4'}`}>
            <div className={`neu-inset ${embedded ? 'p-2 rounded-xl gap-2' : 'p-4 rounded-2xl gap-4'} bg-white/50 border border-white flex items-center`}>
            <span className="text-sm font-black text-gray-400 uppercase">
              {isAr ? 'إجمالي الفاتورة' : 'Total Invoice'}
            </span>
            <span className={`${embedded ? 'text-lg' : 'text-2xl'} font-black text-blue-600`}>
              {items.reduce((sum, item) => sum + (item.totalCost || 0), 0).toLocaleString()} {settings.currency}
            </span>
          </div>
        </div>
      </div>


      {/* Footer Buttons */}
      <div className={`flex shrink-0 ${embedded ? 'gap-3 pt-2' : asPage ? 'gap-3 pt-2' : 'gap-8 pt-4'} ${asPage ? 'px-4 pb-3' : ''}`}>
        <button 
          onClick={handleSend}
          className={`flex-1 ${embedded ? 'px-4 py-2 rounded-xl text-sm gap-2' : asPage ? 'px-4 py-3 rounded-xl text-base gap-3' : 'p-6 rounded-[35px] text-2xl gap-4'} neu-button text-gray-700 font-black flex items-center justify-center transition-all hover:scale-[1.02]`}
        >
          <Send size={embedded || asPage ? 18 : 28} />
          {isAr ? 'إرسال الطلب' : 'Send Request'}
        </button>
        <button 
          onClick={onClose}
          className={`flex-1 ${embedded ? 'px-4 py-2 rounded-xl text-sm' : asPage ? 'px-4 py-3 rounded-xl text-base' : 'p-6 rounded-[35px] text-2xl'} neu-button text-gray-700 font-black`}
        >
          {isAr ? 'إلغاء' : 'Cancel'}
        </button>
      </div>
    </motion.div>
  );

  if (asPage || embedded) {
    return isOpen ? content : null;
  }

  return (
    <AnimatePresence>
      <FullPageModal
        isOpen={isOpen}
        onClose={onClose}
        wrapperClassName="items-start justify-center z-[200]"
        backdropClassName="bg-gray-900/60 p-4 backdrop-blur-md overflow-y-auto pt-10"
        contentClassName="max-w-[1000px] overflow-hidden min-h-auto"
      >
        {content}
      </FullPageModal>
    </AnimatePresence>
  );
};
