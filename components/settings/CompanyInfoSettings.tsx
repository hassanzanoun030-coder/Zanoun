import React from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../AppContext';
import { Box } from 'lucide-react';

const CompanyInfoSettings: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();

  return (
    <section className="neu-flat p-6 rounded-[32px] space-y-6">
      <div className="flex items-center gap-3 text-blue-600 border-b border-gray-100 pb-3">
        <Box size={24} />
        <h2 className="text-lg font-black text-gray-700">{t('companyInfo')}</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('companyName')}</label>
          <input 
            className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
            value={settings.companyName}
            onChange={(e) => updateSettings({ companyName: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{settings.language === 'ar' ? 'شعار الشركة (Slogan)' : 'Company Tagline'}</label>
          <input 
            className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
            value={settings.companyTagline || ''}
            onChange={(e) => updateSettings({ companyTagline: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('taxNumber')}</label>
          <input 
            className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
            value={settings.companyTaxNumber}
            onChange={(e) => updateSettings({ companyTaxNumber: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('phone')}</label>
          <input 
            className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
            value={settings.companyPhone}
            onChange={(e) => updateSettings({ companyPhone: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('companyWhatsApp')}</label>
          <input 
            className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
            value={settings.companyWhatsApp}
            onChange={(e) => updateSettings({ companyWhatsApp: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('companyEmail')}</label>
          <input 
            className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
            value={settings.companyEmail}
            onChange={(e) => updateSettings({ companyEmail: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('companyWebsite')}</label>
          <input 
            className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
            value={settings.companyWebsite}
            onChange={(e) => updateSettings({ companyWebsite: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('address')}</label>
          <input 
            className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
            value={settings.companyAddress}
            onChange={(e) => updateSettings({ companyAddress: e.target.value })}
          />
        </div>
      </div>
    </section>
  );
};

export default CompanyInfoSettings;
