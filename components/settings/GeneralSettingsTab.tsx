import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Globe, CalendarClock, DollarSign, Plus, Trash2, Mail, ShieldCheck, RefreshCw, Image as ImageIcon, Camera, Upload } from 'lucide-react';
import ShiftSettings from '../employees/ShiftSettings';
import CompanyInfoSettings from './CompanyInfoSettings';
import SalarySettingsCard from './SalarySettingsCard';
import { generateId } from '../../utils';
import { toast } from 'sonner';
import { emailService } from '../../src/services/emailService';
import { soundService } from '../../soundService';

const CURRENCY_OPTIONS = [
  { code: 'SAR', nameAr: 'الريال السعودي', nameEn: 'Saudi Riyal' },
  { code: 'EGP', nameAr: 'الجنيه المصري', nameEn: 'Egyptian Pound' },
  { code: 'AED', nameAr: 'الدرهم الإماراتي', nameEn: 'UAE Dirham' },
  { code: 'KWD', nameAr: 'الدينار الكويتي', nameEn: 'Kuwaiti Dinar' },
  { code: 'QAR', nameAr: 'الريال القطري', nameEn: 'Qatari Riyal' },
  { code: 'BHD', nameAr: 'الدينار البحريني', nameEn: 'Bahraini Dinar' },
  { code: 'OMR', nameAr: 'الريال العماني', nameEn: 'Omani Rial' },
  { code: 'JOD', nameAr: 'الدينار الأردني', nameEn: 'Jordanian Dinar' },
  { code: 'USD', nameAr: 'الدولار الأمريكي', nameEn: 'US Dollar' },
  { code: 'EUR', nameAr: 'اليورو', nameEn: 'Euro' },
  { code: 'GBP', nameAr: 'الجنيه الإسترليني', nameEn: 'British Pound' },
  { code: 'CAD', nameAr: 'الدولار الكندي', nameEn: 'Canadian Dollar' },
  { code: 'AUD', nameAr: 'الدولار الأسترالي', nameEn: 'Australian Dollar' },
  { code: 'CHF', nameAr: 'الفرنك السويسري', nameEn: 'Swiss Franc' },
  { code: 'CNY', nameAr: 'اليوان الصيني', nameEn: 'Chinese Yuan' },
  { code: 'JPY', nameAr: 'الين الياباني', nameEn: 'Japanese Yen' },
  { code: 'INR', nameAr: 'الروبية الهندية', nameEn: 'Indian Rupee' },
  { code: 'TRY', nameAr: 'الليرة التركية', nameEn: 'Turkish Lira' },
  { code: 'MAD', nameAr: 'الدرهم المغربي', nameEn: 'Moroccan Dirham' },
  { code: 'IQD', nameAr: 'الدينار العراقي', nameEn: 'Iraqi Dinar' },
];

const GeneralSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const isAr = settings.language === 'ar';
  const [isVerifyingEmail, setIsVerifyingEmail] = useState(false);
  const logoFileInputRef = useRef<HTMLInputElement>(null);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error(t('error'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      updateSettings({ logo: base64 });
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
      toast.success(t('logoUpdated'));
    };
    reader.readAsDataURL(file);
  };

  const [globalShift, setGlobalShift] = useState({ 
    start: settings.globalShiftStart || '08:00', 
    end: settings.globalShiftEnd || '17:00',
    breakStart: settings.globalBreakStart || '12:00',
    breakEnd: settings.globalBreakEnd || '13:00'
  });

  useEffect(() => {
    setGlobalShift({
      start: settings.globalShiftStart,
      end: settings.globalShiftEnd,
      breakStart: settings.globalBreakStart,
      breakEnd: settings.globalBreakEnd
    });
  }, [settings.globalShiftStart, settings.globalShiftEnd, settings.globalBreakStart, settings.globalBreakEnd]);

  const handleSaveGlobalShift = () => {
    updateSettings({ 
      globalShiftStart: globalShift.start,
      globalShiftEnd: globalShift.end,
      globalBreakStart: globalShift.breakStart,
      globalBreakEnd: globalShift.breakEnd
    });
    toast.success(t('settingsSaved'));
  };

  const handleVerifyEmail = async () => {
    setIsVerifyingEmail(true);
    await emailService.verifyEmail(settings, isAr);
    setIsVerifyingEmail(false);
  };

  const daysOfWeek = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-orange-500 border-b border-gray-100 pb-3">
          <ImageIcon size={24} />
          <h2 className="text-lg font-black text-gray-700">{t('branding')}</h2>
        </div>
        
        <div className="flex flex-col items-center gap-4">
          <div className="relative group">
            <motion.div 
              whileHover={{ scale: 1.05 }}
              onClick={() => logoFileInputRef.current?.click()}
              className="w-32 h-32 neu-button rounded-2xl overflow-hidden p-2 cursor-pointer relative shadow-lg border-2 border-white/50 bg-white"
            >
              <img src={settings.logo} alt="Logo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
              <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="text-white" size={20} />
              </div>
            </motion.div>
          </div>

          <div className="w-full space-y-3">
             <button 
              onClick={() => logoFileInputRef.current?.click()}
              className="w-full p-2.5 neu-button rounded-xl text-orange-600 font-black text-[10px] flex items-center justify-center gap-2 transition-all"
             >
               <Upload size={14} /> {t('uploadLogo')}
             </button>
             <input type="file" ref={logoFileInputRef} className="hidden" accept="image/*" onChange={handleLogoChange} />
             
             <div className="space-y-1">
                <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('logoUrl')}</label>
                <input 
                  type="text"
                  className="w-full p-2.5 neu-inset rounded-xl outline-none text-[10px] font-bold border-none text-gray-500"
                  value={settings.logo.startsWith('data:') ? t('uploadedImage') : settings.logo}
                  onChange={(e) => updateSettings({ logo: e.target.value })}
                  placeholder="https://..."
                />
             </div>
          </div>
        </div>
      </section>

      <CompanyInfoSettings />
      
      <section className="neu-flat p-6 rounded-[32px] space-y-4">
        <div className="flex items-center gap-3 text-orange-500 border-b border-gray-100 pb-3">
          <CalendarClock size={24} />
          <h2 className="text-lg font-black text-gray-700">{t('unifiedWorkingHours')}</h2>
        </div>
        <div className="neu-inset p-4 rounded-2xl space-y-6">
          <ShiftSettings 
            globalShift={globalShift}
            setGlobalShift={setGlobalShift}
            handleSaveGlobalShift={handleSaveGlobalShift}
          />

          <div className="pt-4 border-t border-gray-100">
            <div className="flex items-center gap-2 text-orange-600 mb-3">
              <CalendarClock size={18} />
              <h3 className="text-sm font-black text-gray-700">{t('weeklyHolidays')}</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {daysOfWeek.map(day => (
                <button
                  key={day}
                  onClick={() => {
                    const current = settings.weeklyHolidays || [];
                    const updated = current.includes(day) 
                      ? current.filter(d => d !== day)
                      : [...current, day];
                    updateSettings({ weeklyHolidays: updated });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black transition-all ${
                    (settings.weeklyHolidays || []).includes(day)
                      ? 'bg-[#702638] text-white border border-[#702638]'
                      : 'neu-button text-gray-400'
                  }`}
                >
                  {t(`day_${day.toLowerCase()}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100">
            <div className="flex items-center justify-between gap-2 text-orange-600 mb-3">
              <div className="flex items-center gap-2">
                <CalendarClock size={18} />
                <h3 className="text-sm font-black text-gray-700">{t('annualHolidays')}</h3>
              </div>
              <button 
                onClick={() => window.dispatchEvent(new CustomEvent('openAnnualHolidayModal'))}
                className="neu-button p-1.5 rounded-lg text-orange-600"
              >
                <Plus size={14} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(settings.annualHolidays || []).map(holiday => (
                <div key={holiday.id} className="neu-inset p-2 rounded-xl flex items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-black text-gray-700">{holiday.name}</span>
                    <span className="text-[8px] text-gray-400">{holiday.date}</span>
                  </div>
                  <button 
                    onClick={() => {
                      const updated = settings.annualHolidays.filter(h => h.id !== holiday.id);
                      updateSettings({ annualHolidays: updated });
                    }}
                    className="p-1.5 neu-button rounded-lg text-red-500"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <SalarySettingsCard />

      <section className="neu-flat p-6 rounded-[32px] space-y-4">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-3 text-purple-600">
            <CalendarClock size={24} />
            <h2 className="text-lg font-black text-gray-700">{t('annualLeaveSettings')}</h2>
          </div>
          <button 
            onClick={() => {
              const system = prompt(isAr ? 'أدخل اسم نظام العمل:' : 'Enter work system name:');
              if (system) {
                const days = prompt(isAr ? 'أدخل عدد أيام الإجازة السنوية:' : 'Enter annual leave days:');
                if (days && !isNaN(Number(days))) {
                  const updated = { ...(settings.annualLeaveSettings || {}), [system]: Number(days) };
                  updateSettings({ annualLeaveSettings: updated });
                }
              }
            }}
            className="neu-button p-2 rounded-xl text-purple-600 hover:scale-110 transition-transform"
          >
            <Plus size={18} />
          </button>
        </div>
        <p className="text-[10px] font-bold text-gray-400 leading-relaxed">
          {t('annualLeaveSettingsDesc')}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(settings.annualLeaveSettings || {}).map(([system, days]) => (
            <div key={system} className="neu-inset p-4 rounded-2xl space-y-3 group relative">
              <button 
                onClick={() => {
                  const updated = { ...(settings.annualLeaveSettings || {}) };
                  delete updated[system];
                  updateSettings({ annualLeaveSettings: updated });
                }}
                className="absolute top-2 right-2 p-1.5 text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-all"
              >
                <Trash2 size={14} />
              </button>
              <div className="space-y-1">
                <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest">{t('workSystem')}</label>
                <div className="text-xs font-black text-gray-700">{system}</div>
              </div>
              <div className="space-y-1">
                <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest">{t('leaveDays')}</label>
                <input 
                  type="number"
                  className="w-full p-2 bg-white/50 rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                  value={days}
                  onChange={(e) => {
                    const updated = { ...(settings.annualLeaveSettings || {}), [system]: Number(e.target.value) || 0 };
                    updateSettings({ annualLeaveSettings: updated });
                  }}
                />
              </div>
            </div>
          ))}
          {Object.keys(settings.annualLeaveSettings || {}).length === 0 && (
            <div className="col-span-full py-8 text-center text-gray-400 font-bold italic text-xs">
              {t('noRecord')}
            </div>
          )}
        </div>
      </section>

      <section className="neu-flat p-6 rounded-[32px] space-y-4">
        <div className="flex items-center gap-3 text-blue-500 border-b border-gray-100 pb-3">
          <Globe size={20} />
          <h2 className="text-base font-black text-gray-700">{t('locale')}</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('lang')}</label>
            <select 
              className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value as any })}
            >
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('curr')}</label>
            <select
              className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
              value={settings.currency}
              onChange={(e) => updateSettings({ currency: e.target.value })}
            >
              {!CURRENCY_OPTIONS.some(({ code }) => code === settings.currency) && (
                <option value={settings.currency}>{settings.currency}</option>
              )}
              {CURRENCY_OPTIONS.map(({ code, nameAr, nameEn }) => (
                <option key={code} value={code}>
                  {code} - {isAr ? nameAr : nameEn}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('taxPercent')}</label>
            <input 
              type="number"
              className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
              value={settings.defaultTax}
              onChange={(e) => updateSettings({ defaultTax: parseFloat(e.target.value) || 0 })}
            />
          </div>
        </div>
      </section>
    </motion.div>
  );
};

export default GeneralSettingsTab;
