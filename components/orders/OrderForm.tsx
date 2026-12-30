import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useApp, useAppData } from '../../AppContext';
import { compressImageToDataUrl } from '../../utils/imageCompression';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';
import { 
  ArrowLeft, 
  Hash, 
  User as UserIcon, 
  Users, 
  CalendarClock, 
  History, 
  Calendar, 
  Layers, 
  Plus, 
  Trash2, 
  Package,
  Settings,
  StretchHorizontal,
  Check,
  CheckSquare, 
  Square, 
  Edit3, 
  Save,
  Image as ImageIcon,
  Eye,
  ChevronLeft,
  ChevronRight,
  Link2
} from 'lucide-react';
import { OperationOrder, OperationOrderItem, Section } from '../../types';
import { NumberedSpecsInputCompact, AutocompleteInput } from './OrderInputs';
import { DaysLeftIndicator } from './OrderComponents';
import { SectionTasksView } from './SectionTasksView';
import type { PurchaseRequest, PurchaseRequestItem } from '../../types';
import { generateId } from '../../utils';
import { hasDuplicateOrderQuotationId } from '../../src/lib/orderQuotationDuplicates';

interface OrderFormProps {
  isAr: boolean;
  view: 'add' | 'edit';
  setView: (view: 'list' | 'add' | 'edit') => void;
  orderForm: Partial<OperationOrder>;
  setOrderForm: (form: any) => void;
  formErrors: Record<string, boolean>;
  setFormErrors: (errors: any) => void;
  globalSections: string[];
  setGlobalSections: (sections: any) => void;
  sections: Section[];
  handlePrintOrderDetails: (order: OperationOrder) => void;
  handleEmailOrder: (order: OperationOrder) => void;
  handleSendManualUpdate: (order: OperationOrder) => void;
  autoFillCurrentDate: () => void;
  addNewItem: () => void;
  removeItem: (id: string) => void;
  updateItem: (id: string, field: keyof OperationOrderItem, value: any) => void;
  toggleGlobalSection: (sectionName: string) => void;
  setShowSectionTasksModal: (sectionName: string) => void;
  formViewMode: 'modern' | 'excel';
  setFormViewMode: (mode: 'modern' | 'excel') => void;
  handleSaveOrder: (supplyRequestDraft?: PurchaseRequest | null) => void;
  handleExportOrderExcel: (order: Partial<OperationOrder>) => void;
  isSavingOrder?: boolean;
  getSectionDisplayName: (name: string) => string;
  calculateDaysLeft: (deadline: string) => number;
  permission?: 'full' | 'view' | 'none';
  saveFeedback?: { type: 'error' | 'success'; message: string } | null;
  setSaveFeedback?: (feedback: { type: 'error' | 'success'; message: string } | null) => void;
}

export const OrderForm: React.FC<OrderFormProps> = ({
  isAr,
  view,
  setView,
  orderForm,
  setOrderForm,
  formErrors,
  setFormErrors,
  globalSections,
  sections,
  handlePrintOrderDetails,
  handleEmailOrder,
  handleSendManualUpdate,
  autoFillCurrentDate,
  addNewItem,
  removeItem,
  updateItem,
  toggleGlobalSection,
  setShowSectionTasksModal,
  formViewMode,
  setFormViewMode,
  handleSaveOrder,
  handleExportOrderExcel,
  getSectionDisplayName,
  calculateDaysLeft,
  permission = 'full',
  isSavingOrder = false,
  saveFeedback,
  setSaveFeedback
}) => {
  const { t } = useTranslation();
  const { setSubHeaderContent, settings, soundService } = useApp();
  const { operationOrders, salesReps, clients, quotations, materialPrices, products } = useAppData();
  const formContainerRef = useRef<HTMLDivElement>(null);
  const firstOrderQuantityInputRef = useRef<HTMLInputElement>(null);
  const [supplyItems, setSupplyItems] = React.useState<PurchaseRequestItem[]>([
    { id: generateId(), itemName: '', quantity: 1, unit: '', specs: '', isReceived: false, unitPrice: 0, tax: 0, totalCost: 0 },
  ]);
  const [previewImage, setPreviewImage] = React.useState<{ images: string[]; index: number; name: string } | null>(null);
  const [hoveredImage, setHoveredImage] = React.useState<{ src: string; name: string; top: number; left: number } | null>(null);
  const [draggedImage, setDraggedImage] = React.useState<{ src: string; sourceItemId: string } | null>(null);
  const [inlineTaskSection, setInlineTaskSection] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!previewImage || previewImage.images.length < 2) return;

    const handleImageNavigation = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      setPreviewImage(current => {
        if (!current) return current;
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        return { ...current, index: (current.index + direction + current.images.length) % current.images.length };
      });
    };

    window.addEventListener('keydown', handleImageNavigation);
    return () => window.removeEventListener('keydown', handleImageNavigation);
  }, [previewImage]);

  // Enable arrow key navigation
  useArrowNavigation(formContainerRef);

  useEffect(() => {
    if (view !== 'add' || permission !== 'full') return;

    const focusFrame = window.requestAnimationFrame(() => {
      firstOrderQuantityInputRef.current?.focus();
    });

    return () => window.cancelAnimationFrame(focusFrame);
  }, [formViewMode, permission, view]);

  const uniqueStrings = (values: Array<string | undefined | null>) => {
    const entries = new Map<string, string>();
    values.forEach((value) => {
      if (!value || !value.toString().trim()) return;
      const trimmed = value.toString().trim();
      const key = trimmed.toLowerCase();
      if (!entries.has(key)) entries.set(key, trimmed);
    });
    return Array.from(entries.values());
  };

  const itemNameSuggestions = useMemo(() => {
    const names: Array<string | undefined | null> = [];
    operationOrders.forEach(order => {
      order.items.forEach(item => {
        names.push(item.itemName);
      });
    });
    products.forEach(product => {
      names.push(product.name);
    });
    materialPrices.forEach(mp => {
      names.push(mp.materialName);
    });
    return uniqueStrings(names);
  }, [operationOrders, products, materialPrices]);

  const clientSuggestions = useMemo(() => {
    const names: Array<string | undefined | null> = [];
    // From existing orders
    operationOrders.forEach(order => {
      names.push(order.clientName);
    });
    // From registered clients
    clients.forEach(client => {
      names.push(client.name);
    });
    return uniqueStrings(names);
  }, [operationOrders, clients]);

  const latestRepresentativeByClient = useMemo(() => {
    const latestByClient = new Map<string, OperationOrder>();

    operationOrders.forEach(order => {
      const clientKey = order.clientName?.trim().toLocaleLowerCase();
      if (!clientKey || !order.representative?.trim()) return;

      const current = latestByClient.get(clientKey);
      const orderTime = order.registrationTimestamp || Date.parse(order.registrationDate) || 0;
      const currentTime = current
        ? (current.registrationTimestamp || Date.parse(current.registrationDate) || 0)
        : -1;

      if (!current || orderTime >= currentTime) latestByClient.set(clientKey, order);
    });

    return latestByClient;
  }, [operationOrders]);

  const representativeSuggestions = useMemo(() => {
    const names: Array<string | undefined | null> = [];
    // Add from existing orders
    operationOrders.forEach(order => {
      names.push(order.representative);
    });
    // Add from registered sales reps
    salesReps.forEach(rep => {
      names.push(rep.name);
    });
    return uniqueStrings(names);
  }, [operationOrders, salesReps]);

  const unitSuggestions = useMemo(() => {
    const units = new Set<string>();
    operationOrders.forEach(order => {
      order.items.forEach(item => {
        if (item.unit) units.add(item.unit);
      });
    });
    return Array.from(units);
  }, [operationOrders]);

  const matchedQuotation = useMemo(() => {
    const enteredId = (orderForm.quotationId || '').trim();
    if (!enteredId) return null;

    return quotations.find(q => q.quotationNumber === enteredId || q.id === enteredId) || null;
  }, [orderForm.quotationId, quotations]);

  const isDuplicateQuotationId = useMemo(
    () => hasDuplicateOrderQuotationId(orderForm.quotationId, operationOrders, orderForm.id),
    [orderForm.id, orderForm.quotationId, operationOrders]
  );

  useEffect(() => {
    if (matchedQuotation) {
      setOrderForm(prev => ({
        ...prev,
        quotationTotal: matchedQuotation.total ?? 0
      }));
    }
  }, [matchedQuotation, setOrderForm]);

  const specSuggestions = useMemo(() => {
    const specs = new Set<string>();
    operationOrders.forEach(order => {
      order.items.forEach(item => {
        if (item.technicalSpecs) {
          item.technicalSpecs.split('\n').forEach(line => {
            const parts = line.split(' | ');
            const text = parts.length > 1 ? parts.slice(1).join(' | ') : line;
            if (text.trim()) specs.add(text.trim());
          });
        }
      });
    });
    return Array.from(specs);
  }, [operationOrders]);

  const supplyRequestTotal = React.useMemo(() => {
    return supplyItems.reduce((sum, item) => sum + (item.totalCost || 0), 0);
  }, [supplyItems]);

  const getItemImages = (item: OperationOrderItem) => item.images?.length ? item.images : item.image ? [item.image] : [];

  const openItemPreview = (item: OperationOrderItem, imageIndex: number) => {
    const images = getItemImages(item);
    if (images.length > 0) setPreviewImage({ images, index: imageIndex, name: item.itemName || '' });
  };

  const showHoveredImage = (event: React.MouseEvent<HTMLButtonElement>, image: string, name: string) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setHoveredImage({ src: image, name, top: Math.max(8, rect.top - 8), left: rect.right + 10 });
  };

  const handleItemImageChange = (itemId: string, files?: FileList | null) => {
    if (!files?.length || permission === 'view') return;
    const item = orderForm.items?.find(currentItem => currentItem.id === itemId);
    const existingImages = item?.images?.length ? item.images : item?.image ? [item.image] : [];
    const readers = Array.from(files).map(file => compressImageToDataUrl(file));

    Promise.all(readers).then(newImages => {
      const images = [...existingImages, ...newImages];
      updateItem(itemId, 'images', images);
      updateItem(itemId, 'image', images[0]);
    }).catch(() => undefined);
  };

  const handleItemImageRemove = (itemId: string, imageIndex: number) => {
    if (permission === 'view') return;
    const item = orderForm.items?.find(currentItem => currentItem.id === itemId);
    const images = item?.images?.length ? item.images : item?.image ? [item.image] : [];
    const nextImages = images.filter((_, index) => index !== imageIndex);
    updateItem(itemId, 'images', nextImages);
    updateItem(itemId, 'image', nextImages[0] || '');
  };

  const handleImageDragStart = (event: React.DragEvent, itemId: string, image: string) => {
    if (permission === 'view') {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData('text/plain', image);
    setDraggedImage({ src: image, sourceItemId: itemId });
  };

  const handleImageDrop = (event: React.DragEvent, targetItemId: string) => {
    event.preventDefault();
    if (permission === 'view') return;

    const image = draggedImage?.src || event.dataTransfer.getData('text/plain');
    if (!image) return;

    const targetItem = orderForm.items?.find(item => item.id === targetItemId);
    if (!targetItem) return;
    const targetImages = getItemImages(targetItem);
    if (targetImages.includes(image)) return;

    const nextImages = [...targetImages, image];
    updateItem(targetItemId, 'images', nextImages);
    updateItem(targetItemId, 'image', nextImages[0]);
    setDraggedImage(null);
  };

  const handleImageDragEnd = () => setDraggedImage(null);

  const updateSupplyRow = (id: string, patch: Partial<PurchaseRequestItem>) => {
    setSupplyItems((prev) => {
      const itemIndex = prev.findIndex((item) => item.id === id);
      const shouldAppendRow = typeof patch.itemName === 'string' && patch.itemName.trim() !== '' && itemIndex === prev.length - 1;
      const nextItems = prev.map((r) => {
        if (r.id !== id) return r;

      const updated = { ...r, ...patch };
      const itemNameValue = typeof updated.itemName === 'string' ? updated.itemName : r.itemName;
      const quantityValue = Number(updated.quantity || 0);
      const unitPriceValue = Number(updated.unitPrice || 0);

      if (typeof patch.itemName === 'string' && patch.itemName.trim()) {
        const itemKey = patch.itemName.trim().toLocaleLowerCase();
        // A renamed/new item must not inherit the previous row's price.
        updated.unitPrice = 0;
        updated.tax = 0;
        updated.totalCost = 0;
        const previousOrderItem = operationOrders
          .flatMap(order => order.items || [])
          .find(item => item.itemName?.trim().toLocaleLowerCase() === itemKey);
        const matchedProduct = products.find(product => product.name?.trim().toLocaleLowerCase() === itemKey);
        const matchedPrice = materialPrices.find(price => price.materialName?.trim().toLocaleLowerCase() === itemKey);

        if (previousOrderItem) {
          updated.unit = previousOrderItem.unit || updated.unit;
          updated.specs = previousOrderItem.technicalSpecs || updated.specs;
          updated.unitPrice = Number(previousOrderItem.unitPrice ?? 0);
        }

        if (matchedProduct) {
          updated.unit = matchedProduct.unit || updated.unit;
          updated.specs = updated.specs || matchedProduct.description || '';
          updated.unitPrice = Number(matchedProduct.cost ?? matchedProduct.price ?? 0);
        }

        if (matchedPrice) {
          updated.unitPrice = Number(matchedPrice.price || 0);
          updated.unit = matchedPrice.unit || updated.unit;
        }
      }

      const effectivePrice = Number(updated.unitPrice || 0);
      updated.tax = quantityValue * effectivePrice * (settings.defaultTax / 100);
      updated.totalCost = quantityValue * effectivePrice + (updated.tax || 0);

        return updated;
      });

      if (shouldAppendRow) {
        nextItems.push({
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

      return nextItems;
    });
  };

  const removeSupplyRow = (id: string) => {
    setSupplyItems((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const supplyRequestDraft = useMemo<PurchaseRequest | null>(() => {
    const cleaned = supplyItems
      .map((i) => ({
        ...i,
        itemName: (i.itemName || '').trim(),
        quantity: Number(i.quantity || 0),
      }))
      .filter((i) => i.itemName && i.quantity > 0);

    if (cleaned.length === 0) return null;

    return {
      id: '',
      department: '',
      items: cleaned,
      status: 'sent',
      date: new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'),
      representative: orderForm.representative || '',
      orderId: orderForm.id || '',
      orderNumber: orderForm.orderNumber || '',
      quotationId: orderForm.quotationId || '',
      clientName: orderForm.clientName || '',
    };
  }, [supplyItems, orderForm.representative, orderForm.id, orderForm.orderNumber, orderForm.quotationId, orderForm.clientName]);

  const supplyItemNameSuggestions = useMemo(() => {
    return uniqueStrings([
      ...itemNameSuggestions,
      ...materialPrices.map(mp => mp.materialName),
      ...products.map(product => product.name)
    ]);
  }, [itemNameSuggestions, materialPrices, products]);

  const renderAutoAddToProductsCheckbox = (item: OperationOrderItem) => {
    if (!item.itemName?.trim()) return null;

    const checked = item.autoAddToProducts !== false;
    const label = isAr
      ? 'إضافة المنتج تلقائياً إلى مخزن المنتجات والكتالوج'
      : 'Automatically add product to product inventory and catalog';

    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={label}
        title={label}
        disabled={permission === 'view'}
        onClick={() => {
          updateItem(item.id, 'autoAddToProducts', !checked);
          soundService.playActive();
        }}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
          checked ? 'border-blue-600 bg-blue-600 text-white' : 'border-blue-600 bg-white text-transparent'
        }`}
      >
        <Check size={13} strokeWidth={3} />
      </button>
    );
  };

  return (
    <motion.div 
      ref={formContainerRef}
      data-app-table-selection-ignore-descendants={view === 'add' ? 'true' : undefined}
      data-disable-app-table-hover={view === 'add' ? 'true' : undefined}
      initial={{ opacity: 0, y: 20 }} 
      animate={{ opacity: 1, x: 0 }} 
      className={`orders-form space-y-2 pb-10 ${view === 'add' ? 'new-record-form-no-sticky' : ''} ${permission === 'view' ? 'opacity-95' : ''}`}
    >
      <div className={`${formViewMode === 'excel' ? 'p-0 overflow-hidden bg-blue-50' : 'bg-slate-100/90 p-6 rounded-[32px] border border-gray-200/60 shadow-sm'} space-y-4`}>
        {formViewMode === 'excel' && (
          <div className="pb-2">
            <table className="order-details-table w-full border-separate text-right bg-blue-600" style={{ borderSpacing: '0 0.85rem' }} dir={isAr ? 'rtl' : 'ltr'}>
              <tbody>
                <tr className="bg-blue-600 shadow-sm rounded-[32px]">
                  <td className="p-3 bg-blue-600 rounded-l-[28px] w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><UserIcon size={12} /> {t('orders.clientNameLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <AutocompleteInput 
                      suggestions={clientSuggestions}
                      contextName="client"
                      fieldId="order-form-client"
                      entity="customer"
                      data-row="-1"
                      data-col="clientName"
                      className={`w-full bg-transparent outline-none font-bold text-gray-700 text-sm ${formErrors.clientName ? 'text-red-500' : ''}`} 
                      value={orderForm.clientName || ''} 
                      onChange={val => { 
                        if(permission === 'view') return;
                        const clientKey = val.trim().toLocaleLowerCase();
                        const latestOrder = latestRepresentativeByClient.get(clientKey);
                        setOrderForm(prev => ({
                          ...prev,
                          clientName: val,
                          ...(view === 'add' && latestOrder?.representative
                            ? { representative: latestOrder.representative }
                            : {})
                        }));
                        if(formErrors.clientName) setFormErrors({...formErrors, clientName: false}); 
                      }} 
                      placeholder={t('orders.enterClientNamePlaceholder')} 
                      readOnly={permission === 'view'}
                    />
                  </td>
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Users size={12} /> {t('orders.representativeLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <AutocompleteInput 
                      suggestions={representativeSuggestions}
                      contextName="representative"
                      fieldId="order-form-representative"
                      entity="sales-representative"
                      data-row="-1"
                      data-col="representative"
                      className={`w-full bg-transparent outline-none font-bold text-gray-700 text-sm ${formErrors.representative ? 'text-red-500' : ''}`} 
                      value={orderForm.representative || ''} 
                      onChange={val => { if(permission === 'view') return; setOrderForm({...orderForm, representative: val}); if(formErrors.representative) setFormErrors({...formErrors, representative: false}); }} 
                      readOnly={permission === 'view'}
                    />
                  </td>
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Hash size={12} /> {t('orders.quotationNumberLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <div className="flex flex-col gap-1">
                      <input 
                        data-row="-1"
                        data-col="quotationId"
                        className={`w-full bg-transparent outline-none font-black text-gray-700 text-sm ${formErrors.quotationId ? 'text-red-500' : ''}`} 
                        value={orderForm.quotationId || ''} 
                        onChange={e => {
                          if(permission === 'view') return;
                          const value = e.target.value;
                          const matched = quotations.find(q => q.quotationNumber === value || q.id === value) || null;
                          setOrderForm({
                            ...orderForm,
                            quotationId: value,
                            quotationTotal: matched ? (matched.total ?? 0) : (value === '' ? 1 : orderForm.quotationTotal)
                          });
                          if(formErrors.quotationId) setFormErrors({...formErrors, quotationId: false});
                        }} 
                        placeholder="QT-1025" 
                        readOnly={permission === 'view'} 
                      />
                      {isDuplicateQuotationId && (
                        <span className="text-xs font-black text-red-600" role="status" aria-live="polite">
                          {isAr ? 'مكرر' : 'Duplicate'}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Layers size={12} /> {isAr ? 'نوع الطلب' : 'Order Type'}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <select 
                      className={`w-full bg-transparent outline-none font-bold text-gray-700 text-sm ${formErrors.orderType ? 'text-red-500' : ''}`} 
                      value={orderForm.orderType || 'order'} 
                      onChange={e => { 
                        if(permission === 'view') return;
                        setOrderForm({
                          ...orderForm, 
                          orderType: e.target.value as 'order' | 'sample'
                        }); 
                      }} 
                      disabled={permission === 'view'}
                    >
                      <option value="order">{isAr ? 'طلبية' : 'Order'}</option>
                      <option value="sample">{isAr ? 'عينة' : 'Sample'}</option>
                    </select>
                  </td>
                </tr>
                <tr className="bg-blue-600 shadow-sm rounded-[32px]">
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><CalendarClock size={12} /> {t('orders.registrationLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <div className="flex items-center gap-2">
                      <input 
                        data-row="-2"
                        data-col="registrationDate"
                        className={`w-full bg-transparent outline-none font-bold text-gray-600 text-sm ${formErrors.registrationDate ? 'text-red-500' : ''}`} 
                        value={orderForm.registrationDate || ''} 
                        onChange={e => { if(permission === 'view') return; setOrderForm({...orderForm, registrationDate: e.target.value}); if(formErrors.registrationDate) setFormErrors({...formErrors, registrationDate: false}); }} 
                        readOnly={permission === 'view'} 
                      />
                      {permission !== 'view' && (
                        <button onClick={autoFillCurrentDate} className="text-blue-500 hover:scale-110 transition-transform"><History size={14} /></button>
                      )}
                    </div>
                  </td>
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Calendar size={12} /> {t('orders.deadlineLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <div className="flex items-center gap-2">
                      <input 
                        type="date" 
                        data-row="-2"
                        data-col="deadline"
                        className={`flex-1 bg-transparent outline-none font-bold text-gray-700 text-sm ${formErrors.deadline ? 'text-red-500' : ''}`} 
                        value={orderForm.deadline || ''} 
                        onChange={e => { if(permission === 'view') return; setOrderForm({...orderForm, deadline: e.target.value}); if(formErrors.deadline) setFormErrors({...formErrors, deadline: false}); }} 
                        readOnly={permission === 'view'} 
                      />
                      {orderForm.deadline && (
                        <DaysLeftIndicator 
                          isAr={isAr} 
                          deadline={orderForm.deadline} 
                          calculateDaysLeft={calculateDaysLeft} 
                        />
                      )}
                    </div>
                  </td>
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Hash size={12} /> {t('orders.supplyRequestNumberLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <input readOnly className="w-full bg-transparent outline-none font-bold text-gray-400 text-sm cursor-not-allowed" value={orderForm.supplyRequestNumber || ''} placeholder="SR-100" />
                  </td>
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Hash size={12} /> {t('orders.purchaseRequestNumberLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <input readOnly className="w-full bg-transparent outline-none font-bold text-gray-400 text-sm cursor-not-allowed" value={orderForm.purchaseRequestNumber || ''} placeholder="PR-200" />
                  </td>
                </tr>
                <tr className="bg-blue-600 shadow-sm rounded-[32px]">
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Calendar size={12} /> {t('orders.actualDeliveryLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <input readOnly type="date" className="w-full bg-transparent outline-none font-bold text-gray-400 text-sm cursor-not-allowed" value={orderForm.deliveryDate || ''} />
                  </td>
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Hash size={12} /> {t('orders.invoiceNumberLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <input readOnly className="w-full bg-transparent outline-none font-bold text-gray-400 text-sm cursor-not-allowed" value={orderForm.invoiceNumber || ''} placeholder="INV-500" />
                  </td>
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Hash size={12} /> {t('orders.orderNumberLabel')}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <input className="w-full bg-transparent outline-none font-black text-gray-700 text-sm" value={orderForm.orderNumber || ''} readOnly placeholder="1000" />
                  </td>
                  <td className="p-3 bg-blue-600 w-[12.5%] text-[10px] font-black text-white uppercase tracking-wider">
                    <div className="flex items-center gap-2"><Hash size={12} /> {isAr ? 'إجمالي عرض السعر' : 'Total Quotation'}</div>
                  </td>
                  <td className="p-3 border border-gray-200/60 rounded-2xl w-[12.5%] bg-white/90">
                    <input
                      type="number"
                      data-row="-1"
                      data-col="quotationTotal"
                      className={`w-full bg-transparent outline-none font-black text-gray-700 text-sm ${formErrors.quotationTotal ? 'text-red-500' : ''}`}
                      value={orderForm.quotationTotal ?? ''}
                      onChange={e => {
                        const hasAnyItemPrice = (orderForm.items || []).some(item => Number(item.unitPrice || 0) > 0);
                        if(permission === 'view' || Boolean(matchedQuotation) || hasAnyItemPrice) return;
                        const value = e.target.value;
                        setOrderForm({
                          ...orderForm,
                          quotationTotal: value === '' ? undefined : Number(value)
                        });
                      }}
                      placeholder="0"
                      readOnly={permission === 'view' || Boolean(matchedQuotation) || (orderForm.items || []).some(item => Number(item.unitPrice || 0) > 0)}
                      disabled={permission === 'view' || Boolean(matchedQuotation) || (orderForm.items || []).some(item => Number(item.unitPrice || 0) > 0)}
                      step="0.01"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="space-y-2">
          <div className={`${formViewMode === 'excel' ? 'p-0' : 'pb-1'}`}>
            <div className={`w-full ${formViewMode === 'excel' ? 'space-y-0' : 'space-y-1'}`}>
              {formViewMode === 'modern' ? (
                <div className="border border-gray-200/60 rounded-[28px] overflow-hidden bg-slate-100/80 shadow-sm">
                  <table className="w-full border-separate" style={{ borderSpacing: '0 0.75rem' }}>
                    <thead>
                      <tr className="bg-slate-700 text-[10px] font-black text-white uppercase tracking-wider rounded-t-3xl">
                        <th className="p-3 w-10">{t('orders.no')}</th>
                        <th className="p-2 border border-blue-700/40 w-20">{t('orders.quantity')}</th>
                        <th className="p-2 border border-blue-700/40 w-20">{t('orders.unit')}</th>
                        <th className="p-2 border border-blue-700/40 w-20 text-center">{isAr ? 'الصور' : 'Images'}</th>
                        <th className="p-2 border border-blue-700/40 min-w-[180px] text-right">{t('orders.productName')}</th>
                        <th className="p-2 border border-blue-700/40 w-28 text-right">{isAr ? 'سعر المنتج' : 'Product Price'}</th>
                        <th className="p-2 border border-blue-700/40 w-[22%] max-w-[260px] text-right">{t('orders.technicalSpecifications')}</th>
                        {permission !== 'view' && <th className="p-2 border border-blue-700/40 w-20 text-center">{t('orders.actions')}</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {orderForm.items?.map((item, idx) => (
                        <tr key={item.id || `order-item-${idx}`} className="hover:bg-blue-50/30 transition-colors">
                          <td className="p-3 text-center font-black text-gray-500 text-xs">{idx + 1}</td>
                          <td className="p-3">
                            <input 
                              ref={idx === 0 ? firstOrderQuantityInputRef : undefined}
                              type="number" 
                              data-row={idx}
                              data-col="quantity"
                              className={`w-full p-2 rounded-2xl bg-white outline-none font-black text-gray-700 text-center text-xs border border-gray-200 ${formErrors[`item_${item.id}_qty`] ? 'ring-1 ring-red-300' : ''}`} 
                              value={item.quantity ?? 0} 
                              onChange={e => { if(permission === 'view') return; updateItem(item.id, 'quantity', Number(e.target.value)); if(formErrors[`item_${item.id}_qty`]) setFormErrors({...formErrors, [`item_${item.id}_qty`]: false}); }} 
                              readOnly={permission === 'view'}
                            />
                          </td>
                          <td className="p-1 border border-gray-200">
                            <AutocompleteInput 
                              suggestions={unitSuggestions}
                              data-row={idx}
                              data-col="unit"
                              className="w-full p-2 rounded-2xl bg-white outline-none font-bold text-gray-700 text-center text-[10px] border border-gray-200" 
                              value={item.unit || ''} 
                              onChange={val => { if(permission === 'view') return; updateItem(item.id, 'unit', val); }} 
                              placeholder={t('orders.unit')} 
                              readOnly={permission === 'view'}
                            />
                          </td>
                          <td
                            className={`p-1 border border-gray-200 text-center transition-colors ${draggedImage ? 'bg-blue-100/70 ring-1 ring-inset ring-blue-400' : ''}`}
                            onDragOverCapture={event => { if (permission !== 'view') { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } }}
                            onDropCapture={event => { event.stopPropagation(); handleImageDrop(event, item.id); }}
                          >
                            <div className="flex flex-col items-center gap-1">
                              {draggedImage && draggedImage.sourceItemId !== item.id && <span className="w-8 border-t border-dashed border-blue-500" aria-hidden="true" />}
                              <label className={`relative mx-auto flex h-10 w-12 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-blue-300 bg-blue-50/50 ${permission === 'view' ? 'cursor-default' : 'hover:bg-blue-100'}`} title={isAr ? 'إضافة صور للمنتج' : 'Add product images'}>
                                {getItemImages(item)[0] ? <img src={getItemImages(item)[0]} alt="" className="h-full w-full object-cover" /> : <ImageIcon size={16} className="text-blue-500" />}
                                {permission !== 'view' && <input type="file" accept="image/*" multiple className="hidden" onChange={e => handleItemImageChange(item.id, e.target.files)} />}
                              </label>
                              {getItemImages(item).length > 0 && (
                                <div className="flex max-w-[86px] flex-wrap justify-center gap-1">
                                  {getItemImages(item).map((image, imageIndex) => (
                                    <div key={`${item.id}-image-${imageIndex}`} className="flex items-center gap-0.5 rounded border border-blue-100 bg-white p-0.5">
                                      {permission !== 'view' && <button type="button" draggable onDragStart={event => handleImageDragStart(event, item.id, image)} onDragEnd={handleImageDragEnd} className="rounded p-0.5 text-blue-500 hover:bg-blue-50" title={isAr ? 'اسحب لربط الصورة بمنتج آخر' : 'Drag to link this image to another product'} aria-label={isAr ? 'ربط الصورة بمنتج آخر' : 'Link image to another product'}><Link2 size={10} /></button>}
                                      <button type="button" onClick={() => openItemPreview(item, imageIndex)} className="h-5 w-5 overflow-hidden rounded border border-blue-200" title={isAr ? 'معاينة الصورة' : 'Preview image'}>
                                        <img src={image} alt="" className="h-full w-full object-cover" />
                                      </button>
                                      <button type="button" onClick={() => openItemPreview(item, imageIndex)} className="rounded bg-blue-600 p-0.5 text-white" title={isAr ? 'معاينة الصورة' : 'Preview image'}><Eye size={9} /></button>
                                      {permission !== 'view' && <button type="button" onMouseEnter={event => showHoveredImage(event, image, item.itemName || '')} onMouseLeave={() => setHoveredImage(null)} onClick={() => handleItemImageRemove(item.id, imageIndex)} className="rounded bg-red-500 p-0.5 text-white" title={isAr ? 'حذف الصورة' : 'Remove image'}><Trash2 size={9} /></button>}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="p-1 border border-gray-200">
                            <div className="flex min-w-0 items-center gap-1">
                              <AutocompleteInput 
                                data-row={idx}
                                data-col="itemName"
                                contextName="item"
                                className={`w-full min-w-0 flex-1 p-2 rounded-2xl bg-white outline-none font-black text-gray-700 text-xs border border-gray-200 ${formErrors[`item_${item.id}_name`] ? 'ring-1 ring-red-300' : ''}`} 
                                value={item.itemName || ''} 
                                onChange={val => { if(permission === 'view') return; updateItem(item.id, 'itemName', val); if(formErrors[`item_${item.id}_name`]) setFormErrors({...formErrors, [`item_${item.id}_name`]: false}); }} 
                                placeholder={t('orders.productNamePlaceholder')} 
                                suggestions={itemNameSuggestions}
                                isAr={isAr}
                                readOnly={permission === 'view'}
                              />
                              {renderAutoAddToProductsCheckbox(item)}
                            </div>
                          </td>
                          <td className="p-1 border border-gray-200">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              data-row={idx}
                              data-col="unitPrice"
                              className="w-full p-2 rounded-2xl bg-white outline-none font-black text-gray-700 text-xs border border-gray-200 text-center"
                              value={item.unitPrice ?? 0}
                              onChange={e => {
                                if(permission === 'view') return;
                                const nextValue = Number(e.target.value || 0);
                                updateItem(item.id, 'unitPrice', nextValue);
                              }}
                              placeholder="0"
                              readOnly={permission === 'view'}
                            />
                          </td>
                          <td className="p-3">
                            <NumberedSpecsInputCompact 
                              value={item.technicalSpecs} 
                              onChange={(val) => { if(permission === 'view') return; updateItem(item.id, 'technicalSpecs', val); }} 
                              isAr={isAr} 
                              suggestions={specSuggestions}
                              readOnly={permission === 'view'}
                              contextName="spec"
                              className="bg-white rounded-2xl border border-gray-200 p-2"
                            />
                          </td>
                          {permission !== 'view' && (
                            <td className="p-1 border border-gray-200">
                              <div className="flex justify-center gap-1">
                                <button onClick={addNewItem} className="p-2 rounded-2xl bg-white border border-gray-200 text-blue-600 transition-all shadow-sm" title={t('orders.addItem')}>
                                  <Plus size={12} />
                                </button>
                                <button onClick={() => removeItem(item.id)} className="p-2 rounded-2xl bg-white border border-gray-200 text-red-500 transition-all shadow-sm" title={t('orders.delete')}>
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="border border-blue-200 rounded-2xl overflow-hidden bg-white shadow-sm">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-blue-600 text-[10px] font-black text-white uppercase tracking-wider">
                        <th className="border border-blue-700 p-1.5 w-10">{t('orders.no')}</th>
                        <th className="border border-blue-700 p-1.5 w-20 bg-blue-700/50 text-white">{t('orders.quantity')}</th>
                        <th className="border border-blue-700 p-1.5 w-20 bg-blue-700/50 text-white">{t('orders.unit')}</th>
                        <th className="border border-blue-700 p-1.5 w-20 bg-blue-700/50 text-white">{isAr ? 'الصور' : 'Images'}</th>
                        <th className="border border-blue-700 p-1.5 min-w-[180px] bg-blue-700/30 text-white">{t('orders.productName')}</th>
                        <th className="border border-blue-700 p-1.5 w-28 bg-blue-700/20 text-white">{isAr ? 'سعر المنتج' : 'Product Price'}</th>
                        <th className="border border-blue-700 p-1.5 w-[22%] max-w-[260px] bg-blue-700/20 text-white">{t('orders.technicalSpecifications')}</th>
                        {permission !== 'view' && <th className="border border-blue-700 p-1.5 w-20">{t('orders.actions')}</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {orderForm.items?.map((item, idx) => (
                        <tr key={item.id || `order-item-${idx}`} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-blue-50/20'} hover:bg-blue-100/30 transition-colors`}>
                          <td className="border border-blue-100 p-1 text-center font-black text-blue-400 text-[10px]">{idx + 1}</td>
                          <td className="border border-blue-100 p-0 bg-blue-50/20">
                            <input 
                              ref={idx === 0 ? firstOrderQuantityInputRef : undefined}
                              type="number" 
                              data-row={idx}
                              data-col="quantity-excel"
                              className={`w-full p-1.5 bg-transparent outline-none font-black text-blue-600 text-center text-xs border-none focus:bg-white focus:ring-1 focus:ring-blue-400 ${formErrors[`item_${item.id}_qty`] ? 'bg-red-50' : ''}`} 
                              value={item.quantity ?? 0} 
                              onChange={e => { if(permission === 'view') return; updateItem(item.id, 'quantity', Number(e.target.value)); if(formErrors[`item_${item.id}_qty`]) setFormErrors({...formErrors, [`item_${item.id}_qty`]: false}); }} 
                              readOnly={permission === 'view'}
                            />
                          </td>
                          <td className="border border-blue-100 p-0 bg-blue-50/20">
                            <AutocompleteInput 
                              suggestions={unitSuggestions}
                              contextName="unit"
                              data-row={idx}
                              data-col="unit-excel"
                              className="w-full p-1.5 bg-transparent outline-none font-bold text-blue-500 text-center text-[10px] border-none focus:bg-white focus:ring-1 focus:ring-blue-400" 
                              value={item.unit || ''} 
                              onChange={val => { if(permission === 'view') return; updateItem(item.id, 'unit', val); }} 
                              placeholder={t('orders.unit')} 
                              readOnly={permission === 'view'}
                            />
                          </td>
                          <td
                            className={`border border-blue-100 p-1 bg-blue-50/10 text-center transition-colors ${draggedImage ? 'bg-blue-100/70 ring-1 ring-inset ring-blue-400' : ''}`}
                            onDragOverCapture={event => { if (permission !== 'view') { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } }}
                            onDropCapture={event => { event.stopPropagation(); handleImageDrop(event, item.id); }}
                          >
                            <div className="flex flex-col items-center gap-1">
                              {draggedImage && draggedImage.sourceItemId !== item.id && <span className="w-7 border-t border-dashed border-blue-500" aria-hidden="true" />}
                              <label className={`relative mx-auto flex h-8 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-blue-300 bg-blue-50/50 ${permission === 'view' ? 'cursor-default' : 'hover:bg-blue-100'}`} title={isAr ? 'إضافة صور للمنتج' : 'Add product images'}>
                                {getItemImages(item)[0] ? <img src={getItemImages(item)[0]} alt="" className="h-full w-full object-cover" /> : <ImageIcon size={14} className="text-blue-500" />}
                                {permission !== 'view' && <input type="file" accept="image/*" multiple className="hidden" onChange={e => handleItemImageChange(item.id, e.target.files)} />}
                              </label>
                              {getItemImages(item).length > 0 && (
                                <div className="flex max-w-[76px] flex-wrap justify-center gap-1">
                                  {getItemImages(item).map((image, imageIndex) => (
                                    <div key={`${item.id}-image-${imageIndex}`} className="flex items-center gap-0.5 rounded border border-blue-100 bg-white p-0.5">
                                      {permission !== 'view' && <button type="button" draggable onDragStart={event => handleImageDragStart(event, item.id, image)} onDragEnd={handleImageDragEnd} className="rounded p-0.5 text-blue-500 hover:bg-blue-50" title={isAr ? 'اسحب لربط الصورة بمنتج آخر' : 'Drag to link this image to another product'} aria-label={isAr ? 'ربط الصورة بمنتج آخر' : 'Link image to another product'}><Link2 size={9} /></button>}
                                      <button type="button" onClick={() => openItemPreview(item, imageIndex)} className="h-4 w-4 overflow-hidden rounded border border-blue-200" title={isAr ? 'معاينة الصورة' : 'Preview image'}>
                                        <img src={image} alt="" className="h-full w-full object-cover" />
                                      </button>
                                      <button type="button" onClick={() => openItemPreview(item, imageIndex)} className="rounded bg-blue-600 p-0.5 text-white" title={isAr ? 'معاينة الصورة' : 'Preview image'}><Eye size={8} /></button>
                                      {permission !== 'view' && <button type="button" onMouseEnter={event => showHoveredImage(event, image, item.itemName || '')} onMouseLeave={() => setHoveredImage(null)} onClick={() => handleItemImageRemove(item.id, imageIndex)} className="rounded bg-red-500 p-0.5 text-white" title={isAr ? 'حذف الصورة' : 'Remove image'}><Trash2 size={8} /></button>}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="border border-blue-100 p-0 bg-blue-50/10">
                            <div className="flex min-w-0 items-center gap-1">
                              <AutocompleteInput 
                                data-row={idx}
                                data-col="itemName-excel"
                                contextName="item"
                                className={`w-full min-w-0 flex-1 p-1.5 bg-transparent outline-none font-black text-gray-700 text-xs border-none focus:bg-white focus:ring-1 focus:ring-blue-400 ${formErrors[`item_${item.id}_name`] ? 'bg-red-50' : ''}`} 
                                value={item.itemName || ''} 
                                onChange={val => { if(permission === 'view') return; updateItem(item.id, 'itemName', val); if(formErrors[`item_${item.id}_name`]) setFormErrors({...formErrors, [`item_${item.id}_name`]: false}); }} 
                                placeholder={t('orders.productNamePlaceholder')} 
                                suggestions={itemNameSuggestions}
                                isAr={isAr}
                                readOnly={permission === 'view'}
                              />
                              {renderAutoAddToProductsCheckbox(item)}
                            </div>
                          </td>
                          <td className="border border-blue-100 p-0 bg-blue-50/10">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              data-row={idx}
                              data-col="unitPrice-excel"
                              className="w-full p-1.5 bg-transparent outline-none font-black text-blue-600 text-center text-xs border-none focus:bg-white focus:ring-1 focus:ring-blue-400"
                              value={item.unitPrice ?? 0}
                              onChange={e => {
                                if(permission === 'view') return;
                                updateItem(item.id, 'unitPrice', Number(e.target.value || 0));
                              }}
                              placeholder="0"
                              readOnly={permission === 'view'}
                            />
                          </td>
                          <td className="border border-blue-100 p-0 bg-blue-50/5">
                            <NumberedSpecsInputCompact 
                              value={item.technicalSpecs} 
                              onChange={(val) => { if(permission === 'view') return; updateItem(item.id, 'technicalSpecs', val); }} 
                              isAr={isAr} 
                              suggestions={specSuggestions}
                              readOnly={permission === 'view'}
                              contextName="spec"
                              className="bg-transparent border-none p-1.5 focus-within:bg-white focus-within:ring-1 focus-within:ring-blue-400"
                            />
                          </td>
                          {permission !== 'view' && (
                            <td className="border border-blue-100 p-1">
                              <div className="flex justify-center gap-1">
                                <button onClick={addNewItem} className="p-1 text-blue-500 hover:bg-blue-50 rounded-lg transition-all" title={t('orders.addItem')}>
                                  <Plus size={12} />
                                </button>
                                <button onClick={() => removeItem(item.id)} className="p-1 text-red-500 hover:bg-red-50 rounded-lg transition-all" title={t('orders.delete')}>
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className={`${formViewMode === 'excel' ? 'p-2' : 'p-2 rounded-xl'} space-y-2 bg-blue-50/5 mt-2`}>
          <div className="flex flex-wrap gap-2">
            {sections.map(sect => {
              const displayName = getSectionDisplayName(sect.name);
              const isSelected = globalSections.includes(sect.name);
              
              return (
                <div key={sect.id} className="relative group">
                  <div 
                    className={`w-28 h-8 rounded-xl font-black text-[10px] transition-all flex items-center gap-2 px-2 border ${
                      isSelected 
                        ? 'bg-blue-500 text-white border-blue-600 shadow-sm' 
                        : 'bg-white text-gray-400 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <button
                      onClick={() => {
                        if (permission === 'view') return;
                        if (!isSelected) setInlineTaskSection(sect.name);
                        toggleGlobalSection(sect.name);
                        if (formErrors.sections) setFormErrors({...formErrors, sections: false});
                      }}
                      disabled={permission === 'view'}
                      className="flex items-center gap-1.5 hover:scale-110 transition-transform"
                    >
                      {isSelected ? <CheckSquare size={14} className="text-white" /> : <Square size={14} />}
                    </button>
                    
                    <span 
                      onClick={() => isSelected && setInlineTaskSection(sect.name)}
                      className={`cursor-pointer transition-all truncate ${isSelected ? 'hover:text-blue-100 hover:underline' : ''}`}
                      title={isSelected ? t('orders.viewSectionTasks') : ''}
                    >
                      {displayName}
                    </span>
                  </div>
                  {isSelected && permission !== 'view' && (
                    <button 
                      onClick={() => setInlineTaskSection(sect.name)}
                      className="absolute -top-1.5 -right-1.5 w-6 h-6 bg-blue-500 text-white rounded-full flex items-center justify-center shadow-lg hover:scale-110 active:scale-90 transition-all z-10 border-2 border-white"
                      title={t('orders.editTasks')}
                    >
                      <Edit3 size={10} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {inlineTaskSection && globalSections.includes(inlineTaskSection) && (
          <SectionTasksView
            isAr={isAr}
            sectionName={inlineTaskSection}
            orderForm={orderForm}
            setOrderForm={setOrderForm}
            onBack={() => setInlineTaskSection(null)}
            getSectionDisplayName={getSectionDisplayName}
            embedded
          />
        )}

        {view === 'add' && permission !== 'view' && permission !== 'none' && (
          <div className="mt-2 rounded-2xl neu-flat bg-white/45 border border-white/60 p-3 space-y-3">
            <div className="px-1 text-[11px] font-black text-gray-700">
              {isAr ? 'جدول طلب التوريد (يُرسل تلقائياً عند حفظ أمر التشغيل)' : 'Supply request table (auto-sent when saving order)'}
            </div>
            <div className="overflow-x-auto rounded-xl border border-gray-200/70 bg-white/70">
              <table className="w-full border-collapse bg-white rounded-2xl overflow-hidden shadow-sm">
                <thead>
                  <tr className="bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider">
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
                  {supplyItems.map((item, idx) => (
                    <tr key={item.id || `supply-item-${idx}`} className="hover:bg-blue-50/40 transition-colors">
                      <td className="p-2 border border-gray-100 text-center font-bold text-gray-400 text-xs">{idx + 1}</td>
                      <td className="p-1 border border-gray-100">
                        <input
                          type="number"
                          className="w-full p-2 bg-transparent font-black text-blue-600 border-none outline-none text-center"
                          value={item.quantity}
                          onChange={(e) => updateSupplyRow(item.id, { quantity: Number(e.target.value || 0) })}
                        />
                      </td>
                      <td className="p-1 border border-gray-100">
                        <input
                          className="w-full p-2 bg-transparent font-black text-gray-500 border-none outline-none text-center"
                          value={item.unit || ''}
                          onChange={(e) => updateSupplyRow(item.id, { unit: e.target.value })}
                        />
                      </td>
                      <td className="p-1 border border-gray-100">
                        <AutocompleteInput
                          suggestions={supplyItemNameSuggestions}
                          contextName="item"
                          className="w-full p-2 bg-transparent font-black text-gray-700 border-none outline-none text-right"
                          value={item.itemName || ''}
                          onChange={(val) => updateSupplyRow(item.id, { itemName: val })}
                          placeholder={isAr ? 'اسم خامة/صنف...' : 'Material/item name...'}
                          isAr={isAr}
                        />
                      </td>
                      <td className="p-1 border border-gray-100">
                        <input
                          className="w-full p-2 bg-transparent font-bold text-gray-500 border-none outline-none text-right italic"
                          value={item.specs || ''}
                          onChange={(e) => updateSupplyRow(item.id, { specs: e.target.value })}
                          placeholder={isAr ? 'المواصفات...' : 'Specifications...'}
                        />
                      </td>
                      <td className="p-1 border border-gray-100">
                        <input
                          type="number"
                          className="w-full p-2 bg-transparent font-black text-gray-700 border-none outline-none text-center"
                          value={item.unitPrice || 0}
                          onChange={(e) => updateSupplyRow(item.id, { unitPrice: Number(e.target.value || 0) })}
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
                          type="button"
                          onClick={() => removeSupplyRow(item.id)}
                          className="p-2 text-red-500 hover:text-red-600 transition-colors hover:scale-110"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end pt-4">
              <div className="neu-inset p-4 rounded-3xl bg-white/90 border border-blue-100 shadow-sm flex flex-col items-end gap-1 min-w-[220px]">
                <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">
                  {isAr ? 'إجمالي سعر الأصناف' : 'Total Items Price'}
                </span>
                <span className="text-2xl font-black text-blue-600">
                  {supplyRequestTotal.toLocaleString()} {settings.currency}
                </span>
              </div>
            </div>
          </div>
        )}

        {saveFeedback && (
          <div className={`rounded-2xl border px-3 py-2 text-sm font-semibold ${saveFeedback.type === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`} role="alert">
            {saveFeedback.message}
          </div>
        )}

        <div className={`${formViewMode === 'excel' ? 'p-2' : 'flex flex-wrap gap-2 pt-2 border-t border-gray-100'}`}>
          <div className="flex-1 flex gap-2">
            {permission !== 'view' && permission !== 'none' && (
              <button
                type="button"
                onClick={() => handleSaveOrder(supplyRequestDraft)}
                disabled={isSavingOrder}
                aria-label={t('orders.saveAndConfirmOrder')}
                title={t('orders.saveAndConfirmOrder')}
                className={`flex-1 p-3 rounded-xl font-black text-lg flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all ${isSavingOrder ? 'bg-[#d5b58c]/60 text-white cursor-not-allowed' : 'bg-[#d5b58c] text-white hover:bg-[#c3a279]'}`}
              >
                <Save size={20} /> {t('orders.saveAndConfirmOrder')}
              </button>
            )}
            <button onClick={() => setView('list')} className="flex-1 p-3 bg-gray-100 text-gray-500 rounded-xl font-black text-lg hover:bg-gray-200 transition-colors">
              {permission === 'view' ? (isAr ? 'رجوع' : 'Back') : t('orders.cancel')}
            </button>
          </div>
        </div>
      {previewImage && createPortal(
        <div className="fixed inset-0 z-[40000] flex items-center justify-center bg-slate-950/60 p-6 backdrop-blur-sm" onClick={() => setPreviewImage(null)} role="dialog" aria-modal="true">
          <div className="relative max-h-[90vh] max-w-[90vw] rounded-2xl border border-white/70 bg-white p-3 shadow-2xl" onClick={event => event.stopPropagation()}>
            <button type="button" onClick={() => setPreviewImage(null)} className="absolute -right-3 -top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-red-500 text-white shadow-lg hover:bg-red-600" aria-label={isAr ? 'إغلاق الصورة' : 'Close image'}>
              <span className="text-lg leading-none">×</span>
            </button>
            {previewImage.images.length > 1 && <button type="button" onClick={() => setPreviewImage(prev => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : prev)} className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/70 text-white shadow-lg hover:bg-slate-900" aria-label={isAr ? 'الصورة السابقة' : 'Previous image'}><ChevronLeft size={22} /></button>}
            {previewImage.images.length > 1 && <button type="button" onClick={() => setPreviewImage(prev => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : prev)} className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/70 text-white shadow-lg hover:bg-slate-900" aria-label={isAr ? 'الصورة التالية' : 'Next image'}><ChevronRight size={22} /></button>}
            <img src={previewImage.images[previewImage.index]} alt={previewImage.name} className="max-h-[82vh] max-w-[86vw] rounded-xl bg-slate-50 object-contain" />
            <div className="mt-2 text-center text-sm font-black text-slate-700">{previewImage.name}</div>
            {previewImage.images.length > 1 && <div className="text-center text-[10px] font-bold text-slate-400">{previewImage.index + 1} / {previewImage.images.length}</div>}
          </div>
        </div>,
        document.body
      )}
      {hoveredImage && createPortal(
        <div className="pointer-events-none fixed z-[40001] w-44 rounded-xl border border-white/80 bg-white p-1.5 shadow-2xl" style={{ top: hoveredImage.top, left: Math.min(hoveredImage.left, window.innerWidth - 190) }}>
          <img src={hoveredImage.src} alt={hoveredImage.name} className="max-h-44 w-full rounded-lg object-contain" />
          <div className="truncate px-1 pt-1 text-center text-[9px] font-black text-slate-600">{hoveredImage.name}</div>
        </div>,
        document.body
      )}
    </motion.div>
  );
};
