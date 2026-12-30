import React, { useState } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  FileText, 
  Check, 
  Eye, 
  Settings2, 
  Info,
  X,
  Save,
  Type
} from 'lucide-react';
import { FullPageModal } from '../common/FullPageModal';
import { PrintView } from '../PrintViews';
import { toast } from 'sonner';
import CustomDocumentTemplateManager from './CustomDocumentTemplateManager';

const templates = [
  { id: 2, name: 'Elegant', nameAr: 'الأنيق', primary: '#702638', secondary: '#c9a66b' },
  { id: 6, name: 'Creative', nameAr: 'الإبداعي', primary: '#702638', secondary: '#c9a66b' },
  { id: 9, name: 'Zanoun', nameAr: 'زانون', primary: '#702638', secondary: '#c9a66b' },
  { id: 10, name: 'Executive', nameAr: 'تنفيذي', primary: '#702638', secondary: '#c9a66b' },
  { id: 11, name: 'Ledger', nameAr: 'دفتر الحسابات', primary: '#702638', secondary: '#c9a66b' },
  { id: 12, name: 'Majlis', nameAr: 'مجلس', primary: '#702638', secondary: '#c9a66b' },
  { id: 13, name: 'Prestige', nameAr: 'ملكي', primary: '#702638', secondary: '#c9a66b' },
  { id: 14, name: 'Horizon', nameAr: 'الأفق', primary: '#702638', secondary: '#c9a66b' },
  { id: 15, name: 'Heritage', nameAr: 'تراثي', primary: '#702638', secondary: '#c9a66b' },
  { id: 16, name: 'Signature', nameAr: 'التوقيع', primary: '#702638', secondary: '#c9a66b' },
];

const mockQuotation = {
  id: 'template-preview',
  quotationNumber: 'QUO-2025-001',
  clientName: 'شركة الأمل للتجارة',
  clientAddress: 'الرياض، المملكة العربية السعودية',
  clientPhone: '+966 50 000 0000',
  clientEmail: 'info@example.com',
  date: '2025-01-15',
  validUntil: '2025-02-15',
  items: [
    { id: '1', itemName: 'منتج تجريبي أ', quantity: 5, unit: 'قطعة', price: 100, net: 500, tax: 75, total: 575 },
    { id: '2', itemName: 'خدمة استشارية ب', quantity: 1, unit: 'خدمة', price: 1500, net: 1500, tax: 225, total: 1725 },
  ],
  subtotal: 2000,
  tax: 300,
  total: 2300,
  status: 'draft',
  notes: 'هذه ملاحظات تجريبية تظهر في القالب لمعاينة الشكل النهائي.',
  terms: 'الشروط والأحكام القياسية تطبق على هذا العرض.',
  createdAt: new Date().toISOString(),
} as any;

const QuotationTemplatesCard: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings, isAr, clearDefaultDocumentTemplate, documentTemplates } = useApp();
  const [showDataModal, setShowDataModal] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<number | null>(null);
  const hasCustomDefault = documentTemplates.some((template) => template.type === 'quotation' && template.status === 'active' && template.isDefault && template.metadata?.customPdfTemplate === true);

  const handleSelectTemplate = async (id: number) => {
    try {
      await clearDefaultDocumentTemplate('quotation');
      await updateSettings({ quotationTemplate: id });
      toast.success(isAr ? 'تم اختيار القالب بنجاح' : 'Template selected successfully');
    } catch (error) {
      console.error('Could not select built-in quotation template', error);
      toast.error(isAr ? 'تعذر اختيار القالب' : 'Could not select the template');
    }
  };

  return (
    <section className="neu-flat p-6 rounded-[32px] space-y-6">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div className="flex items-center gap-3 text-blue-600">
          <FileText size={24} />
          <h2 className="text-lg font-black text-gray-700">{isAr ? 'قوالب عروض الأسعار' : 'Quotation Templates'}</h2>
        </div>
        <button 
          onClick={() => setShowDataModal(true)}
          className="neu-button p-2 rounded-xl text-blue-500 hover:text-blue-600 transition-all"
          title={isAr ? 'بيانات الفاتورة القياسية' : 'Standard Invoice Data'}
        >
          <Settings2 size={20} />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {templates.map((tpl) => (
          <div 
            key={tpl.id}
            className={`relative group cursor-pointer rounded-2xl p-4 transition-all ${
              settings.quotationTemplate === tpl.id && !hasCustomDefault ? 'neu-inset' : 'neu-button'
            }`}
            onClick={() => handleSelectTemplate(tpl.id)}
          >
            <div className="aspect-[3/4] rounded-xl overflow-hidden mb-3 relative bg-gray-50 border border-gray-100">
              {/* Mini Preview Representation */}
              <div className="absolute inset-0 p-2 flex flex-col gap-1">
                <div style={{ backgroundColor: tpl.primary }} className="h-2 w-1/2 rounded-full mb-1" />
                <div className="h-1 w-full bg-gray-200 rounded-full" />
                <div className="h-1 w-full bg-gray-200 rounded-full" />
                <div className="h-1 w-3/4 bg-gray-200 rounded-full mb-2" />
                <div className="flex-1 grid grid-cols-3 gap-1">
                   <div className="bg-gray-100 rounded-sm" />
                   <div className="bg-gray-100 rounded-sm" />
                   <div style={{ backgroundColor: tpl.primary, opacity: 0.2 }} className="rounded-sm" />
                </div>
                <div style={{ backgroundColor: tpl.secondary }} className="h-2 w-1/3 self-end rounded-full mt-2" />
              </div>

              {/* Hover Actions */}
              <div className="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewTemplate(tpl.id);
                  }}
                  className="p-2 bg-white rounded-full shadow-lg text-blue-600 hover:scale-110 transition-transform"
                >
                  <Eye size={16} />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-gray-500 truncate">{isAr ? tpl.nameAr : tpl.name}</span>
              {settings.quotationTemplate === tpl.id && !hasCustomDefault && (
                <div className="bg-emerald-500 text-white p-0.5 rounded-full">
                  <Check size={10} />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <CustomDocumentTemplateManager type="quotation" />

      {/* Standard Data Modal */}
      <AnimatePresence>
        {showDataModal && (
          <FullPageModal
            isOpen={showDataModal}
            onClose={() => setShowDataModal(false)}
            wrapperClassName="items-center justify-center z-[60]"
            backdropClassName="bg-black/20 backdrop-blur-sm p-4"
            contentClassName="max-w-lg overflow-hidden"
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="neu-flat w-full rounded-[32px] overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white/50">
                <div className="flex items-center gap-3 text-blue-600">
                  <Settings2 size={24} />
                  <h3 className="font-black text-gray-700">{isAr ? 'بيانات الفاتورة القياسية' : 'Standard Invoice Data'}</h3>
                </div>
                <button onClick={() => setShowDataModal(false)} className="neu-button p-2 rounded-xl text-gray-400">
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'ملاحظات قياسية' : 'Standard Notes'}</label>
                  <div className="grid grid-cols-1 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                        <textarea 
                          className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[60px]"
                          value={settings.quotationStandardNotesAr || settings.quotationStandardNotes || ''}
                          onChange={(e) => updateSettings({ quotationStandardNotesAr: e.target.value, quotationStandardNotes: e.target.value })}
                          placeholder={isAr ? 'تظهر في قسم الملاحظات...' : 'Appears in notes section...'}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                        <textarea 
                          className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[60px]"
                          value={settings.quotationStandardNotesEn || ''}
                          onChange={(e) => updateSettings({ quotationStandardNotesEn: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'الشروط والأحكام' : 'Terms & Conditions'}</label>
                  <div className="grid grid-cols-1 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                        <textarea 
                          className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[80px]"
                          value={settings.quotationStandardTermsAr || settings.quotationStandardTerms}
                          onChange={(e) => updateSettings({ quotationStandardTermsAr: e.target.value, quotationStandardTerms: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                        <textarea 
                          className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[80px]"
                          value={settings.quotationStandardTermsEn || ''}
                          onChange={(e) => updateSettings({ quotationStandardTermsEn: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'معلومات الدفع' : 'Payment Info'}</label>
                  <div className="grid grid-cols-1 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                        <textarea 
                          className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[60px]"
                          value={settings.quotationStandardPaymentAr || settings.quotationStandardPayment || ''}
                          onChange={(e) => updateSettings({ quotationStandardPaymentAr: e.target.value, quotationStandardPayment: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                        <textarea 
                          className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[60px]"
                          value={settings.quotationStandardPaymentEn || ''}
                          onChange={(e) => updateSettings({ quotationStandardPaymentEn: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'تذييل الصفحة' : 'Footer Text'}</label>
                  <div className="grid grid-cols-1 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                        <input 
                          className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                          value={settings.quotationStandardFooterAr || settings.quotationStandardFooter}
                          onChange={(e) => updateSettings({ quotationStandardFooterAr: e.target.value, quotationStandardFooter: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                        <input 
                          className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                          value={settings.quotationStandardFooterEn || ''}
                          onChange={(e) => updateSettings({ quotationStandardFooterEn: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{isAr ? 'حجم الخط' : 'Font Size'}</label>
                  <div className="flex items-center gap-3">
                    <div className="neu-inset p-2 rounded-xl text-blue-600">
                      <Type size={16} />
                    </div>
                    <input 
                      type="number"
                      className="flex-1 p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                      value={settings.quotationFontSize || 12}
                      onChange={(e) => updateSettings({ quotationFontSize: Number(e.target.value) })}
                      min="8"
                      max="24"
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 bg-gray-50/50 flex justify-end">
                <button 
                  onClick={() => setShowDataModal(false)}
                  className="neu-button px-6 py-2.5 rounded-xl text-emerald-600 font-black text-xs flex items-center gap-2"
                >
                  <Save size={16} /> {isAr ? 'حفظ' : 'Save'}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}
      </AnimatePresence>

      {/* Preview Modal */}
      <AnimatePresence>
        {previewTemplate !== null && (
          <FullPageModal
            isOpen={previewTemplate !== null}
            onClose={() => setPreviewTemplate(null)}
            wrapperClassName="items-center justify-center z-[70] p-4"
            backdropClassName="bg-black/40 backdrop-blur-md"
            contentClassName="bg-white w-full max-w-2xl rounded-[40px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="bg-white w-full max-w-2xl rounded-[40px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b flex items-center justify-between">
                <h3 className="font-black text-gray-700">
                  {isAr
                    ? `معاينة قالب ${templates.find((template) => template.id === previewTemplate)?.nameAr || ''}`
                    : `Preview ${templates.find((template) => template.id === previewTemplate)?.name || 'Template'}`}
                </h3>
                <button onClick={() => setPreviewTemplate(null)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-auto p-8 bg-gray-100 flex justify-center">
                <div className="origin-top scale-[0.4] transform-gpu">
                  <PrintView
                    isAr={isAr}
                    type="quotation"
                    data={mockQuotation}
                    forceQuotation
                    quotationTemplateOverride={previewTemplate}
                  />
                </div>
              </div>

              <div className="p-6 border-t flex justify-center">
                <button 
                  onClick={() => {
                    handleSelectTemplate(previewTemplate!);
                    setPreviewTemplate(null);
                  }}
                  className="neu-button px-8 py-3 rounded-2xl text-blue-600 font-black flex items-center gap-2"
                >
                  <Check size={20} /> {isAr ? 'اختيار هذا القالب' : 'Select This Template'}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}
      </AnimatePresence>
    </section>
  );
};

export default QuotationTemplatesCard;
