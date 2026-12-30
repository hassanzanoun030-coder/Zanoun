import React, { useState, useEffect, useMemo } from 'react';
import { X, Settings, Mail, Save, CheckCircle, Users, Plus, Trash2, BellOff } from 'lucide-react';
import ManagerEmailToggle from '../ManagerEmailToggle';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData } from '../../AppContext';
import { FullPageModal } from '../common/FullPageModal';

interface InvoicesSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const InvoicesSettingsModal: React.FC<InvoicesSettingsModalProps> = ({
  isOpen,
  onClose
}) => {
  const { t } = useTranslation();
  const { settings, updateSettings, isAr } = useApp();
  const { employees } = useAppData();
  
  const [localSettings, setLocalSettings] = useState({
    notifyOnCompletion: settings.notifyManagersOnOrderCompletion || false,
    managerEmails: settings.linkedEmails?.['completed_orders'] || [],
    notifyStatuses: settings.notifyManagersOnStatus || ['completed', 'delivered']
  });
  
  const [customEmail, setCustomEmail] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setLocalSettings({
        notifyOnCompletion: settings.notifyManagersOnOrderCompletion || false,
        managerEmails: settings.linkedEmails?.['completed_orders'] || [],
        notifyStatuses: settings.notifyManagersOnStatus || ['completed', 'delivered']
      });
      setCustomEmail('');
    }
  }, [isOpen, settings]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const newLinkedEmails = { ...(settings.linkedEmails || {}) };
      newLinkedEmails['completed_orders'] = localSettings.managerEmails;

      await updateSettings({
        notifyManagersOnOrderCompletion: localSettings.notifyOnCompletion,
        notifyManagersOnStatus: localSettings.notifyStatuses as any,
        linkedEmails: newLinkedEmails
      });
      
      setShowSuccess(true);
      setTimeout(() => {
        setShowSuccess(false);
        onClose();
      }, 1500);
    } catch (error) {
      console.error('Error saving invoice settings:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleStatus = (status: string) => {
    setLocalSettings(prev => {
      const isSelected = prev.notifyStatuses.includes(status as any);
      if (isSelected) {
        return { ...prev, notifyStatuses: prev.notifyStatuses.filter(s => s !== status) as any };
      } else {
        return { ...prev, notifyStatuses: [...prev.notifyStatuses, status] as any };
      }
    });
  };

  const allManagers = useMemo(() => {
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
    // Filter out empty names/emails and duplicates
    const unique = new Map();
    list.forEach(m => {
      if (m.name && m.email) {
        unique.set(m.email, m);
      }
    });
    return Array.from(unique.values());
  }, [settings, isAr]);

  const toggleManager = (email: string) => {
    setLocalSettings(prev => {
      const isSelected = prev.managerEmails.includes(email);
      if (isSelected) {
        return { ...prev, managerEmails: prev.managerEmails.filter(e => e !== email) };
      } else {
        return { ...prev, managerEmails: [...prev.managerEmails, email] };
      }
    });
  };

  const addCustomEmail = () => {
    if (customEmail && customEmail.includes('@') && !localSettings.managerEmails.includes(customEmail)) {
      setLocalSettings(prev => ({
        ...prev,
        managerEmails: [...prev.managerEmails, customEmail]
      }));
      setCustomEmail('');
    }
  };

  const removeEmail = (email: string) => {
    setLocalSettings(prev => ({
      ...prev,
      managerEmails: prev.managerEmails.filter(e => e !== email)
    }));
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-w-md overflow-hidden min-h-auto">
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}
            className="relative bg-white w-full rounded-2xl shadow-2xl overflow-hidden border border-gray-100"
            dir={isAr ? "rtl" : "ltr"}
          >
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 text-purple-600 rounded-xl">
                  <Settings size={20} />
                </div>
                <ManagerEmailToggle />
                <div>
                  <h3 className="text-lg font-black text-gray-800 tracking-tight uppercase">
                    {isAr ? "إعدادات إشعارات الطلبيات المكتملة" : "Completed Orders Notification Settings"}
                  </h3>
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                    {isAr ? "تخصيص إرسال الإيميلات عند انتهاء الطلبية" : "Customize email alerts on order completion"}
                  </p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-all">
                <X size={20} />
              </button>
            </div>

            <div className="p-8 space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="flex items-center justify-between p-4 bg-purple-50/30 rounded-xl border border-purple-100/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white rounded-lg shadow-sm text-purple-600">
                    <Mail size={18} />
                  </div>
                  <div>
                    <p className="text-xs font-black text-gray-700">
                      {isAr ? "تفعيل الإشعارات التلقائية" : "Enable Automated Notifications"}
                    </p>
                    <p className="text-[9px] text-gray-400 font-bold uppercase">
                      {isAr ? "إرسال إيميل عند اكتمال الطلبية" : "Send email when order is completed"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setLocalSettings(prev => ({ ...prev, notifyOnCompletion: !prev.notifyOnCompletion }))}
                  className={`w-12 h-6 rounded-full transition-all relative ${localSettings.notifyOnCompletion ? 'bg-purple-600' : 'bg-gray-200'}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${isAr ? (localSettings.notifyOnCompletion ? 'right-7' : 'right-1') : (localSettings.notifyOnCompletion ? 'left-7' : 'left-1')}`} />
                </button>
              </div>

              <div className="space-y-4">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <CheckCircle size={12} />
                  {isAr ? "اختيار الحالات التي يتم إرسال إيميل عندها" : "Select Statuses for Email Alerts"}
                </label>
                <div className="flex flex-wrap gap-2">
                  {['pending', 'in_progress', 'completed', 'delayed', 'delivered'].map(status => (
                    <button
                      key={`notify-status-${status}`}
                      onClick={() => toggleStatus(status)}
                      className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                        localSettings.notifyStatuses.includes(status as any)
                          ? 'bg-purple-600 border-purple-600 text-white shadow-md'
                          : 'bg-white border-gray-200 text-gray-500 hover:border-purple-300'
                      }`}
                    >
                      {isAr ? (
                        status === 'pending' ? 'قيد الانتظار' :
                        status === 'in_progress' ? 'قيد التنفيذ' :
                        status === 'completed' ? 'مكتمل' :
                        status === 'delayed' ? 'متأخر' :
                        status === 'delivered' ? 'تم التسليم' : status
                      ) : status.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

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
                        localSettings.managerEmails.includes(manager.email)
                          ? 'bg-purple-50 border-purple-200 text-purple-700'
                          : 'bg-gray-50 border-gray-100 text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      <div className="flex flex-col items-start">
                        <span className="text-xs font-bold">{manager.name}</span>
                        <span className="text-[10px] opacity-60">{manager.role}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {localSettings.managerEmails.includes(manager.email) ? (
                          <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center shadow-sm">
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
                      className="flex-1 p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                    />
                    <button
                      onClick={addCustomEmail}
                      disabled={!customEmail || !customEmail.includes('@')}
                      className="p-3 bg-purple-600 text-white rounded-xl hover:bg-purple-700 transition-all disabled:opacity-50"
                    >
                      <Plus size={20} />
                    </button>
                  </div>
                </div>

                {localSettings.managerEmails.length > 0 && (
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
                      {isAr ? "قائمة المستلمين المحددة" : "Selected Recipients List"}
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {localSettings.managerEmails.map(email => (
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

              <button
                onClick={handleSave}
                disabled={isSaving}
                className="w-full py-4 bg-gray-900 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-gray-800 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
              >
                {isSaving ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : showSuccess ? (
                  <>
                    <CheckCircle size={18} />
                    {isAr ? "تم الحفظ بنجاح" : "Saved Successfully"}
                  </>
                ) : (
                  <>
                    <Save size={18} />
                    {isAr ? "حفظ الإعدادات" : "Save Settings"}
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </FullPageModal>
      )}
    </AnimatePresence>
  );
};

export default InvoicesSettingsModal;
