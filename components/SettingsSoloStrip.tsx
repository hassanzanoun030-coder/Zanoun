import React from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../AppContext';
import { LayoutGrid, Settings as SettingsIcon, Lock, Unlock } from 'lucide-react';
import { toast } from 'sonner';

/** شريط علوي ضيق لوضع الإعدادات من مركز الإدارات — بدون TopBar/القائمة الجانبية */
export const SettingsSoloStrip: React.FC = () => {
  const { t } = useTranslation();
  const { settings, setShowModuleHub, setDashboardSoloMode, setHubFocusMode, user } = useApp();
  const h = settings.topBarSize ?? 48;
  const hasAccess = user && (user.role === 'hassan' || user.role === 'manager');

  return (
    <div
      className="shrink-0 z-[65] flex items-center gap-2 px-3 border-b border-gray-200/60 bg-[var(--bg)] shadow-sm print-hidden"
      style={{ height: h, minHeight: h }}
    >
      <button
        type="button"
        onClick={() => {
          if (!hasAccess) {
            toast.error(t('no_permission') || 'No permission');
            return;
          }
          setDashboardSoloMode(false);
          setHubFocusMode(null);
          setShowModuleHub(true);
        }}
        className="flex items-center gap-1.5 text-slate-600 ms-1 me-auto bg-transparent border-0 p-0"
        title={hasAccess ? t('settings') : t('no_permission')}
      >
        <SettingsIcon size={18} className={`shrink-0 ${hasAccess ? 'text-blue-600' : 'text-gray-400'}`} />
        <span className={`text-[11px] font-black truncate max-w-[140px] md:max-w-[220px] ${hasAccess ? '' : 'text-gray-400'}`}>{t('settings')}</span>
        {hasAccess ? <Unlock size={14} className="ms-2 text-emerald-600" /> : <Lock size={14} className="ms-2 text-gray-400" />}
      </button>
      <button
        type="button"
        onClick={() => {
          setDashboardSoloMode(false);
          setHubFocusMode(null);
          setShowModuleHub(true);
        }}
        className="neu-button rounded-xl px-3 py-1.5 flex items-center gap-2 text-[11px] font-black text-slate-700"
      >
        <LayoutGrid size={15} />
        {t('hub_title')}
      </button>
    </div>
  );
};
