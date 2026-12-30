
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  FileText, 
  User as UserIcon, 
  Users, 
  Hash, 
  Calendar, 
  CalendarClock, 
  History, 
  Plus, 
  Trash2, 
  Save, 
  X, 
  Download, 
  Send,
  DollarSign,
  FileBarChart,
  LayoutGrid,
  Grid3X3,
  StretchHorizontal,
  ChevronRight,
  ChevronLeft
} from 'lucide-react';
import { Quotation, QuotationItem, Client, SalesRep, AppSettings } from '../../types';
import { useApp, useAppData } from '../../AppContext';
import { AutocompleteInput } from '../orders/OrderInputs';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { generateId } from '../../utils';

interface QuotationFormProps {
  isAr: boolean;
  view: 'add' | 'edit';
  setView: (view: 'list' | 'add' | 'edit') => void;
  quotationForm: Partial<Quotation>;
  setQuotationForm: (form: Partial<Quotation>) => void;
  formErrors: Record<string, boolean>;
  setFormErrors: (errors: Record<string, boolean>) => void;
  handleSaveQuotation: () => Promise<void>;
  handleSendToProduction?: (q: Quotation) => Promise<void>;
  isSampleMode?: boolean;
  permission: 'full' | 'view' | 'none';
  formViewMode: 'modern' | 'excel';
  setFormViewMode: (mode: 'modern' | 'excel') => void;
}

export const QuotationForm: React.FC<QuotationFormProps> = ({
  isAr,
  view,
  setView,
  quotationForm,
  setQuotationForm,
  formErrors,
  setFormErrors,
  handleSaveQuotation,
  handleSendToProduction,
  isSampleMode,
  permission,
  formViewMode,
  setFormViewMode
}) => {
  const { t } = useTranslation();
  const { settings } = useApp();
  const { clients, salesReps, quotations, finishedProducts } = useAppData();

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

  const productNameSuggestions = useMemo(() => {
    return uniqueStrings((finishedProducts || []).map(p => `${p.name} | ${p.code} | ${p.sellingPrice || 0} ${settings.currency}`));
  }, [finishedProducts, settings.currency]);

  const clientSuggestions = useMemo(() => {
    const names: Array<string | undefined | null> = [];
    // From existing quotations
    (quotations || []).forEach(q => {
      names.push(q.clientName);
    });
    // From registered clients
    (clients || []).forEach(c => {
      names.push(c.name);
    });
    return uniqueStrings(names);
  }, [quotations, clients]);

  const representativeSuggestions = useMemo(() => {
    const names: Array<string | undefined | null> = [];
    // From existing quotations
    (quotations || []).forEach(q => {
      names.push(q.representative);
    });
    // From registered sales reps
    (salesReps || []).forEach(r => {
      names.push(r.name);
    });
    return uniqueStrings(names);
  }, [quotations, salesReps]);

  const handleRepChange = (val: string) => {
    if (permission === 'view') return;
    
    const rep = salesReps.find(r => r.name === val);
    const updates: any = { representative: val };
    
    if (rep) {
      updates.representativeNumber = rep.id;
      updates.representativePhone = rep.phone1;
    } else {
      // If not found in registered reps, try to find in existing quotations
      const existingQuote = quotations.find(q => q.representative === val);
      if (existingQuote) {
        updates.representativeNumber = existingQuote.representativeNumber;
        updates.representativePhone = existingQuote.representativePhone;
      }
    }
    
    setQuotationForm({ ...quotationForm, ...updates });
    if (formErrors.representative) setFormErrors({ ...formErrors, representative: false });
  };

  useEffect(() => {
    if (view === 'add' && !quotationForm.id) {
      setQuotationForm({
        ...quotationForm,
        notes: isAr ? settings.quotationStandardNotesAr || settings.quotationStandardNotes : settings.quotationStandardNotesEn || settings.quotationStandardNotes,
        terms: isAr ? settings.quotationStandardTermsAr || settings.quotationStandardTerms : settings.quotationStandardTermsEn || settings.quotationStandardTerms,
        paymentInfo: isAr ? settings.quotationStandardPaymentAr || settings.quotationStandardPayment : settings.quotationStandardPaymentEn || settings.quotationStandardPayment,
        items: (quotationForm.items || []).map(item => ({
          ...item,
          unit: isAr ? 'حبه' : 'Piece'
        }))
      });
    }
  }, [isAr, settings, view, quotationForm.id]);

  const autoFillCurrentDate = () => {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    setQuotationForm({ ...quotationForm, date: dateStr });
    if (formErrors.date) setFormErrors({ ...formErrors, date: false });
  };

  const isFullOrderLocked = !!quotationForm.orderNumber;

  const addNewItem = () => {
    if (isFullOrderLocked) {
      toast.error(isAr ? 'لا يمكن إضافة بنود بعد تعميد الطلبية' : 'Cannot add items after approving the order');
      return;
    }
    const newItem: QuotationItem = {
      id: generateId(),
      itemName: '',
      quantity: 1,
      unit: isAr ? 'حبه' : 'Piece',
      price: 0,
      net: 0,
      tax: 0,
      total: 0,
      specifications: ''
    };
    setQuotationForm({
      ...quotationForm,
      items: [...(quotationForm.items || []), newItem]
    });
  };

  const removeItem = (id: string) => {
    if (isFullOrderLocked) {
      toast.error(isAr ? 'لا يمكن حذف بنود بعد تعميد الطلبية' : 'Cannot remove items after approving the order');
      return;
    }
    setQuotationForm({
      ...quotationForm,
      items: (quotationForm.items || []).filter(item => item.id !== id)
    });
  };

  const updateItem = (id: string, updates: Partial<QuotationItem>) => {
    const updatedItems = (quotationForm.items || []).map(item => {
      if (item.id === id) {
        let updated = { ...item, ...updates };

        // Auto-populate from finished products if itemName changes
        if ('itemName' in updates && updates.itemName) {
          let searchName = updates.itemName;
          if (searchName.includes(' | ')) {
            searchName = searchName.split(' | ')[0];
            updated.itemName = searchName;
          }
          const product = finishedProducts.find(p => p.name.toLowerCase() === searchName.toLowerCase());
          if (product) {
            updated.price = product.sellingPrice || 0;
            updated.specifications = product.technicalSpecs || '';
          }
        }

        if ('price' in updates || 'quantity' in updates || 'itemName' in updates) {
          const qty = updated.quantity || 0;
          const price = updated.price || 0;
          updated.net = qty * price;
          updated.tax = updated.net * (settings.defaultTax / 100);
          updated.total = updated.net + updated.tax;
        }
        return updated;
      }
      return item;
    });

    const subtotal = updatedItems.reduce((sum, item) => sum + (item.net || 0), 0);
    const tax = updatedItems.reduce((sum, item) => sum + (item.tax || 0), 0);
    const total = subtotal + tax;

    setQuotationForm({
      ...quotationForm,
      items: updatedItems,
      subtotal,
      tax,
      total
    });
  };

  return (
    <div
      className={`flex-1 flex flex-col h-full bg-gray-50/50 overflow-hidden ${view === 'add' ? 'new-record-form-no-sticky' : ''}`}
      data-app-table-selection-ignore-descendants={view === 'add' ? 'true' : undefined}
      data-disable-app-table-hover={view === 'add' ? 'true' : undefined}
    >
      {/* Form Content */}
      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-7xl mx-auto space-y-8">
          {/* Main Info Section */}
          <div className={`${formViewMode === 'excel' ? 'p-0 overflow-hidden rounded-2xl bg-blue-50/30' : 'bg-white rounded-[40px] p-8'} shadow-sm border border-gray-100 relative overflow-hidden`}>
            {formViewMode === 'modern' && <div className="absolute top-0 left-0 w-2 h-full bg-blue-500" />}
            
            {formViewMode === 'excel' ? (
              <div className="border-b border-blue-200/50">
                <table className={`w-full border-collapse text-right ${view === 'add' ? 'quotation-details-table' : ''}`} dir={isAr ? 'rtl' : 'ltr'}>
                  <tbody>
                    <tr className="border-b border-blue-200/50">
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><UserIcon size={12} /> {isAr ? 'اسم العميل' : 'Client Name'}</div>
                      </td>
                      <td className="border-l border-blue-200/50 p-3 w-[12.5%]">
                        <AutocompleteInput 
                          suggestions={clientSuggestions}
                          contextName="client"
                          className={`w-full bg-transparent outline-none font-bold text-gray-700 text-sm ${formErrors.clientName ? 'text-red-500' : ''}`} 
                          value={quotationForm.clientName || ''} 
                          onChange={val => { 
                            if(permission === 'view') return;
                            setQuotationForm({...quotationForm, clientName: val}); 
                            if(formErrors.clientName) setFormErrors({...formErrors, clientName: false}); 
                          }} 
                          placeholder={isAr ? 'اختر العميل...' : 'Select client...'} 
                          readOnly={permission === 'view'}
                        />
                      </td>
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><Users size={12} /> {isAr ? 'المندوب' : 'Representative'}</div>
                      </td>
                      <td className="border-l border-blue-200/50 p-3 w-[12.5%]">
                        <AutocompleteInput 
                          suggestions={representativeSuggestions}
                          contextName="representative"
                          className={`w-full bg-transparent outline-none font-bold text-gray-700 text-sm ${formErrors.representative ? 'text-red-500' : ''}`} 
                          value={quotationForm.representative || ''} 
                          onChange={handleRepChange} 
                          readOnly={permission === 'view'}
                        />
                      </td>
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><Hash size={12} /> {isAr ? 'رقم عرض السعر' : 'Quotation No.'}</div>
                      </td>
                      <td className="border-l border-blue-200/50 p-3 w-[12.5%]">
                        <input 
                          className="w-full bg-transparent outline-none font-black text-blue-600 text-sm" 
                          value={quotationForm.quotationNumber || ''} 
                          readOnly 
                          placeholder="QT-XXXX" 
                        />
                      </td>
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><Hash size={12} /> {isAr ? 'رقم أمر التشغيل' : 'Order No.'}</div>
                      </td>
                      <td className="p-3 w-[12.5%]">
                        <input 
                          className="w-full bg-transparent outline-none font-black text-blue-600 text-sm" 
                          value={quotationForm.orderNumber || ''} 
                          onChange={() => {}}
                          placeholder="1000" 
                          readOnly
                        />
                      </td>
                    </tr>
                    <tr className="border-b border-blue-200/50">
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><CalendarClock size={12} /> {isAr ? 'تاريخ التسجيل' : 'Registration'}</div>
                      </td>
                      <td className="border-l border-blue-200/50 p-3 w-[12.5%]">
                        <div className="flex items-center gap-2">
                          <input 
                            type="date"
                            className={`w-full bg-transparent outline-none font-bold text-gray-600 text-sm ${formErrors.date ? 'text-red-500' : ''}`} 
                            value={quotationForm.date || ''} 
                            onChange={e => { if(permission === 'view') return; setQuotationForm({...quotationForm, date: e.target.value}); if(formErrors.date) setFormErrors({...formErrors, date: false}); }} 
                            readOnly={permission === 'view'} 
                          />
                          {permission !== 'view' && (
                            <button onClick={autoFillCurrentDate} className="text-blue-500 hover:scale-110 transition-transform"><History size={14} /></button>
                          )}
                        </div>
                      </td>
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><Calendar size={12} /> {isAr ? 'صالح حتى' : 'Valid Until'}</div>
                      </td>
                      <td className="border-l border-blue-200/50 p-3 w-[12.5%]">
                        <input 
                          type="date" 
                          className={`w-full bg-transparent outline-none font-bold text-gray-700 text-sm ${formErrors.validUntil ? 'text-red-500' : ''}`} 
                          value={quotationForm.validUntil || ''} 
                          onChange={e => { if(permission === 'view') return; setQuotationForm({...quotationForm, validUntil: e.target.value}); if(formErrors.validUntil) setFormErrors({...formErrors, validUntil: false}); }} 
                          readOnly={permission === 'view'} 
                        />
                      </td>
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><Hash size={12} /> {isAr ? 'رقم طلب التوريد' : 'Supply Req No.'}</div>
                      </td>
                      <td className="border-l border-blue-200/50 p-3 w-[12.5%]">
                        <input 
                          className="w-full bg-transparent outline-none font-bold text-gray-400 text-sm cursor-not-allowed" 
                          value={quotationForm.supplyRequestNumber || ''} 
                          placeholder="SR-100" 
                          readOnly
                        />
                      </td>
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><Hash size={12} /> {isAr ? 'رقم طلب الشراء' : 'Purchase Req No.'}</div>
                      </td>
                      <td className="p-3 w-[12.5%]">
                        <input 
                          className="w-full bg-transparent outline-none font-bold text-gray-400 text-sm cursor-not-allowed" 
                          value={quotationForm.purchaseRequestNumber || ''} 
                          placeholder="PR-200" 
                          readOnly
                        />
                      </td>
                    </tr>
                    <tr>
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><Calendar size={12} /> {isAr ? 'التسليم المتوقع' : 'Expected Delivery'}</div>
                      </td>
                      <td className="border-l border-blue-200/50 p-3 w-[12.5%]">
                        <input 
                          type="date" 
                          className="w-full bg-transparent outline-none font-bold text-gray-700 text-sm" 
                          value={quotationForm.deliveryDate || ''} 
                          onChange={e => { if(permission === 'view') return; setQuotationForm({...quotationForm, deliveryDate: e.target.value}); }}
                          readOnly={permission === 'view'}
                        />
                      </td>
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><Hash size={12} /> {isAr ? 'رقم الفاتورة' : 'Invoice No.'}</div>
                      </td>
                      <td className="border-l border-blue-200/50 p-3 w-[12.5%]">
                        <input 
                          className="w-full bg-transparent outline-none font-bold text-gray-700 text-sm" 
                          value={quotationForm.invoiceNumber || ''} 
                          onChange={e => { if(permission === 'view') return; setQuotationForm({...quotationForm, invoiceNumber: e.target.value}); }}
                          placeholder="INV-500" 
                          readOnly={permission === 'view'}
                        />
                      </td>
                      <td className="border-l border-blue-200/50 p-3 bg-blue-100/50 w-[12.5%] text-[10px] font-black text-blue-700 uppercase tracking-wider">
                        <div className="flex items-center gap-2"><Hash size={12} /> {isAr ? 'جوال المندوب' : 'Rep Phone'}</div>
                      </td>
                      <td className="p-3 w-[12.5%]">
                        <input 
                          className="w-full bg-transparent outline-none font-bold text-gray-700 text-sm" 
                          value={quotationForm.representativePhone || ''} 
                          onChange={e => { if(permission === 'view') return; setQuotationForm({...quotationForm, representativePhone: e.target.value}); }}
                          placeholder="050XXXXXXX" 
                          readOnly={permission === 'view'}
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <UserIcon size={12} /> {isAr ? 'اسم العميل' : 'Client Name'}
                  </label>
                  <AutocompleteInput 
                    suggestions={clientSuggestions}
                    className={`w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all ${formErrors.clientName ? 'border-red-500' : ''}`}
                    value={quotationForm.clientName || ''}
                    onChange={val => {
                      setQuotationForm({ ...quotationForm, clientName: val });
                      if (formErrors.clientName) setFormErrors({ ...formErrors, clientName: false });
                    }}
                    placeholder={isAr ? 'اختر العميل...' : 'Select client...'}
                    readOnly={permission === 'view'}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Users size={12} /> {isAr ? 'المندوب' : 'Representative'}
                  </label>
                  <AutocompleteInput 
                    suggestions={representativeSuggestions}
                    className={`w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all ${formErrors.representative ? 'border-red-500' : ''}`}
                    value={quotationForm.representative || ''}
                    onChange={handleRepChange}
                    placeholder={isAr ? 'اختر المندوب...' : 'Select representative...'}
                    readOnly={permission === 'view'}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Hash size={12} /> {isAr ? 'جوال المندوب' : 'Rep Phone'}
                  </label>
                  <input 
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all"
                    value={quotationForm.representativePhone || ''}
                    onChange={e => setQuotationForm({ ...quotationForm, representativePhone: e.target.value })}
                    placeholder="050XXXXXXX"
                    readOnly={permission === 'view'}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Hash size={12} /> {isAr ? 'رقم عرض السعر' : 'Quotation No.'}
                  </label>
                  <input 
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-black text-blue-600 outline-none focus:border-blue-500 transition-all"
                    value={quotationForm.quotationNumber || ''}
                    readOnly
                    placeholder="QT-XXXX"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Hash size={12} /> {isAr ? 'رقم أمر التشغيل' : 'Order No.'}
                  </label>
                    <input 
                      className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-black text-blue-600 outline-none focus:border-blue-500 transition-all cursor-not-allowed"
                      value={quotationForm.orderNumber || ''}
                      onChange={() => {}}
                      placeholder="1000"
                      readOnly
                    />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <CalendarClock size={12} /> {isAr ? 'تاريخ التسجيل' : 'Registration Date'}
                  </label>
                  <div className="relative">
                    <input 
                      type="date"
                      className={`w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all ${formErrors.date ? 'border-red-500' : ''}`}
                      value={quotationForm.date || ''}
                      onChange={e => {
                        setQuotationForm({ ...quotationForm, date: e.target.value });
                        if (formErrors.date) setFormErrors({ ...formErrors, date: false });
                      }}
                      readOnly={permission === 'view'}
                    />
                    {permission !== 'view' && (
                      <button 
                        onClick={autoFillCurrentDate}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-500 hover:scale-110 transition-transform"
                      >
                        <History size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Calendar size={12} /> {isAr ? 'صالح حتى' : 'Valid Until'}
                  </label>
                  <input 
                    type="date"
                    className={`w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all ${formErrors.validUntil ? 'border-red-500' : ''}`}
                    value={quotationForm.validUntil || ''}
                    onChange={e => {
                      setQuotationForm({ ...quotationForm, validUntil: e.target.value });
                      if (formErrors.validUntil) setFormErrors({ ...formErrors, validUntil: false });
                    }}
                    readOnly={permission === 'view'}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Hash size={12} /> {isAr ? 'رقم طلب التوريد' : 'Supply Req No.'}
                  </label>
                  <input 
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-400 outline-none cursor-not-allowed"
                    value={quotationForm.supplyRequestNumber || ''}
                    placeholder="SR-100"
                    readOnly
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Hash size={12} /> {isAr ? 'رقم طلب الشراء' : 'Purchase Req No.'}
                  </label>
                  <input 
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-400 outline-none cursor-not-allowed"
                    value={quotationForm.purchaseRequestNumber || ''}
                    placeholder="PR-200"
                    readOnly
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Calendar size={12} /> {isAr ? 'التسليم المتوقع' : 'Expected Delivery'}
                  </label>
                  <input 
                    type="date"
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all"
                    value={quotationForm.deliveryDate || ''}
                    onChange={e => { if(permission === 'view') return; setQuotationForm({...quotationForm, deliveryDate: e.target.value}); }}
                    readOnly={permission === 'view'}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Hash size={12} /> {isAr ? 'رقم الفاتورة' : 'Invoice No.'}
                  </label>
                  <input 
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all"
                    value={quotationForm.invoiceNumber || ''}
                    onChange={e => { if(permission === 'view') return; setQuotationForm({...quotationForm, invoiceNumber: e.target.value}); }}
                    placeholder="INV-500"
                    readOnly={permission === 'view'}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Items Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                  <Grid3X3 size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-800">{isAr ? 'بنود عرض السعر' : 'Quotation Items'}</h3>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{isAr ? 'تفاصيل المنتجات والخدمات المطلوبة' : 'Details of requested products and services'}</p>
                </div>
              </div>
              
              {permission !== 'view' && (
                <button 
                  onClick={addNewItem}
                  className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all flex items-center gap-2 text-xs font-black uppercase tracking-wider active:scale-95"
                >
                  <Plus size={16} />
                  {isAr ? 'إضافة بند' : 'Add Item'}
                </button>
              )}
            </div>

            {formViewMode === 'modern' ? (
              <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-blue-50 border-b border-blue-100 text-[10px] font-black text-blue-900 uppercase tracking-widest">
                      <th className="px-2 py-3 w-8 text-center">#</th>
                      <th className="px-2 py-3 w-12 text-center">{isAr ? 'الكمية' : 'Qty'}</th>
                      <th className="px-2 py-3 w-12 text-center">{isAr ? 'الوحدة' : 'Unit'}</th>
                      <th className="px-3 py-3 min-w-[150px] text-right">{isAr ? 'اسم المنتج' : 'Product Name'}</th>
                      <th className="px-3 py-3 min-w-[180px] text-right">{isAr ? 'المواصفات الفنية' : 'Technical Specs'}</th>
                      <th className="px-2 py-3 w-16 text-center">{isAr ? 'السعر' : 'Price'}</th>
                      <th className="px-2 py-3 w-16 text-center">{isAr ? 'الصافي' : 'Net'}</th>
                      <th className="px-2 py-3 w-16 text-center">{isAr ? 'الضريبة' : 'Tax'}</th>
                      <th className="px-2 py-3 w-20 text-center">{isAr ? 'الإجمالي' : 'Total'}</th>
                      {permission !== 'view' && <th className="px-1 py-3 w-12 text-center">{isAr ? 'إجراءات' : 'Actions'}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {quotationForm.items?.map((item, idx) => (
                      <tr key={item.id || `quotation-item-${idx}`} className="hover:bg-gray-50/30 transition-all">
                        <td className="px-2 py-3 text-center text-xs font-black text-gray-300">{(idx + 1).toString().padStart(2, '0')}</td>
                        <td className="px-2 py-3">
                          <input 
                            type="number"
                            className="w-full bg-transparent outline-none font-black text-blue-600 text-sm text-center"
                            value={item.quantity}
                            onChange={e => { 
                              if(permission === 'view') return; 
                              updateItem(item.id, { quantity: Number(e.target.value) }); 
                            }}
                            readOnly={permission === 'view'}
                          />
                        </td>
                        <td className="px-2 py-3">
                          <input 
                            className="w-full bg-transparent outline-none font-bold text-gray-500 text-xs text-center"
                            value={item.unit}
                            onChange={e => { if(permission === 'view') return; updateItem(item.id, { unit: e.target.value }); }}
                            placeholder={isAr ? 'وحدة' : 'Unit'}
                            readOnly={permission === 'view'}
                          />
                        </td>
                        <td className="px-3 py-3">
                          <AutocompleteInput 
                            className="w-full bg-transparent outline-none font-bold text-gray-700 text-sm"
                            contextName="item"
                            value={item.itemName}
                            onChange={val => { if(permission === 'view') return; updateItem(item.id, { itemName: val }); }}
                            placeholder={isAr ? 'اسم المنتج...' : 'Product name...'}
                            readOnly={permission === 'view'}
                            suggestions={productNameSuggestions}
                            isAr={isAr}
                          />
                        </td>
                        <td className="px-3 py-3 min-w-[180px]">
                          <textarea
                            rows={2}
                            className="w-full min-w-0 min-h-10 resize-y rounded-lg bg-transparent px-2 py-1 text-xs leading-5 text-gray-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-400"
                            value={item.specifications || ''}
                            onChange={e => { if(permission === 'view') return; updateItem(item.id, { specifications: e.target.value }); }}
                            placeholder={isAr ? 'المواصفات الفنية...' : 'Technical specifications...'}
                            readOnly={permission === 'view'}
                          />
                        </td>
                        <td className="px-2 py-3">
                          <input 
                            type="number"
                            className="w-full bg-transparent outline-none font-black text-gray-700 text-sm text-center"
                            value={item.price}
                            onChange={e => { 
                              if(permission === 'view') return; 
                              updateItem(item.id, { price: Number(e.target.value) }); 
                            }}
                            readOnly={permission === 'view'}
                          />
                        </td>
                        <td className="px-2 py-3 text-center text-sm font-bold text-gray-600">
                          {(item.net || 0).toLocaleString()}
                        </td>
                        <td className="px-2 py-3 text-center text-sm font-bold text-gray-400">
                          {(item.tax || 0).toLocaleString()}
                        </td>
                        <td className="px-2 py-3 text-center text-sm font-black text-blue-600">
                          {(item.total || 0).toLocaleString()}
                        </td>
                        {permission !== 'view' && (
                          <td className="px-1 py-3 text-center">
                            <div className="flex justify-center gap-2">
                              <button 
                                onClick={addNewItem}
                                className="p-2 text-gray-300 hover:text-blue-500 transition-all active:scale-90"
                                title={isAr ? 'إضافة بند' : 'Add Item'}
                              >
                                <Plus size={16} />
                              </button>
                              <button 
                                onClick={() => removeItem(item.id)}
                                className="p-2 text-gray-300 hover:text-red-500 transition-all active:scale-90"
                                title={isAr ? 'حذف' : 'Delete'}
                              >
                                <Trash2 size={16} />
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
              <div className="bg-white rounded-2xl border border-blue-100 shadow-sm overflow-hidden">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-blue-100 text-[10px] font-black text-blue-900 uppercase tracking-wider">
                      <th className="border border-blue-200 p-1 w-8">#</th>
                      <th className="border border-blue-200 p-1 w-12 bg-blue-200/50 text-blue-900">{isAr ? 'الكمية' : 'Qty'}</th>
                      <th className="border border-blue-200 p-1 w-12 bg-blue-200/50 text-blue-900">{isAr ? 'الوحدة' : 'Unit'}</th>
                      <th className="border border-blue-200 p-1.5 min-w-[150px] bg-blue-200/30 text-blue-900">{isAr ? 'اسم المنتج' : 'Product Name'}</th>
                      <th className="border border-blue-200 p-1.5 min-w-[180px] bg-blue-200/20 text-blue-900">{isAr ? 'المواصفات الفنية' : 'Technical Specs'}</th>
                      <th className="border border-blue-200 p-1 w-16 bg-blue-200/40 text-blue-900">{isAr ? 'السعر' : 'Price'}</th>
                      <th className="border border-blue-200 p-1 w-16 bg-blue-200/50 text-blue-900">{isAr ? 'الصافي' : 'Net'}</th>
                      <th className="border border-blue-200 p-1 w-16 bg-blue-200/60 text-blue-900">{isAr ? 'الضريبة' : 'Tax'}</th>
                      <th className="border border-blue-200 p-1 w-20 bg-blue-200/70 text-blue-900">{isAr ? 'الإجمالي' : 'Total'}</th>
                      {permission !== 'view' && <th className="border border-blue-200 p-1 w-12">{isAr ? 'إجراءات' : 'Actions'}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {quotationForm.items?.map((item, idx) => (
                      <tr key={item.id || `quotation-item-${idx}`} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-blue-50/20'} hover:bg-blue-100/30 transition-colors`}>
                        <td className="border border-blue-100 p-1 text-center font-black text-blue-400 text-[10px]">{idx + 1}</td>
                        <td className="border border-blue-100 p-0 bg-blue-50/20">
                          <input 
                            type="number" 
                            className="w-full min-w-0 p-1 bg-transparent outline-none font-black text-blue-600 text-center text-xs border-none focus:bg-white focus:ring-1 focus:ring-blue-400" 
                            value={item.quantity ?? 0} 
                            onChange={e => { 
                              if(permission === 'view') return; 
                              updateItem(item.id, { quantity: Number(e.target.value) }); 
                            }} 
                            readOnly={permission === 'view'}
                          />
                        </td>
                        <td className="border border-blue-100 p-0 bg-blue-50/20">
                          <input 
                            className="w-full min-w-0 p-1 bg-transparent outline-none font-bold text-blue-500 text-center text-[10px] border-none focus:bg-white focus:ring-1 focus:ring-blue-400" 
                            value={item.unit || ''} 
                            onChange={e => { if(permission === 'view') return; updateItem(item.id, { unit: e.target.value }); }} 
                            placeholder={isAr ? 'وحدة' : 'Unit'} 
                            readOnly={permission === 'view'}
                          />
                        </td>
                        <td className="border border-blue-100 p-0 bg-blue-50/10">
                          <AutocompleteInput 
                            className="w-full p-1.5 bg-transparent outline-none font-black text-gray-700 text-xs border-none focus:bg-white focus:ring-1 focus:ring-blue-400" 
                            contextName="item"
                            value={item.itemName || ''} 
                            onChange={val => { if(permission === 'view') return; updateItem(item.id, { itemName: val }); }} 
                            placeholder={isAr ? 'اسم المنتج...' : 'Product name...'} 
                            readOnly={permission === 'view'}
                            suggestions={productNameSuggestions}
                            isAr={isAr}
                          />
                        </td>
                        <td className="border border-blue-100 p-0 bg-blue-50/5">
                          <textarea
                            rows={2}
                            className="w-full min-w-0 min-h-10 resize-y bg-transparent p-1.5 text-[11px] leading-5 text-gray-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-400"
                            value={item.specifications || ''}
                            onChange={e => { if(permission === 'view') return; updateItem(item.id, { specifications: e.target.value }); }}
                            placeholder={isAr ? 'المواصفات الفنية...' : 'Technical specifications...'}
                            readOnly={permission === 'view'}
                          />
                        </td>
                        <td className="border border-blue-100 p-0 bg-blue-50/10">
                          <input 
                            type="number" 
                            className="w-full min-w-0 p-1 bg-transparent outline-none font-black text-gray-700 text-center text-xs border-none focus:bg-white focus:ring-1 focus:ring-blue-400" 
                            value={item.price ?? 0} 
                            onChange={e => { 
                              if(permission === 'view') return; 
                              updateItem(item.id, { price: Number(e.target.value) }); 
                            }} 
                            readOnly={permission === 'view'}
                          />
                        </td>
                        <td className="border border-blue-100 p-1 text-center font-bold text-gray-600 text-[10px]">
                          {(item.net || 0).toLocaleString()}
                        </td>
                        <td className="border border-blue-100 p-1 text-center font-bold text-gray-400 text-[10px]">
                          {(item.tax || 0).toLocaleString()}
                        </td>
                        <td className="border border-blue-100 p-1 text-center font-black text-blue-600 text-[10px]">
                          {(item.total || 0).toLocaleString()}
                        </td>
                        {permission !== 'view' && (
                          <td className="border border-blue-100 p-1 text-center">
                            <div className="flex justify-center gap-1">
                              <button onClick={addNewItem} className="p-1 text-blue-500 hover:bg-blue-50 rounded-lg transition-all" title={isAr ? 'إضافة بند' : 'Add Item'}>
                                <Plus size={12} />
                              </button>
                              <button onClick={() => removeItem(item.id)} className="p-1 text-red-500 hover:bg-red-50 rounded-lg transition-all" title={isAr ? 'حذف' : 'Delete'}>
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

          {/* Totals & Notes Section */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-8">
              <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 p-8 space-y-4">
                <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <FileText size={12} /> {isAr ? 'ملاحظات إضافية' : 'Additional Notes'}
                </h3>
                <textarea 
                  className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all min-h-[100px] resize-none"
                  value={quotationForm.notes || ''}
                  onChange={e => setQuotationForm({ ...quotationForm, notes: e.target.value })}
                  placeholder={isAr ? 'اكتب أي ملاحظات هنا...' : 'Write any notes here...'}
                  readOnly={permission === 'view'}
                />
              </div>

              <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 p-8 space-y-4">
                <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <FileBarChart size={12} /> {isAr ? 'الشروط والأحكام' : 'Terms & Conditions'}
                </h3>
                <textarea 
                  className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all min-h-[100px] resize-none"
                  value={quotationForm.terms || ''}
                  onChange={e => setQuotationForm({ ...quotationForm, terms: e.target.value })}
                  placeholder={isAr ? 'اكتب شروط عرض السعر هنا...' : 'Write quotation terms here...'}
                  readOnly={permission === 'view'}
                />
              </div>

              <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 p-8 space-y-4">
                <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <DollarSign size={12} /> {isAr ? 'معلومات الدفع' : 'Payment Information'}
                </h3>
                <textarea 
                  className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-bold text-gray-700 outline-none focus:border-blue-500 transition-all min-h-[100px] resize-none"
                  value={quotationForm.paymentInfo || ''}
                  onChange={e => setQuotationForm({ ...quotationForm, paymentInfo: e.target.value })}
                  placeholder={isAr ? 'اكتب معلومات الدفع هنا...' : 'Write payment info here...'}
                  readOnly={permission === 'view'}
                />
              </div>
            </div>

            <div className="space-y-8">
              <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 p-8 space-y-6">
                <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <DollarSign size={12} /> {isAr ? 'ملخص التكاليف' : 'Cost Summary'}
                </h3>
                
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-gray-400 uppercase">{isAr ? 'المجموع الفرعي' : 'Subtotal'}</span>
                    <span className="text-sm font-black text-gray-700">{(quotationForm.subtotal || 0).toLocaleString()} {settings.currency}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-gray-400 uppercase">{isAr ? `الضريبة (${settings.defaultTax}%)` : `Tax (${settings.defaultTax}%)`}</span>
                    <span className="text-sm font-black text-gray-700">{(quotationForm.tax || 0).toLocaleString()} {settings.currency}</span>
                  </div>
                  <div className="h-px bg-gray-50" />
                  <div className="flex justify-between items-center pt-2">
                    <span className="text-sm font-black text-gray-800 uppercase">{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                    <span className="text-xl font-black text-blue-600">{(quotationForm.total || 0).toLocaleString()} {settings.currency}</span>
                  </div>
                </div>
              </div>

              {view === 'edit' && (
                <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 p-8 space-y-4">
                  <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Send size={12} /> {isAr ? 'حالة العرض' : 'Quotation Status'}
                  </h3>
                  <select 
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 text-sm font-black text-gray-700 outline-none focus:border-blue-500 transition-all appearance-none"
                    value={quotationForm.status}
                    onChange={e => setQuotationForm({ ...quotationForm, status: e.target.value as any })}
                    disabled={permission === 'view'}
                  >
                    <option value="pending">{isAr ? 'منتظره' : 'Pending'}</option>
                    <option value="approved">{isAr ? 'معتمد' : 'Approved'}</option>
                    <option value="rejected">{isAr ? 'غير معتمد' : 'Rejected'}</option>
                    <option value="in_factory">{isAr ? 'داخل المصنع' : 'In Factory'}</option>
                    <option value="produced">{isAr ? 'تم الانتاج' : 'Produced'}</option>
                    <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
                    <option value="sent">{isAr ? 'تم الإرسال' : 'Sent'}</option>
                    <option value="accepted">{isAr ? 'مقبول' : 'Accepted'}</option>
                    <option value="expired">{isAr ? 'منتهي' : 'Expired'}</option>
                  </select>
                </div>
              )}

              {isSampleMode && permission !== 'view' && handleSendToProduction && (
                <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 p-8 space-y-4">
                  <button
                    onClick={async () => {
                      // First save the current state of the quotation
                      await handleSaveQuotation();
                      // Then send to production
                      if (quotationForm.id) {
                        const currentQuotation = quotations.find(q => q.id === quotationForm.id);
                        if (currentQuotation) {
                          await handleSendToProduction(currentQuotation);
                        }
                      }
                    }}
                    className="w-full py-4 bg-orange-600 text-white rounded-2xl hover:bg-orange-700 transition-all shadow-lg flex items-center justify-center gap-3 active:scale-95 group"
                  >
                    <div className="p-2 bg-white/20 rounded-xl group-hover:rotate-12 transition-transform">
                      <Send size={20} />
                    </div>
                    <span className="text-sm font-black uppercase tracking-wider">
                      {isAr ? 'إرسال للإنتاج (عينة)' : 'Send to Production (Sample)'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
