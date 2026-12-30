import React from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { Calculator } from 'lucide-react';

const SalarySettingsCard: React.FC<{ className?: string; compact?: boolean }> = ({ className = '', compact = false }) => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const cardSpacing = compact ? 'p-2.5 md:p-3 space-y-1.5' : 'p-4 md:p-5 space-y-4';
  const headerSpacing = compact ? 'gap-2 pb-1.5' : 'gap-3 pb-3';
  const iconStyle = compact ? 'rounded-lg p-1.5' : 'rounded-xl p-2';
  const headingSize = compact ? 'text-sm' : 'text-base';
  const gridSpacing = compact ? 'gap-1.5' : 'gap-3';
  const fieldSpacing = compact ? 'space-y-0.5' : 'space-y-1';
  const labelSize = compact ? 'text-[9px]' : 'text-[10px]';
  const inputStyle = compact
    ? 'rounded-lg px-2.5 py-1 text-xs'
    : 'rounded-xl px-3 py-2 text-sm';
  const overtimeInputStyle = compact
    ? 'rounded-lg py-1 pl-8 pr-2.5 text-xs'
    : 'rounded-xl py-2 pl-9 pr-3 text-sm';

  return (
    <section className={`neu-flat rounded-2xl border border-white/60 ${cardSpacing} ${className}`}>
      <div className={`flex items-center border-b border-gray-100 ${headerSpacing}`}>
        <div className={`bg-[#702638]/[0.08] text-[#702638] ${iconStyle}`}>
          <Calculator size={compact ? 16 : 18} />
        </div>
        <h2 className={`${headingSize} font-black text-gray-800`}>{t('salarySettings')}</h2>
      </div>
      <div className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 ${gridSpacing}`}>
        <div className={fieldSpacing}>
          <label className={`px-1 ${labelSize} font-bold text-gray-500`}>{t('daysInMonth')}</label>
          <input
            type="number"
            min="1"
            className={`w-full border border-gray-200/80 bg-white/70 ${inputStyle} font-bold text-gray-700 outline-none transition focus:border-[#702638]/40 focus:ring-2 focus:ring-[#702638]/10`}
            value={settings.daysInMonth || 30}
            onChange={(e) => updateSettings({ daysInMonth: parseInt(e.target.value, 10) || 30 })}
          />
        </div>
        <div className={fieldSpacing}>
          <label className={`px-1 ${labelSize} font-bold text-gray-500`}>{t('workingHoursPerDay')}</label>
          <input
            type="number"
            min="1"
            className={`w-full border border-gray-200/80 bg-white/70 ${inputStyle} font-bold text-gray-700 outline-none transition focus:border-[#702638]/40 focus:ring-2 focus:ring-[#702638]/10`}
            value={settings.workingHoursPerDay || 8}
            onChange={(e) => updateSettings({ workingHoursPerDay: parseInt(e.target.value, 10) || 8 })}
          />
        </div>
        <div className={fieldSpacing}>
          <label className={`px-1 ${labelSize} font-bold text-gray-500`}>{t('overtimeRateRegular')}</label>
          <div className="relative">
            <input
              type="number"
              dir="ltr"
              min="1"
              className={`w-full border border-gray-200/80 bg-white/70 ${overtimeInputStyle} text-right font-extrabold text-gray-700 outline-none transition focus:border-[#702638]/40 focus:ring-2 focus:ring-[#702638]/10`}
              value={settings.overtimeRateRegular || 150}
              onChange={(e) => updateSettings({ overtimeRateRegular: parseInt(e.target.value, 10) || 150 })}
            />
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">%</span>
          </div>
        </div>
        <div className={fieldSpacing}>
          <label className={`px-1 ${labelSize} font-bold text-gray-500`}>{t('overtimeRateHoliday')}</label>
          <div className="relative">
            <input
              type="number"
              dir="ltr"
              min="1"
              className={`w-full border border-gray-200/80 bg-white/70 ${overtimeInputStyle} text-right font-extrabold text-gray-700 outline-none transition focus:border-[#702638]/40 focus:ring-2 focus:ring-[#702638]/10`}
              value={settings.overtimeRateHoliday || 200}
              onChange={(e) => updateSettings({ overtimeRateHoliday: parseInt(e.target.value, 10) || 200 })}
            />
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">%</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default SalarySettingsCard;
