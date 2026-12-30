import React from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { /*Printer as PrinterIcon*/ } from 'lucide-react';
import QuotationTemplatesCard from './QuotationTemplatesCard';
import ProFormaTemplatesCard from './ProFormaTemplatesCard';

const PrintSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const isAr = settings.language === 'ar';

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <QuotationTemplatesCard />
      <ProFormaTemplatesCard />

      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-emerald-600 border-b border-gray-100 pb-3">
          <h2 className="text-lg font-black text-gray-700">{t('printReportSettings')}</h2>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('paperSize')}</label>
              <div className="flex gap-2">
                <button 
                  onClick={() => updateSettings({ printType: 'A4' })}
                  className={`flex-1 p-2.5 rounded-xl font-black text-[9px] transition-all ${settings.printType === 'A4' ? 'neu-inset text-emerald-600' : 'neu-button text-gray-400'}`}
                >
                  A4
                </button>
                <button 
                  onClick={() => updateSettings({ printType: 'Custom' })}
                  className={`flex-1 p-2.5 rounded-xl font-black text-[9px] transition-all ${settings.printType === 'Custom' ? 'neu-inset text-emerald-600' : 'neu-button text-gray-400'}`}
                >
                  {t('manual')}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('printOrientation')}</label>
              <div className="flex gap-2">
                <button 
                  onClick={() => updateSettings({ printOrientation: 'portrait' })}
                  className={`flex-1 p-2.5 rounded-xl font-black text-[9px] transition-all ${settings.printOrientation === 'portrait' ? 'neu-inset text-emerald-600' : 'neu-button text-gray-400'}`}
                >
                  {t('portrait')}
                </button>
                <button 
                  onClick={() => updateSettings({ printOrientation: 'landscape' })}
                  className={`flex-1 p-2.5 rounded-xl font-black text-[9px] transition-all ${settings.printOrientation === 'landscape' ? 'neu-inset text-emerald-600' : 'neu-button text-gray-400'}`}
                >
                  {t('landscape')}
                </button>
              </div>
            </div>

            {settings.printType === 'Custom' && (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('widthMm')}</label>
                  <input 
                    type="number"
                    className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.customPrintWidth || 210}
                    onChange={(e) => updateSettings({ customPrintWidth: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('heightMm')}</label>
                  <input 
                    type="number"
                    className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.customPrintHeight || 297}
                    onChange={(e) => updateSettings({ customPrintHeight: Number(e.target.value) })}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('printHeaderLabel')}</label>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                  <input 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.printHeaderAr || settings.printHeader}
                    onChange={(e) => updateSettings({ printHeaderAr: e.target.value, printHeader: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                  <input 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.printHeaderEn || ''}
                    onChange={(e) => updateSettings({ printHeaderEn: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('printFooterLabel')}</label>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                  <input 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.printFooterAr || settings.printFooter}
                    onChange={(e) => updateSettings({ printFooterAr: e.target.value, printFooter: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                  <input 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.printFooterEn || ''}
                    onChange={(e) => updateSettings({ printFooterEn: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('printAdditionalNotes')}</label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                  <textarea 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[60px]"
                    value={settings.printAdditionalNotesAr || settings.printAdditionalNotes || ''}
                    onChange={(e) => updateSettings({ printAdditionalNotesAr: e.target.value, printAdditionalNotes: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                  <textarea 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[60px]"
                    value={settings.printAdditionalNotesEn || ''}
                    onChange={(e) => updateSettings({ printAdditionalNotesEn: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('termsConditions')}</label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                  <textarea 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[80px]"
                    value={settings.printTermsAr || settings.printTerms}
                    onChange={(e) => updateSettings({ printTermsAr: e.target.value, printTerms: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                  <textarea 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[80px]"
                    value={settings.printTermsEn || ''}
                    onChange={(e) => updateSettings({ printTermsEn: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('printPaymentInfo')}</label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                  <textarea 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[60px]"
                    value={settings.printPaymentInfoAr || settings.printPaymentInfo || ''}
                    onChange={(e) => updateSettings({ printPaymentInfoAr: e.target.value, printPaymentInfo: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                  <textarea 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs min-h-[60px]"
                    value={settings.printPaymentInfoEn || ''}
                    onChange={(e) => updateSettings({ printPaymentInfoEn: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('signature1')}</label>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                  <input 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.printSignature1Ar || settings.printSignature1}
                    onChange={(e) => updateSettings({ printSignature1Ar: e.target.value, printSignature1: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                  <input 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.printSignature1En || ''}
                    onChange={(e) => updateSettings({ printSignature1En: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('signature2')}</label>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase">AR</span>
                  <input 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.printSignature2Ar || settings.printSignature2}
                    onChange={(e) => updateSettings({ printSignature2Ar: e.target.value, printSignature2: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">EN</span>
                  <input 
                    className="flex-1 p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                    value={settings.printSignature2En || ''}
                    onChange={(e) => updateSettings({ printSignature2En: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
};

export default PrintSettingsTab;
