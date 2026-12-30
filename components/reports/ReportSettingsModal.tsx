import React, { useState, useEffect } from 'react';
import { X, Settings, Mail, Clock, Save, CheckCircle, Users, BellOff, Plus, Trash2 } from 'lucide-react';
import ManagerEmailToggle from '../ManagerEmailToggle';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData } from '../../AppContext';
import { FullPageModal } from '../common/FullPageModal';

interface ReportSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ReportSettingsModal: React.FC<ReportSettingsModalProps> = ({
  isOpen,
  onClose
}) => {
  const { t } = useTranslation();
  const { settings, updateSettings, isAr, setShowManagersModal } = useApp();
  const { employees } = useAppData();
  
  const [localSettings, setLocalSettings] = useState({
    enabled: settings.automaticReportsEnabled || false,
    managerEmail: settings.reportManagerEmail || '',
    time: settings.reportScheduleTime || '08:00',
    linkedEmails: settings.linkedEmails?.['reports'] || []
  });
  
  const [customEmail, setCustomEmail] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setLocalSettings({
        enabled: settings.automaticReportsEnabled || false,
        managerEmail: settings.reportManagerEmail || '',
        time: settings.reportScheduleTime || '08:00',
        linkedEmails: settings.linkedEmails?.['reports'] || []
      });
      setCustomEmail('');
    }
  }, [isOpen, settings]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const newLinkedEmails = { ...(settings.linkedEmails || {}) };
      newLinkedEmails['reports'] = localSettings.linkedEmails;

      await updateSettings({
        automaticReportsEnabled: localSettings.enabled,
        reportManagerEmail: localSettings.managerEmail,
        reportScheduleTime: localSettings.time,
        linkedEmails: newLinkedEmails
      });
      setShowSuccess(true);
      setTimeout(() => {
        setShowSuccess(false);
        onClose();
      }, 1500);
    } catch (error) {
      console.error('Error saving report settings:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const allManagers = React.useMemo(() => {
    const list = [
      { name: settings.generalManagerName, email: settings.generalManagerEmail, role: isAr ? 'المدير العام' : 'General Manager' },
      { name: settings.executiveManagerName, email: settings.executiveManagerEmail, role: isAr ? 'المدير التنفيذي' : 'Executive Manager' },
      { name: settings.planningManagerName, email: settings.planningManagerEmail, role: isAr ? 'مدير التخطيط' : 'Planning Manager' },
      { name: settings.financialManagerName, email: settings.financialManagerEmail, role: isAr ? 'المدير المالي' : 'Financial Manager' },
      { name: settings.accountsManagerName, email: settings.accountsManagerEmail, role: isAr ? 'مدير الحسابات' : 'Accounts Manager' },
      { name: settings.costAccountantName, email: settings.costAccountantEmail, role: isAr ? 'محاسب التكاليف' : 'Cost Accountant' },
      { name: settings.purchasingManagerName, email: settings.purchasingManagerEmail, role: isAr ? 'مدير المشتريات' : 'Purchasing Manager' },
      { name: settings.warehouseManagerName, email: settings.warehouseManagerEmail, role: isAr ? 'مدير المستودع' : 'Warehouse Manager' },
      { name: settings.salesManagerName, email: settings.salesManagerEmail, role: isAr ? 'مدير المبيعات' : 'Sales Manager' },
      { name: settings.maintenanceManagerName, email: settings.maintenanceManagerEmail, role: isAr ? 'مدير الصيانة' : 'Maintenance Manager' },
      { name: settings.hrManagerName, email: settings.hrManagerEmail, role: isAr ? 'مدير الموارد البشرية' : 'HR Manager' },
      { name: settings.productionManagerName, email: settings.productionManagerEmail, role: isAr ? 'مدير الإنتاج' : 'Production Manager' },
      ...(settings.customManagers || []).map(m => ({ name: m.name, email: m.email, role: m.role }))
    ];
    const unique = new Map();
    list.forEach(m => {
      if (m.name && m.email) unique.set(m.email, m);
    });
    return Array.from(unique.values());
  }, [settings, isAr]);

  const toggleManager = (email: string) => {
    setLocalSettings(prev => {
      const isSelected = prev.linkedEmails.includes(email);
      if (isSelected) {
        return { ...prev, linkedEmails: prev.linkedEmails.filter(e => e !== email) };
      } else {
        return { ...prev, linkedEmails: [...prev.linkedEmails, email] };
      }
    });
  };

  const addCustomEmail = () => {
    if (customEmail && customEmail.includes('@') && !localSettings.linkedEmails.includes(customEmail)) {
      setLocalSettings(prev => ({
        ...prev,
        linkedEmails: [...prev.linkedEmails, customEmail]
      }));
      setCustomEmail('');
    }
  };

  const removeEmail = (email: string) => {
    setLocalSettings(prev => ({
      ...prev,
      linkedEmails: prev.linkedEmails.filter(e => e !== email)
    }));
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-w-md overflow-hidden">
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}
            className="relative bg-white w-full rounded-2xl shadow-2xl overflow-hidden border border-gray-100"
            dir={isAr ? "rtl" : "ltr"}
          >
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
                  <Settings size={20} />
                </div>
                <ManagerEmailToggle />
                <div>
                  <h3 className="text-lg font-black text-gray-800 tracking-tight uppercase">
                    {isAr ? "إعدادات التقارير التلقائية" : "Automated Report Settings"}
                  </h3>
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                    {isAr ? "تخصيص وقت وجدولة التقارير" : "Customize report timing & scheduling"}
                  </p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-all">
                <X size={20} />
              </button>
            </div>

            <div className="p-8 space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="flex items-center justify-between p-4 bg-blue-50/30 rounded-xl border border-blue-100/50">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${localSettings.enabled ? "bg-blue-500 text-white" : "bg-gray-200 text-gray-400"}`}>
                    <Mail size={16} />
                  </div>
                  <span className="text-sm font-black text-gray-700 uppercase">{isAr ? "تفعيل التقارير التلقائية" : "Enable Automated Reports"}</span>
                </div>
                <button
                  onClick={() => setLocalSettings({ ...localSettings, enabled: !localSettings.enabled })}
                  className={`w-12 h-6 rounded-full transition-all relative ${localSettings.enabled ? "bg-blue-500" : "bg-gray-300"}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${isAr ? (localSettings.enabled ? "right-7" : "right-1") : (localSettings.enabled ? "left-7" : "left-1")}`} />
                </button>
              </div>

              <div className={`space-y-6 transition-all ${localSettings.enabled ? "opacity-100" : "opacity-40 pointer-events-none grayscale"}`}>
                <div className="space-y-4">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Users size={12} />
                    {isAr ? "اختيار المديرين المستلمين" : "Select Recipient Managers"}
                  </label>
                  
                  <div className="grid grid-cols-1 gap-2">
                    {allManagers.map(manager => (
                      <button
                        key={manager.email}
                        onClick={() => toggleManager(manager.email)}
                        className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                          localSettings.linkedEmails.includes(manager.email)
                            ? 'bg-blue-50 border-blue-200 text-blue-700'
                            : 'bg-gray-50 border-gray-100 text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        <div className="flex flex-col items-start text-right">
                          <span className="text-xs font-bold">{manager.name}</span>
                          <span className="text-[10px] opacity-60">{manager.role}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {localSettings.linkedEmails.includes(manager.email) ? (
                            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm">
                              <CheckCircle size={14} />
                            </div>
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-gray-100 text-gray-400 flex items-center justify-center border border-gray-200">
                              <BellOff size={14} />
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="pt-4 border-t border-gray-100">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">
                      {isAr ? "إضافة بريد إلكتروني يدوي" : "Add Manual Email"}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={customEmail}
                        onChange={(e) => setCustomEmail(e.target.value)}
                        placeholder="manager@example.com"
                        className="flex-1 p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                      />
                      <button
                        onClick={addCustomEmail}
                        disabled={!customEmail || !customEmail.includes('@')}
                        className="p-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all disabled:opacity-50"
                      >
                        <Plus size={20} />
                      </button>
                    </div>
                  </div>

                  {localSettings.linkedEmails.length > 0 && (
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
                        {isAr ? "قائمة المستلمين المحددة" : "Selected Recipients List"}
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {localSettings.linkedEmails.map(email => (
                          <div key={email} className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-[10px] font-bold border border-gray-200">
                            <span>{email}</span>
                            <button 
                              onClick={() => removeEmail(email)}
                              className="text-gray-400 hover:text-red-500 transition-colors"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">
                    {isAr ? "وقت الإرسال اليومي" : "Daily Send Time"}
                  </label>
                  <div className="relative">
                    <Clock size={14} className={`absolute ${isAr ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 text-gray-400`} />
                    <input
                      type="time"
                      value={localSettings.time}
                      onChange={(e) => setLocalSettings({ ...localSettings, time: e.target.value })}
                      className={`w-full bg-gray-50 border border-gray-100 p-3 ${isAr ? 'pr-10' : 'pl-10'} rounded-xl text-sm font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20`}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
              <button onClick={onClose} className="px-6 py-2.5 text-xs font-black text-gray-500 uppercase tracking-widest hover:bg-gray-100 rounded-xl transition-all">
                {isAr ? "إلغاء" : "Cancel"}
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving || (localSettings.enabled && !localSettings.managerEmail)}
                className={`px-8 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-all ${showSuccess ? "bg-green-500 text-white" : "bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-500/20 disabled:opacity-50 disabled:grayscale"}`}
              >
                {isSaving ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : showSuccess ? (
                  <CheckCircle size={16} />
                ) : (
                  <Save size={16} />
                )}
                {showSuccess ? (isAr ? "تم الحفظ" : "Saved") : (isAr ? "حفظ الإعدادات" : "Save Settings")}
              </button>
            </div>
          </motion.div>
        </FullPageModal>
      )}
    </AnimatePresence>
  );
};

export default ReportSettingsModal;
