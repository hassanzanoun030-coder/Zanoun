
import React, { useState, useRef, useEffect, useMemo } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useApp, useAppData } from '../AppContext';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  PenTool, 
  UserPlus, 
  Trash2, 
  Save, 
  RotateCcw, 
  User,
  Shield,
  CheckCircle2,
  XCircle,
  Briefcase,
  Plus
} from 'lucide-react';
import SignatureCanvas from 'react-signature-canvas';
import { User as UserType, UserRole, CustomManager } from '../types';
import { dbService } from '../dbService';
import { generateId } from '../utils';
import { toast } from 'sonner';

const Signatures: React.FC = () => {
  const { user: currentUser, settings, refreshUsers, confirm, setSubHeaderContent, saveUser, updateSettings } = useApp();
  const { users } = useAppData();
  const isAr = settings.language === 'ar';
  const [selectedUser, setSelectedUser] = useState<UserType | null>(null);
  const [selectedManagerCard, setSelectedManagerCard] = useState<CustomManager | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showManagerModal, setShowManagerModal] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('manager');
  const [newJobTitle, setNewJobTitle] = useState('');
  
  const [managerName, setManagerName] = useState('');
  const [managerRole, setManagerRole] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [managerPhone, setManagerPhone] = useState('');

  const sigCanvas = useRef<SignatureCanvas>(null);

  const isAdmin = currentUser?.role === 'hassan';

  useEffect(() => {
    if (isAdmin) {
      setSubHeaderContent(
        <div className="flex items-center gap-4">
          <SubHeaderAddButton
            type="button"
            onClick={() => {
              setSelectedUser(null);
              setSelectedManagerCard(null);
              setShowManagerModal(true);
            }}
            className="fc-filter-add-button neu-button rounded-xl text-blue-600 font-black"
            title={isAr ? 'اضافة توقيع مدير جديد' : 'Add New Manager Signature'}
            aria-label={isAr ? 'اضافة توقيع مدير جديد' : 'Add New Manager Signature'}
          >
            <Plus size={14} />
          </SubHeaderAddButton>
        </div>
      );
    }
    return () => setSubHeaderContent(null);
  }, [isAdmin, isAr, setSubHeaderContent]);

  const allManagers = useMemo(() => {
    const fixed = [
      { id: 'fixed-general', name: settings.generalManagerName, role: isAr ? 'المدير العام' : 'General Manager', email: settings.generalManagerEmail, phone: settings.generalManagerPhone, signature: settings.generalManagerSignature, isFixed: true, fieldPrefix: 'generalManager' },
      { id: 'fixed-executive', name: settings.executiveManagerName, role: isAr ? 'المدير التنفيذي' : 'Executive Manager', email: settings.executiveManagerEmail, phone: settings.executiveManagerPhone, signature: settings.executiveManagerSignature, isFixed: true, fieldPrefix: 'executiveManager' },
      { id: 'fixed-planning', name: settings.planningManagerName, role: isAr ? 'مدير التخطيط' : 'Planning Manager', email: settings.planningManagerEmail, phone: settings.planningManagerPhone, signature: settings.planningManagerSignature, isFixed: true, fieldPrefix: 'planningManager' },
      { id: 'fixed-financial', name: settings.financialManagerName, role: isAr ? 'المدير المالي' : 'Financial Manager', email: settings.financialManagerEmail, phone: settings.financialManagerPhone, signature: settings.financialManagerSignature, isFixed: true, fieldPrefix: 'financialManager' },
      { id: 'fixed-accounts', name: settings.accountsManagerName, role: isAr ? 'مدير الحسابات' : 'Accounts Manager', email: settings.accountsManagerEmail, phone: settings.accountsManagerPhone, signature: settings.accountsManagerSignature, isFixed: true, fieldPrefix: 'accountsManager' },
      { id: 'fixed-cost', name: settings.costAccountantName, role: isAr ? 'محاسب التكاليف' : 'Cost Accountant', email: settings.costAccountantEmail, phone: settings.costAccountantPhone, signature: settings.costAccountantSignature, isFixed: true, fieldPrefix: 'costAccountant' },
      { id: 'fixed-purchasing', name: settings.purchasingManagerName, role: isAr ? 'مدير المشتريات' : 'Purchasing Manager', email: settings.purchasingManagerEmail, phone: settings.purchasingManagerPhone, signature: settings.purchasingManagerSignature, isFixed: true, fieldPrefix: 'purchasingManager' },
      { id: 'fixed-warehouse', name: settings.warehouseManagerName, role: isAr ? 'مدير المخزن' : 'Warehouse Manager', email: settings.warehouseManagerEmail, phone: settings.warehouseManagerPhone, signature: settings.warehouseManagerSignature, isFixed: true, fieldPrefix: 'warehouseManager' },
      { id: 'fixed-sales', name: settings.salesManagerName, role: isAr ? 'مدير المبيعات' : 'Sales Manager', email: settings.salesManagerEmail, phone: settings.salesManagerPhone, signature: settings.salesManagerSignature, isFixed: true, fieldPrefix: 'salesManager' },
      { id: 'fixed-maintenance', name: settings.maintenanceManagerName, role: isAr ? 'مدير الصيانة' : 'Maintenance Manager', email: settings.maintenanceManagerEmail, phone: settings.maintenanceManagerPhone, signature: settings.maintenanceManagerSignature, isFixed: true, fieldPrefix: 'maintenanceManager' },
      { id: 'fixed-hr', name: settings.hrManagerName, role: isAr ? 'مدير الموارد البشرية' : 'HR Manager', email: settings.hrManagerEmail, phone: settings.hrManagerPhone, signature: settings.hrManagerSignature, isFixed: true, fieldPrefix: 'hrManager' },
      { id: 'fixed-production', name: settings.productionManagerName, role: isAr ? 'مدير الإنتاج' : 'Production Manager', email: '', phone: '', signature: settings.productionManagerSignature, isFixed: true, fieldPrefix: 'productionManager' },
    ];

    const custom = (settings.customManagers || []).map(m => ({
      ...m,
      isFixed: false
    }));

    // Show all managers from the managers page
    return [...fixed, ...custom];
  }, [settings, isAr]);

  const handleSaveSignature = async () => {
    if ((!selectedUser && !selectedManagerCard) || !sigCanvas.current) return;
    
    if (sigCanvas.current.isEmpty()) {
      toast.error(isAr ? 'يرجى رسم التوقيع أولاً' : 'Please draw a signature first');
      return;
    }

    const signatureData = sigCanvas.current.getTrimmedCanvas().toDataURL('image/png');
    
    try {
      if (selectedUser) {
        const updatedUser = { ...selectedUser, signature: signatureData };
        await saveUser(updatedUser);
        const jobTitle = updatedUser.jobTitle;
        const newSettings = { ...settings };
        let settingsUpdated = false;

        const fixedManager = allManagers.find(m => (m as any).isFixed && m.role === jobTitle);
        if (fixedManager) {
          (newSettings as any)[`${(fixedManager as any).fieldPrefix}Signature`] = signatureData;
          (newSettings as any)[`${(fixedManager as any).fieldPrefix}Name`] = updatedUser.username;
          settingsUpdated = true;
        }

        if (settingsUpdated) {
          updateSettings(newSettings);
        }

        await refreshUsers();
        setSelectedUser(updatedUser);
      } else if (selectedManagerCard) {
        const newSettings = { ...settings };
        
        if (selectedManagerCard.id.startsWith('fixed-')) {
          const fieldPrefix = (selectedManagerCard as any).fieldPrefix;
          (newSettings as any)[`${fieldPrefix}Signature`] = signatureData;
        } else {
          const updatedCards = (settings.customManagers || []).map(c => 
            c.id === selectedManagerCard.id ? { ...c, signature: signatureData } : c
          );
          newSettings.customManagers = updatedCards;
        }
        
        // Also check if this role matches any of the standard manager roles
        const jobTitle = selectedManagerCard.role;
        const fixedManager = allManagers.find(m => (m as any).isFixed && m.role === jobTitle);
        if (fixedManager) {
          (newSettings as any)[`${(fixedManager as any).fieldPrefix}Signature`] = signatureData;
          (newSettings as any)[`${(fixedManager as any).fieldPrefix}Name`] = selectedManagerCard.name;
        }

        updateSettings(newSettings);
        setSelectedManagerCard({ ...selectedManagerCard, signature: signatureData });

        // Link signature to all users with the same job title
        const usersToUpdate = users.filter(u => u.jobTitle === jobTitle);
        for (const u of usersToUpdate) {
          if (u.signature !== signatureData) {
            await saveUser({ ...u, signature: signatureData });
          }
        }
        await refreshUsers();
      }

      toast.success(isAr ? 'تم حفظ التوقيع بنجاح' : 'Signature saved successfully');
    } catch (error) {
      toast.error(isAr ? 'فشل حفظ التوقيع' : 'Failed to save signature');
    }
  };

  const handleClearSignature = () => {
    sigCanvas.current?.clear();
  };

  const handleRemoveSignature = async (target: UserType | any) => {
    const confirmed = await confirm({
      title: isAr ? 'إزالة التوقيع' : 'Remove Signature',
      message: isAr ? 'هل أنت متأكد من إزالة التوقيع؟' : 'Are you sure you want to remove the signature?',
      type: 'danger'
    });

    if (confirmed) {
      if ('username' in target) {
        // It's a User
        const updatedUser = { ...target, signature: undefined };
        await saveUser(updatedUser);
        
        // Also remove from settings if it was linked
        const jobTitle = target.jobTitle;
        const newSettings = { ...settings };
        let settingsUpdated = false;

        const fixedManager = allManagers.find(m => (m as any).isFixed && m.role === jobTitle);
        if (fixedManager) {
          (newSettings as any)[`${(fixedManager as any).fieldPrefix}Signature`] = undefined;
          settingsUpdated = true;
        }

        if (settingsUpdated) {
          updateSettings(newSettings);
        }

        await refreshUsers();
        if (selectedUser?.id === target.id) setSelectedUser(updatedUser);
      } else {
        // It's a Manager card (Fixed or Custom)
        const newSettings = { ...settings };
        
        if (target.id.startsWith('fixed-')) {
          const fieldPrefix = target.fieldPrefix;
          (newSettings as any)[`${fieldPrefix}Signature`] = undefined;
        } else {
          const updatedCards = (settings.customManagers || []).map(c => 
            c.id === target.id ? { ...c, signature: undefined } : c
          );
          newSettings.customManagers = updatedCards;
        }
        
        const jobTitle = target.role;
        const fixedManager = allManagers.find(m => (m as any).isFixed && m.role === jobTitle);
        if (fixedManager) {
          (newSettings as any)[`${(fixedManager as any).fieldPrefix}Signature`] = undefined;
        }

        updateSettings(newSettings);
        if (selectedManagerCard?.id === target.id) setSelectedManagerCard({ ...target, signature: undefined });

        // Remove signature from all users with the same job title
        const usersToUpdate = users.filter(u => u.jobTitle === jobTitle);
        for (const u of usersToUpdate) {
          if (u.signature === target.signature) {
            await saveUser({ ...u, signature: undefined });
          }
        }
        await refreshUsers();
      }
      
      toast.success(isAr ? 'تم إزالة التوقيع' : 'Signature removed');
    }
  };

  const handleAddManagerCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerName || !managerRole) return;

    try {
      const newCard: CustomManager = {
        id: `m-${generateId()}`,
        name: managerName,
        role: managerRole,
        email: managerEmail,
        phone: managerPhone
      };

      const newSettings = {
        ...settings,
        customManagers: [...(settings.customManagers || []), newCard]
      };

      await dbService.saveSettings(newSettings);
      setShowManagerModal(false);
      setManagerName('');
      setManagerRole('');
      setManagerEmail('');
      setManagerPhone('');
      toast.success(isAr ? 'تم إضافة بطاقة المدير بنجاح' : 'Manager card added successfully');
    } catch (error) {
      toast.error(isAr ? 'فشل إضافة بطاقة المدير' : 'Failed to add manager card');
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername) return;

    try {
      const matchingManager = allManagers.find(m => m.role === newJobTitle);
      
      const newUser: UserType = {
        id: `u-${generateId()}`,
        username: newUsername,
        role: newRole,
        jobTitle: newJobTitle,
        signature: matchingManager?.signature,
        permissions: {
          pos: 'none',
          orders: 'view',
          purchases: 'none',
          purchasing: 'none',
          inventory: 'none',
          finishedProducts: 'none',
          costs: 'none',
          employees: 'none',
          clients: 'none',
          customers: 'none',
          reports: 'none',
          maintenance: 'none',
          settings: 'none',
          sales: 'none',
          salesReps: 'none',
          invoices: 'none',
          signatures: 'none',
          messages: 'none',
          quotations: 'none'
        }
      };

      await saveUser(newUser);
      await refreshUsers();
      setShowAddModal(false);
      setNewUsername('');
      setNewJobTitle('');
      toast.success(isAr ? 'تم إضافة المستخدم بنجاح' : 'User added successfully');
    } catch (error: any) {
      toast.error(error.message || (isAr ? 'فشل إضافة المستخدم' : 'Failed to add user'));
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-black text-gray-700 flex items-center gap-3">
          <PenTool className="text-accent" size={32} />
          {isAr ? 'إدارة التواقيع' : 'Signatures Management'}
        </h1>
        {isAdmin && (
          <div className="flex gap-4">
            <button 
              onClick={() => {
                setSelectedUser(null);
                setSelectedManagerCard(null);
                setShowAddModal(true);
              }}
              className="neu-button p-3 rounded-2xl flex items-center gap-2 text-accent font-black text-xs"
            >
              <UserPlus size={18} />
              {isAr ? 'إضافة مستخدم جديد' : 'Add New User'}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Users & Manager Cards List */}
        <div className="lg:col-span-1 space-y-6">
          <div className="space-y-4">
            <h2 className="text-lg font-black text-gray-500 uppercase tracking-widest px-2 flex items-center gap-2">
              <Briefcase size={20} className="text-blue-500" />
              {isAr ? 'بطاقات المديرين' : 'Manager Cards'}
            </h2>
            <div className="space-y-3 max-h-[30vh] overflow-y-auto pr-2 custom-scrollbar">
              {allManagers.map(m => (
                <button
                  key={m.id}
                  onClick={() => {
                    setSelectedUser(null);
                    setSelectedManagerCard(m as any);
                  }}
                  className={`w-full text-right flex items-center justify-between p-4 rounded-3xl transition-all ${
                    selectedManagerCard?.id === m.id ? 'neu-inset bg-blue-50/50 ring-2 ring-blue-500/20' : 'neu-button hover:scale-[1.02]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-xl ${m.signature ? 'text-blue-500' : 'text-gray-300'}`}>
                      {m.signature ? <CheckCircle2 size={20} /> : <Briefcase size={20} />}
                    </div>
                    <div className="text-right">
                      <p className="font-black text-gray-700">{m.name}</p>
                      <p className="text-[10px] text-blue-500 font-bold uppercase">{m.role}</p>
                    </div>
                  </div>
                  {m.signature && (
                    <div className="w-12 h-8 neu-inset rounded-lg overflow-hidden p-1 bg-white">
                      <img src={m.signature} alt="Sig" className="w-full h-full object-contain" />
                    </div>
                  )}
                </button>
              ))}
              {allManagers.length === 0 && (
                <p className="text-center text-xs text-gray-400 italic py-4">
                  {isAr ? 'لا يوجد بطاقات مديرين' : 'No manager cards'}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-black text-gray-500 uppercase tracking-widest px-2 flex items-center gap-2">
              <User size={20} className="text-accent" />
              {isAr ? 'قائمة المستخدمين' : 'Users List'}
            </h2>
            <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar">
              {users.map(u => (
                <button
                  key={u.id}
                  onClick={() => {
                    setSelectedManagerCard(null);
                    setSelectedUser(u);
                  }}
                  className={`w-full text-right flex items-center justify-between p-4 rounded-3xl transition-all ${
                    selectedUser?.id === u.id ? 'neu-inset bg-accent/5 ring-2 ring-accent/20' : 'neu-button hover:scale-[1.02]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-xl ${u.signature ? 'text-emerald-500' : 'text-gray-300'}`}>
                      {u.signature ? <CheckCircle2 size={20} /> : <User size={20} />}
                    </div>
                    <div className="text-right">
                      <p className="font-black text-gray-700">{u.username}</p>
                      <p className="text-[10px] text-gray-400 font-bold uppercase">{u.role}</p>
                    </div>
                  </div>
                  {u.signature && (
                    <div className="w-12 h-8 neu-inset rounded-lg overflow-hidden p-1 bg-white">
                      <img src={u.signature} alt="Sig" className="w-full h-full object-contain" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Signature Area */}
        <div className="lg:col-span-2">
          <AnimatePresence mode="wait">
            {(selectedUser || selectedManagerCard) ? (
              <motion.div
                key={selectedUser?.id || selectedManagerCard?.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="neu-flat p-8 rounded-[40px] space-y-8"
              >
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-4">
                    <div className={`p-4 rounded-2xl ${selectedManagerCard ? 'bg-blue-100 text-blue-600' : 'bg-accent/10 text-accent'}`}>
                      {selectedManagerCard ? <Briefcase size={32} /> : <User size={32} />}
                    </div>
                    <div>
                      <h3 className="text-2xl font-black text-gray-700">
                        {selectedUser?.username || selectedManagerCard?.name}
                      </h3>
                      <p className={`${selectedManagerCard ? 'text-blue-500' : 'text-accent'} font-bold uppercase tracking-widest text-xs`}>
                        {selectedUser?.role || selectedManagerCard?.role}
                      </p>
                    </div>
                  </div>
                  {(selectedUser?.signature || selectedManagerCard?.signature) && (
                    <button 
                      onClick={() => handleRemoveSignature((selectedUser || selectedManagerCard)!)}
                      className="neu-button p-3 rounded-2xl text-red-500 hover:scale-110 active:scale-95 transition-all"
                      title={isAr ? 'حذف التوقيع' : 'Delete Signature'}
                    >
                      <Trash2 size={20} />
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-2">
                    {isAr ? 'ارسم توقيعك هنا' : 'Draw your signature here'}
                  </label>
                  <div className="neu-inset bg-white rounded-[32px] p-4 h-64 relative group">
                    <SignatureCanvas 
                      ref={sigCanvas}
                      penColor="black"
                      canvasProps={{
                        className: 'w-full h-full cursor-crosshair'
                      }}
                    />
                    <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={handleClearSignature}
                        className="neu-button p-2 rounded-xl text-gray-400 hover:text-accent"
                        title={isAr ? 'مسح' : 'Clear'}
                      >
                        <RotateCcw size={16} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex gap-4">
                  <button
                    onClick={handleSaveSignature}
                    className="flex-1 neu-button p-5 rounded-3xl text-accent font-black text-lg flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-95 transition-all"
                  >
                    <Save size={24} />
                    {isAr ? 'حفظ التوقيع' : 'Save Signature'}
                  </button>
                </div>

                {selectedUser.signature && (
                  <div className="pt-8 border-t border-gray-100 space-y-4">
                    <p className="text-xs font-black text-gray-400 uppercase tracking-widest px-2">
                      {isAr ? 'التوقيع الحالي' : 'Current Signature'}
                    </p>
                    <div className="neu-inset bg-white rounded-3xl p-6 flex items-center justify-center h-40">
                      <img src={selectedUser.signature} alt="Current Signature" className="max-h-full max-w-full object-contain" />
                    </div>
                  </div>
                )}
              </motion.div>
            ) : (
              <div className="h-full flex items-center justify-center neu-flat rounded-[40px] p-12 text-center text-gray-400 italic">
                <div className="space-y-4">
                  <User className="mx-auto opacity-20" size={80} />
                  <p>{isAr ? 'يرجى اختيار مستخدم لإدارة توقيعه' : 'Please select a user to manage their signature'}</p>
                </div>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="neu-flat w-full max-w-md rounded-[40px] p-10 space-y-8 bg-white"
          >
            <h2 className="text-2xl font-black text-gray-700 flex items-center gap-3">
              <UserPlus className="text-accent" />
              {isAr ? 'إضافة مستخدم جديد' : 'Add New User'}
            </h2>
            
            <form onSubmit={handleAddUser} className="space-y-6">
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'اسم المستخدم' : 'Username'}</label>
                <input
                  autoFocus
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700"
                  value={newUsername}
                  onChange={e => setNewUsername(e.target.value)}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'نوع الصلاحية' : 'Role'}</label>
                <select
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 appearance-none bg-transparent"
                  value={newRole}
                  onChange={e => setNewRole(e.target.value as UserRole)}
                >
                  <option value="manager">{isAr ? 'مدير' : 'Manager'}</option>
                  <option value="admin">{isAr ? 'مسؤول' : 'Admin'}</option>
                  <option value="purchases_manager">{isAr ? 'مدير مشتريات' : 'Purchases Manager'}</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'الوظيفة' : 'Job Title'}</label>
                <select
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 appearance-none bg-transparent"
                  value={newJobTitle}
                  onChange={e => setNewJobTitle(e.target.value)}
                  required
                >
                  <option value="">{isAr ? 'اختر الوظيفة' : 'Select Job Title'}</option>
                  {allManagers.map(m => (
                    <option key={m.id} value={m.role}>{m.role}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-4 pt-4">
                <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-accent font-black">{isAr ? 'إضافة' : 'Add'}</button>
                <button type="button" onClick={() => setShowAddModal(false)} className="flex-1 p-4 neu-button rounded-2xl text-gray-400 font-black">{isAr ? 'إلغاء' : 'Cancel'}</button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Add Manager Card Modal */}
      {showManagerModal && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="neu-flat w-full max-w-md rounded-[40px] p-10 space-y-8 bg-white"
          >
            <h2 className="text-2xl font-black text-gray-700 flex items-center gap-3">
              <Briefcase className="text-blue-600" />
              {isAr ? 'إضافة بطاقة مدير جديدة' : 'Add New Manager Card'}
            </h2>
            
            <form onSubmit={handleAddManagerCard} className="space-y-6">
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'اسم المدير' : 'Manager Name'}</label>
                <input
                  autoFocus
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700"
                  value={managerName}
                  onChange={e => setManagerName(e.target.value)}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'الوظيفة' : 'Job Title'}</label>
                <select
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 appearance-none bg-transparent"
                  value={managerRole}
                  onChange={e => setManagerRole(e.target.value)}
                  required
                >
                  <option value="">{isAr ? 'اختر الوظيفة' : 'Select Job Title'}</option>
                  <option value="General Manager">{isAr ? 'المدير العام' : 'General Manager'}</option>
                  <option value="Production Manager">{isAr ? 'مدير الإنتاج' : 'Production Manager'}</option>
                  <option value="Warehouse Manager">{isAr ? 'مدير المخزن' : 'Warehouse Manager'}</option>
                  <option value="Purchasing Manager">{isAr ? 'مدير المشتريات' : 'Purchasing Manager'}</option>
                  <option value="HR Manager">{isAr ? 'مدير الموارد البشرية' : 'HR Manager'}</option>
                  <option value="Maintenance Manager">{isAr ? 'مدير الصيانة' : 'Maintenance Manager'}</option>
                  <option value="Sales Manager">{isAr ? 'مدير المبيعات' : 'Sales Manager'}</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'البريد الإلكتروني' : 'Email'}</label>
                  <input
                    type="email"
                    className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700"
                    value={managerEmail}
                    onChange={e => setManagerEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'رقم الهاتف' : 'Phone'}</label>
                  <input
                    className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700"
                    value={managerPhone}
                    onChange={e => setManagerPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex gap-4 pt-4">
                <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-blue-600 font-black">{isAr ? 'إضافة' : 'Add'}</button>
                <button type="button" onClick={() => setShowManagerModal(false)} className="flex-1 p-4 neu-button rounded-2xl text-gray-400 font-black">{isAr ? 'إلغاء' : 'Cancel'}</button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default Signatures;
