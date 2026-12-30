import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { isEqual } from 'lodash';
import { FullPageModal } from './common/FullPageModal';
import { 
  User as UserIcon, 
  ShieldCheck, 
  Activity, 
  CalendarClock, 
  DollarSign, 
  FileText, 
  Truck, 
  Box, 
  TrendingUp, 
  Users,
  X,
  Mail,
  CheckCircle2,
  Trash2
} from 'lucide-react';
import { useApp } from '../AppContext';
import { toast } from 'sonner';

const ManagersModal: React.FC = () => {
  const { t } = useTranslation();
  const { 
    showManagersModal, 
    setShowManagersModal, 
    managerSelectionCallback, 
    setManagerSelectionCallback, 
    settings, 
    updateSettings,
    isAr, 
    sendAutomatedEmail,
    activeTab 
  } = useApp();
  
  const initialLinked = settings.linkedEmails?.[activeTab] || [];
  const [selectedManagerIds, setSelectedManagerIds] = useState<string[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newManager, setNewManager] = useState({ name: '', role: '', email: '', phone: '' });

  const managers = useMemo(() => {
    const fixed = [
      { 
        id: 'general',
        role: isAr ? 'المدير العام' : 'General Manager', 
        name: settings.generalManagerName, 
        email: settings.generalManagerEmail,
        phone: settings.generalManagerPhone,
        icon: <ShieldCheck size={24} className="text-blue-600" />,
        isFixed: true
      },
      { 
        id: 'executive',
        role: isAr ? 'المدير التنفيذي' : 'Executive Manager', 
        name: settings.executiveManagerName, 
        email: settings.executiveManagerEmail,
        phone: settings.executiveManagerPhone,
        icon: <Activity size={24} className="text-indigo-600" />,
        isFixed: true
      },
      { 
        id: 'planning',
        role: isAr ? 'مدير التخطيط' : 'Planning Manager', 
        name: settings.planningManagerName, 
        email: settings.planningManagerEmail,
        phone: settings.planningManagerPhone,
        icon: <CalendarClock size={24} className="text-purple-600" />,
        isFixed: true
      },
      { 
        id: 'financial',
        role: isAr ? 'المدير المالي' : 'Financial Manager', 
        name: settings.financialManagerName, 
        email: settings.financialManagerEmail,
        phone: settings.financialManagerPhone,
        icon: <DollarSign size={24} className="text-emerald-600" />,
        isFixed: true
      },
      { 
        id: 'accounts',
        role: isAr ? 'مدير الحسابات' : 'Accounts Manager', 
        name: settings.accountsManagerName, 
        email: settings.accountsManagerEmail,
        phone: settings.accountsManagerPhone,
        icon: <FileText size={24} className="text-teal-600" />,
        isFixed: true
      },
      { 
        id: 'cost',
        role: isAr ? 'محاسب التكاليف' : 'Cost Accountant', 
        name: settings.costAccountantName, 
        email: settings.costAccountantEmail,
        phone: settings.costAccountantPhone,
        icon: <DollarSign size={24} className="text-emerald-500" />,
        isFixed: true
      },
      { 
        id: 'purchasing',
        role: isAr ? 'مدير المشتريات' : 'Purchasing Manager', 
        name: settings.purchasingManagerName, 
        email: settings.purchasingManagerEmail,
        phone: settings.purchasingManagerPhone,
        icon: <Truck size={24} className="text-blue-500" />,
        isFixed: true
      },
      { 
        id: 'warehouse',
        role: isAr ? 'مدير المخزن' : 'Warehouse Manager', 
        name: settings.warehouseManagerName, 
        email: settings.warehouseManagerEmail,
        phone: settings.warehouseManagerPhone,
        icon: <Box size={24} className="text-orange-500" />,
        isFixed: true
      },
      { 
        id: 'sales',
        role: isAr ? 'مدير المبيعات' : 'Sales Manager', 
        name: settings.salesManagerName, 
        email: settings.salesManagerEmail,
        phone: settings.salesManagerPhone,
        icon: <TrendingUp size={24} className="text-rose-600" />,
        isFixed: true
      },
      { 
        id: 'hr',
        role: isAr ? 'مدير الموارد البشرية' : 'HR Manager', 
        name: settings.hrManagerName, 
        email: settings.hrManagerEmail,
        phone: settings.hrManagerPhone,
        icon: <Users size={24} className="text-pink-600" />,
        isFixed: true
      }
    ];

    const custom = (settings.customManagers || []).map(m => ({
      ...m,
      icon: <UserIcon size={24} className="text-gray-600" />,
      isFixed: false
    }));

    return [...fixed, ...custom];
  }, [isAr, settings]);

  const titleMap: Record<string, string> = useMemo(() => ({
    'sales': 'dashboard.title',
    'pos': 'production',
    'orders': 'orders.title',
    'purchases': 'rawMaterials',
    'purchasing': 'purchasing',
    'inventory': 'rawMaterialsStore',
    'finished-products': 'productsStore',
    'reports': 'followUp',
    'costs': 'costs',
    'employees': 'staff',
    'clients': 'suppliers',
    'customers': 'customers',
    'maintenance': 'maintenance.title',
    'settings': 'settings',
    'users-manager': 'usersManager',
    'preview': 'preview'
  }), []);

  // Initialize selection with currently linked managers when modal opens
  useEffect(() => {
    if (showManagersModal) {
      const linkedEmails = settings.linkedEmails?.[activeTab] || [];
      const linkedIds = managers
        .filter(m => m.email && linkedEmails.includes(m.email))
        .map(m => m.id);
      
      setSelectedManagerIds(prev => {
        if (isEqual(prev, linkedIds)) return prev;
        return linkedIds;
      });
    }
  }, [showManagersModal, activeTab, settings.linkedEmails, managers]);

  const getLinkedPages = (email: string) => {
    if (!email || !settings.linkedEmails) return [];
    return Object.entries(settings.linkedEmails)
      .filter(([pageId, emails]) => pageId !== activeTab && Array.isArray(emails) && emails.includes(email))
      .map(([pageId, _]) => t(titleMap[pageId] || pageId));
  };

  if (!showManagersModal) return null;

  const getSelectedEmails = () => {
    return managers
      .filter(m => selectedManagerIds.includes(m.id) && m.email)
      .map(m => m.email as string);
  };

  const handleLinkToPage = async () => {
    const selectedEmails = getSelectedEmails();
    if (selectedEmails.length === 0) {
      toast.error(isAr ? 'يرجى اختيار مدير واحد على الأقل لديه بريد إلكتروني للربط' : 'Please select at least one manager with an email to link');
      return;
    }
    setIsLinking(true);
    try {
      const newLinkedEmails = {
        ...(settings.linkedEmails || {}),
        [activeTab]: selectedEmails
      };
      await updateSettings({ linkedEmails: newLinkedEmails });
      toast.success(isAr ? 'تم تحديث ربط المديرين لهذه الصفحة' : 'Manager linking updated for this page');
      setShowManagersModal(false);
    } catch (error) {
      console.error('Error linking managers:', error);
      toast.error(isAr ? 'فشل ربط المديرين' : 'Failed to link managers');
    } finally {
      setIsLinking(false);
    }
  };

  const handleSelect = (manager: { name: string, email: string, phone: string }) => {
    if (managerSelectionCallback) {
      managerSelectionCallback(manager);
      setShowManagersModal(false);
      setManagerSelectionCallback(null);
    }
  };

  const toggleSelection = (id: string) => {
    // If we are in selection callback mode, just select and close
    if (managerSelectionCallback) {
      const manager = managers.find(m => m.id === id);
      if (manager) {
        handleSelect({ name: manager.name || '', email: manager.email || '', phone: manager.phone || '' });
      }
      return;
    }

    setSelectedManagerIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleSendEmail = async () => {
    const selectedEmails = getSelectedEmails();
    if (selectedEmails.length === 0) {
      toast.error(isAr ? 'يرجى اختيار مدير واحد على الأقل لديه بريد إلكتروني' : 'Please select at least one manager with an email');
      return;
    }

    setIsSending(true);
    try {
      const promises = selectedEmails.map(email => 
        sendAutomatedEmail({
          to: email,
          subject: isAr ? 'إشعار من نظام حسن زنون' : 'Notification from Hassan Zanoun System',
          html: `<h3>${isAr ? 'إشعار إداري' : 'Administrative Notification'}</h3><p>${isAr ? 'هذا إشعار تلقائي مرسل من النظام.' : 'This is an automated notification sent from the system.'}</p>`,
          category: 'general'
        })
      );

      const results = await Promise.all(promises);
      const successCount = results.filter(Boolean).length;

      if (successCount > 0) {
        toast.success(isAr ? `تم إرسال ${successCount} إيميل بنجاح` : `Sent ${successCount} emails successfully`);
        setSelectedManagerIds([]);
      } else {
        toast.error(isAr ? 'فشل إرسال الإيميلات' : 'Failed to send emails');
      }
    } catch (error) {
      console.error('Error sending emails:', error);
      toast.error(isAr ? 'حدث خطأ أثناء الإرسال' : 'Error occurred while sending');
    } finally {
      setIsSending(false);
    }
  };

  const handleClose = () => {
    setShowManagersModal(false);
    setManagerSelectionCallback(null);
    setSelectedManagerIds([]);
    setShowAddForm(false);
  };

  const handleAddManager = async () => {
    if (!newManager.name || !newManager.role) {
      toast.error(isAr ? 'يرجى إدخال الاسم والوظيفة' : 'Please enter name and role');
      return;
    }

    const manager = {
      ...newManager,
      id: `custom-${Date.now()}`
    };

    try {
      const updatedCustomManagers = [...(settings.customManagers || []), manager];
      await updateSettings({ customManagers: updatedCustomManagers });
      toast.success(isAr ? 'تم إضافة المدير بنجاح' : 'Manager added successfully');
      setNewManager({ name: '', role: '', email: '', phone: '' });
      setShowAddForm(false);
    } catch (error) {
      console.error('Error adding manager:', error);
      toast.error(isAr ? 'فشل إضافة المدير' : 'Failed to add manager');
    }
  };

  const handleDeleteManager = async (id: string) => {
    if (!window.confirm(isAr ? 'هل أنت متأكد من حذف هذا المدير؟' : 'Are you sure you want to delete this manager?')) return;

    try {
      const updatedCustomManagers = (settings.customManagers || []).filter(m => m.id !== id);
      await updateSettings({ customManagers: updatedCustomManagers });
      toast.success(isAr ? 'تم حذف المدير بنجاح' : 'Manager deleted successfully');
    } catch (error) {
      console.error('Error deleting manager:', error);
      toast.error(isAr ? 'فشل حذف المدير' : 'Failed to delete manager');
    }
  };


  return (
    <AnimatePresence>
      {showManagersModal && (
        <FullPageModal isOpen={showManagersModal} onClose={handleClose} contentClassName="max-w-5xl overflow-hidden">
          <motion.div 
          initial={{ scale: 0.9, opacity: 0, y: -20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0, y: -20 }}
          className="neu-flat w-full max-w-5xl rounded-[40px] p-8 bg-white relative mb-10"
        >
          <button 
            onClick={handleClose}
            className="absolute top-6 right-6 p-3 neu-button rounded-2xl text-gray-400 hover:text-red-500 transition-colors z-10"
          >
            <X size={20} />
          </button>

          <div className="flex items-center justify-between border-b border-gray-100 pb-6 mb-8">
            <div className="flex items-center gap-4 text-blue-600">
              <div className="p-3 neu-button rounded-2xl">
                <UserIcon size={32} />
              </div>
              <div>
                <h2 className="text-2xl font-black text-gray-700">{isAr ? 'بيانات المديرين' : 'Managers Information'}</h2>
                <p className="text-xs text-gray-400 font-bold">{isAr ? 'تفاصيل الاتصال بالمديرين المسؤولين' : 'Contact details for responsible managers'}</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setShowAddForm(true)}
                className="neu-button px-6 py-3 rounded-2xl text-blue-600 font-black text-sm flex items-center gap-2 hover:bg-blue-50 transition-all"
              >
                <Users size={18} />
                {isAr ? 'إضافة مدير جديد' : 'Add New Manager'}
              </button>
              {activeTab === 'reports' && selectedManagerIds.length > 0 && (
                <>
                  <div className="flex items-center gap-3 neu-inset px-4 py-2 rounded-2xl">
                    <div className="flex items-center gap-2">
                      <Activity size={16} className="text-emerald-500" />
                      <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">{isAr ? 'تفعيل التقارير:' : 'Enable Reports:'}</span>
                    </div>
                    <button
                      onClick={() => updateSettings({ automaticReportsEnabled: !settings.automaticReportsEnabled })}
                      className={`w-8 h-4 rounded-full transition-all relative ${settings.automaticReportsEnabled ? 'bg-emerald-500' : 'bg-gray-300'}`}
                    >
                      <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${isAr ? (settings.automaticReportsEnabled ? 'left-0.5' : 'right-0.5') : (settings.automaticReportsEnabled ? 'right-0.5' : 'left-0.5')}`} />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 neu-inset px-4 py-2 rounded-2xl">
                    <CalendarClock size={16} className="text-purple-600" />
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">{isAr ? 'وقت التقرير:' : 'Report Time:'}</span>
                    <input 
                      type="time" 
                      className="bg-transparent border-none outline-none font-black text-purple-600 text-xs"
                      value={settings.reportScheduleTime || '17:00'}
                      onChange={(e) => updateSettings({ reportScheduleTime: e.target.value })}
                    />
                  </div>
                </>
              )}
              {activeTab === 'orders' && (
                <div className="flex items-center gap-3 neu-inset px-4 py-2 rounded-2xl">
                  <div className="flex items-center gap-2">
                    <Mail size={16} className="text-blue-500" />
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">
                      {isAr ? 'إيميل تلقائي للأوامر الجديدة:' : 'Auto Email for New Orders:'}
                    </span>
                  </div>
                  <button
                    onClick={() => updateSettings({ notifyManagersOnNewOrder: !settings.notifyManagersOnNewOrder })}
                    className={`w-8 h-4 rounded-full transition-all relative ${settings.notifyManagersOnNewOrder ? 'bg-blue-500' : 'bg-gray-300'}`}
                  >
                    <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${isAr ? (settings.notifyManagersOnNewOrder ? 'left-0.5' : 'right-0.5') : (settings.notifyManagersOnNewOrder ? 'right-0.5' : 'left-0.5')}`} />
                  </button>
                </div>
              )}
              {activeTab === 'inventory' && (
                <div className="flex items-center gap-3 neu-inset px-4 py-2 rounded-2xl">
                  <div className="flex items-center gap-2">
                    <Box size={16} className="text-orange-500" />
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">
                      {isAr ? 'تنبيه نقص المخزون:' : 'Low Stock Alert:'}
                    </span>
                  </div>
                  <button
                    onClick={() => updateSettings({ notifyWarehouseOnLowStock: !settings.notifyWarehouseOnLowStock })}
                    className={`w-8 h-4 rounded-full transition-all relative ${settings.notifyWarehouseOnLowStock ? 'bg-orange-500' : 'bg-gray-300'}`}
                  >
                    <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${isAr ? (settings.notifyWarehouseOnLowStock ? 'left-0.5' : 'right-0.5') : (settings.notifyWarehouseOnLowStock ? 'right-0.5' : 'left-0.5')}`} />
                  </button>
                  <div className="h-4 w-px bg-gray-200 mx-1" />
                  <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">{isAr ? 'الحد الأدنى:' : 'Threshold:'}</span>
                  <input 
                    type="number" 
                    className="bg-transparent border-none outline-none font-black text-orange-600 text-xs w-12 text-center"
                    value={settings.lowStockThreshold || 0}
                    onChange={(e) => updateSettings({ lowStockThreshold: parseInt(e.target.value) || 0 })}
                  />
                  <div className="h-4 w-px bg-gray-200 mx-1" />
                  <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">{isAr ? 'تكرار يومي:' : 'Daily Repeat:'}</span>
                  <button
                    onClick={() => updateSettings({ repeatLowStockAlertDaily: !settings.repeatLowStockAlertDaily })}
                    className={`w-8 h-4 rounded-full transition-all relative ${settings.repeatLowStockAlertDaily ? 'bg-orange-500' : 'bg-gray-300'}`}
                  >
                    <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${isAr ? (settings.repeatLowStockAlertDaily ? 'left-0.5' : 'right-0.5') : (settings.repeatLowStockAlertDaily ? 'right-0.5' : 'left-0.5')}`} />
                  </button>
                </div>
              )}
              {initialLinked.length > 0 && (
                <button
                  onClick={() => {
                    const linkedIds = managers
                      .filter(m => m.email && initialLinked.includes(m.email))
                      .map(m => m.id);
                    setSelectedManagerIds(linkedIds);
                  }}
                  className="neu-button px-4 py-2 rounded-xl text-gray-500 font-bold text-xs hover:text-blue-600 transition-all flex items-center gap-2"
                >
                  <Activity size={14} />
                  {isAr ? 'تحديد المديرين المرتبطين حالياً' : 'Select Currently Linked Managers'}
                </button>
              )}
              {selectedManagerIds.length > 0 && (
                <>
                  <button
                    onClick={() => setSelectedManagerIds([])}
                    className="neu-button px-4 py-2 rounded-xl text-red-500 font-bold text-xs hover:bg-red-50 transition-all"
                  >
                    {isAr ? 'إلغاء التحديد' : 'Clear Selection'}
                  </button>
                  <button
                    onClick={handleLinkToPage}
                    disabled={isLinking}
                    className="neu-button px-6 py-3 rounded-2xl text-emerald-600 font-black text-sm flex items-center gap-2 hover:bg-emerald-50 transition-all disabled:opacity-50"
                  >
                    <CheckCircle2 size={18} />
                    {isAr ? `ربط بهذه الصفحة (${selectedManagerIds.length})` : `Link to Page (${selectedManagerIds.length})`}
                  </button>
                  <button
                    onClick={handleSendEmail}
                    disabled={isSending}
                    className="neu-button px-6 py-3 rounded-2xl text-blue-600 font-black text-sm flex items-center gap-2 hover:bg-blue-50 transition-all disabled:opacity-50"
                  >
                    <Mail size={18} />
                    {isAr ? `إرسال إيميل (${selectedManagerIds.length})` : `Send Email (${selectedManagerIds.length})`}
                  </button>
                </>
              )}
              {managerSelectionCallback && (
                <div className="px-4 py-2 bg-blue-50 border border-blue-100 rounded-xl">
                  <p className="text-xs font-black text-blue-600 uppercase tracking-widest">
                    {isAr ? 'يرجى اختيار مدير لهذه الصفحة' : 'Please select a manager for this page'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {showAddForm && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="neu-inset p-6 rounded-[32px] space-y-4 border-2 border-blue-500/30 bg-blue-50/10"
              >
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h3 className="font-black text-blue-600 text-sm">{isAr ? 'إضافة مدير جديد' : 'Add New Manager'}</h3>
                  <button onClick={() => setShowAddForm(false)} className="text-gray-400 hover:text-red-500">
                    <X size={18} />
                  </button>
                </div>
                <div className="space-y-3">
                  <input 
                    type="text" 
                    placeholder={isAr ? 'الاسم' : 'Name'}
                    className="w-full px-4 py-2 rounded-xl neu-inset bg-transparent text-sm font-bold"
                    value={newManager.name}
                    onChange={(e) => setNewManager({...newManager, name: e.target.value})}
                  />
                  <input 
                    type="text" 
                    placeholder={isAr ? 'الوظيفة' : 'Role'}
                    className="w-full px-4 py-2 rounded-xl neu-inset bg-transparent text-sm font-bold"
                    value={newManager.role}
                    onChange={(e) => setNewManager({...newManager, role: e.target.value})}
                  />
                  <input 
                    type="email" 
                    placeholder={isAr ? 'البريد الإلكتروني' : 'Email'}
                    className="w-full px-4 py-2 rounded-xl neu-inset bg-transparent text-sm font-bold"
                    value={newManager.email}
                    onChange={(e) => setNewManager({...newManager, email: e.target.value})}
                  />
                  <input 
                    type="tel" 
                    placeholder={isAr ? 'الهاتف' : 'Phone'}
                    className="w-full px-4 py-2 rounded-xl neu-inset bg-transparent text-sm font-bold"
                    value={newManager.phone}
                    onChange={(e) => setNewManager({...newManager, phone: e.target.value})}
                  />
                  <button 
                    onClick={handleAddManager}
                    className="w-full py-3 bg-blue-600 text-white rounded-2xl font-black text-sm hover:bg-blue-700 transition-all shadow-lg"
                  >
                    {isAr ? 'حفظ' : 'Save'}
                  </button>
                </div>
              </motion.div>
            )}
            {managers.map((manager, idx) => (
              <motion.div 
                key={`manager-${manager.id || idx}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                onClick={() => toggleSelection(manager.id)}
                className={`neu-inset p-6 rounded-[32px] space-y-4 hover:scale-[1.02] transition-transform relative group cursor-pointer border-2 ${
                  selectedManagerIds.includes(manager.id) ? 'border-blue-500/50 bg-blue-50/30' : 'border-transparent'
                }`}
              >
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2 neu-button rounded-xl">
                      {manager.icon}
                    </div>
                    <h3 className="font-black text-gray-700 text-sm">{manager.role}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedManagerIds.includes(manager.id) && (
                      <CheckCircle2 size={18} className="text-blue-500" />
                    )}
                    {!manager.isFixed && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteManager(manager.id);
                        }}
                        className="p-2 text-gray-400 hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                    {managerSelectionCallback && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelect({ name: manager.name || '', email: manager.email || '', phone: manager.phone || '' });
                        }}
                        className="px-3 py-1.5 bg-blue-600 text-white text-[10px] font-black rounded-lg hover:bg-blue-700 transition-colors shadow-lg"
                      >
                        {isAr ? 'اختيار' : 'Select'}
                      </button>
                    )}
                  </div>
                </div>
                
                <div className="space-y-3">
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between">
                      <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'الاسم' : 'Name'}</span>
                      <div className="flex gap-1">
                        {initialLinked.includes(manager.email || '') && (
                          <div className="px-2 py-0.5 bg-emerald-50 text-emerald-600 text-[7px] font-black rounded-md border border-emerald-100 uppercase tracking-tighter shadow-sm">
                            {isAr ? 'مرتبط بهذه الصفحة حالياً' : 'Currently linked to this page'}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="text-sm font-bold text-gray-700 truncate">{manager.name || (isAr ? 'غير محدد' : 'Not specified')}</span>
                  </div>

                  {manager.email && getLinkedPages(manager.email).length > 0 && (
                    <div className="flex flex-col gap-1">
                      <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'مرتبط بصفحات أخرى' : 'Linked to other pages'}</span>
                      <div className="flex flex-wrap gap-1">
                        {getLinkedPages(manager.email).map((pageName, pIdx) => (
                          <span key={`linked-page-${manager.email || 'noemail'}-${pIdx}-${pageName?.replace(/\s+/g,'-')}`}
                            className="px-2 py-0.5 bg-blue-50 text-blue-600 text-[7px] font-black rounded-md border border-blue-100 shadow-sm">
                            {pageName}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-col">
                    <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'البريد الإلكتروني' : 'Email'}</span>
                    <span className="text-sm font-bold text-gray-700 truncate">{manager.email || (isAr ? 'غير محدد' : 'Not specified')}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'الهاتف' : 'Phone'}</span>
                    <span className="text-sm font-bold text-gray-700">{manager.phone || (isAr ? 'غير محدد' : 'Not specified')}</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
          </motion.div>
        </FullPageModal>
      )}
    </AnimatePresence>
  );
};

export default ManagersModal;
